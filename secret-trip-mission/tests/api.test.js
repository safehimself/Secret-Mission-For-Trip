'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { createAppServer } = require('../src/server');

async function startTestServer() {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'stm-test-'));
  const dataFile = path.join(tmpDir, 'rooms.json');
  const server = createAppServer({ dataFile });
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const addr = server.address();
  const baseUrl = `http://127.0.0.1:${addr.port}`;
  return {
    baseUrl,
    close: async () => {
      await new Promise((resolve) => server.close(resolve));
      fs.rmSync(tmpDir, { recursive: true, force: true });
    }
  };
}

async function api(baseUrl, urlPath, options = {}) {
  const res = await fetch(`${baseUrl}${urlPath}`, {
    ...options,
    headers: {
      ...(options.body ? { 'Content-Type': 'application/json' } : {}),
      ...(options.headers || {})
    }
  });
  const data = await res.json();
  return { status: res.status, data };
}

test('full multiplayer room lifecycle keeps secrets hidden until end-reveal', async () => {
  const srv = await startTestServer();
  try {
    // 1. Host creates modular room without decoys for deterministic checks
    const created = await api(srv.baseUrl, '/api/rooms', {
      method: 'POST',
      body: JSON.stringify({
        title: 'ทริปเชียงใหม่',
        mode: 'modular',
        includeDecoys: false,
        hostPin: '9999'
      })
    });
    assert.equal(created.status, 201);
    const code = created.data.room.code;
    const hostToken = created.data.hostToken;

    // 2. Join 3 players + 1 accidental player to be removed by host
    const p1 = await api(srv.baseUrl, `/api/rooms/${code}/join`, {
      method: 'POST',
      body: JSON.stringify({ name: 'มิว', pin: '1111' })
    });
    const p2 = await api(srv.baseUrl, `/api/rooms/${code}/join`, {
      method: 'POST',
      body: JSON.stringify({ name: 'บอส', pin: '2222' })
    });
    const p3 = await api(srv.baseUrl, `/api/rooms/${code}/join`, {
      method: 'POST',
      body: JSON.stringify({ name: 'แพร', pin: '3333' })
    });
    const pGhost = await api(srv.baseUrl, `/api/rooms/${code}/join`, {
      method: 'POST',
      body: JSON.stringify({ name: 'พิมพ์ผิด', pin: '4444' })
    });
    assert.equal(pGhost.status, 201);

    // Duplicate name rejected
    const dup = await api(srv.baseUrl, `/api/rooms/${code}/join`, {
      method: 'POST',
      body: JSON.stringify({ name: 'มิว', pin: '5555' })
    });
    assert.equal(dup.status, 409);

    // 3. Submit missions
    const players = [
      { tok: p1.data.playerToken, action: 'แอคชั่นมิว', condition: 'เงื่อนไขมิว' },
      { tok: p2.data.playerToken, action: 'แอคชั่นบอส', condition: 'เงื่อนไขบอส' },
      { tok: p3.data.playerToken, action: 'แอคชั่นแพร', condition: 'เงื่อนไขแพร' }
    ];
    for (const p of players) {
      const sub = await api(srv.baseUrl, `/api/rooms/${code}/mission`, {
        method: 'POST',
        headers: { 'X-Player-Token': p.tok },
        body: JSON.stringify({ action: p.action, condition: p.condition })
      });
      assert.equal(sub.status, 200);
    }

    // Distribution blocked while unsubmitted ghost player exists
    const blocked = await api(srv.baseUrl, `/api/rooms/${code}/distribute`, {
      method: 'POST',
      headers: { 'X-Host-Token': hostToken }
    });
    assert.equal(blocked.status, 409);

    // Host removes ghost player
    const removed = await api(
      srv.baseUrl,
      `/api/rooms/${code}/players/${pGhost.data.me.id}`,
      {
        method: 'DELETE',
        headers: { 'X-Host-Token': hostToken }
      }
    );
    assert.equal(removed.status, 200);

    // Public room state leaks zero mission strings
    const pubBefore = await api(srv.baseUrl, `/api/rooms/${code}`);
    const pubJsonBefore = JSON.stringify(pubBefore.data);
    assert.equal(pubJsonBefore.includes('แอคชั่นมิว'), false);
    assert.equal(pubJsonBefore.includes('เงื่อนไขบอส'), false);

    // 4. Distribute missions
    const dist = await api(srv.baseUrl, `/api/rooms/${code}/distribute`, {
      method: 'POST',
      headers: { 'X-Host-Token': hostToken }
    });
    assert.equal(dist.status, 200);
    assert.equal(dist.data.room.status, 'revealed');

    // Public room state STILL leaks zero mission strings and zero fullReveal
    const pubRevealed = await api(srv.baseUrl, `/api/rooms/${code}`);
    assert.equal(pubRevealed.data.room.fullReveal, null);
    assert.equal(JSON.stringify(pubRevealed.data).includes('แอคชั่นมิว'), false);

    // 5. Each player fetches /me (and tests login with PIN)
    const loginP1 = await api(srv.baseUrl, `/api/rooms/${code}/login`, {
      method: 'POST',
      body: JSON.stringify({ name: 'มิว', pin: '1111' })
    });
    assert.equal(loginP1.status, 200);

    for (const p of players) {
      const meRes = await api(srv.baseUrl, `/api/rooms/${code}/me`, {
        headers: { 'X-Player-Token': p.tok }
      });
      assert.equal(meRes.status, 200);
      const assigned = meRes.data.me.assigned;
      assert.ok(assigned);
      assert.notEqual(assigned.action, p.action);
      assert.notEqual(assigned.condition, p.condition);
      // Author names must NOT leak during revealed phase
      assert.equal(assigned.actionAuthorName, undefined);
      assert.equal(assigned.conditionAuthorName, undefined);
    }

    // 6. Player 1 marks mission completed
    const comp = await api(srv.baseUrl, `/api/rooms/${code}/complete`, {
      method: 'POST',
      headers: { 'X-Player-Token': players[0].tok },
      body: JSON.stringify({ completed: true })
    });
    assert.equal(comp.status, 200);
    assert.equal(comp.data.room.summary.completedCount, 1);

    // 7. End-of-trip reveal unlocks fullReveal
    const ended = await api(srv.baseUrl, `/api/rooms/${code}/end-reveal`, {
      method: 'POST',
      headers: { 'X-Host-Token': hostToken }
    });
    assert.equal(ended.status, 200);
    assert.equal(ended.data.room.status, 'ended');
    assert.equal(ended.data.room.fullReveal.length, 3);

    // 8. New round resets missions while preserving players
    const reset = await api(srv.baseUrl, `/api/rooms/${code}/new-round`, {
      method: 'POST',
      headers: { 'X-Host-Token': hostToken }
    });
    assert.equal(reset.status, 200);
    assert.equal(reset.data.room.status, 'collecting');
    assert.equal(reset.data.room.summary.totalPlayers, 3);
    assert.equal(reset.data.room.summary.submittedCount, 0);
  } finally {
    await srv.close();
  }
});

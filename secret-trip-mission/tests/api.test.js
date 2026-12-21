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

test('full multiplayer room lifecycle with 2 actions, 4-char code, and action selection', async () => {
  const srv = await startTestServer();
  try {
    // 1. Host creates modular room -> 4-char room code
    const created = await api(srv.baseUrl, '/api/rooms', {
      method: 'POST',
      body: JSON.stringify({
        title: 'ทริปเชียงใหม่',
        mode: 'modular',
        hostPin: '9999'
      })
    });
    assert.equal(created.status, 201);
    const code = created.data.room.code;
    assert.equal(code.length, 4);
    const hostToken = created.data.hostToken;

    // 2. Join 3 players + 1 ghost player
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

    // Identical action1 & action2 rejected
    const sameActs = await api(srv.baseUrl, `/api/rooms/${code}/mission`, {
      method: 'POST',
      headers: { 'X-Player-Token': p1.data.playerToken },
      body: JSON.stringify({
        action1: 'ทำซ้ำ',
        action2: 'ทำซ้ำ',
        condition: 'ตอนกินข้าว'
      })
    });
    assert.equal(sameActs.status, 400);

    // 3. Submit 2 actions + 1 condition per player
    const players = [
      { tok: p1.data.playerToken, action1: 'แอค1มิว', action2: 'แอค2มิว', condition: 'เงื่อนไขมิว' },
      { tok: p2.data.playerToken, action1: 'แอค1บอส', action2: 'แอค2บอส', condition: 'เงื่อนไขบอส' },
      { tok: p3.data.playerToken, action1: 'แอค1แพร', action2: 'แอค2แพร', condition: 'เงื่อนไขแพร' }
    ];
    for (const p of players) {
      const sub = await api(srv.baseUrl, `/api/rooms/${code}/mission`, {
        method: 'POST',
        headers: { 'X-Player-Token': p.tok },
        body: JSON.stringify({
          action1: p.action1,
          action2: p.action2,
          condition: p.condition
        })
      });
      assert.equal(sub.status, 200);
    }

    // Host removes ghost player and distributes
    await api(srv.baseUrl, `/api/rooms/${code}/players/${pGhost.data.me.id}`, {
      method: 'DELETE',
      headers: { 'X-Host-Token': hostToken }
    });

    const dist = await api(srv.baseUrl, `/api/rooms/${code}/distribute`, {
      method: 'POST',
      headers: { 'X-Host-Token': hostToken }
    });
    assert.equal(dist.status, 200);
    assert.equal(dist.data.room.status, 'revealed');

    // Public room state leaks zero mission text
    const pubRevealed = await api(srv.baseUrl, `/api/rooms/${code}`);
    assert.equal(pubRevealed.data.room.fullReveal, null);
    assert.equal(JSON.stringify(pubRevealed.data).includes('แอค1มิว'), false);

    // 4. Each player fetches /me and sees 2 actions + 1 condition (none their own)
    for (const p of players) {
      const meRes = await api(srv.baseUrl, `/api/rooms/${code}/me`, {
        headers: { 'X-Player-Token': p.tok }
      });
      assert.equal(meRes.status, 200);
      const assigned = meRes.data.me.assigned;
      assert.equal(assigned.actions.length, 2);
      assert.ok(!assigned.actions.includes(p.action1));
      assert.ok(!assigned.actions.includes(p.action2));
      assert.notEqual(assigned.condition, p.condition);
      assert.equal(meRes.data.me.chosenActionIndex, null);
      assert.equal(assigned.actionAuthorNames, undefined);
    }

    // 5. Completing without choosing an action is rejected
    const compEarly = await api(srv.baseUrl, `/api/rooms/${code}/complete`, {
      method: 'POST',
      headers: { 'X-Player-Token': players[0].tok },
      body: JSON.stringify({ completed: true })
    });
    assert.equal(compEarly.status, 400);

    // 6. Player 1 chooses Action option 2 (index 1) and marks complete
    const sel = await api(srv.baseUrl, `/api/rooms/${code}/select-action`, {
      method: 'POST',
      headers: { 'X-Player-Token': players[0].tok },
      body: JSON.stringify({ actionIndex: 1 })
    });
    assert.equal(sel.status, 200);
    assert.equal(sel.data.me.chosenActionIndex, 1);

    const comp = await api(srv.baseUrl, `/api/rooms/${code}/complete`, {
      method: 'POST',
      headers: { 'X-Player-Token': players[0].tok },
      body: JSON.stringify({ completed: true })
    });
    assert.equal(comp.status, 200);
    assert.equal(comp.data.room.summary.completedCount, 1);

    // 7. End-of-trip reveal exposes fullReveal including chosenActionIndex
    const ended = await api(srv.baseUrl, `/api/rooms/${code}/end-reveal`, {
      method: 'POST',
      headers: { 'X-Host-Token': hostToken }
    });
    assert.equal(ended.status, 200);
    assert.equal(ended.data.room.fullReveal.length, 3);
    assert.equal(ended.data.room.fullReveal[0].assignedActions.length, 2);
    assert.equal(ended.data.room.fullReveal[0].chosenActionIndex, 1);

    // 8. New round resets everything while keeping players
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

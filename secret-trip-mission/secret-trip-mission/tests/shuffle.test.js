'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const {
  sattoloDerangement,
  randomDerangement,
  pairedDerangements,
  distributeMissions
} = require('../src/shuffle');
const {
  DECOY_ACTIONS,
  DECOY_CONDITIONS,
  DECOY_CLASSIC_MISSIONS
} = require('../src/decoys');

test('randomDerangement never maps any index to itself', () => {
  for (const n of [2, 3, 5, 10]) {
    for (let run = 0; run < 50; run++) {
      const perm = randomDerangement(n);
      assert.equal(perm.length, n);
      const seen = new Set(perm);
      assert.equal(seen.size, n);
      for (let i = 0; i < n; i++) {
        assert.notEqual(perm[i], i);
      }
    }
  }
});

test('sattoloDerangement forms a single cycle without fixed points', () => {
  for (const n of [2, 4, 7]) {
    const perm = sattoloDerangement(n);
    let cur = 0;
    const visited = new Set();
    for (let step = 0; step < n; step++) {
      assert.notEqual(perm[cur], cur);
      visited.add(cur);
      cur = perm[cur];
    }
    assert.equal(cur, 0);
    assert.equal(visited.size, n);
  }
});

test('pairedDerangements guarantees no self-assignment and disjoint authors for n >= 3', () => {
  for (const n of [3, 4, 6, 12]) {
    for (let run = 0; run < 50; run++) {
      const { permA, permC } = pairedDerangements(n);
      for (let i = 0; i < n; i++) {
        assert.notEqual(permA[i], i);
        assert.notEqual(permC[i], i);
        assert.notEqual(permA[i], permC[i]);
      }
    }
  }
});

test('distributeMissions modular mode without decoys never gives own parts or same-author pair', () => {
  const players = ['A', 'B', 'C', 'D', 'E'].map((name, i) => ({
    id: `p${i}`,
    name,
    action: `Action-${name}`,
    condition: `Cond-${name}`
  }));

  for (let run = 0; run < 40; run++) {
    const assignments = distributeMissions(players, {
      mode: 'modular',
      includeDecoys: false
    });
    assert.equal(assignments.size, players.length);
    for (const p of players) {
      const assigned = assignments.get(p.id);
      assert.ok(assigned);
      assert.notEqual(assigned.actionAuthorId, p.id);
      assert.notEqual(assigned.conditionAuthorId, p.id);
      assert.notEqual(assigned.actionAuthorId, assigned.conditionAuthorId);
    }
  }
});

test('distributeMissions modular mode with decoys preserves anti-self and anti-same-author invariants', () => {
  const players = ['มิว', 'บอส', 'แพร', 'เจ'].map((name, i) => ({
    id: `p${i}`,
    name,
    action: `Action-${name}`,
    condition: `Cond-${name}`
  }));

  for (let run = 0; run < 40; run++) {
    const assignments = distributeMissions(players, {
      mode: 'modular',
      includeDecoys: true,
      decoyActions: DECOY_ACTIONS,
      decoyConditions: DECOY_CONDITIONS
    });
    for (const p of players) {
      const assigned = assignments.get(p.id);
      assert.ok(assigned.action.length > 0);
      assert.ok(assigned.condition.length > 0);
      assert.notEqual(assigned.actionAuthorId, p.id);
      assert.notEqual(assigned.conditionAuthorId, p.id);
      if (assigned.actionAuthorId && assigned.conditionAuthorId) {
        assert.notEqual(assigned.actionAuthorId, assigned.conditionAuthorId);
      }
    }
  }
});

test('distributeMissions classic mode never assigns player own mission', () => {
  const players = ['A', 'B', 'C'].map((name, i) => ({
    id: `p${i}`,
    name,
    action: `Mission-${name}`,
    condition: ''
  }));

  for (const includeDecoys of [false, true]) {
    for (let run = 0; run < 30; run++) {
      const assignments = distributeMissions(players, {
        mode: 'classic',
        includeDecoys,
        decoyClassic: DECOY_CLASSIC_MISSIONS
      });
      for (const p of players) {
        const assigned = assignments.get(p.id);
        assert.notEqual(assigned.actionAuthorId, p.id);
      }
    }
  }
});

'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const {
  sattoloDerangement,
  randomDerangement,
  pairedDerangements,
  tripleDerangements,
  distributeMissions
} = require('../src/shuffle');

test('randomDerangement never maps any index to itself', () => {
  for (const n of [2, 3, 5, 10]) {
    for (let run = 0; run < 50; run++) {
      const perm = randomDerangement(n);
      assert.equal(perm.length, n);
      assert.equal(new Set(perm).size, n);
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

test('tripleDerangements guarantees disjoint authors for n >= 4 and distinct actions for n >= 3', () => {
  for (const n of [3, 4, 6, 10]) {
    for (let run = 0; run < 40; run++) {
      const { perm1, perm2, permC } = tripleDerangements(n);
      for (let i = 0; i < n; i++) {
        assert.notEqual(perm1[i], i);
        assert.notEqual(perm2[i], i);
        assert.notEqual(permC[i], i);
        assert.notEqual(perm1[i], perm2[i]);
        if (n >= 4) {
          assert.notEqual(perm1[i], permC[i]);
          assert.notEqual(perm2[i], permC[i]);
        }
      }
    }
  }
});

test('distributeMissions modular mode assigns 2 distinct actions + 1 condition with no self-parts', () => {
  const players = ['A', 'B', 'C', 'D', 'E'].map((name, i) => ({
    id: `p${i}`,
    name,
    action1: `Action1-${name}`,
    action2: `Action2-${name}`,
    condition: `Cond-${name}`
  }));

  for (let run = 0; run < 40; run++) {
    const assignments = distributeMissions(players, { mode: 'modular' });
    assert.equal(assignments.size, players.length);

    const allAssignedActions = [];
    const allAssignedConditions = [];

    for (const p of players) {
      const assigned = assignments.get(p.id);
      assert.ok(assigned);
      assert.equal(assigned.actions.length, 2);
      assert.equal(assigned.actionAuthors.length, 2);

      // Neither action nor condition authored by self
      assert.notEqual(assigned.actionAuthors[0].id, p.id);
      assert.notEqual(assigned.actionAuthors[1].id, p.id);
      assert.notEqual(assigned.conditionAuthorId, p.id);

      // With 5 players (>= 4), all 3 pieces come from 3 distinct authors
      const authorIds = new Set([
        assigned.actionAuthors[0].id,
        assigned.actionAuthors[1].id,
        assigned.conditionAuthorId
      ]);
      assert.equal(authorIds.size, 3);

      allAssignedActions.push(...assigned.actions);
      allAssignedConditions.push(assigned.condition);
    }

    // Every submitted action and condition is used exactly once
    assert.equal(new Set(allAssignedActions).size, players.length * 2);
    assert.equal(new Set(allAssignedConditions).size, players.length);
  }
});

test('distributeMissions modular mode works cleanly with 2 players', () => {
  const players = ['มิว', 'บอส'].map((name, i) => ({
    id: `p${i}`,
    name,
    action1: `Act1-${name}`,
    action2: `Act2-${name}`,
    condition: `Cond-${name}`
  }));

  const assignments = distributeMissions(players, { mode: 'modular' });
  const m0 = assignments.get('p0');
  const m1 = assignments.get('p1');
  assert.equal(m0.actions.length, 2);
  assert.equal(m1.actions.length, 2);
  assert.ok(m0.actionAuthors.every((a) => a.id === 'p1'));
  assert.equal(m0.conditionAuthorId, 'p1');
  assert.ok(m1.actionAuthors.every((a) => a.id === 'p0'));
  assert.equal(m1.conditionAuthorId, 'p0');
});

test('distributeMissions classic mode never assigns player own mission', () => {
  const players = ['A', 'B', 'C'].map((name, i) => ({
    id: `p${i}`,
    name,
    action1: `Mission-${name}`,
    condition: ''
  }));

  for (let run = 0; run < 30; run++) {
    const assignments = distributeMissions(players, { mode: 'classic' });
    for (const p of players) {
      const assigned = assignments.get(p.id);
      assert.equal(assigned.actions.length, 1);
      assert.notEqual(assigned.actionAuthors[0].id, p.id);
    }
  }
});

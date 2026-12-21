'use strict';

const crypto = require('node:crypto');

/**
 * Cryptographically strong random integer in [0, maxExclusive).
 */
function randInt(maxExclusive) {
  return crypto.randomInt(0, maxExclusive);
}

/**
 * Fisher-Yates shuffle returning a new array.
 */
function shuffleArray(items) {
  const arr = items.slice();
  for (let i = arr.length - 1; i > 0; i--) {
    const j = randInt(i + 1);
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

/**
 * Sattolo's algorithm: produces a single cyclic derangement of indices [0..n-1]
 * so perm[i] !== i for every i (requires n >= 2).
 */
function sattoloDerangement(n) {
  if (n < 2) {
    throw new Error('Derangement requires at least 2 participants.');
  }
  const perm = Array.from({ length: n }, (_, i) => i);
  for (let i = n - 1; i > 0; i--) {
    const j = randInt(i); // strictly < i
    [perm[i], perm[j]] = [perm[j], perm[i]];
  }
  return perm;
}

/**
 * Generates a random derangement of length n where perm[i] !== i.
 */
function randomDerangement(n) {
  if (n < 2) {
    throw new Error('Derangement requires at least 2 participants.');
  }
  const base = Array.from({ length: n }, (_, i) => i);
  for (let attempt = 0; attempt < 256; attempt++) {
    const candidate = shuffleArray(base);
    let valid = true;
    for (let i = 0; i < n; i++) {
      if (candidate[i] === i) {
        valid = false;
        break;
      }
    }
    if (valid) return candidate;
  }
  return sattoloDerangement(n);
}

/**
 * Picks two derangements (permA, permC) for N players such that:
 *  - permA[i] !== i and permC[i] !== i
 *  - For N >= 3: permA[i] !== permC[i]
 */
function pairedDerangements(n) {
  if (n < 2) {
    throw new Error('Paired derangements require at least 2 participants.');
  }
  if (n === 2) {
    return { permA: [1, 0], permC: [1, 0] };
  }

  for (let attempt = 0; attempt < 512; attempt++) {
    const permA = randomDerangement(n);
    const permC = randomDerangement(n);
    let disjoint = true;
    for (let i = 0; i < n; i++) {
      if (permA[i] === permC[i]) {
        disjoint = false;
        break;
      }
    }
    if (disjoint) {
      return { permA, permC };
    }
  }

  const permA = sattoloDerangement(n);
  const permC = permA.map((nextIdx) => permA[nextIdx]);
  return { permA, permC };
}

/**
 * Picks three derangements (perm1, perm2, permC) for assigning 2 actions + 1 condition:
 *  - perm1[i] !== i, perm2[i] !== i, permC[i] !== i
 *  - For N >= 3: perm1[i] !== perm2[i] (the 2 actions come from different authors)
 *  - For N >= 4: permC[i] !== perm1[i] && permC[i] !== perm2[i] (all 3 pieces from distinct authors)
 */
function tripleDerangements(n) {
  if (n < 2) {
    throw new Error('Triple derangements require at least 2 participants.');
  }
  if (n === 2) {
    return { perm1: [1, 0], perm2: [1, 0], permC: [1, 0] };
  }
  if (n === 3) {
    const { permA: perm1, permC: perm2 } = pairedDerangements(3);
    const permC = randomDerangement(3);
    return { perm1, perm2, permC };
  }

  for (let attempt = 0; attempt < 512; attempt++) {
    const perm1 = randomDerangement(n);
    const perm2 = randomDerangement(n);
    const permC = randomDerangement(n);
    let allDistinct = true;
    for (let i = 0; i < n; i++) {
      if (perm1[i] === perm2[i] || perm1[i] === permC[i] || perm2[i] === permC[i]) {
        allDistinct = false;
        break;
      }
    }
    if (allDistinct) {
      return { perm1, perm2, permC };
    }
  }

  // Deterministic fallback guaranteed valid for any n >= 4
  const perm1 = sattoloDerangement(n);
  const perm2 = perm1.map((nextIdx) => perm1[nextIdx]);
  const permC = perm2.map((nextIdx) => perm1[nextIdx]);
  return { perm1, perm2, permC };
}

/**
 * Generates mission assignments for all submitted players in a room.
 *
 * In modular mode, each player submits 2 actions and 1 condition, and receives
 * 2 distinct actions (from other players) + 1 condition (from another player).
 *
 * @param {Array<{id: string, name: string, action1?: string, action2?: string, action?: string, condition: string}>} players
 * @param {Object} options
 * @param {'modular'|'classic'} options.mode
 */
function distributeMissions(players, options) {
  const n = players.length;
  if (n < 2) {
    throw new Error('ต้องมีผู้เล่นที่ส่งภารกิจอย่างน้อย 2 คนขึ้นไปจึงจะสุ่มแจกได้');
  }

  const { mode = 'modular' } = options || {};
  const assignments = new Map();

  if (mode === 'classic') {
    const perm = randomDerangement(n);
    for (let i = 0; i < n; i++) {
      const source = players[perm[i]];
      const text = source.action1 || source.action || '';
      assignments.set(players[i].id, {
        actions: [text],
        condition: '',
        actionAuthors: [{ id: source.id, name: source.name }],
        conditionAuthorId: null,
        conditionAuthorName: ''
      });
    }
    return assignments;
  }

  // Modular cross-mix mode: 2 actions + 1 condition per player
  // Randomly decide which of each player's 2 actions goes into wave 1 vs wave 2
  const wave1Actions = [];
  const wave2Actions = [];
  for (const p of players) {
    const pair = [p.action1 || p.action || '', p.action2 || p.action1 || p.action || ''];
    const ordered = randInt(2) === 0 ? [pair[0], pair[1]] : [pair[1], pair[0]];
    wave1Actions.push({ text: ordered[0], authorId: p.id, authorName: p.name });
    wave2Actions.push({ text: ordered[1], authorId: p.id, authorName: p.name });
  }

  const { perm1, perm2, permC } = tripleDerangements(n);

  for (let i = 0; i < n; i++) {
    const a1 = wave1Actions[perm1[i]];
    const a2 = wave2Actions[perm2[i]];
    const condOwner = players[permC[i]];
    const chosenPair = randInt(2) === 0 ? [a1, a2] : [a2, a1];

    assignments.set(players[i].id, {
      actions: [chosenPair[0].text, chosenPair[1].text],
      condition: condOwner.condition,
      actionAuthors: [
        { id: chosenPair[0].authorId, name: chosenPair[0].authorName },
        { id: chosenPair[1].authorId, name: chosenPair[1].authorName }
      ],
      conditionAuthorId: condOwner.id,
      conditionAuthorName: condOwner.name
    });
  }

  return assignments;
}

module.exports = {
  shuffleArray,
  sattoloDerangement,
  randomDerangement,
  pairedDerangements,
  tripleDerangements,
  distributeMissions
};

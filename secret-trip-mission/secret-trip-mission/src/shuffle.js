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
 * Unlike Sattolo alone (single cycle), rejection sampling covers all derangements uniformly.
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
 *  - permA[i] !== i
 *  - permC[i] !== i
 *  - For N >= 3: permA[i] !== permC[i] (so nobody gets both parts from the same author)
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

  // Deterministic fallback guaranteed valid for any n >= 3:
  // Build one random cycle via Sattolo and shift by +1 and +2 along the cycle.
  const permA = sattoloDerangement(n);
  const permC = permA.map((nextIdx) => permA[nextIdx]);
  return { permA, permC };
}

/**
 * Assigns items from a pool (which may include system decoy items) to players
 * such that no player receives an item they authored.
 * Also optionally avoids assigning an item from a forbiddenOwnerPerSlot[i]
 * (used in modular mode so action and condition don't share the same human author when n >= 3).
 */
function assignFromPool(players, pool, forbiddenOwnerPerPlayer = null) {
  const n = players.length;
  if (pool.length < n) {
    throw new Error('Pool size must be at least equal to player count.');
  }

  for (let attempt = 0; attempt < 512; attempt++) {
    const drawn = shuffleArray(pool).slice(0, n);
    let valid = true;
    for (let i = 0; i < n; i++) {
      const item = drawn[i];
      if (item.authorId && item.authorId === players[i].id) {
        valid = false;
        break;
      }
      if (
        forbiddenOwnerPerPlayer &&
        item.authorId &&
        forbiddenOwnerPerPlayer[i] &&
        item.authorId === forbiddenOwnerPerPlayer[i]
      ) {
        valid = false;
        break;
      }
    }
    if (valid) return drawn;
  }

  // Fallback: assign purely from player items using paired/single derangement
  // if random pool draws hit an unusual constraint collision.
  return null;
}

/**
 * Generates mission assignments for all submitted players in a room.
 *
 * @param {Array<{id: string, name: string, action: string, condition: string}>} players
 * @param {Object} options
 * @param {'modular'|'classic'} options.mode
 * @param {boolean} options.includeDecoys
 * @param {Array<string>} options.decoyActions
 * @param {Array<string>} options.decoyConditions
 * @param {Array<string>} options.decoyClassic
 * @returns {Map<string, {action: string, condition: string, actionAuthorId: string|null, actionAuthorName: string, conditionAuthorId: string|null, conditionAuthorName: string, isSystemAction: boolean, isSystemCondition: boolean}>}
 */
function distributeMissions(players, options) {
  const n = players.length;
  if (n < 2) {
    throw new Error('ต้องมีผู้เล่นที่ส่งภารกิจอย่างน้อย 2 คนขึ้นไปจึงจะสุ่มแจกได้');
  }

  const {
    mode = 'modular',
    includeDecoys = false,
    decoyActions = [],
    decoyConditions = [],
    decoyClassic = []
  } = options || {};

  const assignments = new Map();

  if (mode === 'classic') {
    const playerPool = players.map((p) => ({
      text: p.action,
      authorId: p.id,
      authorName: p.name,
      isSystem: false
    }));

    let chosen = null;
    if (includeDecoys && decoyClassic.length > 0) {
      const decoyCount = Math.max(2, Math.ceil(n / 2));
      const decoys = shuffleArray(decoyClassic)
        .slice(0, decoyCount)
        .map((text) => ({
          text,
          authorId: null,
          authorName: 'ระบบ (ตัวหลอก)',
          isSystem: true
        }));
      chosen = assignFromPool(players, [...playerPool, ...decoys]);
    }

    if (!chosen) {
      const perm = randomDerangement(n);
      chosen = perm.map((idx) => playerPool[idx]);
    }

    for (let i = 0; i < n; i++) {
      const item = chosen[i];
      assignments.set(players[i].id, {
        action: item.text,
        condition: '',
        actionAuthorId: item.authorId,
        actionAuthorName: item.authorName,
        conditionAuthorId: null,
        conditionAuthorName: '',
        isSystemAction: item.isSystem,
        isSystemCondition: false
      });
    }
    return assignments;
  }

  // Modular cross-mix mode
  const actionPool = players.map((p) => ({
    text: p.action,
    authorId: p.id,
    authorName: p.name,
    isSystem: false
  }));
  const conditionPool = players.map((p) => ({
    text: p.condition,
    authorId: p.id,
    authorName: p.name,
    isSystem: false
  }));

  let chosenActions = null;
  let chosenConditions = null;

  if (includeDecoys && decoyActions.length > 0 && decoyConditions.length > 0) {
    const decoyCount = Math.max(2, Math.ceil(n / 2));
    const extraActions = shuffleArray(decoyActions)
      .slice(0, decoyCount)
      .map((text) => ({
        text,
        authorId: null,
        authorName: 'ระบบ (ตัวหลอก)',
        isSystem: true
      }));
    const extraConditions = shuffleArray(decoyConditions)
      .slice(0, decoyCount)
      .map((text) => ({
        text,
        authorId: null,
        authorName: 'ระบบ (ตัวหลอก)',
        isSystem: true
      }));

    chosenActions = assignFromPool(players, [...actionPool, ...extraActions]);
    if (chosenActions) {
      const forbidden = n >= 3 ? chosenActions.map((a) => a.authorId) : null;
      chosenConditions = assignFromPool(players, [...conditionPool, ...extraConditions], forbidden);
    }
  }

  if (!chosenActions || !chosenConditions) {
    const { permA, permC } = pairedDerangements(n);
    chosenActions = permA.map((idx) => actionPool[idx]);
    chosenConditions = permC.map((idx) => conditionPool[idx]);
  }

  for (let i = 0; i < n; i++) {
    const a = chosenActions[i];
    const c = chosenConditions[i];
    assignments.set(players[i].id, {
      action: a.text,
      condition: c.text,
      actionAuthorId: a.authorId,
      actionAuthorName: a.authorName,
      conditionAuthorId: c.authorId,
      conditionAuthorName: c.authorName,
      isSystemAction: a.isSystem,
      isSystemCondition: c.isSystem
    });
  }

  return assignments;
}

module.exports = {
  shuffleArray,
  sattoloDerangement,
  randomDerangement,
  pairedDerangements,
  distributeMissions
};

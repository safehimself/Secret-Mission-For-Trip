'use strict';

const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const { distributeMissions } = require('./shuffle');

const ROOM_CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

function hashSecret(secret, existingSalt = null) {
  const salt = existingSalt || crypto.randomBytes(16).toString('hex');
  const hash = crypto.scryptSync(String(secret), salt, 32).toString('hex');
  return `${salt}:${hash}`;
}

function verifySecret(secret, stored) {
  if (!stored || typeof stored !== 'string' || !stored.includes(':')) {
    return false;
  }
  const [salt, expectedHex] = stored.split(':');
  const actualBuf = crypto.scryptSync(String(secret), salt, 32);
  const expectedBuf = Buffer.from(expectedHex, 'hex');
  if (actualBuf.length !== expectedBuf.length) return false;
  return crypto.timingSafeEqual(actualBuf, expectedBuf);
}

function generateToken() {
  return crypto.randomBytes(24).toString('hex');
}

function generateRoomCode(existingRooms) {
  for (let i = 0; i < 100; i++) {
    let code = '';
    for (let j = 0; j < 4; j++) {
      code += ROOM_CODE_ALPHABET[crypto.randomInt(0, ROOM_CODE_ALPHABET.length)];
    }
    if (!existingRooms[code]) return code;
  }
  throw new Error('Could not allocate room code');
}

function sanitizeText(value, maxLen = 200) {
  if (typeof value !== 'string') return '';
  return value.trim().replace(/\s+/g, ' ').slice(0, maxLen);
}

function validatePin(pin) {
  const cleaned = typeof pin === 'string' ? pin.trim() : '';
  return /^\d{4,6}$/.test(cleaned) ? cleaned : null;
}

class RoomStore {
  constructor(dataFilePath) {
    this.dataFilePath = dataFilePath;
    this.rooms = {};
    this.load();
  }

  load() {
    try {
      if (fs.existsSync(this.dataFilePath)) {
        const raw = fs.readFileSync(this.dataFilePath, 'utf8');
        const parsed = JSON.parse(raw);
        if (parsed && typeof parsed === 'object' && parsed.rooms) {
          this.rooms = parsed.rooms;
        }
      }
    } catch (err) {
      console.error('Failed to load rooms file, starting fresh:', err.message);
      this.rooms = {};
    }
  }

  save() {
    const dir = path.dirname(this.dataFilePath);
    fs.mkdirSync(dir, { recursive: true });
    const tmpPath = `${this.dataFilePath}.${process.pid}.tmp`;
    fs.writeFileSync(tmpPath, JSON.stringify({ rooms: this.rooms }, null, 2), 'utf8');
    fs.renameSync(tmpPath, this.dataFilePath);
  }

  getRoomOrThrow(code) {
    const normalized = sanitizeText(code, 10).toUpperCase();
    const room = this.rooms[normalized];
    if (!room) {
      const err = new Error('ไม่พบห้องนี้ กรุณาตรวจสอบรหัสห้องอีกครั้ง');
      err.status = 404;
      throw err;
    }
    return room;
  }

  createRoom({ title, mode = 'modular', includeDecoys = false, hostPin }) {
    const cleanTitle = sanitizeText(title, 80) || 'ภารกิจลับทริปเที่ยว';
    const validMode = mode === 'classic' ? 'classic' : 'modular';
    const cleanPin = validatePin(hostPin);
    if (!cleanPin) {
      const err = new Error('กรุณาตั้งรหัส PIN ของหัวหน้าห้องเป็นตัวเลข 4–6 หลัก');
      err.status = 400;
      throw err;
    }

    const code = generateRoomCode(this.rooms);
    const hostToken = generateToken();
    const now = new Date().toISOString();

    this.rooms[code] = {
      code,
      title: cleanTitle,
      mode: validMode,
      includeDecoys: Boolean(includeDecoys),
      status: 'collecting', // 'collecting' | 'revealed' | 'ended'
      hostPinHash: hashSecret(cleanPin),
      hostToken,
      players: [],
      createdAt: now,
      revealedAt: null,
      endedAt: null
    };

    this.save();
    return {
      room: this.getPublicRoomState(code),
      hostToken
    };
  }

  hostLogin(code, hostPin) {
    const room = this.getRoomOrThrow(code);
    const cleanPin = validatePin(hostPin);
    if (!cleanPin || !verifySecret(cleanPin, room.hostPinHash)) {
      const err = new Error('รหัส PIN ของหัวหน้าห้องไม่ถูกต้อง');
      err.status = 401;
      throw err;
    }
    return { hostToken: room.hostToken };
  }

  verifyHost(room, hostToken) {
    if (!hostToken || typeof hostToken !== 'string') return false;
    const actual = Buffer.from(hostToken, 'utf8');
    const expected = Buffer.from(room.hostToken, 'utf8');
    if (actual.length !== expected.length) return false;
    return crypto.timingSafeEqual(actual, expected);
  }

  assertHost(room, hostToken) {
    if (!this.verifyHost(room, hostToken)) {
      const err = new Error('ต้องยืนยันสิทธิ์หัวหน้าห้องก่อนทำรายการนี้');
      err.status = 401;
      throw err;
    }
  }

  joinPlayer(code, { name, pin }) {
    const room = this.getRoomOrThrow(code);
    if (room.status !== 'collecting') {
      const err = new Error('ห้องนี้สุ่มแจกภารกิจไปแล้ว ไม่สามารถเพิ่มผู้เล่นใหม่ในรอบนี้ได้');
      err.status = 409;
      throw err;
    }

    const cleanName = sanitizeText(name, 30);
    if (!cleanName) {
      const err = new Error('กรุณากรอกชื่อเล่นของคุณ');
      err.status = 400;
      throw err;
    }
    const cleanPin = validatePin(pin);
    if (!cleanPin) {
      const err = new Error('กรุณาตั้งรหัส PIN ส่วนตัวเป็นตัวเลข 4–6 หลัก');
      err.status = 400;
      throw err;
    }

    const duplicate = room.players.find(
      (p) => p.name.toLowerCase() === cleanName.toLowerCase()
    );
    if (duplicate) {
      const err = new Error('มีคนใช้ชื่อนี้ในห้องแล้ว (ถ้าเป็นคุณ ให้สลับไปแถบ "เข้าด้วยชื่อเดิม")');
      err.status = 409;
      throw err;
    }

    const player = {
      id: crypto.randomUUID(),
      name: cleanName,
      pinHash: hashSecret(cleanPin),
      token: generateToken(),
      action1: '',
      action2: '',
      condition: '',
      submitted: false,
      assigned: null,
      chosenActionIndex: null,
      completed: false,
      joinedAt: new Date().toISOString()
    };

    room.players.push(player);
    this.save();

    return {
      playerToken: player.token,
      me: this.serializePlayerMe(room, player),
      room: this.getPublicRoomState(code)
    };
  }

  loginPlayer(code, { name, pin }) {
    const room = this.getRoomOrThrow(code);
    const cleanName = sanitizeText(name, 30);
    const cleanPin = validatePin(pin);

    const player = room.players.find(
      (p) => p.name.toLowerCase() === cleanName.toLowerCase()
    );
    if (!player || !cleanPin || !verifySecret(cleanPin, player.pinHash)) {
      const err = new Error('ชื่อหรือรหัส PIN ไม่ถูกต้อง');
      err.status = 401;
      throw err;
    }

    return {
      playerToken: player.token,
      me: this.serializePlayerMe(room, player),
      room: this.getPublicRoomState(code)
    };
  }

  getPlayerByToken(room, playerToken) {
    if (!playerToken || typeof playerToken !== 'string') {
      const err = new Error('กรุณาเข้าสู่ระบบผู้เล่นด้วยชื่อและ PIN ของคุณ');
      err.status = 401;
      throw err;
    }
    const player = room.players.find((p) => {
      const a = Buffer.from(p.token, 'utf8');
      const b = Buffer.from(playerToken, 'utf8');
      return a.length === b.length && crypto.timingSafeEqual(a, b);
    });
    if (!player) {
      const err = new Error('เซสชันผู้เล่นไม่ถูกต้อง กรุณาเข้าสู่ระบบใหม่ด้วยชื่อและ PIN');
      err.status = 401;
      throw err;
    }
    return player;
  }

  getMe(code, playerToken) {
    const room = this.getRoomOrThrow(code);
    const player = this.getPlayerByToken(room, playerToken);
    return this.serializePlayerMe(room, player);
  }

  submitMission(code, playerToken, { action, action1, action2, condition }) {
    const room = this.getRoomOrThrow(code);
    if (room.status !== 'collecting') {
      const err = new Error('ไม่สามารถแก้ไขภารกิจได้หลังสุ่มแจกแล้ว');
      err.status = 409;
      throw err;
    }

    const player = this.getPlayerByToken(room, playerToken);
    const cleanAction1 = sanitizeText(action1 !== undefined ? action1 : action, 160);
    const cleanAction2 = sanitizeText(action2, 160);
    const cleanCondition = sanitizeText(condition, 160);

    if (room.mode === 'classic') {
      if (!cleanAction1) {
        const err = new Error('กรุณากรอกภารกิจของคุณ');
        err.status = 400;
        throw err;
      }
      player.action1 = cleanAction1;
      player.action2 = '';
      player.condition = '';
      player.submitted = true;
      this.save();
      return {
        me: this.serializePlayerMe(room, player),
        room: this.getPublicRoomState(code)
      };
    }

    if (!cleanAction1 || !cleanAction2) {
      const err = new Error('กรุณากรอกส่วน "การกระทำ (Action)" ให้ครบทั้ง 2 ข้อ');
      err.status = 400;
      throw err;
    }

    if (cleanAction1.toLowerCase() === cleanAction2.toLowerCase()) {
      const err = new Error('กรุณากรอก Action ทั้ง 2 ข้อให้แตกต่างกัน');
      err.status = 400;
      throw err;
    }

    if (!cleanCondition) {
      const err = new Error('กรุณากรอกส่วน "เงื่อนไข / จังหวะเวลา"');
      err.status = 400;
      throw err;
    }

    player.action1 = cleanAction1;
    player.action2 = cleanAction2;
    player.condition = cleanCondition;
    player.submitted = true;
    this.save();

    return {
      me: this.serializePlayerMe(room, player),
      room: this.getPublicRoomState(code)
    };
  }

  selectAction(code, playerToken, actionIndex) {
    const room = this.getRoomOrThrow(code);
    if (room.status !== 'revealed') {
      const err = new Error('สามารถเลือก Action ได้เฉพาะช่วงที่กำลังเล่นภารกิจ');
      err.status = 409;
      throw err;
    }
    const player = this.getPlayerByToken(room, playerToken);
    const idx = Number(actionIndex);
    const count = player.assigned && Array.isArray(player.assigned.actions)
      ? player.assigned.actions.length
      : 0;
    if (!Number.isInteger(idx) || idx < 0 || idx >= count) {
      const err = new Error('ตัวเลือก Action ไม่ถูกต้อง');
      err.status = 400;
      throw err;
    }
    player.chosenActionIndex = idx;
    this.save();

    return {
      me: this.serializePlayerMe(room, player),
      room: this.getPublicRoomState(code)
    };
  }

  toggleComplete(code, playerToken, completed, actionIndex) {
    const room = this.getRoomOrThrow(code);
    if (room.status !== 'revealed') {
      const err = new Error('สามารถอัปเดตสถานะภารกิจได้เฉพาะช่วงที่กำลังเล่นภารกิจ');
      err.status = 409;
      throw err;
    }
    const player = this.getPlayerByToken(room, playerToken);
    const nextCompleted = Boolean(completed);

    if (actionIndex !== undefined && actionIndex !== null) {
      const idx = Number(actionIndex);
      const count = player.assigned && Array.isArray(player.assigned.actions)
        ? player.assigned.actions.length
        : 0;
      if (Number.isInteger(idx) && idx >= 0 && idx < count) {
        player.chosenActionIndex = idx;
      }
    }

    if (
      nextCompleted &&
      room.mode === 'modular' &&
      player.chosenActionIndex === null
    ) {
      const err = new Error('กรุณาเลือกก่อนว่าจะทำ Action ข้อที่ 1 หรือ 2');
      err.status = 400;
      throw err;
    }

    player.completed = nextCompleted;
    this.save();

    return {
      me: this.serializePlayerMe(room, player),
      room: this.getPublicRoomState(code)
    };
  }

  removePlayer(code, hostToken, playerId) {
    const room = this.getRoomOrThrow(code);
    this.assertHost(room, hostToken);
    if (room.status !== 'collecting') {
      const err = new Error('ไม่สามารถลบผู้เล่นหลังสุ่มแจกภารกิจแล้ว');
      err.status = 409;
      throw err;
    }
    const idx = room.players.findIndex((p) => p.id === playerId);
    if (idx === -1) {
      const err = new Error('ไม่พบผู้เล่นที่ต้องการลบ');
      err.status = 404;
      throw err;
    }
    room.players.splice(idx, 1);
    this.save();
    return { room: this.getPublicRoomState(code) };
  }

  distributeRoom(code, hostToken) {
    const room = this.getRoomOrThrow(code);
    this.assertHost(room, hostToken);

    if (room.status !== 'collecting') {
      const err = new Error('ห้องนี้สุ่มแจกภารกิจไปแล้ว');
      err.status = 409;
      throw err;
    }

    const submittedPlayers = room.players.filter((p) => p.submitted);
    const pendingPlayers = room.players.filter((p) => !p.submitted);

    if (pendingPlayers.length > 0) {
      const names = pendingPlayers.map((p) => p.name).join(', ');
      const err = new Error(`ยังมีผู้เล่นที่ยังไม่ได้ส่งภารกิจ: ${names} (รอส่งหรือลบชื่อออกก่อน)`);
      err.status = 409;
      throw err;
    }

    if (submittedPlayers.length < 2) {
      const err = new Error('ต้องมีผู้เล่นส่งภารกิจอย่างน้อย 2 คนขึ้นไป');
      err.status = 409;
      throw err;
    }

    const assignments = distributeMissions(submittedPlayers, {
      mode: room.mode
    });

    for (const player of room.players) {
      player.assigned = assignments.get(player.id) || null;
      player.chosenActionIndex = room.mode === 'classic' ? 0 : null;
      player.completed = false;
    }

    room.status = 'revealed';
    room.revealedAt = new Date().toISOString();
    this.save();

    return { room: this.getPublicRoomState(code) };
  }

  endTripReveal(code, hostToken) {
    const room = this.getRoomOrThrow(code);
    this.assertHost(room, hostToken);

    if (room.status !== 'revealed') {
      const err = new Error('ต้องสุ่มแจกภารกิจก่อนจึงจะเฉลยหลังจบทริปได้');
      err.status = 409;
      throw err;
    }

    room.status = 'ended';
    room.endedAt = new Date().toISOString();
    this.save();

    return { room: this.getPublicRoomState(code) };
  }

  startNewRound(code, hostToken) {
    const room = this.getRoomOrThrow(code);
    this.assertHost(room, hostToken);

    for (const player of room.players) {
      player.action1 = '';
      player.action2 = '';
      player.condition = '';
      player.submitted = false;
      player.assigned = null;
      player.chosenActionIndex = null;
      player.completed = false;
    }

    room.status = 'collecting';
    room.revealedAt = null;
    room.endedAt = null;
    this.save();

    return { room: this.getPublicRoomState(code) };
  }

  serializePlayerMe(room, player) {
    let assignedPublic = null;
    if ((room.status === 'revealed' || room.status === 'ended') && player.assigned) {
      // Never expose who authored the assigned parts during the game!
      assignedPublic = {
        actions: player.assigned.actions,
        condition: player.assigned.condition
      };
    }

    return {
      id: player.id,
      name: player.name,
      submitted: player.submitted,
      mySubmission: {
        action1: player.action1 || player.action || '',
        action2: player.action2 || '',
        condition: player.condition || ''
      },
      assigned: assignedPublic,
      chosenActionIndex: player.chosenActionIndex,
      completed: player.completed
    };
  }

  getPublicRoomState(code) {
    const room = this.getRoomOrThrow(code);
    const submittedCount = room.players.filter((p) => p.submitted).length;
    const completedCount = room.players.filter((p) => p.completed).length;

    let fullReveal = null;
    if (room.status === 'ended') {
      fullReveal = room.players.map((p) => ({
        playerName: p.name,
        submittedActions: room.mode === 'modular'
          ? [p.action1 || p.action || '', p.action2 || ''].filter(Boolean)
          : [p.action1 || p.action || ''].filter(Boolean),
        submittedCondition: p.condition || '',
        assignedActions: p.assigned ? p.assigned.actions : [],
        assignedCondition: p.assigned ? p.assigned.condition : '',
        actionAuthorNames: p.assigned
          ? p.assigned.actionAuthors.map((a) => a.name)
          : [],
        conditionAuthorName: p.assigned ? p.assigned.conditionAuthorName : '',
        chosenActionIndex: p.chosenActionIndex,
        completed: p.completed
      }));
    }

    return {
      code: room.code,
      title: room.title,
      mode: room.mode,
      includeDecoys: room.includeDecoys,
      status: room.status,
      createdAt: room.createdAt,
      revealedAt: room.revealedAt,
      endedAt: room.endedAt,
      summary: {
        totalPlayers: room.players.length,
        submittedCount,
        completedCount
      },
      players: room.players.map((p) => ({
        id: p.id,
        name: p.name,
        submitted: p.submitted,
        completed: p.completed,
        joinedAt: p.joinedAt
      })),
      fullReveal
    };
  }
}

module.exports = {
  RoomStore,
  hashSecret,
  verifySecret,
  sanitizeText,
  validatePin
};

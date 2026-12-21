'use strict';

const ACTION_SUGGESTIONS = [
  'แกล้งทักว่ามีอะไรติดผมแล้วแตะไหล่/หัวเบาๆ 1 ที',
  'ขอให้เพื่อน 1 คนช่วยถ่ายรูปมุมเผลอให้',
  'ชมรองเท้าหรือเสื้อของเพื่อนอย่างจริงใจสุดๆ',
  'ทำให้เพื่อนพูดคำว่า "ใช่เลย" ออกมาให้ได้',
  'แอบหยิบทิชชู่หรือส่งน้ำให้เพื่อนก่อนที่เขาจะเอ่ยปากขอ',
  'ชี้ไปที่วิวข้างทางหรือท้องฟ้าแล้วชวนเพื่อนหันไปมองตามให้ได้',
  'แกล้งหาวให้มีเพื่อนอย่างน้อย 1 คนหาวตาม',
  'แกล้งจำชื่อร้านหรือชื่อสถานที่ผิดแบบมั่นใจสุดๆ ให้เพื่อนแก้ให้'
];

const CONDITION_SUGGESTIONS = [
  'ตอนกำลังจะถ่ายรูปกลุ่ม',
  'ระหว่างรออาหารหรือเครื่องดื่มมาเสิร์ฟ',
  'ทันทีที่มีคนพูดคำว่า "หิว" หรือ "ร้อน"',
  'ก่อนขึ้นรถเดินทางไปจุดถัดไป',
  'ตอนที่ทุกคนกำลังเดินเข้าหรือออกจากร้าน',
  'ภายใน 10 นาทีหลังจากถึงจุดเช็กอินใหม่',
  'ตอนที่มีคนหยิบมือถือขึ้นมาเช็กแผนที่หรือเวลา',
  'ก่อนที่จะเริ่มกินข้าวคำแรกของมื้อ'
];

const state = {
  roomCode: null,
  room: null,
  me: null,
  playerToken: null,
  hostToken: null,
  authTab: 'join',
  peeking: false,
  pollTimer: null,
  focusedActionField: null
};

const els = {
  toast: document.getElementById('toast'),
  homeLink: document.getElementById('homeLink'),
  landingView: document.getElementById('landingView'),
  roomView: document.getElementById('roomView'),
  createRoomForm: document.getElementById('createRoomForm'),
  roomTitleInput: document.getElementById('roomTitleInput'),
  hostPinInput: document.getElementById('hostPinInput'),
  joinRoomCodeForm: document.getElementById('joinRoomCodeForm'),
  roomCodeInput: document.getElementById('roomCodeInput'),
  roomStatusPill: document.getElementById('roomStatusPill'),
  roomModePill: document.getElementById('roomModePill'),
  roomTitleDisplay: document.getElementById('roomTitleDisplay'),
  roomCodeDisplay: document.getElementById('roomCodeDisplay'),
  copyLinkBtn: document.getElementById('copyLinkBtn'),
  refreshBtn: document.getElementById('refreshBtn'),
  playerAuthCard: document.getElementById('playerAuthCard'),
  authTabs: document.getElementById('authTabs'),
  authClosedHint: document.getElementById('authClosedHint'),
  playerAuthForm: document.getElementById('playerAuthForm'),
  playerNameInput: document.getElementById('playerNameInput'),
  playerPinInput: document.getElementById('playerPinInput'),
  playerAuthSubmitBtn: document.getElementById('playerAuthSubmitBtn'),
  playerWorkspace: document.getElementById('playerWorkspace'),
  currentPlayerName: document.getElementById('currentPlayerName'),
  logoutPlayerBtn: document.getElementById('logoutPlayerBtn'),
  submitMissionCard: document.getElementById('submitMissionCard'),
  mySubmitBadge: document.getElementById('mySubmitBadge'),
  modularExplain: document.getElementById('modularExplain'),
  missionForm: document.getElementById('missionForm'),
  action1FieldLabel: document.getElementById('action1FieldLabel'),
  action1Input: document.getElementById('action1Input'),
  action2FieldWrap: document.getElementById('action2FieldWrap'),
  action2Input: document.getElementById('action2Input'),
  actionChips: document.getElementById('actionChips'),
  conditionFieldWrap: document.getElementById('conditionFieldWrap'),
  conditionInput: document.getElementById('conditionInput'),
  conditionChips: document.getElementById('conditionChips'),
  assignedMissionCard: document.getElementById('assignedMissionCard'),
  myCompleteBadge: document.getElementById('myCompleteBadge'),
  missionPrivacyShield: document.getElementById('missionPrivacyShield'),
  togglePeekBtn: document.getElementById('togglePeekBtn'),
  missionContentBox: document.getElementById('missionContentBox'),
  chooseActionHint: document.getElementById('chooseActionHint'),
  assignedActionsList: document.getElementById('assignedActionsList'),
  assignedConditionWrap: document.getElementById('assignedConditionWrap'),
  assignedConditionText: document.getElementById('assignedConditionText'),
  hidePeekBtn: document.getElementById('hidePeekBtn'),
  toggleCompleteBtn: document.getElementById('toggleCompleteBtn'),
  myOwnSubmittedPreview: document.getElementById('myOwnSubmittedPreview'),
  fullRevealCard: document.getElementById('fullRevealCard'),
  fullRevealList: document.getElementById('fullRevealList'),
  rosterProgressText: document.getElementById('rosterProgressText'),
  rosterProgressBar: document.getElementById('rosterProgressBar'),
  rosterList: document.getElementById('rosterList'),
  hostStatusBadge: document.getElementById('hostStatusBadge'),
  hostUnlockArea: document.getElementById('hostUnlockArea'),
  hostLoginForm: document.getElementById('hostLoginForm'),
  hostUnlockPinInput: document.getElementById('hostUnlockPinInput'),
  hostActionsArea: document.getElementById('hostActionsArea'),
  distributeHint: document.getElementById('distributeHint'),
  distributeBtn: document.getElementById('distributeBtn'),
  endRevealBtn: document.getElementById('endRevealBtn'),
  newRoundBtn: document.getElementById('newRoundBtn')
};

function storageKey(code, kind) {
  return `stm_${kind}_${code}`;
}

function showToast(message, type = 'success') {
  els.toast.textContent = message;
  els.toast.className = `toast ${type}`;
  clearTimeout(showToast._timer);
  showToast._timer = setTimeout(() => {
    els.toast.classList.add('hidden');
  }, 4500);
}

async function apiFetch(url, options = {}) {
  const headers = { ...(options.headers || {}) };
  if (options.body && !headers['Content-Type']) {
    headers['Content-Type'] = 'application/json';
  }
  if (state.playerToken) {
    headers['X-Player-Token'] = state.playerToken;
  }
  if (state.hostToken) {
    headers['X-Host-Token'] = state.hostToken;
  }
  const res = await fetch(url, { ...options, headers });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const err = new Error(data.error || 'เกิดข้อผิดพลาดในการเชื่อมต่อ');
    err.status = res.status;
    throw err;
  }
  return data;
}

function pickActionTargetInput() {
  const isClassic = state.room && state.room.mode === 'classic';
  if (isClassic) return els.action1Input;
  if (state.focusedActionField === 'action2') return els.action2Input;
  if (state.focusedActionField === 'action1') {
    if (els.action1Input.value.trim() && !els.action2Input.value.trim()) {
      return els.action2Input;
    }
    return els.action1Input;
  }
  if (!els.action1Input.value.trim()) return els.action1Input;
  if (!els.action2Input.value.trim()) return els.action2Input;
  return els.action1Input;
}

function renderSuggestionChips() {
  els.actionChips.innerHTML = '';
  ACTION_SUGGESTIONS.forEach((text) => {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'chip-btn';
    btn.textContent = text;
    btn.addEventListener('click', () => {
      const target = pickActionTargetInput();
      target.value = text;
      target.focus();
    });
    els.actionChips.appendChild(btn);
  });

  els.conditionChips.innerHTML = '';
  CONDITION_SUGGESTIONS.forEach((text) => {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'chip-btn';
    btn.textContent = text;
    btn.addEventListener('click', () => {
      els.conditionInput.value = text;
    });
    els.conditionChips.appendChild(btn);
  });
}

function setAuthTab(tab) {
  state.authTab = tab;
  document.querySelectorAll('[data-auth-tab]').forEach((btn) => {
    btn.classList.toggle('active', btn.dataset.authTab === tab);
  });
  els.playerAuthSubmitBtn.textContent =
    tab === 'join' ? 'เข้าร่วมห้อง' : 'เข้าสู่ระบบผู้เล่นเดิม';
}

function enterRoom(code) {
  const cleanCode = code.trim().toUpperCase();
  state.roomCode = cleanCode;
  state.playerToken = localStorage.getItem(storageKey(cleanCode, 'player'));
  state.hostToken = localStorage.getItem(storageKey(cleanCode, 'host'));
  state.peeking = false;
  state.me = null;

  const newUrl = `${window.location.pathname}?room=${encodeURIComponent(cleanCode)}`;
  window.history.replaceState({}, '', newUrl);

  els.landingView.classList.add('hidden');
  els.roomView.classList.remove('hidden');

  loadRoomData(true);
  clearInterval(state.pollTimer);
  state.pollTimer = setInterval(() => loadRoomData(false), 4000);
}

function goHome() {
  clearInterval(state.pollTimer);
  state.roomCode = null;
  state.room = null;
  state.me = null;
  window.history.replaceState({}, '', window.location.pathname);
  els.roomView.classList.add('hidden');
  els.landingView.classList.remove('hidden');
}

async function loadRoomData(syncInputs) {
  if (!state.roomCode) return;
  try {
    const { room } = await apiFetch(`/api/rooms/${state.roomCode}`);
    state.room = room;

    if (state.playerToken) {
      try {
        const { me } = await apiFetch(`/api/rooms/${state.roomCode}/me`);
        state.me = me;
      } catch (err) {
        if (err.status === 401) {
          state.playerToken = null;
          state.me = null;
          localStorage.removeItem(storageKey(state.roomCode, 'player'));
        }
      }
    }

    renderRoom(syncInputs);
  } catch (err) {
    showToast(err.message, 'error');
    if (err.status === 404) {
      goHome();
    }
  }
}

async function selectAssignedAction(actionIndex) {
  if (!state.room || state.room.status !== 'revealed') return;
  try {
    const data = await apiFetch(`/api/rooms/${state.roomCode}/select-action`, {
      method: 'POST',
      body: JSON.stringify({ actionIndex })
    });
    state.me = data.me;
    state.room = data.room;
    showToast(`เลือกทำ Action ตัวเลือกที่ ${actionIndex + 1} แล้ว`);
    renderRoom(false);
  } catch (err) {
    showToast(err.message, 'error');
  }
}

function renderAssignedActions(room, me) {
  els.assignedActionsList.innerHTML = '';
  const assigned = me.assigned;
  if (!assigned || !Array.isArray(assigned.actions)) return;

  const isModular = room.mode === 'modular';
  els.chooseActionHint.classList.toggle('hidden', !isModular);

  if (!isModular) {
    const div = document.createElement('div');
    div.className = 'mission-part';
    div.innerHTML = `
      <span class="mission-part-label">ภารกิจลับ</span>
      <p class="mission-main-text">${escapeHtml(assigned.actions[0] || '-')}</p>
    `;
    els.assignedActionsList.appendChild(div);
    return;
  }

  assigned.actions.forEach((actionText, idx) => {
    const isSelected = me.chosenActionIndex === idx;
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = `action-choice-card${isSelected ? ' selected' : ''}`;
    btn.disabled = room.status !== 'revealed';
    btn.innerHTML = `
      <div class="action-choice-head">
        <span class="mission-part-label">ตัวเลือก Action ที่ ${idx + 1}</span>
        <span class="choice-badge">${isSelected ? 'เลือกทำข้อนี้ ✅' : 'แตะเพื่อเลือก'}</span>
      </div>
      <p class="mission-main-text">${escapeHtml(actionText)}</p>
    `;
    btn.addEventListener('click', () => selectAssignedAction(idx));
    els.assignedActionsList.appendChild(btn);
  });
}

function renderRoom(syncInputs) {
  const room = state.room;
  if (!room) return;

  els.roomTitleDisplay.textContent = room.title;
  els.roomCodeDisplay.textContent = room.code;

  const statusMap = {
    collecting: { text: 'กำลังรับภารกิจ', cls: 'pill pill-warn' },
    revealed: { text: 'เริ่มภารกิจแล้ว!', cls: 'pill' },
    ended: { text: 'เฉลยหลังจบทริปแล้ว', cls: 'pill pill-accent' }
  };
  const st = statusMap[room.status] || statusMap.collecting;
  els.roomStatusPill.textContent = st.text;
  els.roomStatusPill.className = st.cls;

  els.roomModePill.textContent =
    room.mode === 'modular' ? '🧩 สุ่มไขว้ชิ้นส่วน (2 Action)' : '📝 ภารกิจเดี่ยว';

  // Player auth vs workspace
  if (!state.me) {
    els.playerAuthCard.classList.remove('hidden');
    els.playerWorkspace.classList.add('hidden');

    if (room.status !== 'collecting') {
      setAuthTab('login');
      els.authTabs.classList.add('hidden');
      els.authClosedHint.classList.remove('hidden');
    } else {
      els.authTabs.classList.remove('hidden');
      els.authClosedHint.classList.add('hidden');
    }
  } else {
    els.playerAuthCard.classList.add('hidden');
    els.playerWorkspace.classList.remove('hidden');
    els.currentPlayerName.textContent = state.me.name;

    if (room.status === 'collecting') {
      els.submitMissionCard.classList.remove('hidden');
      els.assignedMissionCard.classList.add('hidden');

      if (state.me.submitted) {
        els.mySubmitBadge.textContent = 'ส่งแล้ว ✅ (แก้ไขได้)';
        els.mySubmitBadge.className = 'pill';
      } else {
        els.mySubmitBadge.textContent = 'ยังไม่ส่ง';
        els.mySubmitBadge.className = 'pill pill-warn';
      }

      const isModular = room.mode === 'modular';
      els.modularExplain.classList.toggle('hidden', !isModular);
      els.action2FieldWrap.classList.toggle('hidden', !isModular);
      els.conditionFieldWrap.classList.toggle('hidden', !isModular);
      els.action2Input.required = isModular;
      els.conditionInput.required = isModular;
      els.action1FieldLabel.textContent = isModular
        ? '1. การกระทำข้อที่ 1 (Action 1)'
        : 'ภารกิจลับของคุณ';

      if (syncInputs) {
        els.action1Input.value = state.me.mySubmission.action1 || '';
        els.action2Input.value = state.me.mySubmission.action2 || '';
        els.conditionInput.value = state.me.mySubmission.condition || '';
      }
    } else {
      els.submitMissionCard.classList.add('hidden');
      els.assignedMissionCard.classList.remove('hidden');

      if (state.me.completed) {
        els.myCompleteBadge.textContent = 'ทำสำเร็จแล้ว 🏆';
        els.myCompleteBadge.className = 'pill';
        els.toggleCompleteBtn.textContent = '↩️ เปลี่ยนเป็นยังไม่เสร็จ';
        els.toggleCompleteBtn.className = 'btn btn-outline btn-sm';
      } else {
        els.myCompleteBadge.textContent = 'กำลังทำภารกิจ 🎯';
        els.myCompleteBadge.className = 'pill pill-warn';
        els.toggleCompleteBtn.textContent = '✅ ทำภารกิจสำเร็จแล้ว!';
        els.toggleCompleteBtn.className = 'btn btn-success btn-sm';
      }

      els.toggleCompleteBtn.classList.toggle('hidden', room.status !== 'revealed');

      const assigned = state.me.assigned;
      if (assigned) {
        renderAssignedActions(room, state.me);
        if (room.mode === 'modular' && assigned.condition) {
          els.assignedConditionWrap.classList.remove('hidden');
          els.assignedConditionText.textContent = assigned.condition;
        } else {
          els.assignedConditionWrap.classList.add('hidden');
        }
      }

      els.missionPrivacyShield.classList.toggle('hidden', state.peeking);
      els.missionContentBox.classList.toggle('hidden', !state.peeking);

      const own = state.me.mySubmission;
      els.myOwnSubmittedPreview.textContent =
        room.mode === 'modular'
          ? `Action 1: ${own.action1} | Action 2: ${own.action2} — [เงื่อนไข: ${own.condition}]`
          : own.action1 || '-';
    }
  }

  // Full reveal card
  if (room.status === 'ended' && Array.isArray(room.fullReveal)) {
    els.fullRevealCard.classList.remove('hidden');
    els.fullRevealList.innerHTML = '';
    room.fullReveal.forEach((item) => {
      const div = document.createElement('div');
      div.className = 'reveal-item';
      const statusBadge = item.completed
        ? '<span class="pill">สำเร็จ 🏆</span>'
        : '<span class="pill pill-muted">ยังไม่สำเร็จ</span>';

      const actionsHtml = (item.assignedActions || [])
        .map((act, idx) => {
          const picked =
            room.mode === 'modular' && item.chosenActionIndex === idx
              ? ' <strong>(เลือกทำข้อนี้)</strong>'
              : '';
          const author = (item.actionAuthorNames && item.actionAuthorNames[idx]) || '-';
          const label =
            room.mode === 'modular' ? `Action ${idx + 1}` : 'ภารกิจ';
          return `<p class="reveal-detail"><strong>${label}:</strong> ${escapeHtml(act)}${picked} <span class="reveal-meta">(คนคิด: ${escapeHtml(author)})</span></p>`;
        })
        .join('');

      const conditionHtml = item.assignedCondition
        ? `<p class="reveal-detail"><strong>เงื่อนไข:</strong> ${escapeHtml(item.assignedCondition)} <span class="reveal-meta">(คนคิด: ${escapeHtml(item.conditionAuthorName)})</span></p>`
        : '';

      div.innerHTML = `
        <div class="reveal-item-head">
          <strong>${escapeHtml(item.playerName)}</strong>
          ${statusBadge}
        </div>
        ${actionsHtml}
        ${conditionHtml}
      `;
      els.fullRevealList.appendChild(div);
    });
  } else {
    els.fullRevealCard.classList.add('hidden');
  }

  // Roster
  const total = room.summary.totalPlayers;
  const count =
    room.status === 'collecting'
      ? room.summary.submittedCount
      : room.summary.completedCount;
  const label = room.status === 'collecting' ? 'ส่งแล้ว' : 'สำเร็จแล้ว';
  els.rosterProgressText.textContent = `${label} ${count}/${total} คน`;
  const pct = total > 0 ? Math.round((count / total) * 100) : 0;
  els.rosterProgressBar.style.width = `${pct}%`;

  els.rosterList.innerHTML = '';
  if (room.players.length === 0) {
    const empty = document.createElement('li');
    empty.className = 'muted-small';
    empty.textContent = 'ยังไม่มีผู้เล่นเข้าร่วม ส่งลิงก์ห้องนี้ให้เพื่อนได้เลย!';
    els.rosterList.appendChild(empty);
  } else {
    room.players.forEach((p) => {
      const li = document.createElement('li');
      li.className = 'roster-item';

      const nameSpan = document.createElement('strong');
      nameSpan.textContent = p.name;

      const rightDiv = document.createElement('div');
      rightDiv.className = 'roster-right';

      const badge = document.createElement('span');
      if (room.status === 'collecting') {
        badge.className = p.submitted ? 'pill' : 'pill pill-warn';
        badge.textContent = p.submitted ? 'ส่งแล้ว ✅' : 'รอส่ง ⏳';
      } else {
        badge.className = p.completed ? 'pill' : 'pill pill-muted';
        badge.textContent = p.completed ? 'สำเร็จ 🏆' : 'กำลังทำ 🎯';
      }
      rightDiv.appendChild(badge);

      if (state.hostToken && room.status === 'collecting') {
        const kickBtn = document.createElement('button');
        kickBtn.type = 'button';
        kickBtn.className = 'btn btn-danger-ghost';
        kickBtn.textContent = 'ลบ';
        kickBtn.addEventListener('click', () => removePlayer(p.id, p.name));
        rightDiv.appendChild(kickBtn);
      }

      li.appendChild(nameSpan);
      li.appendChild(rightDiv);
      els.rosterList.appendChild(li);
    });
  }

  // Host controls
  const hasHost = Boolean(state.hostToken);
  els.hostStatusBadge.textContent = hasHost ? 'ปลดล็อกแล้ว 👑' : 'ล็อกอยู่';
  els.hostStatusBadge.className = hasHost ? 'pill' : 'pill pill-muted';
  els.hostUnlockArea.classList.toggle('hidden', hasHost);
  els.hostActionsArea.classList.toggle('hidden', !hasHost);

  if (hasHost) {
    els.distributeBtn.classList.toggle('hidden', room.status !== 'collecting');
    els.endRevealBtn.classList.toggle('hidden', room.status !== 'revealed');
    els.newRoundBtn.classList.toggle('hidden', room.status === 'collecting');

    if (room.status === 'collecting') {
      const pending = room.players.filter((p) => !p.submitted);
      const canDistribute =
        room.summary.submittedCount >= 2 && pending.length === 0;
      els.distributeBtn.disabled = !canDistribute;
      if (total < 2) {
        els.distributeHint.textContent = 'ต้องมีผู้เล่นอย่างน้อย 2 คนส่งภารกิจก่อนจึงจะสุ่มแจกได้';
      } else if (pending.length > 0) {
        els.distributeHint.textContent = `รอผู้เล่นอีก ${pending.length} คนส่งภารกิจ (หรือลบชื่อที่ค้างออกก่อน)`;
      } else {
        els.distributeHint.textContent = 'ทุกคนส่งครบแล้ว! กดปุ่มด้านล่างเพื่อสุ่มแจกภารกิจได้เลย';
      }
    } else if (room.status === 'revealed') {
      els.distributeHint.textContent =
        'ระหว่างทริปทุกคนเปิดดูเฉพาะภารกิจตัวเองได้ เมื่อจบทริปค่อยกดเฉลยทั้งหมด';
    } else {
      els.distributeHint.textContent = 'จบรอบนี้แล้ว! กดเริ่มรอบใหม่ได้ถ้าอยากเล่นต่อ';
    }
  }
}

function escapeHtml(str) {
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

async function removePlayer(playerId, name) {
  if (!confirm(`ต้องการลบ "${name}" ออกจากห้องใช่ไหม?`)) return;
  try {
    await apiFetch(`/api/rooms/${state.roomCode}/players/${playerId}`, {
      method: 'DELETE'
    });
    showToast(`ลบ ${name} ออกจากห้องแล้ว`);
    await loadRoomData(false);
  } catch (err) {
    showToast(err.message, 'error');
  }
}

// Event bindings
els.homeLink.addEventListener('click', (e) => {
  e.preventDefault();
  goHome();
});

els.action1Input.addEventListener('focus', () => {
  state.focusedActionField = 'action1';
});
els.action2Input.addEventListener('focus', () => {
  state.focusedActionField = 'action2';
});

els.createRoomForm.addEventListener('submit', async (e) => {
  e.preventDefault();
  const mode = document.querySelector('input[name="roomMode"]:checked').value;
  try {
    const data = await apiFetch('/api/rooms', {
      method: 'POST',
      body: JSON.stringify({
        title: els.roomTitleInput.value,
        mode,
        includeDecoys: false,
        hostPin: els.hostPinInput.value
      })
    });
    localStorage.setItem(storageKey(data.room.code, 'host'), data.hostToken);
    showToast(`สร้างห้อง ${data.room.code} สำเร็จ! ส่งลิงก์ให้เพื่อนได้เลย`);
    enterRoom(data.room.code);
  } catch (err) {
    showToast(err.message, 'error');
  }
});

els.joinRoomCodeForm.addEventListener('submit', (e) => {
  e.preventDefault();
  const code = els.roomCodeInput.value.trim().toUpperCase();
  if (code) enterRoom(code);
});

els.copyLinkBtn.addEventListener('click', async () => {
  const url = `${window.location.origin}/?room=${state.roomCode}`;
  try {
    await navigator.clipboard.writeText(url);
    showToast('คัดลอกลิงก์ชวนเพื่อนแล้ว!');
  } catch {
    prompt('คัดลอกลิงก์นี้ส่งให้เพื่อน:', url);
  }
});

els.refreshBtn.addEventListener('click', () => loadRoomData(false));

document.querySelectorAll('[data-auth-tab]').forEach((btn) => {
  btn.addEventListener('click', () => setAuthTab(btn.dataset.authTab));
});

els.playerAuthForm.addEventListener('submit', async (e) => {
  e.preventDefault();
  const endpoint = state.authTab === 'join' ? 'join' : 'login';
  try {
    const data = await apiFetch(`/api/rooms/${state.roomCode}/${endpoint}`, {
      method: 'POST',
      body: JSON.stringify({
        name: els.playerNameInput.value,
        pin: els.playerPinInput.value
      })
    });
    state.playerToken = data.playerToken;
    state.me = data.me;
    state.room = data.room;
    localStorage.setItem(storageKey(state.roomCode, 'player'), data.playerToken);
    els.playerNameInput.value = '';
    els.playerPinInput.value = '';
    showToast(`ยินดีต้อนรับ ${data.me.name}!`);
    renderRoom(true);
  } catch (err) {
    showToast(err.message, 'error');
  }
});

els.logoutPlayerBtn.addEventListener('click', () => {
  localStorage.removeItem(storageKey(state.roomCode, 'player'));
  state.playerToken = null;
  state.me = null;
  state.peeking = false;
  renderRoom(false);
});

els.missionForm.addEventListener('submit', async (e) => {
  e.preventDefault();
  try {
    const data = await apiFetch(`/api/rooms/${state.roomCode}/mission`, {
      method: 'POST',
      body: JSON.stringify({
        action1: els.action1Input.value,
        action2: els.action2Input.value,
        condition: els.conditionInput.value
      })
    });
    state.me = data.me;
    state.room = data.room;
    showToast('บันทึกภารกิจลับของคุณเรียบร้อยแล้ว!');
    renderRoom(true);
  } catch (err) {
    showToast(err.message, 'error');
  }
});

els.togglePeekBtn.addEventListener('click', () => {
  state.peeking = true;
  renderRoom(false);
});

els.hidePeekBtn.addEventListener('click', () => {
  state.peeking = false;
  renderRoom(false);
});

els.toggleCompleteBtn.addEventListener('click', async () => {
  if (!state.me) return;
  try {
    const nextCompleted = !state.me.completed;
    const data = await apiFetch(`/api/rooms/${state.roomCode}/complete`, {
      method: 'POST',
      body: JSON.stringify({ completed: nextCompleted })
    });
    state.me = data.me;
    state.room = data.room;
    showToast(
      data.me.completed ? 'เย้! บันทึกว่าทำภารกิจสำเร็จแล้ว' : 'อัปเดตสถานะแล้ว'
    );
    renderRoom(false);
  } catch (err) {
    showToast(err.message, 'error');
  }
});

els.hostLoginForm.addEventListener('submit', async (e) => {
  e.preventDefault();
  try {
    const data = await apiFetch(`/api/rooms/${state.roomCode}/host-login`, {
      method: 'POST',
      body: JSON.stringify({ pin: els.hostUnlockPinInput.value })
    });
    state.hostToken = data.hostToken;
    localStorage.setItem(storageKey(state.roomCode, 'host'), data.hostToken);
    els.hostUnlockPinInput.value = '';
    showToast('ปลดล็อกสิทธิ์หัวหน้าห้องแล้ว');
    renderRoom(false);
  } catch (err) {
    showToast(err.message, 'error');
  }
});

els.distributeBtn.addEventListener('click', async () => {
  if (!confirm('ยืนยันสุ่มแจกภารกิจให้ทุกคนตอนนี้เลยไหม? (หลังจากนี้จะแก้ไขภารกิจไม่ได้)')) {
    return;
  }
  try {
    await apiFetch(`/api/rooms/${state.roomCode}/distribute`, {
      method: 'POST'
    });
    showToast('สุ่มแจกภารกิจให้ทุกคนเรียบร้อยแล้ว!');
    await loadRoomData(false);
  } catch (err) {
    showToast(err.message, 'error');
  }
});

els.endRevealBtn.addEventListener('click', async () => {
  if (!confirm('ยืนยันเปิดเฉลยภารกิจทั้งหมดให้ทุกคนในห้องเห็นใช่ไหม?')) {
    return;
  }
  try {
    await apiFetch(`/api/rooms/${state.roomCode}/end-reveal`, {
      method: 'POST'
    });
    showToast('เปิดเฉลยภารกิจทั้งหมดแล้ว!');
    await loadRoomData(false);
  } catch (err) {
    showToast(err.message, 'error');
  }
});

els.newRoundBtn.addEventListener('click', async () => {
  if (!confirm('เริ่มรอบใหม่และล้างภารกิจเดิมทั้งหมดใช่ไหม?')) {
    return;
  }
  try {
    await apiFetch(`/api/rooms/${state.roomCode}/new-round`, {
      method: 'POST'
    });
    state.peeking = false;
    showToast('เริ่มรอบใหม่แล้ว! ทุกคนส่งภารกิจใหม่ได้เลย');
    await loadRoomData(true);
  } catch (err) {
    showToast(err.message, 'error');
  }
});

// Boot
renderSuggestionChips();
const params = new URLSearchParams(window.location.search);
const initialRoom = params.get('room');
if (initialRoom) {
  enterRoom(initialRoom);
} else {
  els.landingView.classList.remove('hidden');
}

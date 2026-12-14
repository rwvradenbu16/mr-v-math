import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  onSnapshot,
  query,
  runTransaction,
  serverTimestamp,
  setDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import { db } from '../../firebase/firebaseConfig.js';
import { CARDS_BY_ID } from './cardBank.js';
import {
  applyAdvancePhase,
  applyHideAnswer,
  applyNewGame,
  applyRemovePlayer,
  applyStartRound,
  clampInt,
  cleanText,
  createInitialRoomState,
  DEFAULT_SETTINGS,
  drawCards,
  generateRoomCode,
  GRACE_MS,
  isPhaseAllDone,
  normCode,
} from './gameEngine.js';

const COLL_META = 'wrMeta';
const COLL_SESSIONS = 'wrSessions';
const COLL_ROOMS = 'wrRooms';
const COLL_LOGS = 'wrRoomLogs';

let clockOffsetMs = 0;
let lastLocalWrite = { at: 0, key: '' };

function noteLocalWrite(actorKey) {
  lastLocalWrite = { at: Date.now(), key: String(actorKey || '') };
}

export function getServerNow() {
  return Date.now() + clockOffsetMs;
}

function makeSessionId(period) {
  const d = new Date();
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const dd = String(d.getDate()).padStart(2, '0');
  const hh = String(d.getHours()).padStart(2, '0');
  const mi = String(d.getMinutes()).padStart(2, '0');
  const tag =
    String(period || '')
      .replace(/[^A-Za-z0-9]/g, '')
      .slice(0, 6) || 'X';
  return `S${mm}${dd}-${hh}${mi}-${tag}`;
}

function logDocId(sessionId, code) {
  return `${sessionId}__${code}`;
}

async function writeRoomLog(room, { logRound = null, logScores = null } = {}) {
  if (!room?.code || !room?.sessionId || (!logRound && !logScores)) return;
  const ref = doc(db, COLL_LOGS, logDocId(room.sessionId, room.code));
  const payload = {
    sessionId: room.sessionId,
    period: room.period,
    code: room.code,
    updatedAt: serverTimestamp(),
  };
  if (logRound) {
    const key = `g${room.game}_r${room.round}`;
    payload.rounds = { [key]: logRound };
  }
  if (logScores) {
    const key = `g${room.game}`;
    payload.scores = { [key]: logScores };
  }
  await setDoc(ref, payload, { merge: true });
}

async function markLogAnswerHidden(sessionId, code, game, round, rid) {
  if (!sessionId || !code || !rid) return;
  const ref = doc(db, COLL_LOGS, logDocId(sessionId, code));
  const roundKey = `g${game}_r${round}`;
  await runTransaction(db, async (tx) => {
    const snap = await tx.get(ref);
    if (!snap.exists()) return;
    const data = snap.data();
    const rows = data.rounds?.[roundKey];
    if (!Array.isArray(rows)) return;
    const updated = rows.map((row) =>
      row.rid === rid ? { ...row, hidden: true } : row
    );
    tx.set(
      ref,
      {
        rounds: { [roundKey]: updated },
        updatedAt: serverTimestamp(),
      },
      { merge: true }
    );
  });
}

/* ---------------------------------------------------------- student/guest */

export function subscribeRoom(code, myKey, onData, onError) {
  const normalized = normCode(code);
  if (normalized.length !== 4) {
    onData(null);
    return () => {};
  }
  const ref = doc(db, COLL_ROOMS, normalized);
  return onSnapshot(
    ref,
    (snap) => {
      if (!snap.exists()) {
        onData(null);
        return;
      }
      const data = snap.data();
      if (
        !snap.metadata.hasPendingWrites &&
        data.updatedAt &&
        typeof data.updatedAt.toMillis === 'function' &&
        myKey &&
        data.updatedBy === myKey &&
        Date.now() - lastLocalWrite.at < 8000 &&
        lastLocalWrite.key === myKey
      ) {
        const mid = (lastLocalWrite.at + Date.now()) / 2;
        clockOffsetMs = data.updatedAt.toMillis() - mid;
      }
      onData({ ...data, code: snap.id });
    },
    (err) => {
      if (onError) onError(err);
    }
  );
}

export async function joinRoom({ code, playerKey, email, name }) {
  const normalized = normCode(code);
  if (normalized.length !== 4) {
    throw new Error('Room codes have 4 letters.');
  }
  const cleanName = cleanText(name, 40);
  if (!cleanName || cleanName.length < 2) {
    throw new Error('Enter your name (at least 2 characters) to join.');
  }
  const ref = doc(db, COLL_ROOMS, normalized);
  noteLocalWrite(playerKey);

  await runTransaction(db, async (tx) => {
    const snap = await tx.get(ref);
    if (!snap.exists()) {
      throw new Error('No open room has that code.');
    }
    const room = snap.data();
    if (room.status === 'closed') {
      throw new Error('That room is closed.');
    }
    const players = { ...(room.players || {}) };
    const playerOrder = Array.isArray(room.playerOrder)
      ? room.playerOrder.slice()
      : Object.keys(players);

    if (!players[playerKey]) {
      if (room.phase === 'PODIUM') {
        throw new Error('This room has already finished its game.');
      }
      if (playerOrder.length >= (room.maxPlayers || 8)) {
        throw new Error('This room is full.');
      }
      players[playerKey] = {
        k: playerKey,
        e: String(email || '').toLowerCase(),
        n: cleanName,
        s: 0,
        jr: (room.round || 0) + 1,
        away: false,
      };
      playerOrder.push(playerKey);
    } else {
      players[playerKey] = {
        ...players[playerKey],
        n: cleanName,
        away: false,
      };
    }

    tx.update(ref, {
      players,
      playerOrder,
      v: (room.v || 1) + 1,
      updatedAt: serverTimestamp(),
      updatedBy: playerKey,
    });
  });

  return normalized;
}

export async function leaveRoom({ code, playerKey }) {
  const normalized = normCode(code);
  if (normalized.length !== 4) return;
  const ref = doc(db, COLL_ROOMS, normalized);
  noteLocalWrite(playerKey);

  await runTransaction(db, async (tx) => {
    const snap = await tx.get(ref);
    if (!snap.exists()) return;
    const room = snap.data();
    if (room.status === 'closed') return;
    if (room.phase !== 'LOBBY' && room.phase !== 'PODIUM') {
      throw new Error('You can leave when the game ends.');
    }
    const players = { ...(room.players || {}) };
    if (!players[playerKey]) return;
    delete players[playerKey];
    const playerOrder = (room.playerOrder || []).filter(
      (k) => k !== playerKey
    );

    tx.update(ref, {
      players,
      playerOrder,
      v: (room.v || 1) + 1,
      updatedAt: serverTimestamp(),
      updatedBy: playerKey,
    });
  });
}

export async function submitResponse({
  code,
  playerKey,
  a,
  b,
  auto = false,
}) {
  const normalized = normCode(code);
  const ref = doc(db, COLL_ROOMS, normalized);
  const nowMs = getServerNow();
  noteLocalWrite(playerKey);

  let archive = null;
  await runTransaction(db, async (tx) => {
    const snap = await tx.get(ref);
    if (!snap.exists()) throw new Error('That room is no longer open.');
    const room = snap.data();
    if (room.status === 'closed') throw new Error('That room is closed.');
    const me = room.players?.[playerKey];
    if (!me) throw new Error('You are not in this room.');
    if (room.phase !== 'WRITE' || me.jr > room.round) {
      throw new Error('Answers are closed for this round.');
    }
    if (room.paused) throw new Error('The game is paused.');
    if (nowMs > room.deadline + GRACE_MS) throw new Error('Time is up.');
    if (room.subs?.[playerKey]) return;

    const maxChars = room.chars || 450;
    const activeCard = CARDS_BY_ID[String(room.cards?.[room.round - 1] || '')];
    const twoBoxes = activeCard?.parts === 2;
    const cleanA = cleanText(a, maxChars);
    const cleanB = twoBoxes ? cleanText(b, maxChars) : '';

    if (auto) {
      if (!cleanA && !cleanB) return;
    } else if (!cleanA || (twoBoxes && !cleanB)) {
      throw new Error(
        twoBoxes
          ? 'Fill in both boxes before you submit.'
          : 'Write an answer before you submit.'
      );
    }

    const updatedRoom = {
      ...room,
      players: {
        ...(room.players || {}),
        [playerKey]: { ...me, away: false },
      },
      subs: {
        ...(room.subs || {}),
        [playerKey]: { a: cleanA, b: cleanB, t: nowMs },
      },
    };

    let finalState = updatedRoom;
    if (isPhaseAllDone(updatedRoom)) {
      const res = applyAdvancePhase(updatedRoom, nowMs);
      finalState = res.room;
      archive = { room: finalState, logRound: res.logRound || null };
    }

    tx.set(ref, {
      ...finalState,
      v: (room.v || 1) + 1,
      updatedAt: serverTimestamp(),
      updatedBy: playerKey,
    });
  });

  if (archive?.logRound) {
    try {
      await writeRoomLog(archive.room, { logRound: archive.logRound });
    } catch (err) {
      console.error('Could not write round log:', err);
    }
  }
}

export async function castVote({ code, playerKey, ballotIndex }) {
  const normalized = normCode(code);
  const ref = doc(db, COLL_ROOMS, normalized);
  const nowMs = getServerNow();
  const idx = Number(ballotIndex);
  noteLocalWrite(playerKey);

  let archive = null;
  await runTransaction(db, async (tx) => {
    const snap = await tx.get(ref);
    if (!snap.exists()) throw new Error('That room is no longer open.');
    const room = snap.data();
    if (room.status === 'closed') throw new Error('That room is closed.');
    const me = room.players?.[playerKey];
    if (!me) throw new Error('You are not in this room.');
    if (room.phase !== 'VOTE' || me.jr > room.round) {
      throw new Error('Voting is closed.');
    }
    if (room.paused) throw new Error('The game is paused.');
    if (nowMs > room.deadline + GRACE_MS) throw new Error('Time is up.');
    if (room.votes?.[playerKey] !== undefined) return;

    const item = room.ballot?.[idx];
    if (!item || item.k === playerKey || item.h) {
      throw new Error('Choose one of the other answers.');
    }

    const updatedRoom = {
      ...room,
      players: {
        ...(room.players || {}),
        [playerKey]: { ...me, away: false },
      },
      votes: {
        ...(room.votes || {}),
        [playerKey]: idx,
      },
    };

    let finalState = updatedRoom;
    if (isPhaseAllDone(updatedRoom)) {
      const res = applyAdvancePhase(updatedRoom, nowMs);
      finalState = res.room;
      archive = { room: finalState, logRound: res.logRound || null };
    }

    tx.set(ref, {
      ...finalState,
      v: (room.v || 1) + 1,
      updatedAt: serverTimestamp(),
      updatedBy: playerKey,
    });
  });

  if (archive?.logRound) {
    try {
      await writeRoomLog(archive.room, { logRound: archive.logRound });
    } catch (err) {
      console.error('Could not write round log:', err);
    }
  }
}

export async function markReady({ code, playerKey }) {
  const normalized = normCode(code);
  const ref = doc(db, COLL_ROOMS, normalized);
  const nowMs = getServerNow();
  noteLocalWrite(playerKey);

  let archive = null;
  await runTransaction(db, async (tx) => {
    const snap = await tx.get(ref);
    if (!snap.exists()) throw new Error('That room is no longer open.');
    const room = snap.data();
    if (room.status === 'closed') throw new Error('That room is closed.');
    const me = room.players?.[playerKey];
    if (!me) throw new Error('You are not in this room.');
    if (room.phase !== 'REVEAL' || me.jr > room.round) {
      throw new Error('Not ready time yet.');
    }
    if (room.ready?.[playerKey]) return;

    const updatedRoom = {
      ...room,
      players: {
        ...(room.players || {}),
        [playerKey]: { ...me, away: false },
      },
      ready: {
        ...(room.ready || {}),
        [playerKey]: true,
      },
    };

    let finalState = updatedRoom;
    if (isPhaseAllDone(updatedRoom)) {
      const res = applyAdvancePhase(updatedRoom, nowMs);
      finalState = res.room;
      archive = {
        room: finalState,
        logRound: res.logRound || null,
        logScores: res.logScores || null,
      };
    }

    tx.set(ref, {
      ...finalState,
      v: (room.v || 1) + 1,
      updatedAt: serverTimestamp(),
      updatedBy: playerKey,
    });
  });

  if (archive?.logScores || archive?.logRound) {
    try {
      await writeRoomLog(archive.room, {
        logRound: archive.logRound,
        logScores: archive.logScores,
      });
    } catch (err) {
      console.error('Could not write score log:', err);
    }
  }
}

export async function advanceIfExpired({
  code,
  expectedPhase,
  expectedGame,
  expectedRound,
  actorKey,
}) {
  const normalized = normCode(code);
  if (normalized.length !== 4) return;
  const ref = doc(db, COLL_ROOMS, normalized);
  const nowMs = getServerNow();
  noteLocalWrite(actorKey);

  let archive = null;
  await runTransaction(db, async (tx) => {
    const snap = await tx.get(ref);
    if (!snap.exists()) return;
    const room = snap.data();
    if (room.status === 'closed' || room.paused) return;
    if (
      room.phase !== expectedPhase ||
      room.game !== expectedGame ||
      room.round !== expectedRound
    ) {
      return;
    }
    if (
      room.phase !== 'WRITE' &&
      room.phase !== 'VOTE' &&
      room.phase !== 'REVEAL'
    ) {
      return;
    }
    if (!room.deadline || nowMs < room.deadline + GRACE_MS) return;

    const res = applyAdvancePhase(room, nowMs);
    archive = {
      room: res.room,
      logRound: res.logRound || null,
      logScores: res.logScores || null,
    };

    tx.set(ref, {
      ...res.room,
      v: (room.v || 1) + 1,
      updatedAt: serverTimestamp(),
      updatedBy: actorKey,
    });
  });

  if (archive?.logRound || archive?.logScores) {
    try {
      await writeRoomLog(archive.room, {
        logRound: archive.logRound,
        logScores: archive.logScores,
      });
    } catch (err) {
      console.error('Could not write round log on timer expiry:', err);
    }
  }
}

/* ---------------------------------------------------------------- teacher */

export async function loadActiveSession() {
  const snap = await getDoc(doc(db, COLL_META, 'active'));
  if (!snap.exists()) return null;
  return snap.data();
}

export function subscribeSessionRooms(sessionId, onRooms, onError) {
  if (!sessionId) {
    onRooms([]);
    return () => {};
  }
  const q = query(
    collection(db, COLL_ROOMS),
    where('sessionId', '==', sessionId)
  );
  return onSnapshot(
    q,
    (snap) => {
      const list = snap.docs.map((d) => ({ ...d.data(), code: d.id }));
      onRooms(list);
    },
    (err) => {
      if (onError) onError(err);
    }
  );
}

async function fetchPeriodHistory() {
  const snap = await getDoc(doc(db, COLL_META, 'periodHistory'));
  return snap.exists() ? snap.data().playsByPeriod || {} : {};
}

function recordDrawnPlays(playsByPeriod, period, drawnIds) {
  const pKey = String(period || 'X');
  const next = { ...playsByPeriod };
  const periodMap = { ...(next[pKey] || {}) };
  for (const id of drawnIds) {
    periodMap[id] = (Number(periodMap[id]) || 0) + 1;
  }
  next[pKey] = periodMap;
  return next;
}

export async function createSession({
  period,
  nRooms,
  rounds,
  w1,
  w2,
  vote,
  reveal,
  chars,
  minPlayers,
  maxPlayers,
  showKeyPoints,
  teacherEmail,
}) {
  const cleanPeriod = String(period || '').trim() || '1';
  const roomCount = clampInt(nRooms, 4, 1, 15);
  const roundCount = clampInt(rounds, DEFAULT_SETTINGS.rounds, 1, 30);
  const timings = {
    w1: clampInt(w1, DEFAULT_SETTINGS.w1, 20, 900),
    w2: clampInt(w2, DEFAULT_SETTINGS.w2, 20, 900),
    vote: clampInt(vote, DEFAULT_SETTINGS.vote, 10, 300),
    reveal: clampInt(reveal, DEFAULT_SETTINGS.reveal, 0, 300),
  };
  const charLimit = clampInt(chars, DEFAULT_SETTINGS.chars, 80, 1000);
  const minP = clampInt(minPlayers, DEFAULT_SETTINGS.minPlayers, 2, 8);
  const maxP = Math.max(
    minP,
    clampInt(maxPlayers, DEFAULT_SETTINGS.maxPlayers, 3, 12)
  );

  const [prevActive, playsByPeriod] = await Promise.all([
    loadActiveSession(),
    fetchPeriodHistory(),
  ]);

  const existingCodes = new Set(prevActive?.rooms || []);
  const order = drawCards(playsByPeriod[cleanPeriod] || {}, roundCount, []);
  const updatedHistory = recordDrawnPlays(playsByPeriod, cleanPeriod, order);

  const sessionId = makeSessionId(cleanPeriod);
  const rooms = [];
  for (let i = 0; i < roomCount; i++) {
    const code = generateRoomCode(existingCodes);
    existingCodes.add(code);
    rooms.push(code);
  }

  const sessionDoc = {
    id: sessionId,
    period: cleanPeriod,
    rounds: roundCount,
    timings,
    chars: charLimit,
    minPlayers: minP,
    maxPlayers: maxP,
    showKeyPoints: showKeyPoints !== false,
    order,
    rooms,
    status: 'Open',
    gamesStarted: 1,
    createdAtMs: Date.now(),
    createdBy: String(teacherEmail || '').toLowerCase(),
  };

  const batch = writeBatch(db);

  if (prevActive?.id) {
    batch.set(
      doc(db, COLL_SESSIONS, prevActive.id),
      { status: 'Closed', closedAt: serverTimestamp() },
      { merge: true }
    );
    (prevActive.rooms || []).forEach((oldCode) => {
      batch.set(
        doc(db, COLL_ROOMS, oldCode),
        { status: 'closed', updatedAt: serverTimestamp() },
        { merge: true }
      );
    });
  }

  batch.set(doc(db, COLL_META, 'active'), {
    ...sessionDoc,
    updatedAt: serverTimestamp(),
  });
  batch.set(doc(db, COLL_META, 'periodHistory'), {
    playsByPeriod: updatedHistory,
    updatedAt: serverTimestamp(),
  });
  batch.set(doc(db, COLL_SESSIONS, sessionId), {
    ...sessionDoc,
    createdAt: serverTimestamp(),
  });

  for (const code of rooms) {
    const roomState = createInitialRoomState({
      code,
      sessionId,
      period: cleanPeriod,
      rounds: roundCount,
      cards: order,
      timings,
      chars: charLimit,
      minPlayers: minP,
      maxPlayers: maxP,
      showKeyPoints: showKeyPoints !== false,
    });
    batch.set(doc(db, COLL_ROOMS, code), {
      ...roomState,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
      updatedBy: String(teacherEmail || '').toLowerCase(),
    });
    batch.set(doc(db, COLL_LOGS, logDocId(sessionId, code)), {
      sessionId,
      period: cleanPeriod,
      code,
      rounds: {},
      scores: {},
      updatedAt: serverTimestamp(),
    });
  }

  await batch.commit();
  return sessionDoc;
}

export async function addRoomsToSession(session, count, teacherEmail) {
  const n = clampInt(count, 1, 1, 10);
  const existingCodes = new Set(session.rooms || []);
  const added = [];
  for (let i = 0; i < n; i++) {
    const code = generateRoomCode(existingCodes);
    existingCodes.add(code);
    added.push(code);
  }
  const nextRooms = [...(session.rooms || []), ...added];
  const updatedSession = { ...session, rooms: nextRooms };
  const actor = String(teacherEmail || '').toLowerCase();

  const batch = writeBatch(db);
  for (const code of added) {
    const roomState = createInitialRoomState({
      code,
      sessionId: session.id,
      period: session.period,
      rounds: session.rounds,
      cards: session.order.slice(0, session.rounds),
      timings: session.timings,
      chars: session.chars,
      minPlayers: session.minPlayers,
      maxPlayers: session.maxPlayers,
      showKeyPoints: session.showKeyPoints !== false,
    });
    batch.set(doc(db, COLL_ROOMS, code), {
      ...roomState,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
      updatedBy: actor,
    });
    batch.set(doc(db, COLL_LOGS, logDocId(session.id, code)), {
      sessionId: session.id,
      period: session.period,
      code,
      rounds: {},
      scores: {},
      updatedAt: serverTimestamp(),
    });
  }
  batch.set(
    doc(db, COLL_META, 'active'),
    { rooms: nextRooms, updatedAt: serverTimestamp() },
    { merge: true }
  );
  batch.set(
    doc(db, COLL_SESSIONS, session.id),
    { rooms: nextRooms },
    { merge: true }
  );

  await batch.commit();
  return { session: updatedSession, added };
}

export async function ensureOrderForGame(session, targetGame) {
  const needLen = targetGame * session.rounds;
  if ((session.order || []).length >= needLen) {
    return session;
  }
  let playsByPeriod = await fetchPeriodHistory();
  let order = (session.order || []).slice();
  while (order.length < needLen) {
    const more = drawCards(
      playsByPeriod[session.period] || {},
      session.rounds,
      order
    );
    order = order.concat(more);
    playsByPeriod = recordDrawnPlays(playsByPeriod, session.period, more);
  }
  const gamesStarted = Math.max(session.gamesStarted || 1, targetGame);

  const batch = writeBatch(db);
  batch.set(doc(db, COLL_META, 'periodHistory'), {
    playsByPeriod,
    updatedAt: serverTimestamp(),
  });
  batch.set(
    doc(db, COLL_META, 'active'),
    { order, gamesStarted, updatedAt: serverTimestamp() },
    { merge: true }
  );
  batch.set(
    doc(db, COLL_SESSIONS, session.id),
    { order, gamesStarted },
    { merge: true }
  );
  await batch.commit();

  return { ...session, order, gamesStarted };
}

export async function teacherRoomAction({
  code,
  action,
  arg,
  session,
  teacherEmail,
}) {
  const normalized = normCode(code);
  const ref = doc(db, COLL_ROOMS, normalized);
  const nowMs = getServerNow();
  const actor = String(teacherEmail || '').toLowerCase();
  noteLocalWrite(actor);

  let workingSession = session;
  if (action === 'newgame') {
    const snap = await getDoc(ref);
    if (!snap.exists()) return { skip: 'room missing' };
    const current = snap.data();
    if (current.phase !== 'PODIUM') return { skip: 'not finished' };
    workingSession = await ensureOrderForGame(session, (current.game || 1) + 1);
  }

  let outcome = { ok: true };
  let archive = null;
  let hideLogInfo = null;

  await runTransaction(db, async (tx) => {
    const snap = await tx.get(ref);
    if (!snap.exists()) {
      outcome = { skip: 'missing' };
      return;
    }
    const room = snap.data();
    if (room.status === 'closed') {
      outcome = { skip: 'closed' };
      return;
    }

    let next = null;
    if (action === 'start') {
      if (room.phase !== 'LOBBY') {
        outcome = { skip: room.phase.toLowerCase() };
        return;
      }
      const pCount = Object.keys(room.players || {}).length;
      if (pCount < (room.minPlayers || 3)) {
        outcome = { skip: `${pCount} learner(s)` };
        return;
      }
      const res = applyStartRound(room, nowMs);
      next = res.room;
    } else if (action === 'next') {
      if (room.phase === 'LOBBY' || room.phase === 'PODIUM') {
        outcome = { skip: room.phase.toLowerCase() };
        return;
      }
      const res = applyAdvancePhase(room, nowMs);
      next = res.room;
      archive = {
        room: next,
        logRound: res.logRound || null,
        logScores: res.logScores || null,
      };
    } else if (action === 'pause') {
      const canPause =
        room.phase === 'WRITE' ||
        room.phase === 'VOTE' ||
        (room.phase === 'REVEAL' && room.deadline > 0);
      if (!canPause || room.paused) {
        outcome = {
          skip: room.paused ? 'already paused' : room.phase.toLowerCase(),
        };
        return;
      }
      next = {
        ...room,
        rem: Math.max(0, room.deadline - nowMs),
        paused: true,
        v: (room.v || 1) + 1,
      };
    } else if (action === 'resume') {
      if (!room.paused) {
        outcome = { skip: 'not paused' };
        return;
      }
      next = {
        ...room,
        deadline: nowMs + (room.rem || 0),
        paused: false,
        rem: 0,
        v: (room.v || 1) + 1,
      };
    } else if (action === 'hide') {
      const res = applyHideAnswer(room, String(arg || ''), nowMs);
      next = res.room;
      if (res.logRound) {
        archive = { room: next, logRound: res.logRound };
      }
      if (res.hiddenRid) {
        hideLogInfo = {
          sessionId: room.sessionId,
          code: normalized,
          game: room.game,
          round: room.round,
          rid: res.hiddenRid,
        };
      }
    } else if (action === 'kick') {
      if (
        room.phase !== 'LOBBY' &&
        room.phase !== 'WRITE' &&
        room.phase !== 'VOTE' &&
        room.phase !== 'REVEAL'
      ) {
        outcome = { skip: room.phase.toLowerCase() };
        return;
      }
      const targetKey = String(arg || '');
      const res = applyRemovePlayer(room, targetKey, nowMs);
      next = res.room;
      if (res.logRound || res.logScores) {
        archive = {
          room: next,
          logRound: res.logRound || null,
          logScores: res.logScores || null,
        };
      }
    } else if (action === 'newgame') {
      if (room.phase !== 'PODIUM') {
        outcome = { skip: 'the game is not finished' };
        return;
      }
      const nextGame = (room.game || 1) + 1;
      const startIdx = (nextGame - 1) * room.rounds;
      const nextCards = workingSession.order.slice(
        startIdx,
        startIdx + room.rounds
      );
      const res = applyNewGame(room, nextCards, nowMs);
      next = res.room;
    } else {
      throw new Error('Unknown action.');
    }

    tx.set(ref, {
      ...next,
      v: (room.v || 1) + 1,
      updatedAt: serverTimestamp(),
      updatedBy: actor,
    });
  });

  if (archive?.logRound || archive?.logScores) {
    try {
      await writeRoomLog(archive.room, {
        logRound: archive.logRound,
        logScores: archive.logScores,
      });
    } catch (err) {
      console.error('Could not write round/score log:', err);
    }
  }
  if (hideLogInfo) {
    try {
      await markLogAnswerHidden(
        hideLogInfo.sessionId,
        hideLogInfo.code,
        hideLogInfo.game,
        hideLogInfo.round,
        hideLogInfo.rid
      );
    } catch (err) {
      console.error('Could not update hidden flag in log:', err);
    }
  }

  return { ...outcome, session: workingSession };
}

export async function teacherAllRoomsAction({
  session,
  action,
  teacherEmail,
}) {
  const codes = session.rooms || [];
  const results = await Promise.allSettled(
    codes.map((code) =>
      teacherRoomAction({ code, action, session, teacherEmail })
    )
  );
  const done = [];
  const skipped = [];
  results.forEach((res, idx) => {
    const code = codes[idx];
    if (res.status === 'fulfilled' && res.value && !res.value.skip) {
      done.push(code);
    } else {
      const reason =
        res.status === 'fulfilled'
          ? res.value?.skip || 'skipped'
          : res.reason?.message || 'error';
      skipped.push(`${code} (${reason})`);
    }
  });
  return { done, skipped };
}

export async function endSession(session, teacherEmail) {
  if (!session?.id) return;
  const actor = String(teacherEmail || '').toLowerCase();
  const batch = writeBatch(db);
  (session.rooms || []).forEach((code) => {
    batch.set(
      doc(db, COLL_ROOMS, code),
      {
        status: 'closed',
        updatedAt: serverTimestamp(),
        updatedBy: actor,
      },
      { merge: true }
    );
  });
  batch.set(
    doc(db, COLL_SESSIONS, session.id),
    { status: 'Closed', closedAt: serverTimestamp() },
    { merge: true }
  );
  batch.delete(doc(db, COLL_META, 'active'));
  await batch.commit();
}

export async function fetchPastSessions() {
  const snap = await getDocs(collection(db, COLL_SESSIONS));
  const list = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
  return list.sort((a, b) => (b.createdAtMs || 0) - (a.createdAtMs || 0));
}

function csvCell(val) {
  const s = String(val === null || val === undefined ? '' : val);
  if (/[",\r\n]/.test(s)) {
    return `"${s.replace(/"/g, '""')}"`;
  }
  return s;
}

function buildCsv(headers, rows) {
  const lines = [headers.map(csvCell).join(',')];
  for (const row of rows) {
    lines.push(row.map(csvCell).join(','));
  }
  return lines.join('\r\n');
}

function triggerDownload(filename, text) {
  const blob = new Blob([text], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

export async function fetchSessionLogs(session) {
  const codes = session?.rooms || [];
  const logSnaps = await Promise.all(
    codes.map((code) => getDoc(doc(db, COLL_LOGS, logDocId(session.id, code))))
  );

  const byRoom = {};
  const responses = [];
  const scores = [];

  logSnaps.forEach((snap, idx) => {
    const code = codes[idx];
    if (!snap.exists()) {
      byRoom[code] = { rounds: {}, scores: {} };
      return;
    }
    const data = snap.data();
    const roundsObj = data.rounds || {};
    const scoresObj = data.scores || {};
    byRoom[code] = { rounds: roundsObj, scores: scoresObj };

    Object.values(roundsObj).forEach((list) => {
      (list || []).forEach((r) => {
        responses.push({ ...r, code });
      });
    });

    Object.values(scoresObj).forEach((list) => {
      (list || []).forEach((s) => {
        scores.push({ ...s, code });
      });
    });
  });

  responses.sort(
    (a, b) =>
      (a.game - b.game) ||
      (a.round - b.round) ||
      a.code.localeCompare(b.code) ||
      (b.votes - a.votes)
  );
  scores.sort(
    (a, b) =>
      (a.game - b.game) ||
      a.code.localeCompare(b.code) ||
      (a.rank - b.rank)
  );

  return { byRoom, responses, scores };
}

export async function exportSessionCsvs(session, which = 'both') {
  const { responses, scores } = await fetchSessionLogs(session);

  const respRows = responses.map((r) => [
    r.rid || '',
    session.id,
    session.period,
    r.game,
    r.code,
    r.round,
    r.cardId,
    r.area,
    r.task,
    r.email,
    r.name,
    r.a,
    r.b || '',
    r.votes,
    r.hidden ? 'Y' : '',
    r.submittedAt || '',
  ]);

  const scoreRows = scores.map((s) => [
    session.id,
    session.period,
    s.game,
    s.code,
    s.rank,
    s.email,
    s.name,
    s.score,
  ]);

  if (which === 'responses' || which === 'both') {
    const csv = buildCsv(
      [
        'ResponseID',
        'SessionID',
        'Period',
        'Game',
        'RoomCode',
        'RoundInGame',
        'CardID',
        'Area',
        'Task',
        'Email',
        'Name',
        'ResponseA',
        'ResponseB',
        'Votes',
        'Hidden',
        'SubmittedAt',
      ],
      respRows
    );
    triggerDownload(`${session.id}-responses.csv`, csv);
  }

  if (which === 'scores' || which === 'both') {
    const csv = buildCsv(
      [
        'SessionID',
        'Period',
        'Game',
        'RoomCode',
        'Rank',
        'Email',
        'Name',
        'Score',
      ],
      scoreRows
    );
    triggerDownload(`${session.id}-scores.csv`, csv);
  }

  return {
    responseCount: respRows.length,
    scoreCount: scoreRows.length,
  };
}

export async function importPastSessionsData(
  { sessions = [], roomLogs = [] },
  teacherEmail
) {
  const histRef = doc(db, COLL_META, 'periodHistory');
  const histSnap = await getDoc(histRef);
  const histData = histSnap.exists() ? histSnap.data() : {};

  let playsByPeriod = { ...(histData.playsByPeriod || {}) };
  const importedSet = new Set(histData.importedSessionIds || []);
  const actor = String(teacherEmail || '').toLowerCase();

  const ops = [];
  for (const sess of sessions) {
    if (!importedSet.has(sess.id)) {
      playsByPeriod = recordDrawnPlays(
        playsByPeriod,
        sess.period,
        sess.order || []
      );
      importedSet.add(sess.id);
    }
    ops.push({
      ref: doc(db, COLL_SESSIONS, sess.id),
      data: {
        ...sess,
        importedAt: serverTimestamp(),
        importedBy: actor,
      },
    });
  }

  let responseCount = 0;
  let scoreCount = 0;
  for (const log of roomLogs) {
    Object.values(log.rounds || {}).forEach((list) => {
      responseCount += (list || []).length;
    });
    Object.values(log.scores || {}).forEach((list) => {
      scoreCount += (list || []).length;
    });
    ops.push({
      ref: doc(db, COLL_LOGS, log.docId),
      data: {
        sessionId: log.sessionId,
        period: log.period,
        code: log.code,
        rounds: log.rounds || {},
        scores: log.scores || {},
        updatedAt: serverTimestamp(),
      },
    });
  }

  ops.push({
    ref: histRef,
    data: {
      playsByPeriod,
      importedSessionIds: Array.from(importedSet),
      updatedAt: serverTimestamp(),
    },
  });

  const CHUNK = 400;
  for (let i = 0; i < ops.length; i += CHUNK) {
    const batch = writeBatch(db);
    ops.slice(i, i + CHUNK).forEach((op) => {
      batch.set(op.ref, op.data, { merge: true });
    });
    await batch.commit();
  }

  return {
    sessionCount: sessions.length,
    roomLogCount: roomLogs.length,
    responseCount,
    scoreCount,
  };
}

export async function clearAllPeriodHistory() {
  await deleteDoc(doc(db, COLL_META, 'periodHistory'));
}

import { CARD_BANK, CARDS_BY_ID } from './cardBank.js';

export const CODE_LETTERS = 'BCDFGHJKLMNPQRSTVWXZ';
export const GRACE_MS = 3000;

export const DEFAULT_SETTINGS = {
  rounds: 8,
  w1: 120,
  w2: 180,
  vote: 45,
  reveal: 45,
  minPlayers: 3,
  maxPlayers: 8,
  chars: 450,
  showKeyPoints: true,
};

export function normCode(c) {
  return String(c || '')
    .toUpperCase()
    .replace(/[^A-Z]/g, '')
    .slice(0, 4);
}

export function cleanText(s, max) {
  return String(s === null || s === undefined ? '' : s)
    .replace(/\r\n?/g, '\n')
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '')
    .replace(/\n{3,}/g, '\n\n')
    .trim()
    .slice(0, max);
}

export function shuffle(arr) {
  const a = arr.slice();
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    const t = a[i];
    a[i] = a[j];
    a[j] = t;
  }
  return a;
}

export function generateRoomCode(existingSet = new Set()) {
  for (let tries = 0; tries < 250; tries++) {
    let code = '';
    for (let i = 0; i < 4; i++) {
      code += CODE_LETTERS.charAt(
        Math.floor(Math.random() * CODE_LETTERS.length)
      );
    }
    if (!existingSet.has(code)) return code;
  }
  throw new Error('Could not generate a unique room code.');
}

export function formatClock(ms) {
  const t = Math.max(0, Math.ceil(ms / 1000));
  return `${Math.floor(t / 60)}:${String(t % 60).padStart(2, '0')}`;
}

export function clampInt(v, def, lo, hi) {
  if (v === '' || v === null || v === undefined) return def;
  const n = Number(v);
  if (!Number.isFinite(n)) return def;
  return Math.max(lo, Math.min(hi, Math.round(n)));
}

/** Arranges cards so adjacent rounds avoid sharing a theme or task when possible. */
export function arrangeCards(cards) {
  const rest = cards.slice();
  const out = [];
  let prev = null;
  while (rest.length) {
    let cand = rest.filter(
      (c) => !prev || (c.theme !== prev.theme && c.task !== prev.task)
    );
    if (!cand.length) {
      cand = rest.filter(
        (c) => !prev || c.theme !== prev.theme || c.task !== prev.task
      );
    }
    if (!cand.length) cand = rest;
    const pick = cand[Math.floor(Math.random() * cand.length)];
    out.push(pick);
    rest.splice(rest.indexOf(pick), 1);
    prev = pick;
  }
  return out;
}

/**
 * Draws `count` card IDs balanced across themes and Create/Analyse,
 * prioritizing cards least played in this period and avoiding `excludeIds`.
 */
export function drawCards(periodPlays = {}, count = 8, excludeIds = []) {
  const ex = new Set(excludeIds.map((id) => String(id)));
  let pool = CARD_BANK.filter((cd) => !ex.has(cd.id));
  if (pool.length < count) pool = CARD_BANK.slice();

  const buckets = {};
  const areaSet = new Set();
  for (const cd of pool) {
    areaSet.add(cd.theme);
    const k = `${cd.theme}|${cd.task}`;
    if (!buckets[k]) buckets[k] = [];
    buckets[k].push({
      cd,
      w: (Number(periodPlays[cd.id]) || 0) + Math.random() * 0.5,
    });
  }

  const areas = shuffle(Array.from(areaSet));
  const first = Math.random() < 0.5 ? 'Create' : 'Analyse';
  const second = first === 'Create' ? 'Analyse' : 'Create';
  let keys = [];
  areas.forEach((a, i) => keys.push(`${a}|${i % 2 === 0 ? first : second}`));
  areas.forEach((a, i) => keys.push(`${a}|${i % 2 === 0 ? second : first}`));
  keys = keys.filter((k) => buckets[k]);
  Object.keys(buckets).forEach((k) => {
    if (!keys.includes(k)) keys.push(k);
  });
  keys.forEach((k) => buckets[k].sort((a, b) => a.w - b.w));

  const picked = [];
  let i = 0;
  let guard = 0;
  while (picked.length < count && guard < 10000) {
    const k = keys[i % keys.length];
    if (buckets[k].length) picked.push(buckets[k].shift().cd);
    i++;
    guard++;
  }
  return arrangeCards(picked).map((cd) => cd.id);
}

export function createInitialRoomState({
  code,
  sessionId,
  period,
  rounds,
  cards,
  timings,
  chars,
  minPlayers,
  maxPlayers,
  showKeyPoints = true,
}) {
  return {
    code,
    sessionId,
    period: String(period || ''),
    status: 'lobby',
    phase: 'LOBBY',
    paused: false,
    game: 1,
    rounds,
    round: 0,
    cards: cards.slice(0, rounds),
    timings: {
      w1: timings.w1,
      w2: timings.w2,
      vote: timings.vote,
      reveal:
        timings.reveal === undefined
          ? DEFAULT_SETTINGS.reveal
          : timings.reveal,
    },
    chars,
    minPlayers,
    maxPlayers,
    showKeyPoints: showKeyPoints !== false,
    deadline: 0,
    rem: 0,
    tot: 0,
    players: {},
    playerOrder: [],
    subs: {},
    votes: {},
    ready: {},
    ballot: [],
    bid: '',
    results: [],
    hc: 0,
    v: 1,
  };
}

function cloneRoom(room) {
  const players = {};
  for (const [k, p] of Object.entries(room.players || {})) {
    players[k] = { ...p };
  }
  const subs = {};
  for (const [k, s] of Object.entries(room.subs || {})) {
    subs[k] = { ...s };
  }
  return {
    ...room,
    timings: { ...(room.timings || {}) },
    cards: (room.cards || []).slice(),
    players,
    playerOrder: (room.playerOrder || []).slice(),
    subs,
    votes: { ...(room.votes || {}) },
    ready: { ...(room.ready || {}) },
    ballot: (room.ballot || []).map((b) => ({ ...b })),
    results: (room.results || []).map((r) => ({ ...r })),
  };
}

export function getPlayersList(room) {
  const players = room?.players || {};
  const order = Array.isArray(room?.playerOrder) ? room.playerOrder : [];
  const seen = new Set();
  const list = [];
  for (const k of order) {
    if (players[k] && !seen.has(k)) {
      seen.add(k);
      list.push(players[k]);
    }
  }
  for (const [k, p] of Object.entries(players)) {
    if (!seen.has(k)) {
      seen.add(k);
      list.push(p);
    }
  }
  return list;
}

export function getParticipants(room) {
  const round = room?.round || 0;
  return getPlayersList(room).filter((p) => p.jr <= round);
}

export function getActiveParticipants(room) {
  const parts = getParticipants(room);
  const active = parts.filter((p) => !p.away);
  return active.length > 0 ? active : parts;
}

export function getRevealParticipants(room) {
  const parts = getParticipants(room);
  const acted = parts.filter(
    (p) =>
      Boolean(room?.subs?.[p.k]) ||
      room?.votes?.[p.k] !== undefined ||
      Boolean(room?.ready?.[p.k])
  );
  return acted.length > 0 ? acted : getActiveParticipants(room);
}

export function getRankedPlayers(room) {
  const list = getPlayersList(room);
  return list
    .map((p, idx) => ({ p, idx }))
    .sort((a, b) => b.p.s - a.p.s || a.idx - b.idx)
    .map((item) => item.p);
}

export function choicesFor(room, playerKey) {
  let n = 0;
  for (const b of room?.ballot || []) {
    if (!b.h && b.k !== playerKey) n++;
  }
  return n;
}

export function isPhaseAllDone(room) {
  if (room.phase === 'WRITE') {
    const active = getActiveParticipants(room);
    if (!active.length) return false;
    return active.every((p) => Boolean(room.subs?.[p.k]));
  }
  if (room.phase === 'VOTE') {
    const voters = getActiveParticipants(room).filter(
      (p) => choicesFor(room, p.k) > 0
    );
    if (!voters.length) return false;
    return voters.every((p) => room.votes?.[p.k] !== undefined);
  }
  if (room.phase === 'REVEAL') {
    const revParts = getRevealParticipants(room);
    if (!revParts.length) return false;
    return revParts.every((p) => Boolean(room.ready?.[p.k]));
  }
  return false;
}

export function buildResponseId(room, indexOneBased) {
  return `${room.sessionId}-${room.code}-g${room.game}-r${room.round}-${indexOneBased}`;
}

export function applyStartRound(room, nowMs) {
  const next = cloneRoom(room);
  if (next.round > 0) {
    Object.values(next.players).forEach((p) => {
      if (p.jr <= next.round) {
        const acted = Boolean(
          next.subs?.[p.k] ||
            next.votes?.[p.k] !== undefined ||
            next.ready?.[p.k]
        );
        p.away = !acted;
      }
    });
  }
  const nextRound = next.round + 1;
  const cardId = next.cards[nextRound - 1];
  const card = CARDS_BY_ID[String(cardId)];
  if (!card) {
    throw new Error(`Card ${cardId} is not in the bank.`);
  }
  next.round = nextRound;
  next.status = 'running';
  next.phase = 'WRITE';
  next.paused = false;
  next.rem = 0;
  const secs = card.parts === 2 ? next.timings.w2 : next.timings.w1;
  next.tot = secs * 1000;
  next.deadline = nowMs + next.tot;
  next.subs = {};
  next.votes = {};
  next.ready = {};
  next.ballot = [];
  next.bid = '';
  next.results = [];
  next.hc = 0;
  next.v += 1;
  return { room: next };
}

export function applyToReveal(room, nowMs) {
  const next = cloneRoom(room);
  const tally = next.ballot.map(() => 0);
  Object.values(next.votes).forEach((idx) => {
    if (tally[idx] !== undefined) tally[idx] += 1;
  });

  const cardId = next.cards[next.round - 1];
  const card = CARDS_BY_ID[String(cardId)] || {
    id: String(cardId || ''),
    theme: '',
    task: '',
  };

  const logRound = [];
  const results = [];
  const inBallot = new Set();

  function makeLogRow(n, playerKey, player, sub, votes, hidden) {
    return {
      rid: buildResponseId(next, n),
      game: next.game,
      round: next.round,
      cardId: card.id,
      area: card.theme,
      task: card.task,
      email: player ? player.e : '',
      name: player ? player.n : '',
      a: sub.a,
      b: sub.b || '',
      votes,
      hidden: Boolean(hidden),
      submittedAt: new Date(sub.t || nowMs).toISOString(),
    };
  }

  next.ballot.forEach((b, i) => {
    const p = next.players[b.k];
    const s = next.subs[b.k];
    if (!s) return;
    const hidden = Boolean(b.h || s.h);
    inBallot.add(b.k);
    const rid = buildResponseId(next, i + 1);
    logRound.push(makeLogRow(i + 1, b.k, p, s, tally[i], hidden));
    if (hidden) return;
    if (p) p.s += tally[i];
    results.push({
      k: b.k,
      n: p ? p.n : '',
      a: s.a,
      b: s.b || '',
      v: tally[i],
      rid,
    });
  });

  let extra = next.ballot.length;
  Object.keys(next.subs).forEach((k) => {
    if (inBallot.has(k) || !next.subs[k]?.h) return;
    extra += 1;
    logRound.push(
      makeLogRow(extra, k, next.players[k], next.subs[k], 0, true)
    );
  });

  // Sort descending by votes while preserving ballot order on ties
  next.results = results
    .map((r, idx) => ({ r, idx }))
    .sort((x, y) => y.r.v - x.r.v || x.idx - y.idx)
    .map((item) => item.r);
  next.phase = 'REVEAL';
  next.paused = false;
  next.rem = 0;
  next.ready = {};
  const revSecs =
    next.timings?.reveal === undefined
      ? DEFAULT_SETTINGS.reveal
      : Number(next.timings.reveal);
  if (revSecs > 0) {
    next.tot = revSecs * 1000;
    next.deadline = nowMs + next.tot;
  } else {
    next.deadline = 0;
    next.tot = 0;
  }
  next.v += 1;

  return { room: next, logRound };
}

export function applyToVote(room, nowMs) {
  const next = cloneRoom(room);
  const eligibleKeys = Object.keys(next.subs).filter((k) => !next.subs[k]?.h);
  next.ballot = shuffle(eligibleKeys).map((k) => ({ k }));
  next.bid = nowMs.toString(36);

  if (next.ballot.length < 2) {
    return applyToReveal(next, nowMs);
  }

  next.phase = 'VOTE';
  next.paused = false;
  next.rem = 0;
  next.tot = next.timings.vote * 1000;
  next.deadline = nowMs + next.tot;
  next.votes = {};
  next.v += 1;
  return { room: next };
}

export function applyFinishGame(room) {
  const next = cloneRoom(room);
  next.phase = 'PODIUM';
  next.status = 'finished';
  next.paused = false;
  next.rem = 0;
  next.deadline = 0;
  next.tot = 0;
  next.v += 1;

  const logScores = [];
  let rank = 0;
  let last = null;
  let shown = 0;
  getRankedPlayers(next).forEach((p) => {
    shown += 1;
    if (last === null || p.s !== last) {
      rank = shown;
      last = p.s;
    }
    logScores.push({
      game: next.game,
      rank,
      email: p.e,
      name: p.n,
      score: p.s,
    });
  });

  return { room: next, logScores };
}

export function applyAdvancePhase(room, nowMs) {
  if (room.phase === 'WRITE') return applyToVote(room, nowMs);
  if (room.phase === 'VOTE') return applyToReveal(room, nowMs);
  if (room.phase === 'REVEAL') {
    return room.round >= room.rounds
      ? applyFinishGame(room)
      : applyStartRound(room, nowMs);
  }
  const next = cloneRoom(room);
  next.paused = false;
  next.rem = 0;
  next.v += 1;
  return { room: next };
}

export function applyHideAnswer(room, targetKey, nowMs) {
  if (
    room.phase !== 'WRITE' &&
    room.phase !== 'VOTE' &&
    room.phase !== 'REVEAL'
  ) {
    throw new Error('There is no answer to hide right now.');
  }
  const sub = room.subs?.[targetKey];
  if (!sub) {
    throw new Error('That learner has no answer this round.');
  }
  if (sub.h) {
    throw new Error('That answer is already hidden.');
  }

  const next = cloneRoom(room);
  next.subs[targetKey].h = true;
  next.hc = (next.hc || 0) + 1;

  let hiddenRid = null;
  if (next.phase === 'VOTE') {
    let idx = -1;
    next.ballot.forEach((b, i) => {
      if (b.k === targetKey) {
        b.h = true;
        idx = i;
      }
    });
    Object.keys(next.votes).forEach((voterKey) => {
      if (next.votes[voterKey] === idx) {
        delete next.votes[voterKey];
      }
    });
    next.v += 1;
    if (isPhaseAllDone(next)) {
      return applyToReveal(next, nowMs);
    }
    return { room: next };
  }

  if (next.phase === 'REVEAL') {
    let gone = null;
    next.results = next.results.filter((r) => {
      if (r.k === targetKey) {
        gone = r;
        return false;
      }
      return true;
    });
    if (gone) {
      const p = next.players[targetKey];
      if (p) p.s = Math.max(0, p.s - gone.v);
      hiddenRid = gone.rid;
    }
  }

  next.v += 1;
  return { room: next, hiddenRid };
}

export function applyNewGame(room, nextCards, nowMs) {
  const next = cloneRoom(room);
  next.game += 1;
  next.cards = nextCards.slice(0, next.rounds);
  next.round = 0;
  Object.values(next.players).forEach((p) => {
    p.s = 0;
    p.jr = 1;
    p.away = false;
  });
  return applyStartRound(next, nowMs);
}

export function applyRemovePlayer(room, targetKey, nowMs) {
  if (!room.players?.[targetKey]) {
    throw new Error('Player not found.');
  }
  const next = cloneRoom(room);
  delete next.players[targetKey];
  next.playerOrder = next.playerOrder.filter((k) => k !== targetKey);
  if (next.ready) delete next.ready[targetKey];
  next.v += 1;

  if (
    (next.phase === 'WRITE' ||
      next.phase === 'VOTE' ||
      next.phase === 'REVEAL') &&
    isPhaseAllDone(next)
  ) {
    return applyAdvancePhase(next, nowMs);
  }
  return { room: next };
}

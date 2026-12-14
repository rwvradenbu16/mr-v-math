import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { CARDS_BY_ID } from './cardBank.js';
import {
  choicesFor,
  cleanText,
  formatClock,
  getActiveParticipants,
  getPlayersList,
  getRankedPlayers,
  getRevealParticipants,
  GRACE_MS,
  normCode,
} from './gameEngine.js';
import {
  advanceIfExpired,
  castVote,
  getServerNow,
  joinRoom,
  leaveRoom,
  markReady,
  subscribeRoom,
  submitResponse,
} from './winterService.js';

function requestAppFullscreen() {
  const el = document.documentElement;
  const fn =
    el.requestFullscreen ||
    el.webkitRequestFullscreen ||
    el.mozRequestFullScreen;
  if (fn) {
    try {
      const res = fn.call(el);
      if (res && typeof res.catch === 'function') {
        res.catch(() => {});
      }
    } catch {
      // Ignore fullscreen denial
    }
  }
}

function exitAppFullscreen() {
  if (!document.fullscreenElement && !document.webkitFullscreenElement) return;
  const fn = document.exitFullscreen || document.webkitExitFullscreen;
  if (fn) {
    try {
      const res = fn.call(document);
      if (res && typeof res.catch === 'function') {
        res.catch(() => {});
      }
    } catch {
      // Ignore fullscreen exit errors
    }
  }
}

function readDraft(key) {
  try {
    return window.localStorage.getItem(key) || '';
  } catch {
    return '';
  }
}

function writeDraft(key, val) {
  try {
    if (val === null) window.localStorage.removeItem(key);
    else window.localStorage.setItem(key, val);
  } catch {
    // Ignore storage errors
  }
}

function StationeryCard({ card, compact }) {
  if (!card) return null;
  return (
    <article className={`wr-stationery${compact ? ' compact' : ''}`}>
      <div className="wr-card-top">
        <p className="wr-label">{card.label}</p>
        <span className="wr-theme-tag">{card.theme}</span>
      </div>
      <p className="wr-text">{card.text}</p>
      <svg
        className="wr-orn"
        width="120"
        height="12"
        viewBox="0 0 120 12"
        aria-hidden="true"
      >
        <path d="M0 6H48M72 6H120" stroke="#c9a24b" strokeWidth="1" />
        <path d="M60 1l5 5-5 5-5-5z" fill="none" stroke="#c9a24b" />
        <circle cx="60" cy="6" r="1.6" fill="#9b2c3d" />
      </svg>
      <p className="wr-prompt">{card.prompt}</p>
    </article>
  );
}

function KeyPointsCard({ card }) {
  if (!card || !card.keyPoints) return null;
  return (
    <section className="wr-keypoints" aria-label="Key points">
      <div className="wr-kp-head">
        <span className="wr-kp-title">Key points to look for</span>
        {card.skill && <span className="wr-kp-skill">{card.skill}</span>}
      </div>
      <p className="wr-kp-body">{card.keyPoints}</p>
    </section>
  );
}

function AnswerBody({ a, b, twoParts }) {
  if (!twoParts) {
    return <p className="wr-t">{a}</p>;
  }
  return (
    <div>
      <div className="wr-p">Part 1</div>
      <p className="wr-t">{a}</p>
      <div className="wr-p">Part 2</div>
      <p className="wr-t">{b}</p>
    </div>
  );
}

function StandingsTable({ players, myKey, currentRound, podium }) {
  let rank = 0;
  let lastScore = null;
  return (
    <table className={`wr-rank${podium ? ' podium' : ''}`}>
      <tbody>
        {players.map((p, idx) => {
          if (lastScore === null || p.s !== lastScore) {
            rank = idx + 1;
            lastScore = p.s;
          }
          const waiting = currentRound > 0 && p.jr > currentRound;
          const cls = [
            p.k === myKey ? 'me' : '',
            waiting ? 'w' : '',
            podium && rank === 1 ? 'r1' : '',
          ]
            .filter(Boolean)
            .join(' ');
          return (
            <tr key={p.k} className={cls || undefined}>
              <td className="n">{rank}</td>
              <td>
                {p.n}
                {waiting ? ' (joins next round)' : ''}
              </td>
              <td className="s">
                {p.s} {p.s === 1 ? 'pt' : 'pts'}
              </td>
            </tr>
          );
        })}
      </tbody>
    </table>
  );
}

export default function StudentGameView({
  course,
  playerIdentity,
  isTeacher,
  onSwitchToTeacher,
  testAsLabel,
}) {
  const navigate = useNavigate();
  const roomStorageKey = `wr_active_room_${playerIdentity.key}`;
  const guestNameStorageKey = `wr_guest_name_${playerIdentity.key}`;

  const [activeCode, setActiveCode] = useState(() => {
    try {
      return normCode(window.sessionStorage.getItem(roomStorageKey) || '');
    } catch {
      return '';
    }
  });
  const [joinCodeInput, setJoinCodeInput] = useState('');
  const [guestNameInput, setGuestNameInput] = useState(() => {
    try {
      return window.sessionStorage.getItem(guestNameStorageKey) || '';
    } catch {
      return '';
    }
  });
  const [joinError, setJoinError] = useState('');
  const [joining, setJoining] = useState(false);

  const [room, setRoom] = useState(null);
  const [roomLoading, setRoomLoading] = useState(false);
  const [toastMsg, setToastMsg] = useState('');
  const [isFullscreen, setIsFullscreen] = useState(false);

  // Per-round form & voting UI state
  const [ansA, setAnsA] = useState('');
  const [ansB, setAnsB] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [selectedVote, setSelectedVote] = useState(-1);
  const [voting, setVoting] = useState(false);
  const [markingReady, setMarkingReady] = useState(false);

  // Clock tick state (ms remaining)
  const [nowMs, setNowMs] = useState(() => getServerNow());
  const autoMetaRef = useRef({
    key: '',
    submitDone: false,
    submitAt: -1,
    submitTries: 0,
    voteDone: false,
    voteAt: -1,
    voteTries: 0,
    expireDone: false,
    expireAt: -1,
  });
  const toastTimerRef = useRef(0);
  const ansARef = useRef(null);
  const ansBRef = useRef(null);
  const draftTimerRef = useRef(0);

  const showToast = useCallback((msg) => {
    setToastMsg(msg);
    clearTimeout(toastTimerRef.current);
    toastTimerRef.current = setTimeout(() => setToastMsg(''), 3200);
  }, []);

  useEffect(() => {
    const syncFs = () => {
      setIsFullscreen(
        Boolean(document.fullscreenElement || document.webkitFullscreenElement)
      );
    };
    syncFs();
    document.addEventListener('fullscreenchange', syncFs);
    document.addEventListener('webkitfullscreenchange', syncFs);
    return () => {
      document.removeEventListener('fullscreenchange', syncFs);
      document.removeEventListener('webkitfullscreenchange', syncFs);
      clearTimeout(toastTimerRef.current);
      clearTimeout(draftTimerRef.current);
    };
  }, []);

  // Enter fullscreen automatically when student joins or plays
  const allowAutoFs = !isTeacher || Boolean(testAsLabel);
  useEffect(() => {
    if (allowAutoFs && activeCode) {
      requestAppFullscreen();
    }
  }, [allowAutoFs, activeCode]);

  const handleRootClick = (e) => {
    if (!allowAutoFs) return;
    if (document.fullscreenElement || document.webkitFullscreenElement) return;
    if (e.target.closest('[data-no-auto-fs="true"]')) return;
    requestAppFullscreen();
  };

  const handleExitApp = () => {
    exitAppFullscreen();
    navigate(`/course/${course?.id || 'aice-ts'}`);
  };

  const toggleFullscreen = () => {
    if (isFullscreen) exitAppFullscreen();
    else requestAppFullscreen();
  };

  const clearSavedRoom = useCallback(() => {
    setActiveCode('');
    setRoom(null);
    try {
      window.sessionStorage.removeItem(roomStorageKey);
    } catch {
      // Ignore
    }
  }, [roomStorageKey]);

  // Subscribe to active room document
  useEffect(() => {
    if (!activeCode) {
      setRoom(null);
      setRoomLoading(false);
      return undefined;
    }
    setRoomLoading(true);
    const unsubscribe = subscribeRoom(
      activeCode,
      playerIdentity.key,
      (data) => {
        setRoomLoading(false);
        if (!data) {
          clearSavedRoom();
          setJoinError('No open room has that code.');
          return;
        }
        if (data.status === 'closed') {
          clearSavedRoom();
          setJoinError('That room is closed. Enter a new code.');
          return;
        }
        if (!data.players?.[playerIdentity.key]) {
          clearSavedRoom();
          setJoinError('You are not in that room. Enter the code again.');
          return;
        }
        setRoom(data);
      },
      () => {
        setRoomLoading(false);
        showToast('Connection problem. Retrying...');
      }
    );
    return () => unsubscribe();
  }, [activeCode, playerIdentity.key, clearSavedRoom, showToast]);

  const roundKey = room ? `${room.game}.${room.round}` : '';
  const currentCard = useMemo(() => {
    if (!room || !room.round || !room.cards?.length) return null;
    const id = room.cards[room.round - 1];
    return CARDS_BY_ID[String(id)] || null;
  }, [room]);

  // Load saved drafts & reset per-round UI when round or phase changes
  useEffect(() => {
    if (!room) return;
    const phaseKey = `${room.phase}|${room.game}.${room.round}`;
    if (autoMetaRef.current.key !== phaseKey) {
      autoMetaRef.current = {
        key: phaseKey,
        submitDone: false,
        submitAt: -1,
        submitTries: 0,
        voteDone: false,
        voteAt: -1,
        voteTries: 0,
        expireDone: false,
        expireAt: -1,
      };
      setSelectedVote(-1);
      setSubmitting(false);
      setVoting(false);
      setMarkingReady(false);
    }

    if (room.phase === 'WRITE' && !room.subs?.[playerIdentity.key]) {
      const kA = `wr:${room.code}:${roundKey}:ansA`;
      const kB = `wr:${room.code}:${roundKey}:ansB`;
      setAnsA(readDraft(kA));
      setAnsB(readDraft(kB));
    }
  }, [room?.code, room?.phase, room?.game, room?.round, roundKey, playerIdentity.key]);

  // Deselect vote if facilitator hid that choice
  useEffect(() => {
    if (!room || room.phase !== 'VOTE' || selectedVote < 0) return;
    const item = room.ballot?.[selectedVote];
    if (!item || item.h || item.k === playerIdentity.key) {
      setSelectedVote(-1);
    }
  }, [room, selectedVote, playerIdentity.key]);

  // 250ms UI clock & staggered deadline actions
  useEffect(() => {
    if (
      !room ||
      (room.phase !== 'WRITE' &&
        room.phase !== 'VOTE' &&
        room.phase !== 'REVEAL')
    ) {
      return undefined;
    }
    const id = setInterval(() => {
      const now = getServerNow();
      setNowMs(now);

      if (room.paused || !room.deadline) return;
      const me = room.players?.[playerIdentity.key];
      if (!me || me.jr > room.round) return;

      const late = now - room.deadline;
      if (late < 0) return;

      const meta = autoMetaRef.current;

      // 1. Staggered auto-submit / auto-vote inside the 3s grace period
      if (
        room.phase === 'WRITE' &&
        !room.subs?.[playerIdentity.key] &&
        !meta.submitDone &&
        late <= GRACE_MS - 200
      ) {
        if (meta.submitAt < 0) meta.submitAt = Math.random() * 1400;
        if (late >= meta.submitAt && meta.submitTries < 2) {
          const av = ansARef.current ? ansARef.current.value : '';
          const bv = ansBRef.current ? ansBRef.current.value : '';
          if (!av.trim() && !bv.trim()) {
            meta.submitDone = true;
          } else {
            meta.submitTries += 1;
            meta.submitDone = true;
            submitResponse({
              code: room.code,
              playerKey: playerIdentity.key,
              a: av,
              b: bv,
              auto: true,
            }).catch(() => {
              meta.submitDone = false;
            });
          }
        }
      } else if (
        room.phase === 'VOTE' &&
        room.votes?.[playerIdentity.key] === undefined &&
        selectedVote >= 0 &&
        !meta.voteDone &&
        late <= GRACE_MS - 200
      ) {
        if (meta.voteAt < 0) meta.voteAt = Math.random() * 1400;
        if (late >= meta.voteAt && meta.voteTries < 2) {
          meta.voteTries += 1;
          meta.voteDone = true;
          castVote({
            code: room.code,
            playerKey: playerIdentity.key,
            ballotIndex: selectedVote,
          }).catch(() => {
            meta.voteDone = false;
          });
        }
      }

      // 2. Staggered phase advance after GRACE_MS expires
      if (!meta.expireDone && late >= GRACE_MS + 500) {
        if (meta.expireAt < 0) {
          meta.expireAt = GRACE_MS + 600 + Math.random() * 2000;
        }
        if (late >= meta.expireAt) {
          meta.expireDone = true;
          advanceIfExpired({
            code: room.code,
            expectedPhase: room.phase,
            expectedGame: room.game,
            expectedRound: room.round,
            actorKey: playerIdentity.key,
          }).catch(() => {
            meta.expireDone = false;
          });
        }
      }
    }, 250);

    return () => clearInterval(id);
  }, [room, playerIdentity.key, selectedVote]);

  const handleJoinSubmit = async (e) => {
    e.preventDefault();
    const code = normCode(joinCodeInput);
    if (code.length !== 4) {
      setJoinError('Room codes have 4 letters.');
      return;
    }
    const effectiveName = playerIdentity.isGuest
      ? cleanText(guestNameInput, 40)
      : playerIdentity.name;
    if (!effectiveName || effectiveName.length < 2) {
      setJoinError('Enter your name to join.');
      return;
    }

    setJoining(true);
    setJoinError('');
    if (allowAutoFs) requestAppFullscreen();

    try {
      await joinRoom({
        code,
        playerKey: playerIdentity.key,
        email: playerIdentity.email,
        name: effectiveName,
      });
      try {
        window.sessionStorage.setItem(roomStorageKey, code);
        if (playerIdentity.isGuest) {
          window.sessionStorage.setItem(guestNameStorageKey, effectiveName);
        }
      } catch {
        // Ignore
      }
      setActiveCode(code);
    } catch (err) {
      setJoinError(err?.message || 'Could not join that room.');
    } finally {
      setJoining(false);
    }
  };

  const handleLeave = async () => {
    if (!room) {
      clearSavedRoom();
      return;
    }
    try {
      await leaveRoom({ code: room.code, playerKey: playerIdentity.key });
      clearSavedRoom();
      setJoinError('');
    } catch (err) {
      showToast(err?.message || 'Could not leave right now.');
    }
  };

  const handleDraftChange = (part, value) => {
    if (part === 'ansA') setAnsA(value);
    else setAnsB(value);
    if (!room) return;
    const k = `wr:${room.code}:${roundKey}:${part}`;
    clearTimeout(draftTimerRef.current);
    draftTimerRef.current = setTimeout(() => writeDraft(k, value), 350);
  };

  const handleSubmitAnswer = async () => {
    if (!room || !currentCard) return;
    setSubmitting(true);
    try {
      await submitResponse({
        code: room.code,
        playerKey: playerIdentity.key,
        a: ansA,
        b: ansB,
        auto: false,
      });
      writeDraft(`wr:${room.code}:${roundKey}:ansA`, null);
      writeDraft(`wr:${room.code}:${roundKey}:ansB`, null);
    } catch (err) {
      showToast(err?.message || 'Could not submit answer.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleCastVote = async () => {
    if (!room || selectedVote < 0) return;
    setVoting(true);
    try {
      await castVote({
        code: room.code,
        playerKey: playerIdentity.key,
        ballotIndex: selectedVote,
      });
    } catch (err) {
      showToast(err?.message || 'Could not cast vote.');
    } finally {
      setVoting(false);
    }
  };

  const handleMarkReady = async () => {
    if (!room) return;
    setMarkingReady(true);
    try {
      await markReady({ code: room.code, playerKey: playerIdentity.key });
    } catch (err) {
      showToast(err?.message || 'Could not mark ready.');
      setMarkingReady(false);
    }
  };

  // Derived view metrics
  const me = room?.players?.[playerIdentity.key] || null;
  const playersList = useMemo(() => (room ? getPlayersList(room) : []), [room]);
  const rankedPlayers = useMemo(
    () => (room ? getRankedPlayers(room) : []),
    [room]
  );
  const activeParticipants = useMemo(
    () => (room ? getActiveParticipants(room) : []),
    [room]
  );
  const revealParticipants = useMemo(
    () => (room ? getRevealParticipants(room) : []),
    [room]
  );

  const showTimer =
    room &&
    me &&
    me.jr <= room.round &&
    (room.phase === 'WRITE' ||
      room.phase === 'VOTE' ||
      room.phase === 'REVEAL') &&
    room.deadline > 0;
  const remMs = showTimer
    ? room.paused
      ? room.rem
      : room.deadline - nowMs
    : 0;
  const progFrac =
    showTimer && room.tot ? Math.max(0, Math.min(1, remMs / room.tot)) : 0;

  const displayName =
    me?.n ||
    (playerIdentity.isGuest
      ? cleanText(guestNameInput, 40) || 'Guest'
      : playerIdentity.name);
  const roundLabel =
    room && room.round
      ? `Round ${room.round} of ${room.rounds}${room.game > 1 ? ` · Game ${room.game}` : ''}`
      : '';

  return (
    <div className="wr-app" onClick={handleRootClick}>
      <header className="wr-top">
        <div className="wr-lights" aria-hidden="true" />
        <div className="wr-bar">
          <div className="wr-bar-actions" data-no-auto-fs="true">
            <button
              type="button"
              className="wr-chip-btn"
              onClick={handleExitApp}
            >
              ← Exit
            </button>
            <button
              type="button"
              className="wr-chip-btn"
              onClick={toggleFullscreen}
            >
              {isFullscreen ? 'Exit full screen' : 'Full screen'}
            </button>
            {isTeacher && onSwitchToTeacher && (
              <button
                type="button"
                className="wr-chip-btn"
                onClick={onSwitchToTeacher}
              >
                Teacher Console
              </button>
            )}
          </div>
          <div className="wr-brand">
            {testAsLabel ? `Test ${testAsLabel}` : 'Winter Reasoning'}
          </div>
          <div className="wr-hmid">
            {room && (
              <>
                <span className="rm">
                  Room {room.code}
                  {roundLabel ? ' · ' : ''}
                </span>
                {roundLabel}
              </>
            )}
          </div>
          <div className="wr-hright">
            <span className="wr-nm">
              {displayName}
              {me ? ' · ' : ''}
            </span>
            {me ? `${me.s} ${me.s === 1 ? 'pt' : 'pts'}` : ''}
          </div>
          <div className={`wr-timer${showTimer && remMs <= 10000 ? ' low' : ''}`}>
            {showTimer ? formatClock(remMs) : ''}
          </div>
        </div>
        <div className="wr-prog">
          <i style={{ width: `${progFrac * 100}%` }} />
        </div>
      </header>

      {room?.paused && (
        <div className="wr-banner info">Paused by your facilitator.</div>
      )}

      <main className="wr-main">
        {!activeCode && (
          <div className="wr-narrow wr-panel wr-center" data-no-auto-fs="true">
            <h2>Enter your room code</h2>
            <p className="wr-sub">
              Your facilitator will share a 4-letter room code to join a game.
            </p>
            <form onSubmit={handleJoinSubmit}>
              <input
                type="text"
                className="wr-input wr-codein"
                maxLength={4}
                autoComplete="off"
                autoCapitalize="characters"
                spellCheck={false}
                aria-label="Room code"
                value={joinCodeInput}
                onChange={(e) =>
                  setJoinCodeInput(normCode(e.target.value))
                }
                autoFocus
              />

              {playerIdentity.isGuest ? (
                <div style={{ marginTop: 14, textAlign: 'left' }}>
                  <label className="wr-fl" htmlFor="wr-guest-name">
                    Your name
                  </label>
                  <input
                    id="wr-guest-name"
                    type="text"
                    className="wr-input"
                    maxLength={40}
                    placeholder="First and last name"
                    value={guestNameInput}
                    onChange={(e) => setGuestNameInput(e.target.value)}
                  />
                </div>
              ) : (
                <p className="wr-hint" style={{ marginTop: 12 }}>
                  Playing as <strong>{playerIdentity.name}</strong>
                </p>
              )}

              {joinError && <p className="wr-err">{joinError}</p>}

              <div
                className="wr-row"
                style={{ marginTop: 16, justifyContent: 'center' }}
              >
                <button
                  type="submit"
                  className="wr-btn"
                  disabled={joining}
                >
                  {joining ? 'Joining...' : 'Join room'}
                </button>
              </div>
            </form>
          </div>
        )}

        {activeCode && roomLoading && !room && (
          <div className="wr-narrow wr-center">
            <p className="wr-sub">
              <span className="wr-spin" />
              Connecting to room {activeCode}...
            </p>
          </div>
        )}

        {room && me && room.phase === 'LOBBY' && (
          <div className="wr-narrow wr-panel wr-center">
            <p className="wr-hint" style={{ marginTop: 0 }}>
              Room code
            </p>
            <p className="wr-code-big">{room.code}</p>
            <h3>
              {playersList.length}{' '}
              {playersList.length === 1
                ? 'learner has joined'
                : 'learners have joined'}
            </h3>
            <ul className="wr-chips">
              {playersList.map((p) => (
                <li
                  key={p.k}
                  className={p.k === playerIdentity.key ? 'me' : undefined}
                >
                  {p.n}
                </li>
              ))}
            </ul>
            <p className="wr-sub">
              Waiting for your facilitator to start the game.
            </p>
            <button
              type="button"
              className="wr-btn ghost"
              data-no-auto-fs="true"
              onClick={handleLeave}
            >
              Leave room
            </button>
          </div>
        )}

        {room && me && room.phase === 'PODIUM' && (
          <div className="wr-narrow wr-panel">
            <h2>Final standings</h2>
            <StandingsTable
              players={rankedPlayers}
              myKey={playerIdentity.key}
              currentRound={room.round}
              podium
            />
            <p className="wr-sub" style={{ marginTop: 16 }}>
              Your facilitator will start the next game or close the room.
            </p>
            <div className="wr-row">
              <button
                type="button"
                className="wr-btn ghost"
                data-no-auto-fs="true"
                onClick={handleLeave}
              >
                Leave room
              </button>
            </div>
          </div>
        )}

        {room &&
          me &&
          room.phase !== 'LOBBY' &&
          room.phase !== 'PODIUM' &&
          me.jr > room.round && (
            <div className="wr-narrow wr-panel">
              <h2>You are in the room</h2>
              <p className="wr-sub">
                A round is already under way. You will start playing at the
                beginning of the next round.
              </p>
              <h3>Standings</h3>
              <StandingsTable
                players={rankedPlayers}
                myKey={playerIdentity.key}
                currentRound={room.round}
                podium={false}
              />
            </div>
          )}

        {room && me && me.jr <= room.round && room.phase === 'WRITE' && (
          <div className="wr-wrap wr-grid two">
            <StationeryCard card={currentCard} compact={false} />
            <div className="wr-panel">
              <h3>Your answer</h3>
              {room.subs?.[playerIdentity.key] ? (
                <>
                  {currentCard?.parts === 2 ? (
                    <>
                      <label className="wr-fl">Part 1</label>
                      <textarea
                        className="wr-textarea"
                        readOnly
                        value={room.subs[playerIdentity.key].a}
                      />
                      <label className="wr-fl">Part 2</label>
                      <textarea
                        className="wr-textarea"
                        readOnly
                        value={room.subs[playerIdentity.key].b || ''}
                      />
                    </>
                  ) : (
                    <textarea
                      className="wr-textarea"
                      readOnly
                      value={room.subs[playerIdentity.key].a}
                    />
                  )}
                  <p className="wr-status">
                    Answer submitted. {Object.keys(room.subs || {}).length} of{' '}
                    {activeParticipants.length} answers in.
                  </p>
                </>
              ) : (
                <>
                  {currentCard?.parts === 2 && (
                    <label className="wr-fl" htmlFor="wr-ans-a">
                      Part 1
                    </label>
                  )}
                  <textarea
                    id="wr-ans-a"
                    ref={ansARef}
                    className="wr-textarea"
                    maxLength={room.chars || 450}
                    placeholder="Type here"
                    value={ansA}
                    onChange={(e) => handleDraftChange('ansA', e.target.value)}
                    autoFocus
                  />
                  <div className="wr-count">
                    {ansA.length} / {room.chars || 450}
                  </div>

                  {currentCard?.parts === 2 && (
                    <>
                      <label className="wr-fl" htmlFor="wr-ans-b">
                        Part 2
                      </label>
                      <textarea
                        id="wr-ans-b"
                        ref={ansBRef}
                        className="wr-textarea"
                        maxLength={room.chars || 450}
                        placeholder="Type here"
                        value={ansB}
                        onChange={(e) =>
                          handleDraftChange('ansB', e.target.value)
                        }
                      />
                      <div className="wr-count">
                        {ansB.length} / {room.chars || 450}
                      </div>
                    </>
                  )}

                  <div className="wr-row">
                    <button
                      type="button"
                      className="wr-btn"
                      disabled={
                        submitting ||
                        Boolean(room.paused) ||
                        !ansA.trim() ||
                        (currentCard?.parts === 2 && !ansB.trim())
                      }
                      onClick={handleSubmitAnswer}
                    >
                      {submitting ? 'Submitting...' : 'Submit answer'}
                    </button>
                  </div>
                  <p className="wr-status">
                    {Object.keys(room.subs || {}).length} of{' '}
                    {activeParticipants.length} answers in.
                  </p>
                  <p className="wr-hint">
                    Your answer is submitted automatically when the timer ends.
                  </p>
                </>
              )}
            </div>
          </div>
        )}

        {room && me && me.jr <= room.round && room.phase === 'VOTE' && (() => {
          const myVote = room.votes?.[playerIdentity.key];
          const voted = myVote !== undefined;
          const ballotChoices = (room.ballot || [])
            .map((b, i) => ({ ...b, i, sub: room.subs?.[b.k] }))
            .filter((item) => !item.h && item.k !== playerIdentity.key && item.sub);
          const totalVoters = activeParticipants.filter(
            (p) => choicesFor(room, p.k) > 0
          ).length;
          const question =
            currentCard?.task === 'Create'
              ? 'Which answer fits the description best?'
              : 'Which answer is strongest?';
          const myHidden = Boolean(room.subs?.[playerIdentity.key]?.h);

          return (
            <div className="wr-wrap wr-grid two">
              <StationeryCard card={currentCard} compact />
              <div className="wr-panel">
                <h3>{question}</h3>
                {ballotChoices.length === 0 ? (
                  <p className="wr-sub">
                    There are no other answers to vote on this round.
                  </p>
                ) : (
                  <>
                    <div
                      className="wr-notes"
                      role="radiogroup"
                      aria-label={question}
                    >
                      {ballotChoices.map((item, idx) => {
                        const chosen = voted
                          ? item.i === myVote
                          : item.i === selectedVote;
                        const cls = [
                          'wr-note',
                          chosen ? 'sel' : '',
                          voted && !chosen ? 'dim' : '',
                        ]
                          .filter(Boolean)
                          .join(' ');
                        return (
                          <button
                            key={item.k}
                            type="button"
                            className={cls}
                            role="radio"
                            aria-checked={chosen}
                            disabled={voted || Boolean(room.paused)}
                            onClick={() => {
                              if (!voted) setSelectedVote(item.i);
                            }}
                          >
                            <span className="wr-badge">
                              {String.fromCharCode(65 + idx)}
                            </span>
                            <AnswerBody
                              a={item.sub.a}
                              b={item.sub.b}
                              twoParts={currentCard?.parts === 2}
                            />
                          </button>
                        );
                      })}
                    </div>

                    {!voted ? (
                      <>
                        <div className="wr-row" style={{ marginTop: 14 }}>
                          <button
                            type="button"
                            className="wr-btn"
                            disabled={
                              voting ||
                              selectedVote < 0 ||
                              Boolean(room.paused)
                            }
                            onClick={handleCastVote}
                          >
                            {voting ? 'Locking in...' : 'Lock in my vote'}
                          </button>
                        </div>
                        <p className="wr-hint" style={{ marginTop: 10 }}>
                          You cannot vote for your own answer. Your choice is
                          locked once you confirm it, or when the timer ends.
                        </p>
                      </>
                    ) : (
                      <p
                        className="wr-status"
                        style={{ color: '#bfe3c9' }}
                      >
                        Your vote is locked in.
                      </p>
                    )}
                  </>
                )}

                <p className="wr-status">
                  {Object.keys(room.votes || {}).length} of {totalVoters} votes
                  in.
                </p>
                {myHidden && (
                  <p className="wr-hint">
                    Your facilitator set your answer aside this round. It will
                    not earn points.
                  </p>
                )}
              </div>
            </div>
          );
        })()}

        {room && me && me.jr <= room.round && room.phase === 'REVEAL' && (() => {
          const isReady = Boolean(room.ready?.[playerIdentity.key]);
          const readyCount = Object.keys(room.ready || {}).length;
          const myHidden = Boolean(room.subs?.[playerIdentity.key]?.h);
          const isLast = room.round >= room.rounds;

          return (
            <div className="wr-wrap wr-grid two">
              <div>
                <StationeryCard card={currentCard} compact />
                {room.showKeyPoints !== false && (
                  <KeyPointsCard card={currentCard} />
                )}
                <h3 style={{ margin: '20px 6px 8px' }}>Answers and votes</h3>
                <div className="wr-notes">
                  {myHidden && (
                    <p className="wr-sub">
                      Your facilitator set your answer aside this round. It does
                      not earn points.
                    </p>
                  )}
                  {(room.results || []).length === 0 ? (
                    <p className="wr-sub">
                      There are no answers to show this round.
                    </p>
                  ) : (
                    room.results.map((r) => (
                      <div
                        key={r.k}
                        className={`wr-note static${r.k === playerIdentity.key ? ' mine' : ''}`}
                      >
                        <div className={`wr-pts${r.v ? '' : ' zero'}`}>
                          {r.v} {r.v === 1 ? 'vote' : 'votes'}
                        </div>
                        <p className="wr-who">{r.n}</p>
                        <AnswerBody
                          a={r.a}
                          b={r.b}
                          twoParts={currentCard?.parts === 2}
                        />
                      </div>
                    ))
                  )}
                </div>
              </div>

              <div className="wr-panel">
                <h3>Standings</h3>
                <StandingsTable
                  players={rankedPlayers}
                  myKey={playerIdentity.key}
                  currentRound={room.round}
                  podium={false}
                />
                <div className="wr-row" style={{ marginTop: 16 }}>
                  <button
                    type="button"
                    className="wr-btn"
                    disabled={isReady || markingReady}
                    onClick={handleMarkReady}
                  >
                    {isLast
                      ? 'See final standings'
                      : 'Ready for the next round'}
                  </button>
                </div>
                <p className="wr-status">
                  {isReady
                    ? `Waiting for the others: ${readyCount} of ${revealParticipants.length} ready.`
                    : `${readyCount} of ${revealParticipants.length} ready.`}
                </p>
                {room.deadline > 0 && (
                  <p className="wr-hint">
                    Advances automatically when everyone is ready or when the
                    timer ends.
                  </p>
                )}
              </div>
            </div>
          );
        })()}
      </main>

      {toastMsg && (
        <div className="wr-toast" role="status" aria-live="polite">
          {toastMsg}
        </div>
      )}
    </div>
  );
}

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { CARDS_BY_ID } from './cardBank.js';
import {
  choicesFor,
  DEFAULT_SETTINGS,
  formatClock,
  getActiveParticipants,
  getParticipants,
  getPlayersList,
  getRankedPlayers,
  getRevealParticipants,
} from './gameEngine.js';
import {
  addRoomsToSession,
  createSession,
  endSession,
  exportSessionCsvs,
  fetchPastSessions,
  fetchSessionLogs,
  getServerNow,
  importPastSessionsData,
  loadActiveSession,
  subscribeSessionRooms,
  teacherAllRoomsAction,
  teacherRoomAction,
} from './winterService.js';
import { parseWinterSpreadsheet } from './xlsxReader.js';

function requestFullscreen() {
  const el = document.documentElement;
  const fn =
    el.requestFullscreen ||
    el.webkitRequestFullscreen ||
    el.mozRequestFullScreen;
  if (fn) {
    try {
      const res = fn.call(el);
      if (res && typeof res.catch === 'function') res.catch(() => {});
    } catch {
      // Ignore
    }
  }
}

function exitFullscreen() {
  if (!document.fullscreenElement && !document.webkitFullscreenElement) return;
  const fn = document.exitFullscreen || document.webkitExitFullscreen;
  if (fn) {
    try {
      const res = fn.call(document);
      if (res && typeof res.catch === 'function') res.catch(() => {});
    } catch {
      // Ignore
    }
  }
}

function leaderText(room) {
  const ranked = getRankedPlayers(room);
  if (!ranked.length || ranked[0].s <= 0) return '';
  const best = ranked[0].s;
  const names = ranked.filter((p) => p.s === best).map((p) => p.n);
  const label =
    names.length > 2
      ? `${names.slice(0, 2).join(', ')} +${names.length - 2}`
      : names.join(', ');
  return `${label} (${best})`;
}

function roomProgress(room) {
  const players = getPlayersList(room);
  const active = getActiveParticipants(room);
  if (room.phase === 'LOBBY') return `${players.length} joined`;
  if (room.phase === 'WRITE') {
    return `answers ${Object.keys(room.subs || {}).length}/${active.length}`;
  }
  if (room.phase === 'VOTE') {
    const voters = active.filter((p) => choicesFor(room, p.k) > 0).length;
    return `votes ${Object.keys(room.votes || {}).length}/${voters}`;
  }
  if (room.phase === 'REVEAL') {
    const revParts = getRevealParticipants(room);
    return `ready ${Object.keys(room.ready || {}).length}/${revParts.length}`;
  }
  return 'finished';
}

function roomStatusNote(room) {
  if (room.paused) return 'PAUSED';
  if (room.phase === 'LOBBY') {
    const count = getPlayersList(room).length;
    const min = room.minPlayers || 3;
    return count >= min ? 'Ready to start' : `Needs ${min}+ learners`;
  }
  if (room.phase === 'PODIUM') return 'Game over';
  const awayCount = getParticipants(room).filter((p) => p.away).length;
  return awayCount > 0 ? `${awayCount} away` : '';
}

export default function TeacherConsole({
  course,
  teacherEmail,
  onSwitchToStudent,
}) {
  const navigate = useNavigate();
  const [session, setSession] = useState(null);
  const [rooms, setRooms] = useState([]);
  const [loading, setLoading] = useState(true);
  const [statusMsg, setStatusMsg] = useState({ text: '', ok: true });
  const [busy, setBusy] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [nowMs, setNowMs] = useState(() => getServerNow());

  // New session form state
  const [period, setPeriod] = useState('4');
  const [nRooms, setNRooms] = useState(4);
  const [rounds, setRounds] = useState(DEFAULT_SETTINGS.rounds);
  const [w1, setW1] = useState(DEFAULT_SETTINGS.w1);
  const [w2, setW2] = useState(DEFAULT_SETTINGS.w2);
  const [voteSecs, setVoteSecs] = useState(DEFAULT_SETTINGS.vote);
  const [revealSecs, setRevealSecs] = useState(DEFAULT_SETTINGS.reveal);
  const [chars, setChars] = useState(DEFAULT_SETTINGS.chars);
  const [minPlayers, setMinPlayers] = useState(DEFAULT_SETTINGS.minPlayers);
  const [maxPlayers, setMaxPlayers] = useState(DEFAULT_SETTINGS.maxPlayers);
  const [showKeyPoints, setShowKeyPoints] = useState(
    DEFAULT_SETTINGS.showKeyPoints
  );

  // Room drawers, two-click confirmations, modals, and past sessions
  const [openDrawers, setOpenDrawers] = useState({});
  const [armedKey, setArmedKey] = useState('');
  const armTimerRef = useRef(0);
  const [projectorOpen, setProjectorOpen] = useState(false);
  const [exportOpen, setExportOpen] = useState(false);
  const [pastOpen, setPastOpen] = useState(false);
  const [pastSessions, setPastSessions] = useState(null);
  const [pastLoading, setPastLoading] = useState(false);
  const [viewingSession, setViewingSession] = useState(null);
  const fileInputRef = useRef(null);

  const say = useCallback((text, ok = true) => {
    setStatusMsg({ text, ok });
  }, []);

  const arm = useCallback((key) => {
    clearTimeout(armTimerRef.current);
    setArmedKey(key);
    armTimerRef.current = setTimeout(() => setArmedKey(''), 4000);
  }, []);

  const clearArm = useCallback(() => {
    clearTimeout(armTimerRef.current);
    setArmedKey('');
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
      clearTimeout(armTimerRef.current);
    };
  }, []);

  // Load active session once on mount
  useEffect(() => {
    let active = true;
    loadActiveSession()
      .then((sess) => {
        if (!active) return;
        setSession(sess && sess.status === 'Open' ? sess : null);
        setLoading(false);
      })
      .catch((err) => {
        if (!active) return;
        setLoading(false);
        say(err?.message || 'Could not load active session.', false);
      });
    return () => {
      active = false;
    };
  }, [say]);

  // Subscribe to all rooms of the active session
  useEffect(() => {
    if (!session?.id) {
      setRooms([]);
      return undefined;
    }
    const unsub = subscribeSessionRooms(
      session.id,
      (list) => setRooms(list),
      (err) => say(err?.message || 'Could not sync rooms.', false)
    );
    return () => unsub();
  }, [session?.id, say]);

  // 1-second local countdown tick for room cards
  useEffect(() => {
    if (!session?.id) return undefined;
    const id = setInterval(() => setNowMs(getServerNow()), 1000);
    return () => clearInterval(id);
  }, [session?.id]);

  const orderedRooms = useMemo(() => {
    const byCode = Object.fromEntries(rooms.map((r) => [r.code, r]));
    return (session?.rooms || []).map(
      (code) => byCode[code] || { code, missing: true }
    );
  }, [rooms, session?.rooms]);

  const handleCreateSession = async (e) => {
    e.preventDefault();
    setBusy(true);
    say('');
    try {
      const created = await createSession({
        period,
        nRooms,
        rounds,
        w1,
        w2,
        vote: voteSecs,
        reveal: revealSecs,
        chars,
        minPlayers,
        maxPlayers,
        showKeyPoints,
        teacherEmail,
      });
      setSession(created);
      setOpenDrawers({});
      setPastSessions(null);
      say(
        `Session ${created.id} ready with ${created.rooms.length} room(s).`,
        true
      );
    } catch (err) {
      say(err?.message || 'Could not create session.', false);
    } finally {
      setBusy(false);
    }
  };

  const handleAllAction = async (action) => {
    if (!session) return;
    if (action === 'next' && armedKey !== 'all:next') {
      arm('all:next');
      return;
    }
    clearArm();
    setBusy(true);
    say('Working...', true);
    try {
      const res = await teacherAllRoomsAction({
        session,
        action,
        teacherEmail,
      });
      say(
        `${res.done.length} room(s) updated${res.skipped.length ? `, ${res.skipped.length} skipped` : ''}.`,
        true
      );
    } catch (err) {
      say(err?.message || 'Action failed.', false);
    } finally {
      setBusy(false);
    }
  };

  const handleRoomAction = async (code, action, arg = '') => {
    if (!session) return;
    if (action === 'hide' || action === 'kick') {
      const k = `${action}:${code}:${arg}`;
      if (armedKey !== k) {
        arm(k);
        return;
      }
      clearArm();
    }
    setBusy(true);
    try {
      const res = await teacherRoomAction({
        code,
        action,
        arg,
        session,
        teacherEmail,
      });
      if (res.session && res.session !== session) {
        setSession(res.session);
      }
      if (res.skip) {
        say(`Room ${code}: skipped (${res.skip}).`, false);
      } else {
        say(`Room ${code} updated.`, true);
      }
    } catch (err) {
      say(err?.message || 'Room action failed.', false);
    } finally {
      setBusy(false);
    }
  };

  const handleAddRoom = async () => {
    if (!session) return;
    setBusy(true);
    try {
      const res = await addRoomsToSession(session, 1, teacherEmail);
      setSession(res.session);
      say(`Added room ${res.added.join(', ')}.`, true);
    } catch (err) {
      say(err?.message || 'Could not add room.', false);
    } finally {
      setBusy(false);
    }
  };

  const handleEndSession = async () => {
    if (!session) return;
    if (armedKey !== 'end-session') {
      arm('end-session');
      return;
    }
    clearArm();
    setBusy(true);
    try {
      await endSession(session, teacherEmail);
      setSession(null);
      setRooms([]);
      setOpenDrawers({});
      setPastSessions(null);
      say('Session ended. Saved responses and scores remain archived.', true);
    } catch (err) {
      say(err?.message || 'Could not end session.', false);
    } finally {
      setBusy(false);
    }
  };

  const handleExport = async (targetSession, which) => {
    setBusy(true);
    try {
      const counts = await exportSessionCsvs(targetSession, which);
      say(
        `Exported ${counts.responseCount} response(s) and ${counts.scoreCount} score row(s).`,
        true
      );
    } catch (err) {
      say(err?.message || 'Could not export CSV.', false);
    } finally {
      setBusy(false);
    }
  };

  const loadPastList = useCallback(async () => {
    setPastLoading(true);
    try {
      const list = await fetchPastSessions();
      setPastSessions(list);
    } catch (err) {
      say(err?.message || 'Could not load past sessions.', false);
    } finally {
      setPastLoading(false);
    }
  }, [say]);

  const handleTogglePast = (e) => {
    const isOpen = e.currentTarget.open;
    setPastOpen(isOpen);
    if (isOpen && pastSessions === null && !pastLoading) {
      loadPastList();
    }
  };

  const handleImportSpreadsheet = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setBusy(true);
    say('Reading spreadsheet...', true);
    try {
      const buf = await file.arrayBuffer();
      const parsed = await parseWinterSpreadsheet(buf);
      const res = await importPastSessionsData(parsed, teacherEmail);
      await loadPastList();
      setPastOpen(true);
      say(
        `Imported ${res.sessionCount} session(s), ${res.roomLogCount} room log(s), ${res.responseCount} response(s), and ${res.scoreCount} score(s).`,
        true
      );
    } catch (err) {
      say(err?.message || 'Could not import spreadsheet.', false);
    } finally {
      setBusy(false);
    }
  };

  const handleViewPastSession = async (ps) => {
    setViewingSession({
      session: ps,
      loading: true,
      error: '',
      data: null,
      roomFilter: 'ALL',
      tab: 'responses',
    });
    try {
      const data = await fetchSessionLogs(ps);
      setViewingSession((prev) =>
        prev && prev.session.id === ps.id
          ? { ...prev, loading: false, data }
          : prev
      );
    } catch (err) {
      setViewingSession((prev) =>
        prev && prev.session.id === ps.id
          ? {
              ...prev,
              loading: false,
              error: err?.message || 'Could not load session details.',
            }
          : prev
      );
    }
  };

  const toggleDrawer = (code) => {
    setOpenDrawers((prev) => ({ ...prev, [code]: !prev[code] }));
  };

  const shareUrl = useMemo(() => {
    if (typeof window === 'undefined') return '';
    return window.location.href.split('?')[0];
  }, []);

  return (
    <div className="wr-app">
      <header className="wr-top">
        <div className="wr-lights" aria-hidden="true" />
        <div className="wr-bar">
          <div className="wr-bar-actions">
            <button
              type="button"
              className="wr-chip-btn"
              onClick={() => {
                exitFullscreen();
                navigate(`/course/${course?.id || 'aice-ts'}`);
              }}
            >
              ← Back to {course?.shortName || 'Thinking Skills'}
            </button>
            <button
              type="button"
              className="wr-chip-btn"
              onClick={onSwitchToStudent}
            >
              Play as Student
            </button>
            <button
              type="button"
              className="wr-chip-btn"
              onClick={() =>
                isFullscreen ? exitFullscreen() : requestFullscreen()
              }
            >
              {isFullscreen ? 'Exit full screen' : 'Full screen'}
            </button>
          </div>
          <div className="wr-brand">Winter Reasoning</div>
          <div className="wr-hmid">Teacher Console</div>
          <div className="wr-hright">
            <span className="wr-nm">{teacherEmail}</span>
          </div>
        </div>
      </header>

      <main className="wr-main">
        <div className="wr-tc-wrap">
          {statusMsg.text && (
            <p
              className={statusMsg.ok ? 'wr-status' : 'wr-err'}
              style={{ margin: '0 0 12px', color: statusMsg.ok ? '#bfe3c9' : '#ffb3bc' }}
            >
              {statusMsg.text}
            </p>
          )}

          {loading ? (
            <div className="wr-narrow wr-center">
              <p className="wr-sub">
                <span className="wr-spin" />
                Loading Teacher Console...
              </p>
            </div>
          ) : !session ? (
            <div style={{ maxWidth: 640, margin: '2vh auto 0' }}>
              <div className="wr-panel">
                <h2>Start a new session</h2>
                <p className="wr-sub">
                  Draws balanced cards across all four Unit 4 themes, prioritizing
                  cards your period has not seen yet.
                </p>
                <form onSubmit={handleCreateSession}>
                  <div className="wr-tc-form-grid">
                    <div>
                      <label className="wr-fl" htmlFor="wr-period">
                        Class period
                      </label>
                      <input
                        id="wr-period"
                        type="text"
                        className="wr-input"
                        maxLength={6}
                        value={period}
                        onChange={(e) => setPeriod(e.target.value)}
                      />
                    </div>
                    <div>
                      <label className="wr-fl" htmlFor="wr-rooms">
                        Rooms
                      </label>
                      <input
                        id="wr-rooms"
                        type="number"
                        className="wr-input"
                        min={1}
                        max={15}
                        value={nRooms}
                        onChange={(e) => setNRooms(e.target.value)}
                      />
                    </div>
                    <div>
                      <label className="wr-fl" htmlFor="wr-rounds">
                        Rounds / game
                      </label>
                      <input
                        id="wr-rounds"
                        type="number"
                        className="wr-input"
                        min={1}
                        max={30}
                        value={rounds}
                        onChange={(e) => setRounds(e.target.value)}
                      />
                    </div>
                  </div>

                  <details className="wr-tc-details">
                    <summary>Timing &amp; room options</summary>
                    <div className="wr-tc-form-grid" style={{ marginTop: 12 }}>
                      <div>
                        <label className="wr-fl" htmlFor="wr-w1">
                          Write 1-box (s)
                        </label>
                        <input
                          id="wr-w1"
                          type="number"
                          className="wr-input"
                          min={20}
                          max={900}
                          value={w1}
                          onChange={(e) => setW1(e.target.value)}
                        />
                      </div>
                      <div>
                        <label className="wr-fl" htmlFor="wr-w2">
                          Write 2-box (s)
                        </label>
                        <input
                          id="wr-w2"
                          type="number"
                          className="wr-input"
                          min={20}
                          max={900}
                          value={w2}
                          onChange={(e) => setW2(e.target.value)}
                        />
                      </div>
                      <div>
                        <label className="wr-fl" htmlFor="wr-vote">
                          Vote (s)
                        </label>
                        <input
                          id="wr-vote"
                          type="number"
                          className="wr-input"
                          min={10}
                          max={300}
                          value={voteSecs}
                          onChange={(e) => setVoteSecs(e.target.value)}
                        />
                      </div>
                      <div>
                        <label className="wr-fl" htmlFor="wr-reveal">
                          Reveal (s, 0 = manual)
                        </label>
                        <input
                          id="wr-reveal"
                          type="number"
                          className="wr-input"
                          min={0}
                          max={300}
                          value={revealSecs}
                          onChange={(e) => setRevealSecs(e.target.value)}
                        />
                      </div>
                      <div>
                        <label className="wr-fl" htmlFor="wr-chars">
                          Max characters
                        </label>
                        <input
                          id="wr-chars"
                          type="number"
                          className="wr-input"
                          min={80}
                          max={1000}
                          value={chars}
                          onChange={(e) => setChars(e.target.value)}
                        />
                      </div>
                      <div>
                        <label className="wr-fl" htmlFor="wr-minp">
                          Min learners
                        </label>
                        <input
                          id="wr-minp"
                          type="number"
                          className="wr-input"
                          min={2}
                          max={8}
                          value={minPlayers}
                          onChange={(e) => setMinPlayers(e.target.value)}
                        />
                      </div>
                      <div>
                        <label className="wr-fl" htmlFor="wr-maxp">
                          Max learners
                        </label>
                        <input
                          id="wr-maxp"
                          type="number"
                          className="wr-input"
                          min={3}
                          max={12}
                          value={maxPlayers}
                          onChange={(e) => setMaxPlayers(e.target.value)}
                        />
                      </div>
                    </div>

                    <label className="wr-tc-check">
                      <input
                        type="checkbox"
                        checked={showKeyPoints}
                        onChange={(e) => setShowKeyPoints(e.target.checked)}
                      />
                      Show key points to learners on Reveal (after voting)
                    </label>
                  </details>

                  <button type="submit" className="wr-btn" disabled={busy}>
                    {busy ? 'Creating...' : 'Create session'}
                  </button>
                </form>
              </div>
            </div>
          ) : (
            <>
              <div className="wr-tc-toolbar">
                <div className="wr-tc-sess-info">
                  <span className="wr-tc-sess-badge">{session.id}</span>
                  <span className="wr-hint" style={{ margin: 0 }}>
                    Period {session.period} · {session.rounds} rounds
                  </span>
                </div>
                <div className="wr-tc-actions">
                  <button
                    type="button"
                    className="wr-tc-btn pri"
                    disabled={busy}
                    onClick={() => handleAllAction('start')}
                  >
                    Start all
                  </button>
                  <button
                    type="button"
                    className={`wr-tc-btn${armedKey === 'all:next' ? ' light-warn armed' : ''}`}
                    disabled={busy}
                    onClick={() => handleAllAction('next')}
                  >
                    {armedKey === 'all:next' ? 'Confirm next all' : 'Next phase'}
                  </button>
                  <button
                    type="button"
                    className="wr-tc-btn"
                    disabled={busy}
                    onClick={() => handleAllAction('pause')}
                  >
                    Pause all
                  </button>
                  <button
                    type="button"
                    className="wr-tc-btn"
                    disabled={busy}
                    onClick={() => handleAllAction('resume')}
                  >
                    Resume all
                  </button>
                  <button
                    type="button"
                    className="wr-tc-btn"
                    disabled={busy}
                    onClick={handleAddRoom}
                  >
                    + Room
                  </button>
                  <button
                    type="button"
                    className="wr-tc-btn"
                    onClick={() => setProjectorOpen(true)}
                  >
                    Projector
                  </button>
                  <button
                    type="button"
                    className="wr-tc-btn"
                    onClick={() => setExportOpen(true)}
                  >
                    Export CSV
                  </button>
                  <button
                    type="button"
                    className={`wr-tc-btn warn${armedKey === 'end-session' ? ' armed' : ''}`}
                    disabled={busy}
                    onClick={handleEndSession}
                  >
                    {armedKey === 'end-session'
                      ? 'Confirm end'
                      : 'End session'}
                  </button>
                </div>
              </div>

              <div className="wr-tc-grid">
                {orderedRooms.map((room) => {
                  if (room.missing) {
                    return (
                      <div key={room.code} className="wr-tc-room">
                        <div className="wr-tc-room-top">
                          <span className="wr-tc-code">{room.code}</span>
                          <span className="wr-ph">LOADING</span>
                        </div>
                      </div>
                    );
                  }
                  const players = getPlayersList(room);
                  const card =
                    room.round && room.cards?.length
                      ? CARDS_BY_ID[String(room.cards[room.round - 1])]
                      : null;
                  const showClock =
                    (room.phase === 'WRITE' ||
                      room.phase === 'VOTE' ||
                      room.phase === 'REVEAL') &&
                    room.deadline > 0;
                  const leftMs = showClock
                    ? room.paused
                      ? room.rem
                      : Math.max(0, room.deadline - nowMs)
                    : 0;
                  const statusNote = roomStatusNote(room);
                  const leader = leaderText(room);
                  const drawerOpen = Boolean(openDrawers[room.code]);

                  const subsList = Object.entries(room.subs || {})
                    .map(([k, s]) => ({
                      k,
                      name: room.players?.[k]?.n || k,
                      a: s.a,
                      b: s.b || '',
                      h: Boolean(s.h),
                      t: s.t || 0,
                      votes:
                        room.phase === 'REVEAL'
                          ? room.results?.find((r) => r.k === k)?.v ?? 0
                          : null,
                    }))
                    .sort((x, y) => x.t - y.t);

                  return (
                    <div
                      key={room.code}
                      className={`wr-tc-room${room.paused ? ' paused' : ''}`}
                    >
                      <div className="wr-tc-room-top">
                        <span className="wr-tc-code">{room.code}</span>
                        <span className={`wr-ph ${room.phase}`}>
                          {room.phase}
                        </span>
                      </div>

                      <div className="wr-tc-info">
                        <div>
                          {room.round
                            ? `Round ${room.round} of ${room.rounds}${room.game > 1 ? ` (game ${room.game})` : ''}`
                            : 'Not started'}
                          {showClock && (
                            <>
                              {' · '}
                              <b>{formatClock(leftMs)}</b>
                            </>
                          )}
                        </div>
                        <div>
                          Learners <b>{players.length}</b> ·{' '}
                          {roomProgress(room)}
                        </div>
                        {statusNote && (
                          <div className="wr-tc-stat">{statusNote}</div>
                        )}
                        {leader && <div>Leading: {leader}</div>}
                      </div>

                      <div className="wr-tc-ctl">
                        {room.phase === 'LOBBY' && (
                          <button
                            type="button"
                            className="wr-tc-btn pri"
                            disabled={
                              busy ||
                              players.length < (room.minPlayers || 3)
                            }
                            onClick={() =>
                              handleRoomAction(room.code, 'start')
                            }
                          >
                            Start
                          </button>
                        )}
                        {(room.phase === 'WRITE' ||
                          room.phase === 'VOTE') && (
                          <>
                            <button
                              type="button"
                              className="wr-tc-btn pri"
                              disabled={busy}
                              onClick={() =>
                                handleRoomAction(room.code, 'next')
                              }
                            >
                              {room.phase === 'WRITE'
                                ? 'End writing'
                                : 'End voting'}
                            </button>
                            <button
                              type="button"
                              className="wr-tc-btn"
                              disabled={busy}
                              onClick={() =>
                                handleRoomAction(
                                  room.code,
                                  room.paused ? 'resume' : 'pause'
                                )
                              }
                            >
                              {room.paused ? 'Resume' : 'Pause'}
                            </button>
                          </>
                        )}
                        {room.phase === 'REVEAL' && (
                          <>
                            <button
                              type="button"
                              className="wr-tc-btn pri"
                              disabled={busy}
                              onClick={() =>
                                handleRoomAction(room.code, 'next')
                              }
                            >
                              {room.round >= room.rounds
                                ? 'Finish game'
                                : 'Next round'}
                            </button>
                            {room.deadline > 0 && (
                              <button
                                type="button"
                                className="wr-tc-btn"
                                disabled={busy}
                                onClick={() =>
                                  handleRoomAction(
                                    room.code,
                                    room.paused ? 'resume' : 'pause'
                                  )
                                }
                              >
                                {room.paused ? 'Resume' : 'Pause'}
                              </button>
                            )}
                          </>
                        )}
                        {room.phase === 'PODIUM' && (
                          <button
                            type="button"
                            className="wr-tc-btn pri"
                            disabled={busy}
                            onClick={() =>
                              handleRoomAction(room.code, 'newgame')
                            }
                          >
                            New game
                          </button>
                        )}
                        {room.phase !== 'PODIUM' && (
                          <button
                            type="button"
                            className="wr-tc-btn"
                            onClick={() => toggleDrawer(room.code)}
                          >
                            {drawerOpen
                              ? 'Close'
                              : room.phase === 'LOBBY'
                                ? `Players (${players.length})`
                                : `Answers (${subsList.length})`}
                          </button>
                        )}
                      </div>

                      {drawerOpen && room.phase === 'LOBBY' && (
                        <div className="wr-tc-drawer">
                          {players.length === 0 ? (
                            <p className="wr-tc-drawer-head">
                              No learners in this room yet.
                            </p>
                          ) : (
                            players.map((p) => {
                              const kKey = `kick:${room.code}:${p.k}`;
                              const armed = armedKey === kKey;
                              return (
                                <div key={p.k} className="wr-tc-ans">
                                  <div className="wr-tc-ans-who">
                                    <span>{p.n}</span>
                                    <button
                                      type="button"
                                      className={`wr-tc-btn light-warn${armed ? ' armed' : ''}`}
                                      disabled={busy}
                                      onClick={() =>
                                        handleRoomAction(
                                          room.code,
                                          'kick',
                                          p.k
                                        )
                                      }
                                    >
                                      {armed ? 'Confirm remove' : 'Remove'}
                                    </button>
                                  </div>
                                </div>
                              );
                            })
                          )}
                        </div>
                      )}

                      {drawerOpen &&
                        (room.phase === 'WRITE' ||
                          room.phase === 'VOTE' ||
                          room.phase === 'REVEAL') && (
                          <div className="wr-tc-drawer">
                            {card && (
                              <>
                                <p className="wr-tc-drawer-head">
                                  Card {card.id} · {card.label}
                                </p>
                                {card.keyPoints && (
                                  <details className="wr-tc-kp">
                                    <summary>
                                      Key points ({card.skill})
                                    </summary>
                                    <p
                                      style={{
                                        margin: '6px 0 0',
                                        whiteSpace: 'pre-line',
                                      }}
                                    >
                                      {card.keyPoints}
                                    </p>
                                  </details>
                                )}
                              </>
                            )}
                            <details className="wr-tc-kp">
                              <summary>
                                Learners in room ({players.length})
                              </summary>
                              <div style={{ marginTop: 6, display: 'grid', gap: 6 }}>
                                {players.map((p) => {
                                  const kKey = `kick:${room.code}:${p.k}`;
                                  const armed = armedKey === kKey;
                                  return (
                                    <div key={p.k} className="wr-tc-ans-who">
                                      <span>
                                        {p.n}
                                        {p.away ? ' (away)' : ''}
                                      </span>
                                      <button
                                        type="button"
                                        className={`wr-tc-btn light-warn${armed ? ' armed' : ''}`}
                                        disabled={busy}
                                        onClick={() =>
                                          handleRoomAction(
                                            room.code,
                                            'kick',
                                            p.k
                                          )
                                        }
                                      >
                                        {armed ? 'Confirm remove' : 'Remove'}
                                      </button>
                                    </div>
                                  );
                                })}
                              </div>
                            </details>
                            {subsList.length === 0 ? (
                              <p className="wr-tc-drawer-head">
                                No answers submitted yet.
                              </p>
                            ) : (
                              subsList.map((a) => {
                                const hKey = `hide:${room.code}:${a.k}`;
                                const armed = armedKey === hKey;
                                return (
                                  <div
                                    key={a.k}
                                    className={`wr-tc-ans${a.h ? ' hid' : ''}`}
                                  >
                                    <div className="wr-tc-ans-who">
                                      <span>
                                        {a.name}
                                        {a.h ? ' (hidden)' : ''}
                                      </span>
                                      {!a.h && (
                                        <button
                                          type="button"
                                          className={`wr-tc-btn light-warn${armed ? ' armed' : ''}`}
                                          disabled={busy}
                                          onClick={() =>
                                            handleRoomAction(
                                              room.code,
                                              'hide',
                                              a.k
                                            )
                                          }
                                        >
                                          {armed ? 'Confirm hide' : 'Hide'}
                                        </button>
                                      )}
                                    </div>
                                    {card?.parts === 2 && (
                                      <div className="wr-tc-ans-part">
                                        Part 1
                                      </div>
                                    )}
                                    <p className="wr-tc-ans-text">{a.a}</p>
                                    {card?.parts === 2 && (
                                      <>
                                        <div className="wr-tc-ans-part">
                                          Part 2
                                        </div>
                                        <p className="wr-tc-ans-text">{a.b}</p>
                                      </>
                                    )}
                                    {a.votes !== null && !a.h && (
                                      <div className="wr-tc-ans-votes">
                                        {a.votes}{' '}
                                        {a.votes === 1 ? 'vote' : 'votes'}
                                      </div>
                                    )}
                                  </div>
                                );
                              })
                            )}
                          </div>
                        )}
                    </div>
                  );
                })}
              </div>
            </>
          )}

          {!loading && (
            <details
              className="wr-tc-details"
              style={{
                marginTop: 18,
                maxWidth: session ? '100%' : 640,
                marginInline: session ? 0 : 'auto',
              }}
              open={pastOpen}
              onToggle={handleTogglePast}
            >
              <summary>Past sessions, viewer &amp; CSV exports</summary>
              <div className="wr-past-bar">
                <span className="wr-hint" style={{ margin: 0 }}>
                  Saved sessions and imported Google Sheets archives (private to
                  teacher).
                </span>
                <div className="wr-tc-actions">
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept=".xlsx"
                    style={{ display: 'none' }}
                    onChange={handleImportSpreadsheet}
                  />
                  <button
                    type="button"
                    className="wr-tc-btn"
                    disabled={busy}
                    onClick={() => fileInputRef.current?.click()}
                  >
                    Import spreadsheet (.xlsx)
                  </button>
                  <button
                    type="button"
                    className="wr-tc-btn"
                    disabled={pastLoading}
                    onClick={loadPastList}
                  >
                    {pastLoading ? 'Refreshing...' : 'Refresh'}
                  </button>
                </div>
              </div>

              {pastLoading && !pastSessions && (
                <p className="wr-hint">Loading past sessions...</p>
              )}
              {pastSessions && pastSessions.length === 0 && (
                <p className="wr-hint">
                  No past sessions recorded yet. You can import an exported .xlsx
                  spreadsheet above.
                </p>
              )}
              {pastSessions &&
                pastSessions.map((ps) => {
                  const dateLabel = ps.createdAtMs
                    ? new Date(ps.createdAtMs).toLocaleDateString()
                    : '';
                  return (
                    <div key={ps.id} className="wr-past-row">
                      <div>
                        <strong>{ps.id}</strong>
                        {dateLabel ? ` · ${dateLabel}` : ''} · Period{' '}
                        {ps.period} · {(ps.rooms || []).length} rooms ·{' '}
                        {ps.status}
                      </div>
                      <div className="wr-tc-actions">
                        <button
                          type="button"
                          className="wr-tc-btn pri"
                          disabled={busy}
                          onClick={() => handleViewPastSession(ps)}
                        >
                          View
                        </button>
                        <button
                          type="button"
                          className="wr-tc-btn"
                          disabled={busy}
                          onClick={() => handleExport(ps, 'responses')}
                        >
                          Responses CSV
                        </button>
                        <button
                          type="button"
                          className="wr-tc-btn"
                          disabled={busy}
                          onClick={() => handleExport(ps, 'scores')}
                        >
                          Scores CSV
                        </button>
                      </div>
                    </div>
                  );
                })}
            </details>
          )}
        </div>
      </main>

      {projectorOpen && session && (
        <div
          className="wr-modal-backdrop"
          onClick={() => setProjectorOpen(false)}
        >
          <div className="wr-modal" onClick={(e) => e.stopPropagation()}>
            <div
              style={{
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                gap: 12,
              }}
            >
              <h2 style={{ color: 'var(--wr-pine-deep)', margin: 0 }}>
                Join Winter Reasoning
              </h2>
              <button
                type="button"
                className="wr-tc-btn"
                onClick={() => setProjectorOpen(false)}
              >
                Close
              </button>
            </div>
            <p style={{ margin: '10px 0 4px', color: 'var(--wr-muted)' }}>
              Open Mr. V. Math → AICE Thinking Skills → Winter Reasoning:
            </p>
            <p
              style={{
                margin: 0,
                fontWeight: 600,
                wordBreak: 'break-all',
                color: 'var(--wr-pine)',
              }}
            >
              {shareUrl}
            </p>
            <div className="wr-proj-grid">
              {orderedRooms.map((r) => (
                <div key={r.code} className="wr-proj-card">
                  <div className="wr-proj-code">{r.code}</div>
                  <div className="wr-proj-meta">
                    {r.missing
                      ? 'Loading...'
                      : `${getPlayersList(r).length}/${r.maxPlayers || 8} learners · ${r.phase}`}
                  </div>
                </div>
              ))}
            </div>
            <details style={{ marginTop: 12, fontSize: 13, color: '#55645b' }}>
              <summary style={{ cursor: 'pointer' }}>
                Solo playtest tabs (teacher only)
              </summary>
              <div
                style={{
                  display: 'flex',
                  flexWrap: 'wrap',
                  gap: 8,
                  marginTop: 8,
                }}
              >
                {['p1', 'p2', 'p3', 'p4'].map((tag) => (
                  <a
                    key={tag}
                    href={`${shareUrl}?as=${tag}`}
                    target="_blank"
                    rel="noreferrer"
                    className="wr-tc-btn"
                    style={{ textDecoration: 'none' }}
                  >
                    Open Test {tag.toUpperCase()}
                  </a>
                ))}
              </div>
            </details>
          </div>
        </div>
      )}

      {exportOpen && session && (
        <div
          className="wr-modal-backdrop"
          onClick={() => setExportOpen(false)}
        >
          <div
            className="wr-modal"
            style={{ maxWidth: 460 }}
            onClick={(e) => e.stopPropagation()}
          >
            <h2 style={{ color: 'var(--wr-pine-deep)', marginTop: 0 }}>
              Export session CSVs
            </h2>
            <p style={{ color: 'var(--wr-muted)', fontSize: 14 }}>
              Downloads match the Responses and Scores columns for{' '}
              <strong>{session.id}</strong>.
            </p>
            <div className="wr-row" style={{ marginTop: 16 }}>
              <button
                type="button"
                className="wr-tc-btn pri"
                disabled={busy}
                onClick={() => handleExport(session, 'responses')}
              >
                Download Responses CSV
              </button>
              <button
                type="button"
                className="wr-tc-btn pri"
                disabled={busy}
                onClick={() => handleExport(session, 'scores')}
              >
                Download Scores CSV
              </button>
              <button
                type="button"
                className="wr-tc-btn"
                onClick={() => setExportOpen(false)}
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}

      {viewingSession && (
        <div
          className="wr-modal-backdrop"
          onClick={() => setViewingSession(null)}
        >
          <div className="wr-modal" onClick={(e) => e.stopPropagation()}>
            <div
              style={{
                display: 'flex',
                flexWrap: 'wrap',
                justifyContent: 'space-between',
                alignItems: 'center',
                gap: 10,
              }}
            >
              <div>
                <h2 style={{ color: 'var(--wr-pine-deep)', margin: 0 }}>
                  Session {viewingSession.session.id}
                </h2>
                <p
                  style={{
                    margin: '4px 0 0',
                    fontSize: 13.5,
                    color: 'var(--wr-muted)',
                  }}
                >
                  Period {viewingSession.session.period}
                  {viewingSession.session.createdAtMs
                    ? ` · ${new Date(viewingSession.session.createdAtMs).toLocaleDateString()}`
                    : ''}
                  {' · '}
                  {(viewingSession.session.rooms || []).length} rooms
                </p>
              </div>
              <div className="wr-tc-actions">
                <button
                  type="button"
                  className="wr-tc-btn"
                  disabled={busy}
                  onClick={() =>
                    handleExport(viewingSession.session, 'responses')
                  }
                >
                  Responses CSV
                </button>
                <button
                  type="button"
                  className="wr-tc-btn"
                  disabled={busy}
                  onClick={() => handleExport(viewingSession.session, 'scores')}
                >
                  Scores CSV
                </button>
                <button
                  type="button"
                  className="wr-tc-btn pri"
                  onClick={() => setViewingSession(null)}
                >
                  Close
                </button>
              </div>
            </div>

            {viewingSession.loading && (
              <p style={{ marginTop: 18, color: 'var(--wr-muted)' }}>
                Loading responses and scores...
              </p>
            )}
            {viewingSession.error && (
              <p style={{ marginTop: 18, color: '#9b2c2c' }}>
                {viewingSession.error}
              </p>
            )}

            {viewingSession.data && (() => {
              const { responses, scores } = viewingSession.data;
              const roomsList = viewingSession.session.rooms || [];
              const rf = viewingSession.roomFilter;
              const filteredResp =
                rf === 'ALL'
                  ? responses
                  : responses.filter((r) => r.code === rf);
              const filteredScores =
                rf === 'ALL' ? scores : scores.filter((s) => s.code === rf);

              // Group responses by game + round
              const roundGroups = [];
              const groupMap = new Map();
              for (const r of filteredResp) {
                const gk = `${r.game}-${r.round}`;
                if (!groupMap.has(gk)) {
                  const g = {
                    key: gk,
                    game: r.game,
                    round: r.round,
                    cardId: r.cardId,
                    items: [],
                  };
                  groupMap.set(gk, g);
                  roundGroups.push(g);
                }
                groupMap.get(gk).items.push(r);
              }

              // Group scores by game + room
              const scoreGroups = [];
              const sMap = new Map();
              for (const s of filteredScores) {
                const sk = `${s.game}-${s.code}`;
                if (!sMap.has(sk)) {
                  const g = { key: sk, game: s.game, code: s.code, items: [] };
                  sMap.set(sk, g);
                  scoreGroups.push(g);
                }
                sMap.get(sk).items.push(s);
              }

              return (
                <>
                  <div className="wr-filter-bar">
                    <div className="wr-pill-row">
                      <button
                        type="button"
                        className={`wr-pill${rf === 'ALL' ? ' active' : ''}`}
                        onClick={() =>
                          setViewingSession((prev) => ({
                            ...prev,
                            roomFilter: 'ALL',
                          }))
                        }
                      >
                        All rooms ({roomsList.length})
                      </button>
                      {roomsList.map((code) => (
                        <button
                          key={code}
                          type="button"
                          className={`wr-pill${rf === code ? ' active' : ''}`}
                          onClick={() =>
                            setViewingSession((prev) => ({
                              ...prev,
                              roomFilter: code,
                            }))
                          }
                        >
                          {code}
                        </button>
                      ))}
                    </div>

                    <div className="wr-pill-row">
                      <button
                        type="button"
                        className={`wr-pill${viewingSession.tab === 'responses' ? ' active' : ''}`}
                        onClick={() =>
                          setViewingSession((prev) => ({
                            ...prev,
                            tab: 'responses',
                          }))
                        }
                      >
                        Responses ({filteredResp.length})
                      </button>
                      <button
                        type="button"
                        className={`wr-pill${viewingSession.tab === 'scores' ? ' active' : ''}`}
                        onClick={() =>
                          setViewingSession((prev) => ({
                            ...prev,
                            tab: 'scores',
                          }))
                        }
                      >
                        Final Scores ({filteredScores.length})
                      </button>
                    </div>
                  </div>

                  {viewingSession.tab === 'responses' ? (
                    roundGroups.length === 0 ? (
                      <p style={{ color: 'var(--wr-muted)' }}>
                        No archived responses for this selection.
                      </p>
                    ) : (
                      roundGroups.map((grp) => {
                        const card = CARDS_BY_ID[String(grp.cardId)] || null;
                        return (
                          <div key={grp.key} className="wr-past-round">
                            <div className="wr-past-round-hd">
                              <span>
                                Game {grp.game} · Round {grp.round}
                                {card ? ` · Card ${card.id}: ${card.label}` : ''}
                              </span>
                              <span>{grp.items.length} response(s)</span>
                            </div>
                            {card && (
                              <p className="wr-past-prompt">
                                {card.prompt}{' '}
                                <span
                                  style={{
                                    color: 'var(--wr-muted)',
                                    fontSize: 13,
                                  }}
                                >
                                  ({card.theme} · {card.task})
                                </span>
                              </p>
                            )}
                            {card?.keyPoints && (
                              <details className="wr-tc-kp">
                                <summary>Key points ({card.skill})</summary>
                                <p
                                  style={{
                                    margin: '6px 0 0',
                                    whiteSpace: 'pre-line',
                                  }}
                                >
                                  {card.keyPoints}
                                </p>
                              </details>
                            )}
                            {grp.items.map((item, i) => (
                              <div
                                key={item.rid || `${grp.key}-${i}`}
                                className={`wr-tc-ans${item.hidden ? ' hid' : ''}`}
                              >
                                <div className="wr-tc-ans-who">
                                  <span>
                                    [{item.code}] {item.name}
                                    {item.hidden ? ' (hidden)' : ''}
                                  </span>
                                  <span
                                    style={{
                                      fontSize: 12,
                                      color: '#54307a',
                                    }}
                                  >
                                    {item.votes}{' '}
                                    {item.votes === 1 ? 'vote' : 'votes'}
                                  </span>
                                </div>
                                {card?.parts === 2 && (
                                  <div className="wr-tc-ans-part">Part 1</div>
                                )}
                                <p className="wr-tc-ans-text">{item.a}</p>
                                {card?.parts === 2 && item.b && (
                                  <>
                                    <div className="wr-tc-ans-part">
                                      Part 2
                                    </div>
                                    <p className="wr-tc-ans-text">{item.b}</p>
                                  </>
                                )}
                              </div>
                            ))}
                          </div>
                        );
                      })
                    )
                  ) : scoreGroups.length === 0 ? (
                    <p style={{ color: 'var(--wr-muted)' }}>
                      No final scores recorded for this selection.
                    </p>
                  ) : (
                    scoreGroups.map((grp) => (
                      <div key={grp.key} className="wr-past-round">
                        <div className="wr-past-round-hd">
                          <span>
                            Room {grp.code} · Game {grp.game}
                          </span>
                          <span>{grp.items.length} learner(s)</span>
                        </div>
                        <table className="wr-score-table">
                          <thead>
                            <tr>
                              <th>Rank</th>
                              <th>Learner</th>
                              <th>Score</th>
                            </tr>
                          </thead>
                          <tbody>
                            {grp.items.map((s, idx) => (
                              <tr key={`${grp.key}-${s.email || s.name}-${idx}`}>
                                <td>{s.rank}</td>
                                <td>{s.name}</td>
                                <td>{s.score}</td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    ))
                  )}
                </>
              );
            })()}
          </div>
        </div>
      )}
    </div>
  );
}

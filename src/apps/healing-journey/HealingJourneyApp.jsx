import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../../firebase/AuthContext.jsx';
import MathInput from '../../components/MathInput.jsx';
import MathText from '../../components/MathText.jsx';
import {
  GOOD_MESSAGES,
  JOURNEY_TITLE,
  LOOK_ORDER,
  LOOKS,
  QUESTIONS,
  SCENES,
  SOFT_MESSAGES,
} from './journeyData.js';
import { getFigureSvg } from './figures.js';
import { evaluateAnswerInput } from './mathEval.js';
import {
  buildInitialWaypoints,
  fetchCourseJourneyProgress,
  loadJourneyProgress,
  saveJourneyProgress,
} from './progressService.js';
import './healingJourney.css';

const LAST_SCENE = SCENES.length - 1;
const NUM_QUESTIONS = QUESTIONS.length;

function getArtworkUrl(fileName) {
  if (!fileName) return '';
  return new URL(`healing-journey-art/${fileName}`, document.baseURI).href;
}

function getLookForScene(sceneIdx) {
  const sc = SCENES[sceneIdx] || {};
  if (LOOKS[sc.look]) return LOOKS[sc.look];
  const span = Math.max(1, SCENES.length - 1);
  const fallbackKey =
    LOOK_ORDER[Math.round((sceneIdx / span) * (LOOK_ORDER.length - 1))];
  return LOOKS[fallbackKey] || LOOKS['first-light'];
}

function buildTrailPoints() {
  const n = SCENES.length;
  const pts = [];
  for (let i = 0; i < n; i++) {
    pts.push([
      20 + i * (960 / Math.max(1, n - 1)),
      22 + Math.sin(i * 1.15 + 0.4) * 9,
    ]);
  }
  let d = `M${pts[0][0]},${pts[0][1].toFixed(1)}`;
  for (let i = 0; i < n - 1; i++) {
    const p0 = pts[Math.max(0, i - 1)];
    const p1 = pts[i];
    const p2 = pts[i + 1];
    const p3 = pts[Math.min(n - 1, i + 2)];
    const c1 = [p1[0] + (p2[0] - p0[0]) / 6, p1[1] + (p2[1] - p0[1]) / 6];
    const c2 = [p2[0] - (p3[0] - p1[0]) / 6, p2[1] - (p3[1] - p1[1]) / 6];
    d += ` C${c1[0].toFixed(1)},${c1[1].toFixed(1)} ${c2[0].toFixed(1)},${c2[1].toFixed(1)} ${p2[0].toFixed(1)},${p2[1].toFixed(1)}`;
  }
  return { pts, pathD: d };
}

const TRAIL_GEOMETRY = buildTrailPoints();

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
      // Ignore if fullscreen is blocked by device/browser policy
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

export default function HealingJourneyApp({ courseId, course }) {
  const navigate = useNavigate();
  const { user, studentRecord, isTeacher } = useAuth();
  const [entered, setEntered] = useState(false);
  const [loadingProgress, setLoadingProgress] = useState(true);
  const [saveState, setSaveState] = useState('idle');
  const [isFullscreen, setIsFullscreen] = useState(false);

  const [scene, setScene] = useState(0);
  const [maxScene, setMaxScene] = useState(0);
  const [waypoints, setWaypoints] = useState(buildInitialWaypoints);

  const [skyBg, setSkyBg] = useState(() => [
    getLookForScene(0).bg,
    getLookForScene(0).bg,
  ]);
  const [activeSkyLayer, setActiveSkyLayer] = useState(0);

  const [motionEnabled, setMotionEnabled] = useState(() => {
    if (typeof window === 'undefined') return true;
    return !window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  });

  const [answerText, setAnswerText] = useState('');
  const [feedback, setFeedback] = useState(null);
  const [showHint, setShowHint] = useState(false);
  const [showPath, setShowPath] = useState(false);

  const [transitionTarget, setTransitionTarget] = useState(null);

  const [breatheOpen, setBreatheOpen] = useState(false);
  const [breatheWord, setBreatheWord] = useState('Breathe in');
  const [breatheScale, setBreatheScale] = useState(0.55);
  const [breatheDuration, setBreatheDuration] = useState(0);

  const [progressOpen, setProgressOpen] = useState(false);
  const [progressRows, setProgressRows] = useState([]);
  const [progressLoading, setProgressLoading] = useState(false);
  const [progressError, setProgressError] = useState('');

  const mathInputRef = useRef(null);
  const canvasRef = useRef(null);
  const containerRef = useRef(null);

  const preEvaluatedAnswers = useMemo(
    () => QUESTIONS.map((q) => evaluateAnswerInput(q.answerExpr)),
    []
  );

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
    };
  }, []);

  useEffect(() => {
    let active = true;
    async function init() {
      setLoadingProgress(true);
      try {
        const saved = await loadJourneyProgress(courseId, user?.email);
        if (active && saved) {
          setScene(saved.scene);
          setMaxScene(saved.maxScene);
          setWaypoints(saved.waypoints);
          const look = getLookForScene(saved.scene);
          setSkyBg([look.bg, look.bg]);
        }
      } catch {
        // Non-blocking: student can still walk the trail even if first read fails
      } finally {
        if (active) setLoadingProgress(false);
      }
    }
    init();
    return () => {
      active = false;
    };
  }, [courseId, user?.email]);

  const persistProgress = useCallback(
    async (nextScene, nextMaxScene, nextWaypoints) => {
      if (!user?.email) return;
      setSaveState('saving');
      try {
        await saveJourneyProgress({
          courseId,
          user,
          studentRecord,
          scene: nextScene,
          maxScene: nextMaxScene,
          waypoints: nextWaypoints,
        });
        setSaveState('saved');
      } catch {
        setSaveState('error');
      }
    },
    [courseId, user, studentRecord]
  );

  const currentLook = getLookForScene(scene);

  useEffect(() => {
    const targetBg = getLookForScene(scene).bg;
    setActiveSkyLayer((prev) => {
      const next = 1 - prev;
      setSkyBg((bgs) => {
        const copy = [...bgs];
        copy[next] = targetBg;
        return copy;
      });
      return next;
    });
  }, [scene]);

  // Chromebook-throttled ambient particle canvas (30fps cap, dpr=1, ~45% particle density)
  useEffect(() => {
    const cv = canvasRef.current;
    const root = containerRef.current;
    if (!cv || !root) return;
    const ctx = cv.getContext('2d');
    if (!ctx) return;

    if (!motionEnabled) {
      ctx.clearRect(0, 0, cv.width, cv.height);
      return;
    }

    const BASE = {
      motes: 22,
      leaves: 10,
      ripples: 4,
      sparkles: 18,
      fireflies: 12,
      stars: 70,
    };

    let width = root.clientWidth || window.innerWidth;
    let height = root.clientHeight || window.innerHeight;
    cv.width = width;
    cv.height = height;

    const pType = currentLook.particle || 'motes';
    const pTint = currentLook.tint || '255,240,210';
    const scaleFactor = Math.min(
      1.2,
      Math.max(0.5, (width * height) / (1280 * 800))
    );
    const count = Math.round((BASE[pType] || 20) * scaleFactor);
    const rand = (a, b) => a + Math.random() * (b - a);

    function makeParticle() {
      const p = { ph: rand(0, 6.28), a: rand(0.4, 1) };
      switch (pType) {
        case 'motes':
          return Object.assign(p, {
            x: rand(0, width),
            y: rand(0, height),
            r: rand(0.9, 2.2),
            vy: -rand(4, 10),
            sw: rand(4, 9),
          });
        case 'leaves':
          return Object.assign(p, {
            x: rand(0, width),
            y: rand(0, height),
            s: rand(4, 7.5),
            rot: rand(0, 6.28),
            vr: rand(-0.4, 0.4),
            vy: rand(9, 18),
            sw: rand(10, 22),
          });
        case 'ripples':
          return Object.assign(p, {
            x: rand(0.08, 0.92) * width,
            y: rand(0.45, 0.95) * height,
            life: rand(0, 1),
            dur: rand(7, 11),
            max: rand(40, 88),
          });
        case 'sparkles':
          return Object.assign(p, {
            x: rand(0, width),
            y: rand(0, height),
            s: rand(1.5, 3.3),
            sp: rand(0.4, 1.1),
            vx: rand(-2, 2),
            vy: rand(-2, 1),
          });
        case 'fireflies':
          return Object.assign(p, {
            x: rand(0, width),
            y: rand(0.3, 1) * height,
            vx: rand(-6, 6),
            vy: rand(-6, 6),
            sp: rand(0.5, 1),
          });
        case 'stars':
        default:
          return Object.assign(p, {
            x: rand(0, width),
            y: Math.pow(Math.random(), 1.4) * height * 0.8,
            r: rand(0.5, 1.4),
            sp: rand(0.3, 1.1),
          });
      }
    }

    const parts = Array.from({ length: count }, makeParticle);
    let rafId = 0;
    let lastDraw = performance.now();
    let t = 0;

    const handleResize = () => {
      if (!containerRef.current) return;
      width = containerRef.current.clientWidth || window.innerWidth;
      height = containerRef.current.clientHeight || window.innerHeight;
      cv.width = width;
      cv.height = height;
    };
    window.addEventListener('resize', handleResize);

    const drawFrame = (now) => {
      rafId = requestAnimationFrame(drawFrame);
      if (document.hidden) return;
      const elapsed = now - lastDraw;
      if (elapsed < 33) return;
      const dt = Math.min(0.08, elapsed / 1000);
      lastDraw = now;
      t += dt;

      ctx.clearRect(0, 0, width, height);
      for (const p of parts) {
        switch (pType) {
          case 'motes': {
            p.y += p.vy * dt;
            p.x += Math.sin(t * 0.35 + p.ph) * p.sw * dt;
            if (p.y < -12) {
              p.y = height + 12;
              p.x = rand(0, width);
            }
            const tw = 0.6 + 0.4 * Math.sin(t * 0.9 + p.ph);
            ctx.fillStyle = `rgba(${pTint},${0.65 * p.a * tw})`;
            ctx.beginPath();
            ctx.arc(p.x, p.y, p.r, 0, 6.283);
            ctx.fill();
            break;
          }
          case 'leaves':
            p.y += p.vy * dt;
            p.x += Math.sin(t * 0.5 + p.ph) * p.sw * dt;
            p.rot += p.vr * dt;
            if (p.y > height + 20) {
              p.y = -20;
              p.x = rand(0, width);
            }
            ctx.save();
            ctx.translate(p.x, p.y);
            ctx.rotate(p.rot);
            ctx.fillStyle = `rgba(${pTint},${0.5 * p.a})`;
            ctx.beginPath();
            ctx.ellipse(0, 0, p.s, p.s * 0.45, 0, 0, 6.283);
            ctx.fill();
            ctx.restore();
            break;
          case 'ripples': {
            p.life += dt / p.dur;
            if (p.life >= 1) {
              p.life = 0;
              p.x = rand(0.08, 0.92) * width;
              p.y = rand(0.45, 0.95) * height;
            }
            const r = p.max * p.life;
            const al = (1 - p.life) * 0.45 * p.a;
            ctx.strokeStyle = `rgba(${pTint},${al})`;
            ctx.lineWidth = 1.2;
            ctx.beginPath();
            ctx.ellipse(p.x, p.y, r, r * 0.3, 0, 0, 6.283);
            ctx.stroke();
            break;
          }
          case 'sparkles': {
            p.x += p.vx * dt;
            p.y += p.vy * dt;
            if (p.x < -5) p.x = width + 5;
            if (p.x > width + 5) p.x = -5;
            if (p.y < -5) p.y = height + 5;
            if (p.y > height + 5) p.y = -5;
            const tw = Math.pow((Math.sin(t * p.sp + p.ph) + 1) / 2, 3);
            const al = tw * 0.85 * p.a;
            const len = p.s * 2.3;
            ctx.strokeStyle = `rgba(${pTint},${al})`;
            ctx.lineWidth = 1;
            ctx.beginPath();
            ctx.moveTo(p.x - len, p.y);
            ctx.lineTo(p.x + len, p.y);
            ctx.moveTo(p.x, p.y - len);
            ctx.lineTo(p.x, p.y + len);
            ctx.stroke();
            break;
          }
          case 'fireflies': {
            p.vx += rand(-1, 1) * 8 * dt;
            p.vy += rand(-1, 1) * 8 * dt;
            const sp = Math.hypot(p.vx, p.vy);
            if (sp > 9) {
              p.vx *= 9 / sp;
              p.vy *= 9 / sp;
            }
            p.x += p.vx * dt;
            p.y += p.vy * dt;
            if (p.x < -10) p.x = width + 10;
            if (p.x > width + 10) p.x = -10;
            if (p.y < height * 0.25) p.vy = Math.abs(p.vy);
            if (p.y > height + 10) p.y = height * 0.3;
            const pu = Math.pow(Math.max(0, Math.sin(t * p.sp + p.ph)), 2);
            ctx.fillStyle = `rgba(${pTint},${0.85 * pu * p.a})`;
            ctx.beginPath();
            ctx.arc(p.x, p.y, 2, 0, 6.283);
            ctx.fill();
            break;
          }
          case 'stars':
          default: {
            p.x += 1.1 * dt;
            if (p.x > width + 2) p.x = -2;
            const tw = 0.55 + 0.45 * Math.sin(t * p.sp + p.ph);
            ctx.fillStyle = `rgba(${pTint},${0.85 * tw * p.a})`;
            ctx.beginPath();
            ctx.arc(p.x, p.y, p.r, 0, 6.283);
            ctx.fill();
            break;
          }
        }
      }
    };

    rafId = requestAnimationFrame(drawFrame);
    return () => {
      cancelAnimationFrame(rafId);
      window.removeEventListener('resize', handleResize);
    };
  }, [currentLook.particle, currentLook.tint, motionEnabled]);

  const syncSceneUi = useCallback((targetScene, currentWaypoints) => {
    setShowHint(false);
    setShowPath(false);
    if (targetScene >= 1 && targetScene <= NUM_QUESTIONS) {
      const st = currentWaypoints[targetScene - 1];
      setAnswerText(st?.lastAnswer || '');
      if (st?.solved) {
        setFeedback({
          kind: 'good',
          msg: 'Solved earlier. Try it again if you like, or keep walking.',
        });
      } else {
        setFeedback(null);
      }
    } else {
      setAnswerText('');
      setFeedback(null);
    }
  }, []);

  const goToScene = useCallback(
    (targetScene, { save = true } = {}) => {
      const nextMax = Math.max(maxScene, targetScene);
      setScene(targetScene);
      setMaxScene(nextMax);
      syncSceneUi(targetScene, waypoints);
      if (save) {
        persistProgress(targetScene, nextMax, waypoints);
      }
    },
    [maxScene, waypoints, syncSceneUi, persistProgress]
  );

  const startAdvance = useCallback(() => {
    if (scene >= LAST_SCENE) return;
    const nextScene = scene + 1;
    if (!motionEnabled) {
      goToScene(nextScene);
      return;
    }
    setTransitionTarget(nextScene);
  }, [scene, motionEnabled, goToScene]);

  useEffect(() => {
    if (transitionTarget === null) return;
    const timer = setTimeout(() => {
      const target = transitionTarget;
      setTransitionTarget(null);
      goToScene(target);
    }, 2200);
    return () => clearTimeout(timer);
  }, [transitionTarget, goToScene]);

  const finishTransitionNow = useCallback(() => {
    if (transitionTarget === null) return;
    const target = transitionTarget;
    setTransitionTarget(null);
    goToScene(target);
  }, [transitionTarget, goToScene]);

  useEffect(() => {
    if (!breatheOpen) return;
    let timerId = null;
    let cycleCount = 0;

    const phases = [
      ['Breathe in', 4000, 1],
      ['Hold', 4000, 1],
      ['Breathe out', 6000, 0.55],
    ];

    const runPhase = (idx) => {
      const [word, ms, scale] = phases[idx];
      setBreatheWord(word);
      setBreatheDuration(ms);
      setBreatheScale(scale);
      timerId = setTimeout(() => {
        if (idx === 2 && ++cycleCount >= 4) {
          setBreatheWord('Ready when you are.');
          return;
        }
        runPhase((idx + 1) % 3);
      }, ms);
    };

    const startId = requestAnimationFrame(() => runPhase(0));
    return () => {
      cancelAnimationFrame(startId);
      clearTimeout(timerId);
    };
  }, [breatheOpen]);

  useEffect(() => {
    const onKey = (e) => {
      if (e.key !== 'Escape') return;
      if (progressOpen) setProgressOpen(false);
      else if (breatheOpen) setBreatheOpen(false);
      else if (transitionTarget !== null) finishTransitionNow();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [progressOpen, breatheOpen, transitionTarget, finishTransitionNow]);

  const submitAnswer = useCallback(
    (rawOverride) => {
      const qIdx = scene - 1;
      const q = QUESTIONS[qIdx];
      if (!q) return;

      const rawValue = typeof rawOverride === 'string' ? rawOverride : answerText;
      const trimmed = rawValue.trim();
      if (!trimmed) {
        setFeedback({ kind: 'soft', msg: 'Enter a value first.' });
        return;
      }

      const val = evaluateAnswerInput(trimmed);
      if (!Number.isFinite(val)) {
        setFeedback({
          kind: 'soft',
          msg: 'That expression could not be read. Try a simpler form like 32/3 or 8π.',
        });
        return;
      }

      const expected = preEvaluatedAnswers[qIdx];
      const diff = Math.abs(val - expected);

      const nextWaypoints = waypoints.map((wp, i) => {
        if (i !== qIdx) return wp;
        const attempts = wp.attempts + 1;
        if (diff <= q.tolerance) {
          return {
            ...wp,
            attempts,
            solved: true,
            independent: wp.solved ? wp.independent : !wp.revealed,
            lastAnswer: trimmed,
          };
        }
        return { ...wp, attempts, lastAnswer: trimmed };
      });

      setWaypoints(nextWaypoints);
      persistProgress(scene, maxScene, nextWaypoints);

      if (diff <= q.tolerance) {
        setFeedback({
          kind: 'good',
          msg: GOOD_MESSAGES[Math.floor(Math.random() * GOOD_MESSAGES.length)],
        });
        setShowPath(true);
      } else if (diff <= Math.max(0.02, 10 * q.tolerance)) {
        setFeedback({
          kind: 'near',
          msg: 'So close you can see the summit. AP answers need three correct decimal places, so check your rounding.',
        });
      } else {
        setFeedback({
          kind: 'soft',
          msg: SOFT_MESSAGES[Math.floor(Math.random() * SOFT_MESSAGES.length)],
        });
      }
    },
    [scene, answerText, preEvaluatedAnswers, waypoints, maxScene, persistProgress]
  );

  const handleCheck = (e) => {
    e.preventDefault();
    submitAnswer();
  };

  const handleTogglePath = () => {
    const qIdx = scene - 1;
    const nextOpen = !showPath;
    setShowPath(nextOpen);
    if (
      nextOpen &&
      qIdx >= 0 &&
      !waypoints[qIdx].solved &&
      !waypoints[qIdx].revealed
    ) {
      const nextWaypoints = waypoints.map((wp, i) =>
        i === qIdx ? { ...wp, revealed: true } : wp
      );
      setWaypoints(nextWaypoints);
      persistProgress(scene, maxScene, nextWaypoints);
    }
  };

  const handleExitApp = () => {
    exitAppFullscreen();
    navigate(`/course/${courseId}`);
  };

  const handleEnterTrail = (targetScene) => {
    requestAppFullscreen();
    syncSceneUi(targetScene, waypoints);
    setScene(targetScene);
    setEntered(true);
  };

  const openTeacherProgress = async () => {
    setProgressOpen(true);
    setProgressLoading(true);
    setProgressError('');
    try {
      const rows = await fetchCourseJourneyProgress(courseId);
      setProgressRows(rows);
    } catch (err) {
      setProgressError(
        err?.message || 'Unable to load student progress from Firestore.'
      );
    } finally {
      setProgressLoading(false);
    }
  };

  const currentSceneObj = SCENES[scene];
  const currentQuestion =
    scene >= 1 && scene <= NUM_QUESTIONS ? QUESTIONS[scene - 1] : null;
  const currentState =
    scene >= 1 && scene <= NUM_QUESTIONS ? waypoints[scene - 1] : null;
  const figureHtml = useMemo(
    () => (currentQuestion ? getFigureSvg(currentQuestion.figure) : ''),
    [currentQuestion]
  );

  const solvedCount = waypoints.filter((w) => w.solved).length;
  const independentCount = waypoints.filter((w) => w.independent).length;

  const handleRootClick = (e) => {
    if (!entered) return;
    if (document.fullscreenElement || document.webkitFullscreenElement) return;
    if (e.target.closest('[data-no-auto-fs="true"]')) return;
    requestAppFullscreen();
  };

  return (
    <div
      ref={containerRef}
      className={`hj-root ${currentLook.dark ? 'is-dark' : ''}`}
      onClick={handleRootClick}
    >
      {/* Living Sky Crossfade Layers */}
      <div
        className="hj-sky"
        style={{
          background: skyBg[0],
          opacity: activeSkyLayer === 0 ? 1 : 0,
          zIndex: activeSkyLayer === 0 ? 1 : 0,
        }}
      />
      <div
        className="hj-sky"
        style={{
          background: skyBg[1],
          opacity: activeSkyLayer === 1 ? 1 : 0,
          zIndex: activeSkyLayer === 1 ? 1 : 0,
        }}
      />
      <canvas ref={canvasRef} className="hj-ambient" aria-hidden="true" />

      {/* Opening Veil */}
      {!entered && (
        <div className="hj-veil">
          <button
            type="button"
            className="hj-chip hj-veil-exit"
            data-no-auto-fs="true"
            onClick={handleExitApp}
          >
            ← Back to {course?.shortName || 'Course'}
          </button>
          <h1 className="hj-veil-title">{JOURNEY_TITLE}</h1>
          <p className="hj-veil-sub">
            A quiet walk through Unit 8 of {course?.name || 'AP Calculus'}
          </p>
          <div className="hj-veil-actions">
            <button
              type="button"
              className="hj-veil-btn"
              disabled={loadingProgress}
              onClick={() => handleEnterTrail(scene)}
            >
              {loadingProgress
                ? 'Gathering the trail…'
                : scene === 0
                  ? 'Enter the trailhead'
                  : scene === LAST_SCENE
                    ? 'Return to the summit'
                    : `Continue (Waypoint ${scene})`}
            </button>
            {!loadingProgress && scene > 0 && (
              <button
                type="button"
                className="hj-veil-btn"
                onClick={() => handleEnterTrail(0)}
              >
                Start at trailhead
              </button>
            )}
          </div>
          <p className="hj-veil-note">
            Progress saves automatically to your account.
          </p>
        </div>
      )}

      {/* Main Journey Shell */}
      <div className="hj-stage">
        <header className="hj-chrome">
          <div className="hj-brand-group">
            <button
              type="button"
              className="hj-chip"
              data-no-auto-fs="true"
              onClick={handleExitApp}
              title={`Return to ${course?.name || 'course'}`}
            >
              ← Exit
            </button>
            <div className="hj-brand">Area &amp; Volume</div>
          </div>

          <nav className="hj-trail" aria-label="Trail map">
            <svg viewBox="0 0 1000 56" preserveAspectRatio="none">
              <path className="hj-trail-path" d={TRAIL_GEOMETRY.pathD} />
              {TRAIL_GEOMETRY.pts.map((pt, i) => {
                const isEnd = i === 0 || i === SCENES.length - 1;
                const isLocked = i === LAST_SCENE && maxScene < NUM_QUESTIONS;
                const isSolved =
                  i >= 1 && i <= NUM_QUESTIONS && waypoints[i - 1].solved;
                const isReached = i <= maxScene;
                const isCurrent = i === scene;
                const r = isEnd ? 7 : 6;
                const label =
                  i === 0
                    ? SCENES[0].name
                    : i === LAST_SCENE
                      ? SCENES[i].name
                      : `Waypoint ${i}: ${SCENES[i].name}`;

                return (
                  <g
                    key={i}
                    className={`hj-node ${isReached ? 'is-reached' : ''} ${
                      isSolved ? 'is-solved' : ''
                    } ${isCurrent ? 'is-current' : ''} ${
                      isLocked ? 'is-locked' : ''
                    }`}
                    tabIndex={isLocked ? -1 : 0}
                    role="button"
                    aria-label={label}
                    onClick={() => {
                      if (!isLocked && i !== scene) goToScene(i);
                    }}
                    onKeyDown={(e) => {
                      if (!isLocked && (e.key === 'Enter' || e.key === ' ')) {
                        e.preventDefault();
                        if (i !== scene) goToScene(i);
                      }
                    }}
                  >
                    <title>{label}</title>
                    <circle
                      className="hj-node-ring"
                      cx={pt[0].toFixed(1)}
                      cy={pt[1].toFixed(1)}
                      r={r + 5}
                    />
                    <circle
                      className="hj-node-dot"
                      cx={pt[0].toFixed(1)}
                      cy={pt[1].toFixed(1)}
                      r={r}
                    />
                    {!isEnd && (
                      <text x={pt[0].toFixed(1)} y={(pt[1] + 23).toFixed(1)}>
                        {i}
                      </text>
                    )}
                  </g>
                );
              })}
            </svg>
          </nav>

          <div className="hj-controls">
            {saveState === 'saving' && (
              <span className="hj-save-pill">Saving…</span>
            )}
            {saveState === 'saved' && (
              <span className="hj-save-pill">Saved</span>
            )}
            <button
              type="button"
              className="hj-chip"
              onClick={() => setBreatheOpen(true)}
            >
              Breathe
            </button>
            <button
              type="button"
              className="hj-chip"
              onClick={() => setMotionEnabled((m) => !m)}
              title="Toggle sky animations for battery or focus"
            >
              Motion: {motionEnabled ? 'On' : 'Off'}
            </button>
            {isTeacher && (
              <button
                type="button"
                className="hj-chip"
                onClick={openTeacherProgress}
              >
                Student Progress
              </button>
            )}
            <button
              type="button"
              className="hj-icon-chip"
              data-no-auto-fs="true"
              onClick={() =>
                isFullscreen ? exitAppFullscreen() : requestAppFullscreen()
              }
              aria-label={isFullscreen ? 'Exit full screen' : 'Full screen'}
              title={isFullscreen ? 'Exit full screen' : 'Full screen'}
            >
              {isFullscreen ? (
                <svg
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                  strokeLinecap="round"
                  aria-hidden="true"
                >
                  <path d="M8 3v3a2 2 0 0 1-2 2H3m18 0h-3a2 2 0 0 1-2-2V3m0 18v-3a2 2 0 0 1 2-2h3M3 16h3a2 2 0 0 1 2 2v3" />
                </svg>
              ) : (
                <svg
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                  strokeLinecap="round"
                  aria-hidden="true"
                >
                  <path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5" />
                </svg>
              )}
            </button>
          </div>
        </header>

        <div className="hj-main">
          <section className="hj-card" aria-live="polite">
            {/* Scene 0: Trailhead */}
            {scene === 0 && (
              <>
                <p className="hj-waypoint">{currentSceneObj.name}</p>
                <h1 className="hj-stage-title">{JOURNEY_TITLE}</h1>
                {currentSceneObj.line && (
                  <p className="hj-omen">
                    <MathText text={currentSceneObj.line} />
                  </p>
                )}
                {currentSceneObj.body.split(/\n\s*\n/).map((para, idx) => (
                  <p key={idx}>
                    <MathText text={para.trim()} />
                  </p>
                ))}
                <div className="hj-continue">
                  <button
                    type="button"
                    className="hj-btn"
                    onClick={startAdvance}
                  >
                    Begin the journey
                  </button>
                </div>
              </>
            )}

            {/* Scenes 1..10: Waypoints */}
            {currentQuestion && currentState && (
              <>
                <p className="hj-waypoint">
                  <span>
                    Waypoint {scene} of {NUM_QUESTIONS}
                  </span>
                  {currentQuestion.challenge && (
                    <span className="hj-tag">Challenge</span>
                  )}
                </p>
                <h1 className="hj-stage-title">{currentSceneObj.name}</h1>
                {currentSceneObj.line && (
                  <p className="hj-omen">
                    <MathText text={currentSceneObj.line} />
                  </p>
                )}

                {currentQuestion.artwork && (
                  <figure className="hj-art">
                    <img
                      key={currentQuestion.artwork}
                      className="hj-art-img"
                      src={getArtworkUrl(currentQuestion.artwork)}
                      alt={currentQuestion.artworkAlt || currentSceneObj.name}
                      width={960}
                      height={540}
                      loading="lazy"
                      decoding="async"
                    />
                  </figure>
                )}

                <div className="hj-problem">
                  <MathText text={currentQuestion.text} />
                </div>

                <form className="hj-answer-form" onSubmit={handleCheck}>
                  <label htmlFor="hj-math-answer" className="hj-answer-label">
                    Your answer
                  </label>
                  <MathInput
                    ref={mathInputRef}
                    className="hj-math-field"
                    value={answerText}
                    onChange={setAnswerText}
                    onSubmit={submitAnswer}
                    placeholder="Type fraction, expression, or decimal…"
                    ariaLabel="Your answer"
                  />
                  <button type="submit" className="hj-btn">
                    Reflect &amp; check
                  </button>
                </form>

                <div className="hj-toolbar-row">
                  <div
                    className="hj-symbol-bar"
                    role="group"
                    aria-label="Insert math symbols"
                  >
                    <button
                      type="button"
                      className="hj-symbol-btn"
                      onClick={() => mathInputRef.current?.insertLatex('\\pi')}
                    >
                      π
                    </button>
                    <button
                      type="button"
                      className="hj-symbol-btn"
                      onClick={() =>
                        mathInputRef.current?.insertLatex('\\sqrt{#0}')
                      }
                    >
                      √
                    </button>
                  </div>
                </div>

                <p className="hj-help">
                  Type <code>/</code> for fractions, <code>^</code> for powers,{' '}
                  <code>pi</code> for π, <code>sqrt</code> for √, or a decimal
                  accurate to three places.
                </p>

                {feedback && (
                  <div className={`hj-feedback is-${feedback.kind}`}>
                    {feedback.msg}
                  </div>
                )}

                <div className="hj-tools">
                  <button
                    type="button"
                    className="hj-btn is-quiet"
                    aria-expanded={showHint}
                    onClick={() => setShowHint((v) => !v)}
                  >
                    {showHint ? 'Set the hint aside' : 'Seek a hint'}
                  </button>
                  <button
                    type="button"
                    className="hj-btn is-quiet"
                    aria-expanded={showPath}
                    disabled={!currentState.attempts && !currentState.solved}
                    title={
                      !currentState.attempts && !currentState.solved
                        ? 'Available after your first attempt'
                        : undefined
                    }
                    onClick={handleTogglePath}
                  >
                    {showPath ? 'Close the path' : 'Reveal the path to clarity'}
                  </button>
                </div>

                {showHint && (
                  <div className="hj-box is-hint">
                    <MathText
                      text={
                        currentQuestion.hint ||
                        'No hint for this waypoint. Trust your setup.'
                      }
                    />
                  </div>
                )}

                {showPath && (
                  <div className="hj-box is-path">
                    {currentQuestion.takeaway && (
                      <p className="hj-takeaway">
                        <MathText text={currentQuestion.takeaway} />
                      </p>
                    )}
                    <div>
                      <MathText text={currentQuestion.explanation} />
                    </div>
                    {figureHtml && (
                      <div dangerouslySetInnerHTML={{ __html: figureHtml }} />
                    )}
                  </div>
                )}

                <div className="hj-continue">
                  <button
                    type="button"
                    className="hj-btn"
                    onClick={startAdvance}
                  >
                    {scene < NUM_QUESTIONS
                      ? `Walk on to waypoint ${scene + 1}`
                      : 'Climb to the summit'}
                  </button>
                </div>
              </>
            )}

            {/* Scene 11: Summit */}
            {scene === LAST_SCENE && (
              <>
                <p className="hj-waypoint">The end of the trail</p>
                <h1 className="hj-stage-title">{currentSceneObj.name}</h1>
                {currentSceneObj.line && (
                  <p className="hj-omen">
                    <MathText text={currentSceneObj.line} />
                  </p>
                )}
                <p>
                  You solved {solvedCount} of {NUM_QUESTIONS} waypoints
                  {independentCount
                    ? `, ${independentCount} of them before revealing the path.`
                    : '.'}
                  {solvedCount < NUM_QUESTIONS &&
                    ' The waypoints still waiting for you are on the trail above; tap any one to return.'}
                </p>
                <p>
                  <MathText text={currentSceneObj.body} />
                </p>
                <ol className="hj-carry">
                  {QUESTIONS.map((q, idx) => (
                    <li key={q.waypoint}>
                      <span className="hj-carry-name">
                        {SCENES[idx + 1].name}.
                      </span>{' '}
                      <MathText text={q.takeaway} />
                    </li>
                  ))}
                </ol>
                <div className="hj-continue">
                  <button
                    type="button"
                    className="hj-btn is-quiet"
                    onClick={() => goToScene(0)}
                  >
                    Return to the trailhead
                  </button>
                  <button
                    type="button"
                    className="hj-btn"
                    onClick={() => setBreatheOpen(true)}
                  >
                    Breathe once more
                  </button>
                </div>
              </>
            )}
          </section>
        </div>
      </div>

      {/* Calm Sky Transition Overlay */}
      {transitionTarget !== null && (
        <div
          className={`hj-transition ${
            getLookForScene(transitionTarget).dark ? 'is-dark' : ''
          }`}
          style={{ background: getLookForScene(transitionTarget).bg }}
        >
          <div>
            <div className="hj-caption-small">
              {transitionTarget === LAST_SCENE
                ? 'The end of the trail'
                : `Waypoint ${transitionTarget}`}
            </div>
            <div className="hj-caption-title">
              {SCENES[transitionTarget].name}
            </div>
          </div>
          <button
            type="button"
            className="hj-chip hj-skip-btn"
            onClick={finishTransitionNow}
          >
            Skip
          </button>
        </div>
      )}

      {/* Breathing Pause Dialog */}
      {breatheOpen && (
        <div
          className="hj-breathe"
          role="dialog"
          aria-modal="true"
          aria-label="Breathing pause"
        >
          <div
            className="hj-bcircle"
            style={{
              transform: `scale(${breatheScale})`,
              transitionDuration: `${breatheDuration}ms`,
            }}
          />
          <p className="hj-bword" aria-live="polite">
            {breatheWord}
          </p>
          <button
            type="button"
            className="hj-chip"
            style={{
              color: '#f2ecdf',
              borderColor: 'rgba(242,236,223,0.65)',
            }}
            onClick={() => setBreatheOpen(false)}
          >
            Return to the trail
          </button>
        </div>
      )}

      {/* Teacher Progress Drawer */}
      {progressOpen && isTeacher && (
        <div
          className="hj-teacher-overlay"
          role="dialog"
          aria-modal="true"
          aria-label="Student Progress"
        >
          <div className="hj-teacher-panel">
            <div className="roster-toolbar">
              <div>
                <h2 className="serif-heading" style={{ fontSize: '1.35rem' }}>
                  Healing Journey Progress — {course?.name}
                </h2>
                <p className="roster-help" style={{ marginBottom: 0 }}>
                  Gold dots = solved; sage dots = attempted; open dots = not
                  attempted yet.
                </p>
              </div>
              <div className="roster-actions-row">
                <button
                  type="button"
                  className="btn-ghost"
                  onClick={openTeacherProgress}
                >
                  Refresh
                </button>
                <button
                  type="button"
                  className="btn-primary"
                  onClick={() => setProgressOpen(false)}
                >
                  Close
                </button>
              </div>
            </div>

            {progressError && (
              <div className="roster-feedback is-error">{progressError}</div>
            )}

            {progressLoading ? (
              <div className="empty-state">Loading student progress…</div>
            ) : progressRows.length === 0 ? (
              <div className="empty-state">
                No students in {course?.name} have started this journey yet.
              </div>
            ) : (
              <div className="roster-table-wrap">
                <table className="roster-table">
                  <thead>
                    <tr>
                      <th>Student</th>
                      <th>Waypoints</th>
                      <th>Solved</th>
                      <th>Before Path</th>
                      <th>Current Scene</th>
                    </tr>
                  </thead>
                  <tbody>
                    {progressRows.map((row) => (
                      <tr key={row.id}>
                        <td>
                          <div className="roster-student-name">
                            {row.studentName || row.studentEmail}
                          </div>
                          <div className="roster-student-email">
                            {row.studentEmail}
                          </div>
                        </td>
                        <td>
                          <div className="hj-mini-trail">
                            {(row.waypoints || []).map((wp, idx) => (
                              <span
                                key={idx}
                                className={`hj-mini-dot ${
                                  wp.solved
                                    ? 'is-solved'
                                    : wp.attempts > 0
                                      ? 'is-attempted'
                                      : ''
                                }`}
                                title={`Waypoint ${idx + 1}: ${
                                  wp.solved
                                    ? 'Solved'
                                    : `${wp.attempts || 0} attempts`
                                }`}
                              />
                            ))}
                          </div>
                        </td>
                        <td>
                          <strong>{row.solvedCount || 0}</strong> /{' '}
                          {NUM_QUESTIONS}
                        </td>
                        <td>{row.independentCount || 0}</td>
                        <td>
                          {row.scene === 0
                            ? 'Trailhead'
                            : row.scene === LAST_SCENE
                              ? 'Summit'
                              : `Waypoint ${row.scene}`}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

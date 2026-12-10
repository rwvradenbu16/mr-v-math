import {
  collection,
  doc,
  getDoc,
  getDocs,
  query,
  serverTimestamp,
  setDoc,
  where,
} from 'firebase/firestore';
import { db } from '../../firebase/firebaseConfig.js';
import { QUESTIONS } from './journeyData.js';

const APP_ID = 'healing-journey';

export function buildInitialWaypoints() {
  return QUESTIONS.map(() => ({
    attempts: 0,
    solved: false,
    independent: false,
    revealed: false,
    lastAnswer: '',
  }));
}

function docIdForEmail(email) {
  return `${APP_ID}__${String(email || '').trim().toLowerCase()}`;
}

export async function loadJourneyProgress(courseId, email) {
  if (!courseId || !email) return null;
  const ref = doc(db, 'courseData', courseId, 'submissions', docIdForEmail(email));
  const snap = await getDoc(ref);
  if (!snap.exists()) return null;
  const data = snap.data();

  const defaults = buildInitialWaypoints();
  const savedWaypoints = Array.isArray(data.waypoints) ? data.waypoints : [];
  const waypoints = defaults.map((base, idx) => ({
    ...base,
    ...(savedWaypoints[idx] || {}),
  }));

  return {
    scene: Number.isInteger(data.scene) ? data.scene : 0,
    maxScene: Number.isInteger(data.maxScene) ? data.maxScene : 0,
    waypoints,
  };
}

export async function saveJourneyProgress({
  courseId,
  user,
  studentRecord,
  scene,
  maxScene,
  waypoints,
}) {
  if (!courseId || !user?.email) return;
  const email = user.email.trim().toLowerCase();
  const solvedCount = waypoints.filter((w) => w.solved).length;
  const independentCount = waypoints.filter((w) => w.independent).length;

  const ref = doc(db, 'courseData', courseId, 'submissions', docIdForEmail(email));
  await setDoc(
    ref,
    {
      appId: APP_ID,
      courseId,
      studentEmail: email,
      studentName: studentRecord?.name || user.displayName || email,
      studentId: studentRecord?.studentId || '',
      scene,
      maxScene,
      solvedCount,
      independentCount,
      totalWaypoints: QUESTIONS.length,
      completed: solvedCount === QUESTIONS.length && scene === QUESTIONS.length + 1,
      waypoints,
      updatedAt: serverTimestamp(),
    },
    { merge: true }
  );
}

export async function fetchCourseJourneyProgress(courseId) {
  if (!courseId) return [];
  const q = query(
    collection(db, 'courseData', courseId, 'submissions'),
    where('appId', '==', APP_ID)
  );
  const snap = await getDocs(q);
  const rows = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
  return rows.sort((a, b) =>
    String(a.studentName || '').localeCompare(String(b.studentName || ''))
  );
}

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from 'react';
import {
  onAuthStateChanged,
  signInWithPopup,
  signOut as firebaseSignOut,
} from 'firebase/auth';
import { COURSES } from '../config/courses.js';
import {
  auth,
  FIREBASE_CONFIGURED,
  googleProvider,
  isTeacherEmail,
  SCHOOL_DOMAIN,
} from './firebaseConfig.js';
import {
  fetchJoinRequestByEmail,
  fetchJoinRequests,
  fetchStudentAccessByEmail,
  getAccessibleCourseIds,
} from './rosterService.js';
import {
  setSitePublicAccess,
  subscribeSiteAccess,
} from './siteConfigService.js';

const AuthContext = createContext(null);

const ALL_COURSE_IDS = COURSES.map((c) => c.id);

function computeInitials(displayName, email) {
  const parts = String(displayName || '')
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (parts.length >= 2) {
    return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
  }
  if (parts.length === 1) {
    return parts[0].slice(0, 2).toUpperCase();
  }
  return String(email || 'U').slice(0, 2).toUpperCase();
}

function formatAuthError(err) {
  const code = err?.code || '';
  if (code === 'auth/popup-closed-by-user') {
    return 'Sign-in was canceled before completing.';
  }
  if (code === 'auth/popup-blocked') {
    return 'Your browser blocked the Google sign-in popup. Please allow popups for this site and try again.';
  }
  if (code === 'auth/operation-not-allowed') {
    return 'Google Sign-In is not enabled yet in Firebase Console (Authentication → Sign-in method → Google).';
  }
  if (code === 'auth/unauthorized-domain') {
    return 'This domain is not authorized yet in Firebase Authentication settings.';
  }
  return err?.message || 'Unable to sign in with Google. Please try again.';
}

function formatDbError(err, email = '') {
  if (err?.code === 'permission-denied') {
    return `Firestore Security Rules blocked access for ${email || 'your account'}. Make sure firestore.rules is pasted and Published in Firebase Console → Firestore → Rules.`;
  }
  return err?.message || 'Unable to load roster data from Firestore.';
}

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [fbAuthLoading, setFbAuthLoading] = useState(true);
  const [accessLoading, setAccessLoading] = useState(true);
  const [publicAccess, setPublicAccess] = useState(false);
  const [accessUpdating, setAccessUpdating] = useState(false);
  const [authError, setAuthError] = useState('');
  const [dbError, setDbError] = useState('');
  const [studentRecord, setStudentRecord] = useState(null);
  const [pendingRequest, setPendingRequest] = useState(null);
  const [pendingRequestCount, setPendingRequestCount] = useState(0);

  const loadAccountState = useCallback(async (profile) => {
    setDbError('');
    if (!profile) {
      setStudentRecord(null);
      setPendingRequest(null);
      setPendingRequestCount(0);
      return;
    }

    if (profile.role === 'teacher') {
      setStudentRecord(null);
      setPendingRequest(null);
      try {
        const reqs = await fetchJoinRequests();
        setPendingRequestCount(
          reqs.filter((r) => r.status === 'pending').length
        );
      } catch (err) {
        setPendingRequestCount(0);
        setDbError(formatDbError(err, profile.email));
      }
      return;
    }

    setPendingRequestCount(0);
    try {
      const access = await fetchStudentAccessByEmail(profile.email);
      setStudentRecord(access);
      if (access) {
        setPendingRequest(null);
      } else {
        const req = await fetchJoinRequestByEmail(profile.email);
        setPendingRequest(req);
      }
    } catch (err) {
      setStudentRecord(null);
      setPendingRequest(null);
      setDbError(formatDbError(err, profile.email));
    }
  }, []);

  useEffect(() => {
    const unsubscribe = subscribeSiteAccess(
      (isPublic) => {
        setPublicAccess(isPublic);
        setAccessLoading(false);
      },
      () => {
        // Fail closed (Restricted) without noisy error before rules are published
        setPublicAccess(false);
        setAccessLoading(false);
      }
    );
    return () => unsubscribe();
  }, []);

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (fbUser) => {
      if (!fbUser || !fbUser.email) {
        setUser(null);
        setStudentRecord(null);
        setPendingRequest(null);
        setPendingRequestCount(0);
        setFbAuthLoading(false);
        return;
      }

      const email = fbUser.email.trim().toLowerCase();
      const teacher = isTeacherEmail(email);

      if (!teacher && !email.endsWith(`@${SCHOOL_DOMAIN}`)) {
        await firebaseSignOut(auth);
        setUser(null);
        setAuthError(
          `Please sign in with your @${SCHOOL_DOMAIN} school Google account.`
        );
        setFbAuthLoading(false);
        return;
      }

      const profile = {
        uid: fbUser.uid,
        displayName: fbUser.displayName || email.split('@')[0],
        email,
        role: teacher ? 'teacher' : 'student',
        initials: computeInitials(fbUser.displayName, email),
      };

      setAuthError('');
      setUser(profile);
      await loadAccountState(profile);
      setFbAuthLoading(false);
    });

    return () => unsubscribe();
  }, [loadAccountState]);

  const refreshRoster = useCallback(async () => {
    await loadAccountState(user);
  }, [loadAccountState, user]);

  const signInWithGoogle = async () => {
    setAuthError('');
    try {
      await signInWithPopup(auth, googleProvider);
    } catch (err) {
      setAuthError(formatAuthError(err));
    }
  };

  const signOut = async () => {
    setAuthError('');
    setDbError('');
    await firebaseSignOut(auth);
  };

  const isTeacher = user?.role === 'teacher';
  const isMatchedStudent = Boolean(studentRecord);
  const authLoading = fbAuthLoading || accessLoading;

  const togglePublicAccess = useCallback(async () => {
    if (!isTeacher || accessUpdating) return;
    setAccessUpdating(true);
    setDbError('');
    try {
      await setSitePublicAccess(!publicAccess, user?.email);
    } catch (err) {
      setDbError(formatDbError(err, user?.email));
    } finally {
      setAccessUpdating(false);
    }
  }, [isTeacher, accessUpdating, publicAccess, user?.email]);

  const { currentCourseIds, pastCourseIds, accessibleCourseIds } =
    useMemo(() => {
      if (isTeacher || publicAccess) {
        return {
          currentCourseIds: studentRecord?.currentCourses || (isTeacher ? ALL_COURSE_IDS : []),
          pastCourseIds: studentRecord?.pastCourses || [],
          accessibleCourseIds: ALL_COURSE_IDS,
        };
      }
      if (!user) {
        return {
          currentCourseIds: [],
          pastCourseIds: [],
          accessibleCourseIds: [],
        };
      }
      return {
        currentCourseIds: studentRecord?.currentCourses || [],
        pastCourseIds: studentRecord?.pastCourses || [],
        accessibleCourseIds: getAccessibleCourseIds(studentRecord),
      };
    }, [user, isTeacher, publicAccess, studentRecord]);

  const canAccessCourse = useCallback(
    (courseId) => isTeacher || publicAccess || accessibleCourseIds.includes(courseId),
    [isTeacher, publicAccess, accessibleCourseIds]
  );

  const canSaveCourseData = useCallback(
    (courseId) =>
      Boolean(
        user?.email &&
          (isTeacher ||
            currentCourseIds.includes(courseId) ||
            pastCourseIds.includes(courseId))
      ),
    [user?.email, isTeacher, currentCourseIds, pastCourseIds]
  );

  return (
    <AuthContext.Provider
      value={{
        user,
        authLoading,
        authError,
        dbError,
        isTeacher,
        publicAccess,
        accessUpdating,
        togglePublicAccess,
        studentRecord,
        isMatchedStudent,
        pendingRequest,
        pendingRequestCount,
        currentCourseIds,
        pastCourseIds,
        accessibleCourseIds,
        canAccessCourse,
        canSaveCourseData,
        refreshRoster,
        signInWithGoogle,
        signOut,
        isPreviewMode: !FIREBASE_CONFIGURED,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used inside an AuthProvider');
  }
  return ctx;
}

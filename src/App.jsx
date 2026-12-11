import { Suspense } from 'react';
import { Navigate, Route, Routes, useMatch, useParams } from 'react-router-dom';
import { useAuth } from './firebase/AuthContext.jsx';
import { COURSES_BY_ID } from './config/courses.js';
import { appInCourse, APPS_BY_ID } from './config/appRegistry.js';
import SignInGate from './components/SignInGate.jsx';
import AccountLinkGate from './components/AccountLinkGate.jsx';
import Navbar from './components/Navbar.jsx';
import AppShell from './components/AppShell.jsx';
import AccessDenied from './components/AccessDenied.jsx';
import HomePage from './pages/HomePage.jsx';
import CoursePage from './pages/CoursePage.jsx';
import RosterPage from './pages/RosterPage.jsx';

function AppRouteView() {
  const { courseId, appId } = useParams();
  const { canAccessCourse } = useAuth();
  const course = COURSES_BY_ID[courseId];
  const app = APPS_BY_ID[appId];

  if (!course || !app || !appInCourse(app, course.id) || !app.component) {
    return <Navigate to={course ? `/course/${course.id}` : '/'} replace />;
  }

  if (!canAccessCourse(course.id)) {
    return <AccessDenied course={course} />;
  }

  const AppComponent = app.component;

  const content = (
    <Suspense
      fallback={
        <div className="page-container">
          <div className="app-panel">
            <div className="empty-state">Loading {app.title}…</div>
          </div>
        </div>
      }
    >
      <AppComponent courseId={course.id} course={course} />
    </Suspense>
  );

  if (app.immersive) {
    return content;
  }

  return (
    <AppShell course={course} app={app} fullBleed={Boolean(app.fullBleed)}>
      {content}
    </AppShell>
  );
}

export default function App() {
  const {
    user,
    authLoading,
    authError,
    dbError,
    isTeacher,
    isMatchedStudent,
    publicAccess,
    canAccessCourse,
  } = useAuth();
  const routeMatch = useMatch('/course/:courseId/:appId');

  if (authLoading) {
    return (
      <main className="signin-page">
        <div className="app-panel" style={{ minWidth: '300px' }}>
          <div className="empty-state">Checking your school session…</div>
        </div>
      </main>
    );
  }

  if (!user && !publicAccess) {
    return <SignInGate />;
  }

  if (user && !isTeacher && !isMatchedStudent && !publicAccess) {
    return (
      <>
        <Navbar />
        <AccountLinkGate />
      </>
    );
  }

  const matchedCourse = routeMatch
    ? COURSES_BY_ID[routeMatch.params.courseId]
    : null;
  const matchedApp = routeMatch ? APPS_BY_ID[routeMatch.params.appId] : null;
  const isImmersiveRoute = Boolean(
    matchedCourse &&
      matchedApp &&
      matchedApp.immersive &&
      matchedApp.component &&
      appInCourse(matchedApp, matchedCourse.id) &&
      canAccessCourse(matchedCourse.id)
  );

  return (
    <>
      {!isImmersiveRoute && <Navbar />}
      {!isImmersiveRoute && (dbError || authError) && (
        <div className="page-container" style={{ paddingBottom: 0 }}>
          <div className="roster-feedback is-error" role="alert">
            {dbError || authError}
          </div>
        </div>
      )}
      <Routes>
        <Route path="/" element={<HomePage />} />
        <Route path="/course/:courseId" element={<CoursePage />} />
        <Route path="/course/:courseId/:appId" element={<AppRouteView />} />
        <Route
          path="/roster"
          element={isTeacher ? <RosterPage /> : <Navigate to="/" replace />}
        />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </>
  );
}

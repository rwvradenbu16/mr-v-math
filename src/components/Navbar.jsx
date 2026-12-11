import { Link, useLocation } from 'react-router-dom';
import { COURSES } from '../config/courses.js';
import { useAuth } from '../firebase/AuthContext.jsx';

export default function Navbar() {
  const {
    user,
    isTeacher,
    publicAccess,
    accessUpdating,
    togglePublicAccess,
    pendingRequestCount,
    canAccessCourse,
    signInWithGoogle,
    signOut,
  } = useAuth();
  const location = useLocation();
  const visibleCourses = COURSES.filter((course) => canAccessCourse(course.id));

  return (
    <header className="navbar">
      <div className="navbar-inner">
        <Link to="/" className="navbar-brand">
          Mr. V. Math
        </Link>

        <nav className="navbar-courses" aria-label="Courses">
          {visibleCourses.map((course) => {
            const isActive = location.pathname.startsWith(
              `/course/${course.id}`
            );
            return (
              <Link
                key={course.id}
                to={`/course/${course.id}`}
                data-course={course.id}
                className={`navbar-course-link ${isActive ? 'is-active' : ''}`}
              >
                <span className="course-dot" aria-hidden="true" />
                <span>{course.shortName}</span>
              </Link>
            );
          })}
          {isTeacher && (
            <Link
              to="/roster"
              className={`navbar-course-link navbar-roster-link ${
                location.pathname === '/roster' ? 'is-active-roster' : ''
              }`}
            >
              <span>Roster</span>
              {pendingRequestCount > 0 && (
                <span className="nav-count-badge" aria-label={`${pendingRequestCount} pending requests`}>
                  {pendingRequestCount}
                </span>
              )}
            </Link>
          )}
        </nav>

        <div className="navbar-user">
          {isTeacher && (
            <button
              type="button"
              className={`access-toggle-pill ${
                publicAccess ? 'is-public' : 'is-restricted'
              }`}
              disabled={accessUpdating}
              aria-pressed={publicAccess}
              onClick={togglePublicAccess}
              title={
                publicAccess
                  ? 'Public mode is ON — anyone can explore activities. Click to switch back to Restricted (roster + teacher only).'
                  : 'Restricted mode is ON — only roster students and you can sign in. Click to allow public visitors.'
              }
            >
              <span className="access-toggle-dot" aria-hidden="true" />
              <span>
                {accessUpdating
                  ? 'Updating…'
                  : publicAccess
                    ? 'Public'
                    : 'Restricted'}
              </span>
            </button>
          )}
          {user ? (
            <>
              <div className="user-pill">
                <span className="user-avatar" aria-hidden="true">
                  {user.initials}
                </span>
                <span className="user-name">{user.displayName}</span>
                <span className="user-role-tag">{user.role}</span>
              </div>
              <button type="button" className="btn-ghost" onClick={signOut}>
                Sign out
              </button>
            </>
          ) : (
            <button
              type="button"
              className="btn-ghost"
              onClick={signInWithGoogle}
            >
              Sign in
            </button>
          )}
        </div>
      </div>
    </header>
  );
}

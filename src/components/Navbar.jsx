import { Link, useLocation } from 'react-router-dom';
import { COURSES } from '../config/courses.js';
import { useAuth } from '../firebase/AuthContext.jsx';

export default function Navbar() {
  const {
    user,
    isTeacher,
    pendingRequestCount,
    canAccessCourse,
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
        </div>
      </div>
    </header>
  );
}

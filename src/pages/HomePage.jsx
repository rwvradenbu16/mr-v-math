import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { COURSES, COURSES_BY_ID } from '../config/courses.js';
import {
  appInCourse,
  APPS,
  getAppPlacements,
} from '../config/appRegistry.js';
import { useAuth } from '../firebase/AuthContext.jsx';
import CourseCard from '../components/CourseCard.jsx';

export default function HomePage() {
  const {
    user,
    isTeacher,
    publicAccess,
    currentCourseIds,
    pastCourseIds,
    canAccessCourse,
  } = useAuth();
  const [selectedCourse, setSelectedCourse] = useState('all');
  const [query, setQuery] = useState('');

  const visibleCourses = useMemo(
    () => COURSES.filter((course) => canAccessCourse(course.id)),
    [canAccessCourse]
  );

  useEffect(() => {
    if (
      selectedCourse !== 'all' &&
      !visibleCourses.some((c) => c.id === selectedCourse)
    ) {
      setSelectedCourse('all');
    }
  }, [selectedCourse, visibleCourses]);

  const accessibleApps = useMemo(
    () =>
      APPS.filter((app) =>
        getAppPlacements(app).some((p) => canAccessCourse(p.courseId))
      ),
    [canAccessCourse]
  );

  const appCountsByCourse = useMemo(() => {
    const counts = {};
    for (const course of visibleCourses) {
      counts[course.id] = accessibleApps.filter((app) =>
        appInCourse(app, course.id)
      ).length;
    }
    return counts;
  }, [accessibleApps, visibleCourses]);

  const filteredApps = useMemo(() => {
    const q = query.trim().toLowerCase();
    return accessibleApps.filter((app) => {
      if (selectedCourse !== 'all' && !appInCourse(app, selectedCourse)) {
        return false;
      }
      if (!q) return true;
      const courseNames = getAppPlacements(app)
        .filter((p) => canAccessCourse(p.courseId))
        .map((p) => COURSES_BY_ID[p.courseId]?.name.toLowerCase() || '')
        .join(' ');
      return (
        app.title.toLowerCase().includes(q) ||
        app.description.toLowerCase().includes(q) ||
        courseNames.includes(q)
      );
    });
  }, [accessibleApps, selectedCourse, query, canAccessCourse]);

  const getEnrollmentStatus = (courseId) => {
    if (!user || isTeacher) return null;
    if (currentCourseIds.includes(courseId)) return 'current';
    if (pastCourseIds.includes(courseId)) return 'past';
    return null;
  };

  if (visibleCourses.length === 0) {
    return (
      <main className="page-container">
        <section className="access-denied-card">
          <p className="signin-eyebrow">Class Roster</p>
          <h1 className="serif-heading access-denied-title">
            No Courses Assigned Yet
          </h1>
          <p className="access-denied-text">
            You are signed in as <strong>{user?.email || 'your account'}</strong>, which is not
            currently listed under any active or past class on Mr. V.&rsquo;s
            roster.
          </p>
          <p className="access-denied-hint">
            Once Mr. V. adds your school email to the roster, your current and
            past course apps will appear here automatically.
          </p>
        </section>
      </main>
    );
  }

  return (
    <main className="page-container">
      <div className="home-header">
        <div>
          <h1 className="serif-heading home-title">
            {user ? `Welcome back, ${user.displayName}` : 'Mr. V. Math'}
          </h1>
          <p className="home-subtitle">
            {isTeacher
              ? `Teacher view: ${
                  publicAccess
                    ? 'Public access is ON (anyone with the link can explore).'
                    : 'Restricted mode (only roster students and you can sign in).'
                }`
              : !user
                ? 'Public access is open — explore any course and interactive activity below.'
                : 'Your current and past courses are shown below.'}
          </p>
        </div>

        <div className="search-input-wrap">
          <svg
            className="search-icon"
            width="15"
            height="15"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            aria-hidden="true"
          >
            <circle cx="11" cy="11" r="8" />
            <path d="m21 21-4.3-4.3" />
          </svg>
          <input
            type="search"
            className="search-input"
            placeholder="Search apps, topics, or courses..."
            aria-label="Search apps, topics, or courses"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
        </div>
      </div>

      <section
        aria-label="Courses"
        className={`course-grid ${
          visibleCourses.length < 4 ? 'is-compact' : ''
        }`}
      >
        {visibleCourses.map((course) => (
          <CourseCard
            key={course.id}
            course={course}
            appCount={appCountsByCourse[course.id] || 0}
            enrollmentStatus={getEnrollmentStatus(course.id)}
          />
        ))}
      </section>

      <section
        className="directory-section"
        aria-labelledby="directory-heading"
      >
        <div className="directory-header">
          <h2 id="directory-heading" className="serif-heading directory-title">
            Classroom Apps &amp; Tools
          </h2>

          {accessibleApps.length > 0 && visibleCourses.length > 1 && (
            <div
              className="filter-pills"
              role="group"
              aria-label="Filter by course"
            >
              <button
                type="button"
                className={`filter-pill ${
                  selectedCourse === 'all' ? 'is-active-all' : ''
                }`}
                onClick={() => setSelectedCourse('all')}
              >
                All ({accessibleApps.length})
              </button>
              {visibleCourses.map((course) => (
                <button
                  key={course.id}
                  type="button"
                  data-course={course.id}
                  className={`filter-pill ${
                    selectedCourse === course.id ? 'is-active' : ''
                  }`}
                  onClick={() => setSelectedCourse(course.id)}
                >
                  <span className="course-dot" aria-hidden="true" />
                  {course.shortName}
                </button>
              ))}
            </div>
          )}
        </div>

        {accessibleApps.length === 0 ? (
          <div className="empty-state">
            No classroom apps have been published yet. Your tools will appear
            here as we add them.
          </div>
        ) : filteredApps.length === 0 ? (
          <div className="empty-state">
            No apps match &ldquo;{query}&rdquo;. Try clearing the search or
            switching courses.
          </div>
        ) : (
          <div className="directory-list">
            {filteredApps.map((app) => {
              const accessiblePlacements = getAppPlacements(app).filter((p) =>
                canAccessCourse(p.courseId)
              );
              const preferredCourseId =
                selectedCourse !== 'all' && appInCourse(app, selectedCourse)
                  ? selectedCourse
                  : accessiblePlacements[0]?.courseId;
              const courseLabels = accessiblePlacements
                .map((p) => COURSES_BY_ID[p.courseId]?.name)
                .filter(Boolean)
                .join(' · ');
              const isRunnable = app.status !== 'coming-soon';
              return (
                <article
                  key={app.id}
                  data-course={preferredCourseId}
                  className={`app-row-card ${
                    isRunnable ? 'is-interactive' : ''
                  }`}
                >
                  <div>
                    <div className="app-row-meta">
                      <span>{courseLabels}</span>
                      {app.status === 'sample' && (
                        <span className="status-badge is-sample">
                          Interactive Sample
                        </span>
                      )}
                    </div>
                    <h3 className="app-row-title">{app.title}</h3>
                    <p className="app-row-desc">{app.description}</p>
                  </div>

                  {isRunnable && preferredCourseId ? (
                    <Link
                      to={`/course/${preferredCourseId}/${app.id}`}
                      className="btn-primary"
                    >
                      Launch →
                    </Link>
                  ) : (
                    <span className="status-badge is-soon">Coming soon</span>
                  )}
                </article>
              );
            })}
          </div>
        )}
      </section>
    </main>
  );
}

import { Link, Navigate, useParams } from 'react-router-dom';
import { COURSES_BY_ID } from '../config/courses.js';
import { APPS } from '../config/appRegistry.js';
import { useAuth } from '../firebase/AuthContext.jsx';
import MathTex from '../components/MathTex.jsx';
import AccessDenied from '../components/AccessDenied.jsx';

export default function CoursePage() {
  const { courseId } = useParams();
  const { isTeacher, pastCourseIds, canAccessCourse } = useAuth();
  const course = COURSES_BY_ID[courseId];

  if (!course) {
    return <Navigate to="/" replace />;
  }

  if (!canAccessCourse(course.id)) {
    return <AccessDenied course={course} />;
  }

  const isPastCourse = !isTeacher && pastCourseIds.includes(course.id);
  const courseApps = APPS.filter((app) => app.courseId === course.id);

  const scrollToUnit = (unitId) => {
    const el = document.getElementById(unitId);
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  };

  return (
    <main className="page-container" data-course={course.id}>
      <section className="course-banner">
        <div>
          <div className="course-banner-eyebrow">
            {isPastCourse ? 'Past Course Archive' : 'Course Hub'}
          </div>
          <h1 className="serif-heading course-banner-title">{course.name}</h1>
          <p className="course-banner-desc">{course.description}</p>
        </div>
        <div className="course-banner-math">
          <MathTex tex={course.formula} />
        </div>
      </section>

      <div className="course-layout">
        <aside className="unit-sidebar" aria-label="Course units">
          <h2 className="unit-sidebar-heading">Units</h2>
          {course.units.map((unit) => (
            <button
              key={unit.id}
              type="button"
              className="unit-sidebar-item"
              onClick={() => scrollToUnit(unit.id)}
            >
              <span className="unit-num">{unit.number}</span>
              <span>{unit.title}</span>
            </button>
          ))}
        </aside>

        <section className="unit-stack" aria-label="Unit modules">
          {course.units.map((unit) => {
            const unitApps = courseApps.filter((app) => app.unitId === unit.id);
            return (
              <article key={unit.id} id={unit.id} className="unit-card">
                <div className="unit-card-header">
                  <div>
                    <div className="unit-card-label">Unit {unit.number}</div>
                    <h2 className="unit-card-title">{unit.title}</h2>
                  </div>
                  <span className="status-badge is-soon">
                    {unitApps.length} {unitApps.length === 1 ? 'tool' : 'tools'}
                  </span>
                </div>

                <div className="unit-apps-list">
                  {unitApps.length === 0 ? (
                    <div className="empty-state">
                      Apps for Unit {unit.number} will appear here as they are
                      migrated or built.
                    </div>
                  ) : (
                    unitApps.map((app) => {
                      const isRunnable = app.status !== 'coming-soon';
                      return (
                        <div
                          key={app.id}
                          className={`app-row-card ${
                            isRunnable ? 'is-interactive' : ''
                          }`}
                        >
                          <div>
                            <div className="app-row-meta">
                              {app.status === 'sample' && (
                                <span className="status-badge is-sample">
                                  Interactive Sample
                                </span>
                              )}
                            </div>
                            <h3 className="app-row-title">{app.title}</h3>
                            <p className="app-row-desc">{app.description}</p>
                          </div>

                          {isRunnable ? (
                            <Link
                              to={`/course/${course.id}/${app.id}`}
                              className="btn-primary"
                            >
                              Launch →
                            </Link>
                          ) : (
                            <span className="status-badge is-soon">
                              Coming soon
                            </span>
                          )}
                        </div>
                      );
                    })
                  )}
                </div>
              </article>
            );
          })}
        </section>
      </div>
    </main>
  );
}

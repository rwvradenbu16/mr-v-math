import { Link } from 'react-router-dom';

export default function AppShell({ course, app, children }) {
  return (
    <div data-course={course.id}>
      <div className="appshell-bar">
        <div className="appshell-bar-inner">
          <nav className="appshell-crumbs" aria-label="Breadcrumb">
            <Link to="/">Mr. V. Math</Link>
            <span aria-hidden="true">›</span>
            <Link to={`/course/${course.id}`}>{course.name}</Link>
            <span aria-hidden="true">›</span>
            <span className="appshell-current">{app.title}</span>
          </nav>
          <Link to={`/course/${course.id}`} className="btn-ghost">
            ← Back to {course.shortName}
          </Link>
        </div>
      </div>
      <main className="appshell-workspace">{children}</main>
    </div>
  );
}

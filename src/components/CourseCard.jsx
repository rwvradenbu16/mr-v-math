import { Link } from 'react-router-dom';
import MathTex from './MathTex.jsx';

export default function CourseCard({ course, appCount, enrollmentStatus = null }) {
  return (
    <Link
      to={`/course/${course.id}`}
      data-course={course.id}
      className="course-card"
    >
      <div className="course-card-formula">
        <MathTex tex={course.formula} />
      </div>
      <div className="course-card-body">
        <div className="course-card-meta-row">
          <span className="course-card-tag">{course.units.length} Units</span>
          {enrollmentStatus === 'current' && (
            <span className="enrollment-pill is-current">Current Course</span>
          )}
          {enrollmentStatus === 'past' && (
            <span className="enrollment-pill is-past">Past Course</span>
          )}
        </div>
        <h2 className="serif-heading course-card-title">{course.name}</h2>
        <p className="course-card-desc">{course.description}</p>
        <div className="course-card-footer">
          <span>
            {appCount} {appCount === 1 ? 'app' : 'apps'} listed
          </span>
          <span className="course-card-cta">Open course →</span>
        </div>
      </div>
    </Link>
  );
}

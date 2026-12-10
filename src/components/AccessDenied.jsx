import { Link } from 'react-router-dom';

export default function AccessDenied({ course }) {
  return (
    <main className="page-container">
      <section className="access-denied-card" aria-labelledby="access-denied-title">
        <p className="signin-eyebrow">Enrollment Required</p>
        <h1 id="access-denied-title" className="serif-heading access-denied-title">
          Course Access Restricted
        </h1>
        <p className="access-denied-text">
          {course ? (
            <>
              <strong>{course.name}</strong> is only available to students
              currently enrolled in this class or listed from a previous term on
              Mr. V.&rsquo;s roster.
            </>
          ) : (
            <>
              This course is only available to students listed on Mr. V.&rsquo;s
              class roster.
            </>
          )}
        </p>
        <p className="access-denied-hint">
          If you believe you should have access, please let Mr. V. know so he
          can update the roster.
        </p>
        <Link to="/" className="btn-primary">
          ← Return to My Courses
        </Link>
      </section>
    </main>
  );
}

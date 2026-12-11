import { useCallback, useEffect, useMemo, useState } from 'react';
import { COURSES, COURSES_BY_ID } from '../config/courses.js';
import { useAuth } from '../firebase/AuthContext.jsx';
import { firebaseConfig } from '../firebase/firebaseConfig.js';
import {
  approveJoinRequest,
  declineJoinRequest,
  fetchJoinRequests,
  fetchRoster,
  importRosterRows,
  parseRosterCsv,
  removeStudent,
  setStudentCourseStatus,
  upsertStudent,
} from '../firebase/rosterService.js';

const SAMPLE_SIS_CSV = `"Print Date","School","Teacher","Class","Last, First M","Student ID","Grade"
"2026-12-10","Patel High School (0000)","Teacher Name","AP CALCULUS AB (12023109-0094) 01 1234567","Kim, Jordan A","1008811","12"
"2026-12-10","Patel High School (0000)","Teacher Name","AP PRECALCULUS (12023059-0091) 03 1234567","Lee, Sam M","1008822","11"
"2026-12-10","Patel High School (0000)","Teacher Name","AICE THINK SKLS 1 AS (17003729-0206) 04 1234567","Lee, Sam M","1008822","11"
"2026-12-10","Patel High School (0000)","Teacher Name","AP CALCULUS BC (12023200-0095) 02 1234567","Rivera, Alex M","1001234","12"`;

const STATUS_LABEL = {
  none: '—',
  current: 'Current',
  past: 'Past',
};

const NEXT_STATUS = {
  none: 'current',
  current: 'past',
  past: 'none',
};

export default function RosterPage() {
  const {
    user,
    publicAccess,
    accessUpdating,
    togglePublicAccess,
    refreshRoster,
  } = useAuth();
  const [roster, setRoster] = useState([]);
  const [joinRequests, setJoinRequests] = useState([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [loadError, setLoadError] = useState('');

  const [overrideIds, setOverrideIds] = useState({});
  const [approvalFeedback, setApprovalFeedback] = useState(null);

  const [csvText, setCsvText] = useState('');
  const [defaultCourseId, setDefaultCourseId] = useState('');
  const [archivePreviousCurrent, setArchivePreviousCurrent] = useState(false);
  const [importFeedback, setImportFeedback] = useState(null);
  const [search, setSearch] = useState('');

  const [newStudentId, setNewStudentId] = useState('');
  const [newEmail, setNewEmail] = useState('');
  const [newName, setNewName] = useState('');
  const [newCourseId, setNewCourseId] = useState('calc-ab');

  const formatPermissionError = useCallback(
    (err, fallback) => {
      if (err?.code === 'permission-denied') {
        return `Firestore Security Rules blocked access for ${user?.email || 'your account'}. Make sure firestore.rules is pasted and Published in Firebase Console → Firestore → Rules.`;
      }
      return err?.message || fallback;
    },
    [user?.email]
  );

  const loadFromFirestore = useCallback(async () => {
    setLoading(true);
    setLoadError('');
    try {
      const [rosterList, requestList] = await Promise.all([
        fetchRoster(),
        fetchJoinRequests(),
      ]);
      setRoster(rosterList);
      setJoinRequests(requestList);
    } catch (err) {
      setLoadError(
        formatPermissionError(err, 'Unable to load roster from Firestore.')
      );
    } finally {
      setLoading(false);
    }
  }, [formatPermissionError]);

  useEffect(() => {
    loadFromFirestore();
  }, [loadFromFirestore]);

  const parsed = useMemo(
    () => parseRosterCsv(csvText, defaultCourseId),
    [csvText, defaultCourseId]
  );

  const filteredRoster = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return roster;
    return roster.filter(
      (entry) =>
        entry.name.toLowerCase().includes(q) ||
        entry.studentId.toLowerCase().includes(q) ||
        entry.linkedEmails.some((email) => email.includes(q))
    );
  }, [roster, search]);

  const rosterById = useMemo(
    () => new Map(roster.map((entry) => [entry.studentId, entry])),
    [roster]
  );

  const handleFileUpload = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      setCsvText(String(reader.result || ''));
      setImportFeedback(null);
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  const handleImport = async () => {
    if (parsed.validRows.length === 0) {
      setImportFeedback({
        isError: true,
        message: 'No valid rows to import. Check the CSV format first.',
      });
      return;
    }
    setBusy(true);
    setImportFeedback(null);
    try {
      const updated = await importRosterRows(
        parsed.validRows,
        { archivePreviousCurrent },
        roster
      );
      setRoster(updated);
      await refreshRoster();
      setImportFeedback({
        isError: false,
        message: `Imported ${parsed.validRows.length} class enrollments across ${parsed.uniqueStudentCount} ${
          parsed.uniqueStudentCount === 1 ? 'student' : 'students'
        } into Firestore. Existing linked emails and past courses were preserved.`,
      });
      setCsvText('');
    } catch (err) {
      setImportFeedback({
        isError: true,
        message: formatPermissionError(
          err,
          'Failed to import roster into Firestore.'
        ),
      });
    } finally {
      setBusy(false);
    }
  };

  const handleApproveRequest = async (req) => {
    const targetId = (overrideIds[req.email] ?? req.studentId).trim();
    setBusy(true);
    setApprovalFeedback(null);
    try {
      const result = await approveJoinRequest(req.email, targetId);
      if (!result.approved) {
        setApprovalFeedback({ isError: true, message: result.error });
        return;
      }
      setApprovalFeedback({
        isError: false,
        message: `Approved ${req.email} and saved it to ${result.student.name}'s roster record.`,
      });
      await loadFromFirestore();
      await refreshRoster();
    } catch (err) {
      setApprovalFeedback({
        isError: true,
        message: err?.message || 'Failed to approve request.',
      });
    } finally {
      setBusy(false);
    }
  };

  const handleDeclineRequest = async (email) => {
    setBusy(true);
    setApprovalFeedback(null);
    try {
      await declineJoinRequest(email);
      setJoinRequests((prev) => prev.filter((r) => r.email !== email));
      await refreshRoster();
    } catch (err) {
      setApprovalFeedback({
        isError: true,
        message: err?.message || 'Failed to decline request.',
      });
    } finally {
      setBusy(false);
    }
  };

  const handleCycleCourseStatus = async (entry, courseId) => {
    if (busy) return;
    const currentStatus = entry.currentCourses.includes(courseId)
      ? 'current'
      : entry.pastCourses.includes(courseId)
        ? 'past'
        : 'none';
    const nextStatus = NEXT_STATUS[currentStatus];
    setBusy(true);
    try {
      const updated = await setStudentCourseStatus(entry, courseId, nextStatus);
      setRoster((prev) =>
        prev.map((item) =>
          item.studentId === updated.studentId ? updated : item
        )
      );
      await refreshRoster();
    } catch (err) {
      setLoadError(err?.message || 'Unable to update course status.');
    } finally {
      setBusy(false);
    }
  };

  const handleQuickAdd = async (e) => {
    e.preventDefault();
    const email = newEmail.trim().toLowerCase();
    const sid = newStudentId.trim();
    if (!email && !sid) return;

    setBusy(true);
    try {
      const updated = await upsertStudent(
        {
          studentId: sid,
          email,
          name: newName.trim(),
          currentCourses: [newCourseId],
        },
        roster
      );
      setRoster(updated);
      await refreshRoster();
      setNewStudentId('');
      setNewEmail('');
      setNewName('');
    } catch (err) {
      setLoadError(err?.message || 'Unable to add student.');
    } finally {
      setBusy(false);
    }
  };

  const handleRemove = async (entry) => {
    if (busy) return;
    setBusy(true);
    try {
      await removeStudent(entry);
      setRoster((prev) =>
        prev.filter((item) => item.studentId !== entry.studentId)
      );
      await refreshRoster();
    } catch (err) {
      setLoadError(err?.message || 'Unable to remove student.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <main className="page-container">
      <div className="roster-header">
        <div>
          <h1 className="serif-heading home-title">Class Roster &amp; Access</h1>
          <p className="home-subtitle">
            Upload your school SIS CSV export directly. Students are matched via{' '}
            <code>first.last@patelhs.org</code> or by Student ID approval.
          </p>
        </div>
        <div className="roster-actions-row">
          <span
            className={`status-badge ${
              joinRequests.length > 0 ? 'is-pending' : 'is-soon'
            }`}
          >
            {joinRequests.length} pending{' '}
            {joinRequests.length === 1 ? 'request' : 'requests'}
          </span>
          <span className="status-badge is-sample">
            Connected to Firestore ({firebaseConfig.projectId})
          </span>
        </div>
      </div>

      {loadError && (
        <div
          className="roster-feedback is-error"
          style={{ marginTop: 0, marginBottom: '18px' }}
          role="alert"
        >
          {loadError}
        </div>
      )}

      <section
        className={`access-settings-card ${
          publicAccess ? 'is-public' : 'is-restricted'
        }`}
        aria-labelledby="site-access-heading"
      >
        <div>
          <h2
            id="site-access-heading"
            className="serif-heading roster-panel-title"
          >
            Website Access:{' '}
            {publicAccess
              ? 'Public (Open to Guests)'
              : 'Restricted (Roster Only)'}
          </h2>
          <p className="roster-help" style={{ marginBottom: 0 }}>
            {publicAccess
              ? 'Anyone with the link can explore courses and interactive activities without signing in. Student roster records and saved progress remain private.'
              : 'Only students matched on your class roster and you can sign in and access course tools.'}
          </p>
        </div>
        <button
          type="button"
          className={publicAccess ? 'btn-ghost' : 'btn-primary'}
          disabled={accessUpdating}
          onClick={togglePublicAccess}
        >
          {accessUpdating
            ? 'Updating…'
            : publicAccess
              ? 'Switch to Restricted'
              : 'Switch to Public'}
        </button>
      </section>

      {(joinRequests.length > 0 || approvalFeedback) && (
        <section
          className="pending-panel"
          aria-labelledby="pending-requests-heading"
        >
          <div className="roster-toolbar" style={{ marginBottom: '10px' }}>
            <div>
              <h2
                id="pending-requests-heading"
                className="serif-heading roster-panel-title"
              >
                Pending Student ID Requests ({joinRequests.length})
              </h2>
              <p className="roster-help" style={{ marginBottom: 0 }}>
                Approving adds the student&rsquo;s <code>@patelhs.org</code>{' '}
                Google address permanently to their roster record.
              </p>
            </div>
          </div>

          {approvalFeedback && (
            <div
              className={`roster-feedback ${
                approvalFeedback.isError ? 'is-error' : ''
              }`}
              style={{ marginTop: 0, marginBottom: '10px' }}
            >
              {approvalFeedback.message}
            </div>
          )}

          <div className="pending-list">
            {joinRequests.map((req) => {
              const effectiveId = (
                overrideIds[req.email] ?? req.studentId ?? ''
              ).trim();
              const matchedStudent = rosterById.get(effectiveId) || null;
              return (
                <article key={req.email} className="pending-item">
                  <div>
                    <div className="roster-student-name">
                      {req.displayName}{' '}
                      <span className="roster-student-email">
                        ({req.email})
                      </span>
                    </div>
                    <div className="pending-match-line">
                      {matchedStudent ? (
                        <span className="match-ok">
                          Matched Roster Record:{' '}
                          <strong>{matchedStudent.name}</strong>
                          {matchedStudent.grade
                            ? ` (Grade ${matchedStudent.grade})`
                            : ''}{' '}
                          —{' '}
                          {[
                            ...matchedStudent.currentCourses,
                            ...matchedStudent.pastCourses,
                          ]
                            .map((id) => COURSES_BY_ID[id]?.shortName)
                            .filter(Boolean)
                            .join(', ') || 'No courses yet'}
                        </span>
                      ) : (
                        <span className="match-warn">
                          No roster record found for ID &ldquo;{effectiveId}&rdquo;
                          — check ID or import CSV first.
                        </span>
                      )}
                    </div>
                  </div>

                  <div className="pending-item-actions">
                    <label
                      className="form-label"
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        gap: '6px',
                      }}
                    >
                      <span>ID:</span>
                      <input
                        type="text"
                        className="form-input"
                        style={{ width: '110px', padding: '5px 8px' }}
                        value={effectiveId}
                        onChange={(e) =>
                          setOverrideIds((prev) => ({
                            ...prev,
                            [req.email]: e.target.value,
                          }))
                        }
                        aria-label={`Student ID for ${req.email}`}
                      />
                    </label>
                    <button
                      type="button"
                      className="btn-primary"
                      disabled={busy}
                      onClick={() => handleApproveRequest(req)}
                    >
                      Approve &amp; Save Email
                    </button>
                    <button
                      type="button"
                      className="btn-ghost"
                      disabled={busy}
                      onClick={() => handleDeclineRequest(req.email)}
                    >
                      Decline
                    </button>
                  </div>
                </article>
              );
            })}
          </div>
        </section>
      )}

      <div className="roster-grid">
        <section className="roster-panel" aria-labelledby="import-heading">
          <h2 id="import-heading" className="serif-heading roster-panel-title">
            Upload School SIS CSV
          </h2>
          <p className="roster-help">
            Accepts your exact Patel High School export (
            <code>Class, Last, First M, Student ID, Grade</code>) or a simple{' '}
            <code>email, name, course</code> list.
          </p>

          <div className="form-field">
            <label htmlFor="csv-file-input" className="form-label">
              Choose CSV file
            </label>
            <input
              id="csv-file-input"
              type="file"
              accept=".csv,.txt,.tsv"
              className="form-input"
              onChange={handleFileUpload}
            />
          </div>

          <div className="form-field">
            <label htmlFor="csv-textarea" className="form-label">
              Or paste CSV rows directly
            </label>
            <textarea
              id="csv-textarea"
              rows={6}
              className="csv-textarea"
              placeholder={
                '"Print Date","School","Teacher","Class","Last, First M","Student ID","Grade"'
              }
              value={csvText}
              onChange={(e) => {
                setCsvText(e.target.value);
                setImportFeedback(null);
              }}
            />
          </div>

          <div className="form-field">
            <label htmlFor="default-course-select" className="form-label">
              Fallback course (only for 2-column email lists)
            </label>
            <select
              id="default-course-select"
              className="form-select"
              value={defaultCourseId}
              onChange={(e) => setDefaultCourseId(e.target.value)}
            >
              <option value="">Detect from Class / Course column</option>
              {COURSES.map((course) => (
                <option key={course.id} value={course.id}>
                  {course.name} ({course.id})
                </option>
              ))}
            </select>
          </div>

          <label className="checkbox-row">
            <input
              type="checkbox"
              checked={archivePreviousCurrent}
              onChange={(e) => setArchivePreviousCurrent(e.target.checked)}
            />
            <span>
              <strong>New term/year:</strong> move each matched student&rsquo;s
              existing Current courses into Past before adding new ones
            </span>
          </label>

          {csvText.trim() && (
            <div
              className={`roster-feedback ${
                parsed.errors.length > 0 ? 'is-error' : ''
              }`}
              style={{ marginBottom: '12px', marginTop: 0 }}
            >
              <div>
                <strong>
                  Detected:{' '}
                  {parsed.format === 'sis'
                    ? 'School SIS Class List CSV'
                    : 'Email List CSV'}
                </strong>{' '}
                — {parsed.validRows.length} rows ({parsed.uniqueStudentCount}{' '}
                unique students) ready
              </div>
              {parsed.errors.length > 0 && (
                <div style={{ marginTop: '4px' }}>
                  {parsed.errors.slice(0, 3).map((err, i) => (
                    <div key={i}>{err}</div>
                  ))}
                  {parsed.errors.length > 3 && (
                    <div>+{parsed.errors.length - 3} more warnings</div>
                  )}
                </div>
              )}
            </div>
          )}

          <div className="roster-actions-row">
            <button
              type="button"
              className="btn-primary"
              disabled={busy}
              onClick={handleImport}
            >
              {busy ? 'Importing…' : 'Import to Roster'}
            </button>
            <button
              type="button"
              className="btn-ghost"
              disabled={busy}
              onClick={() => {
                setCsvText(SAMPLE_SIS_CSV);
                setImportFeedback(null);
              }}
            >
              Load Sample SIS CSV
            </button>
          </div>

          {importFeedback && (
            <div
              className={`roster-feedback ${
                importFeedback.isError ? 'is-error' : ''
              }`}
            >
              {importFeedback.message}
            </div>
          )}
        </section>

        <section className="roster-panel" aria-labelledby="students-heading">
          <div className="roster-toolbar">
            <div>
              <h2
                id="students-heading"
                className="serif-heading roster-panel-title"
              >
                Enrolled Students ({roster.length})
              </h2>
              <p className="roster-help" style={{ marginBottom: 0 }}>
                Click any course pill to cycle{' '}
                <strong>None → Current → Past</strong>.
              </p>
            </div>

            <input
              type="search"
              className="form-input"
              style={{ width: '240px' }}
              placeholder="Search name, ID, or email..."
              aria-label="Filter students"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>

          <form className="quick-add-row" onSubmit={handleQuickAdd}>
            <input
              type="text"
              className="form-input"
              placeholder="Student ID"
              aria-label="Student ID"
              value={newStudentId}
              onChange={(e) => setNewStudentId(e.target.value)}
            />
            <input
              type="text"
              className="form-input"
              placeholder="Full name"
              aria-label="Student name"
              value={newName}
              onChange={(e) => setNewName(e.target.value)}
            />
            <input
              type="email"
              className="form-input"
              placeholder="first.last@patelhs.org"
              aria-label="Student email"
              value={newEmail}
              onChange={(e) => setNewEmail(e.target.value)}
            />
            <select
              className="form-select"
              aria-label="Course to assign"
              value={newCourseId}
              onChange={(e) => setNewCourseId(e.target.value)}
            >
              {COURSES.map((course) => (
                <option key={course.id} value={course.id}>
                  {course.shortName}
                </option>
              ))}
            </select>
            <button type="submit" className="btn-primary" disabled={busy}>
              + Add
            </button>
          </form>

          <div className="roster-table-wrap">
            <table className="roster-table">
              <thead>
                <tr>
                  <th>Student &amp; Saved Email(s)</th>
                  <th>Course Access (Click to Toggle)</th>
                  <th>Summary</th>
                  <th aria-label="Actions" />
                </tr>
              </thead>
              <tbody>
                {loading ? (
                  <tr>
                    <td colSpan={4} className="empty-state">
                      Loading roster from Firestore…
                    </td>
                  </tr>
                ) : filteredRoster.length === 0 ? (
                  <tr>
                    <td colSpan={4} className="empty-state">
                      {roster.length === 0
                        ? 'No students in Firestore yet. Upload your SIS CSV on the left to get started.'
                        : 'No matching students in roster.'}
                    </td>
                  </tr>
                ) : (
                  filteredRoster.map((entry) => {
                    const currentLabels = entry.currentCourses
                      .map((id) => COURSES_BY_ID[id]?.shortName)
                      .filter(Boolean);
                    const pastLabels = entry.pastCourses
                      .map((id) => COURSES_BY_ID[id]?.shortName)
                      .filter(Boolean);

                    return (
                      <tr key={entry.studentId}>
                        <td>
                          <div className="roster-student-name">
                            {entry.name}
                          </div>
                          <div className="roster-student-email">
                            ID: {entry.studentId}
                            {entry.grade ? ` · Gr ${entry.grade}` : ''}
                          </div>
                          <div className="roster-student-email">
                            {entry.linkedEmails.join(', ') || 'No email linked'}
                          </div>
                        </td>
                        <td>
                          <div className="course-chip-group">
                            {COURSES.map((course) => {
                              const status = entry.currentCourses.includes(
                                course.id
                              )
                                ? 'current'
                                : entry.pastCourses.includes(course.id)
                                  ? 'past'
                                  : 'none';
                              return (
                                <button
                                  key={course.id}
                                  type="button"
                                  data-course={course.id}
                                  disabled={busy}
                                  className={`course-toggle-chip ${
                                    status === 'current'
                                      ? 'is-current'
                                      : status === 'past'
                                        ? 'is-past'
                                        : ''
                                  }`}
                                  title={`${course.name}: ${STATUS_LABEL[status]}. Click to cycle.`}
                                  onClick={() =>
                                    handleCycleCourseStatus(entry, course.id)
                                  }
                                >
                                  <span
                                    className="course-dot"
                                    aria-hidden="true"
                                  />
                                  <span>{course.shortName}</span>
                                  {status !== 'none' && (
                                    <span>({STATUS_LABEL[status]})</span>
                                  )}
                                </button>
                              );
                            })}
                          </div>
                        </td>
                        <td
                          style={{
                            fontSize: '0.78rem',
                            color: 'var(--ink-secondary)',
                          }}
                        >
                          <div>
                            <strong>Current:</strong>{' '}
                            {currentLabels.length > 0
                              ? currentLabels.join(', ')
                              : 'None'}
                          </div>
                          <div>
                            <strong>Past:</strong>{' '}
                            {pastLabels.length > 0
                              ? pastLabels.join(', ')
                              : 'None'}
                          </div>
                        </td>
                        <td>
                          <button
                            type="button"
                            className="btn-ghost"
                            disabled={busy}
                            onClick={() => handleRemove(entry)}
                          >
                            Remove
                          </button>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </section>
      </div>
    </main>
  );
}

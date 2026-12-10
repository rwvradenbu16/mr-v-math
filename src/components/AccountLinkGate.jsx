import { useState } from 'react';
import { useAuth } from '../firebase/AuthContext.jsx';
import {
  cancelJoinRequest,
  submitJoinRequest,
} from '../firebase/rosterService.js';

export default function AccountLinkGate() {
  const { user, pendingRequest, dbError, refreshRoster, signOut } = useAuth();
  const [studentId, setStudentId] = useState(pendingRequest?.studentId || '');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const handleSubmit = async (e) => {
    e.preventDefault();
    const cleaned = studentId.trim();
    if (!cleaned || cleaned.length < 4) {
      setError('Please enter your full school Student ID.');
      return;
    }
    setError('');
    setBusy(true);
    try {
      await submitJoinRequest({
        email: user.email,
        displayName: user.displayName,
        studentId: cleaned,
      });
      await refreshRoster();
    } catch (err) {
      setError(
        err?.code === 'permission-denied'
          ? 'Unable to save request right now. Please ask Mr. V. to verify Firestore Security Rules.'
          : err?.message || 'Unable to submit request. Please try again.'
      );
    } finally {
      setBusy(false);
    }
  };

  const handleCancel = async () => {
    setError('');
    setBusy(true);
    try {
      await cancelJoinRequest(user.email);
      await refreshRoster();
    } catch (err) {
      setError(err?.message || 'Unable to update request right now.');
    } finally {
      setBusy(false);
    }
  };

  const handleCheckStatus = async () => {
    setError('');
    setBusy(true);
    try {
      await refreshRoster();
    } finally {
      setBusy(false);
    }
  };

  return (
    <main className="page-container">
      <section
        className="access-denied-card"
        aria-labelledby="account-link-title"
      >
        <p className="signin-eyebrow">Account Verification</p>
        {pendingRequest ? (
          <>
            <h1
              id="account-link-title"
              className="serif-heading access-denied-title"
            >
              Approval Pending
            </h1>
            <p className="access-denied-text">
              Your request to join with <strong>{user.email}</strong> (Student
              ID <code>{pendingRequest.studentId}</code>) has been sent to Mr. V.
            </p>
            <p className="access-denied-hint">
              Once Mr. V. approves your request, this Google email will be saved
              to your class roster profile and your current &amp; past courses
              will unlock automatically.
            </p>
            {(error || dbError) && (
              <div
                className="roster-feedback is-error"
                style={{ marginBottom: '12px', marginTop: 0 }}
              >
                {error || dbError}
              </div>
            )}
            <div className="roster-actions-row">
              <button
                type="button"
                className="btn-primary"
                disabled={busy}
                onClick={handleCheckStatus}
              >
                {busy ? 'Checking…' : 'Check Approval Status'}
              </button>
              <button
                type="button"
                className="btn-ghost"
                disabled={busy}
                onClick={handleCancel}
              >
                Edit Student ID
              </button>
              <button type="button" className="btn-ghost" onClick={signOut}>
                Sign out
              </button>
            </div>
          </>
        ) : (
          <>
            <h1
              id="account-link-title"
              className="serif-heading access-denied-title"
            >
              Link Your Student ID
            </h1>
            <p className="access-denied-text">
              We signed you in as <strong>{user.email}</strong>, but we couldn&rsquo;t
              automatically match that address to Mr. V.&rsquo;s class roster.
            </p>
            <p className="access-denied-hint">
              Enter your Student ID below to send a one-time join request to Mr.
              V. Once approved, your school email will be saved to your profile.
            </p>

            <form onSubmit={handleSubmit}>
              <div className="form-field">
                <label htmlFor="student-id-input" className="form-label">
                  School Student ID
                </label>
                <input
                  id="student-id-input"
                  type="text"
                  inputMode="numeric"
                  className="form-input"
                  placeholder="Enter your Student ID"
                  value={studentId}
                  onChange={(e) => setStudentId(e.target.value)}
                  required
                />
              </div>

              {(error || dbError) && (
                <div
                  className="roster-feedback is-error"
                  style={{ marginBottom: '12px', marginTop: 0 }}
                >
                  {error || dbError}
                </div>
              )}

              <div className="roster-actions-row">
                <button type="submit" className="btn-primary" disabled={busy}>
                  {busy ? 'Sending…' : 'Request Access'}
                </button>
                <button type="button" className="btn-ghost" onClick={signOut}>
                  Sign out
                </button>
              </div>
            </form>
          </>
        )}
      </section>
    </main>
  );
}

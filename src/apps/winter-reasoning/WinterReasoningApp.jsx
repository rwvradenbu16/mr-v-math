import { useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useAuth } from '../../firebase/AuthContext.jsx';
import StudentGameView from './StudentGameView.jsx';
import TeacherConsole from './TeacherConsole.jsx';
import './winterReasoning.css';

function getOrCreateGuestKey() {
  try {
    let id = window.sessionStorage.getItem('wr_guest_id');
    if (!id) {
      id = `guest_${Math.random().toString(36).slice(2, 10)}`;
      window.sessionStorage.setItem('wr_guest_id', id);
    }
    return id;
  } catch {
    return `guest_${Math.random().toString(36).slice(2, 10)}`;
  }
}

export default function WinterReasoningApp({ course }) {
  const { user, studentRecord, isTeacher } = useAuth();
  const [searchParams] = useSearchParams();
  const rawAs = searchParams.get('as') || '';
  const testAs = isTeacher && /^p[1-8]$/.test(rawAs) ? rawAs : '';

  const [mode, setMode] = useState('teacher');

  const playerIdentity = useMemo(() => {
    if (testAs) {
      return {
        key: `test_${testAs}`,
        email: `test-${testAs}@test.local`,
        name: `Test ${testAs.toUpperCase()}`,
        isGuest: false,
      };
    }
    if (user?.email) {
      const realName =
        studentRecord?.name ||
        user.displayName ||
        user.email.split('@')[0] ||
        'Student';
      return {
        key: `p_${user.uid}`,
        email: user.email.toLowerCase(),
        name: realName,
        isGuest: false,
      };
    }
    return {
      key: getOrCreateGuestKey(),
      email: '',
      name: '',
      isGuest: true,
    };
  }, [testAs, user, studentRecord]);

  if (isTeacher && !testAs && mode === 'teacher') {
    return (
      <TeacherConsole
        course={course}
        teacherEmail={user?.email || ''}
        onSwitchToStudent={() => setMode('student')}
      />
    );
  }

  return (
    <StudentGameView
      course={course}
      playerIdentity={playerIdentity}
      isTeacher={isTeacher}
      onSwitchToTeacher={
        isTeacher && !testAs ? () => setMode('teacher') : null
      }
      testAsLabel={testAs ? testAs.toUpperCase() : ''}
    />
  );
}

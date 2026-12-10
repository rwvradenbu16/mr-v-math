import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  serverTimestamp,
  setDoc,
  writeBatch,
} from 'firebase/firestore';
import { COURSES } from '../config/courses.js';
import { db, SCHOOL_DOMAIN } from './firebaseConfig.js';

const COURSE_ORDER = COURSES.map((c) => c.id);

const COURSE_EXACT_ALIASES = {
  'calc-ab': 'calc-ab',
  'ap calculus ab': 'calc-ab',
  'calculus ab': 'calc-ab',
  'calc ab': 'calc-ab',
  ab: 'calc-ab',
  precalc: 'precalc',
  'ap precalculus': 'precalc',
  precalculus: 'precalc',
  'ap precalc': 'precalc',
  'calc-bc': 'calc-bc',
  'ap calculus bc': 'calc-bc',
  'calculus bc': 'calc-bc',
  'calc bc': 'calc-bc',
  bc: 'calc-bc',
  'aice-ts': 'aice-ts',
  'aice thinking skills': 'aice-ts',
  'aice think skls': 'aice-ts',
  'thinking skills': 'aice-ts',
  aice: 'aice-ts',
};

function orderCourses(courseIds) {
  const unique = new Set(courseIds.filter((id) => COURSE_ORDER.includes(id)));
  return COURSE_ORDER.filter((id) => unique.has(id));
}

function cleanEmail(email) {
  return String(email || '').trim().toLowerCase();
}

function normalizeEntry(entry) {
  const currentCourses = orderCourses(entry.currentCourses || []);
  const pastCourses = orderCourses(
    (entry.pastCourses || []).filter((id) => !currentCourses.includes(id))
  );
  const predictedEmail = cleanEmail(entry.predictedEmail);
  const linkedSet = new Set(
    (entry.linkedEmails || []).map(cleanEmail).filter(Boolean)
  );
  if (predictedEmail) {
    linkedSet.add(predictedEmail);
  }

  return {
    studentId: String(entry.studentId || '').trim(),
    name: String(entry.name || '').trim() || 'Student',
    sortName: String(entry.sortName || entry.name || '').trim() || 'Student',
    grade: String(entry.grade || '').trim(),
    predictedEmail,
    linkedEmails: Array.from(linkedSet),
    currentCourses,
    pastCourses,
    periods:
      entry.periods && typeof entry.periods === 'object'
        ? { ...entry.periods }
        : {},
  };
}

function sortRosterEntries(entries) {
  return [...entries].sort((a, b) =>
    a.sortName.localeCompare(b.sortName, undefined, { sensitivity: 'base' })
  );
}

export function normalizeCourseId(raw) {
  if (!raw) return null;
  const cleaned = String(raw).trim().toLowerCase().replace(/\s+/g, ' ');
  if (COURSE_EXACT_ALIASES[cleaned]) {
    return COURSE_EXACT_ALIASES[cleaned];
  }
  if (cleaned.includes('calculus bc') || cleaned.includes('calc bc')) {
    return 'calc-bc';
  }
  if (cleaned.includes('calculus ab') || cleaned.includes('calc ab')) {
    return 'calc-ab';
  }
  if (cleaned.includes('precalculus') || cleaned.includes('precalc')) {
    return 'precalc';
  }
  if (
    cleaned.includes('aice think') ||
    cleaned.includes('thinking skills')
  ) {
    return 'aice-ts';
  }
  return null;
}

export function parseClassCell(rawClass) {
  const text = String(rawClass || '').trim();
  const courseId = normalizeCourseId(text);
  const periodMatch = text.match(/\)\s+(\d{1,2})\b/);
  return {
    courseId,
    period: periodMatch ? periodMatch[1] : '',
  };
}

export function predictSchoolEmail(
  firstMiddlePart,
  lastPart,
  domain = SCHOOL_DOMAIN
) {
  const firstWord =
    String(firstMiddlePart || '')
      .trim()
      .split(/\s+/)[0] || '';
  const firstToken = firstWord.toLowerCase().replace(/[^a-z0-9]/g, '');

  const cleanedLast = String(lastPart || '')
    .replace(/\b(jr\.?|sr\.?|ii|iii|iv|v)\b/gi, '')
    .trim();
  const lastToken = cleanedLast.toLowerCase().replace(/[^a-z0-9]/g, '');

  if (!firstToken || !lastToken) {
    return '';
  }
  return `${firstToken}.${lastToken}@${domain}`;
}

export function parseSisName(rawName) {
  const trimmed = String(rawName || '').trim();
  if (!trimmed) {
    return {
      name: 'Student',
      sortName: 'Student',
      predictedEmail: '',
    };
  }

  const commaIndex = trimmed.indexOf(',');
  if (commaIndex === -1) {
    const parts = trimmed.split(/\s+/);
    const first = parts[0] || '';
    const last = parts.slice(1).join(' ');
    return {
      name: trimmed,
      sortName: trimmed,
      predictedEmail: predictSchoolEmail(first, last),
    };
  }

  const lastPart = trimmed.slice(0, commaIndex).trim();
  const firstMiddlePart = trimmed.slice(commaIndex + 1).trim();
  const firstName = firstMiddlePart.split(/\s+/)[0] || '';
  const cleanLastDisplay = lastPart.replace(/,\s*$/, '').trim();
  const displayName = [firstName, cleanLastDisplay].filter(Boolean).join(' ');

  return {
    name: displayName || trimmed,
    sortName: trimmed,
    predictedEmail: predictSchoolEmail(firstMiddlePart, lastPart),
  };
}

export function getAccessibleCourseIds(entry) {
  if (!entry) return [];
  return orderCourses([
    ...(entry.currentCourses || []),
    ...(entry.pastCourses || []),
  ]);
}

function splitCsvLine(line) {
  if (line.includes('\t')) {
    return line.split('\t').map((cell) => cell.trim());
  }
  const cells = [];
  let current = '';
  let inQuotes = false;

  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') {
        current += '"';
        i++;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (ch === ',' && !inQuotes) {
      cells.push(current.trim());
      current = '';
    } else {
      current += ch;
    }
  }
  cells.push(current.trim());
  return cells;
}

export function parseRosterCsv(text, defaultCourseId = '') {
  const cleanedText = String(text || '').replace(/^\uFEFF/, '');
  const lines = cleanedText
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean);

  if (lines.length === 0) {
    return {
      format: 'simple',
      validRows: [],
      errors: [],
      uniqueStudentCount: 0,
    };
  }

  const firstCells = splitCsvLine(lines[0]).map((c) => c.toLowerCase());
  const classCol = firstCells.findIndex((c) => c === 'class' || c === 'course');
  const studentIdCol = firstCells.findIndex(
    (c) => c === 'student id' || c === 'studentid' || c === 'id'
  );
  const nameCol = firstCells.findIndex(
    (c) => c.includes('last, first') || c === 'name' || c === 'student name'
  );
  const gradeCol = firstCells.findIndex((c) => c === 'grade');

  const isSisFormat = classCol !== -1 && studentIdCol !== -1;
  const validRows = [];
  const errors = [];
  const uniqueKeys = new Set();

  if (isSisFormat) {
    lines.slice(1).forEach((line, idx) => {
      const lineNum = idx + 2;
      const cols = splitCsvLine(line);
      const rawClass = cols[classCol] || '';
      const rawName = nameCol !== -1 ? cols[nameCol] || '' : '';
      const studentId = (cols[studentIdCol] || '').trim();
      const grade = gradeCol !== -1 ? (cols[gradeCol] || '').trim() : '';

      if (!studentId) {
        errors.push(`Line ${lineNum}: missing Student ID`);
        return;
      }

      const { courseId, period } = parseClassCell(rawClass);
      if (!courseId) {
        errors.push(
          `Line ${lineNum} (ID ${studentId}): unrecognized class "${rawClass}"`
        );
        return;
      }

      const parsedName = parseSisName(rawName);
      uniqueKeys.add(studentId);
      validRows.push({
        format: 'sis',
        studentId,
        name: parsedName.name,
        sortName: parsedName.sortName,
        grade,
        courseId,
        period,
        predictedEmail: parsedName.predictedEmail,
      });
    });

    return {
      format: 'sis',
      validRows,
      errors,
      uniqueStudentCount: uniqueKeys.size,
    };
  }

  lines.forEach((line, index) => {
    const cols = splitCsvLine(line);
    if (cols.length === 0) return;

    const firstColLower = (cols[0] || '').toLowerCase();
    if (
      index === 0 &&
      (firstColLower === 'email' ||
        firstColLower === 'student email' ||
        firstColLower === 'e-mail')
    ) {
      return;
    }

    const email = cleanEmail(cols[0]);
    const name = (cols[1] || '').trim();
    const rawCourse = cols[2] || defaultCourseId;
    const courseId = normalizeCourseId(rawCourse);

    if (!email || !email.includes('@') || !email.includes('.')) {
      errors.push(`Line ${index + 1}: invalid email "${cols[0] || ''}"`);
      return;
    }

    if (!courseId) {
      errors.push(
        `Line ${index + 1} (${email}): unrecognized course "${rawCourse || 'missing'}"`
      );
      return;
    }

    uniqueKeys.add(email);
    validRows.push({
      format: 'simple',
      studentId: '',
      email,
      name: name || email.split('@')[0],
      sortName: name || email.split('@')[0],
      grade: '',
      courseId,
      period: '',
      predictedEmail: email,
    });
  });

  return {
    format: 'simple',
    validRows,
    errors,
    uniqueStudentCount: uniqueKeys.size,
  };
}

/* Firestore Helpers */
async function commitBatchedOps(ops) {
  const CHUNK_SIZE = 400;
  for (let i = 0; i < ops.length; i += CHUNK_SIZE) {
    const batch = writeBatch(db);
    const slice = ops.slice(i, i + CHUNK_SIZE);
    for (const op of slice) {
      if (op.type === 'delete') {
        batch.delete(op.ref);
      } else {
        batch.set(op.ref, op.data);
      }
    }
    await batch.commit();
  }
}

function buildStudentDocPayload(entry) {
  return {
    studentId: entry.studentId,
    name: entry.name,
    sortName: entry.sortName,
    grade: entry.grade,
    predictedEmail: entry.predictedEmail,
    linkedEmails: entry.linkedEmails,
    currentCourses: entry.currentCourses,
    pastCourses: entry.pastCourses,
    periods: entry.periods,
    updatedAt: serverTimestamp(),
  };
}

function buildEmailIndexOps(entry, previousLinkedEmails = []) {
  const ops = [];
  const enrolledCourses = orderCourses([
    ...(entry.currentCourses || []),
    ...(entry.pastCourses || []),
  ]);

  for (const email of entry.linkedEmails) {
    ops.push({
      type: 'set',
      ref: doc(db, 'emailIndex', email),
      data: {
        studentId: entry.studentId,
        name: entry.name,
        currentCourses: entry.currentCourses,
        pastCourses: entry.pastCourses,
        enrolledCourses,
        updatedAt: serverTimestamp(),
      },
    });
  }

  for (const oldEmail of previousLinkedEmails) {
    if (!entry.linkedEmails.includes(oldEmail)) {
      ops.push({
        type: 'delete',
        ref: doc(db, 'emailIndex', oldEmail),
      });
    }
  }

  return ops;
}

export async function fetchStudentAccessByEmail(email) {
  const target = cleanEmail(email);
  if (!target) return null;
  const snap = await getDoc(doc(db, 'emailIndex', target));
  if (!snap.exists()) return null;
  const data = snap.data();
  const currentCourses = orderCourses(data.currentCourses || []);
  const pastCourses = orderCourses(
    (data.pastCourses || []).filter((id) => !currentCourses.includes(id))
  );
  return {
    studentId: data.studentId || '',
    name: data.name || 'Student',
    currentCourses,
    pastCourses,
    enrolledCourses: orderCourses([
      ...(data.enrolledCourses || []),
      ...currentCourses,
      ...pastCourses,
    ]),
  };
}

export async function fetchRoster() {
  const snap = await getDocs(collection(db, 'students'));
  const list = snap.docs.map((d) =>
    normalizeEntry({ studentId: d.id, ...d.data() })
  );
  return sortRosterEntries(list);
}

export async function fetchJoinRequests() {
  const snap = await getDocs(collection(db, 'joinRequests'));
  const list = snap.docs.map((d) => ({
    email: d.id,
    ...d.data(),
  }));
  return list.sort((a, b) =>
    String(b.requestedAt || '').localeCompare(String(a.requestedAt || ''))
  );
}

export async function fetchJoinRequestByEmail(email) {
  const target = cleanEmail(email);
  if (!target) return null;
  const snap = await getDoc(doc(db, 'joinRequests', target));
  if (!snap.exists()) return null;
  const data = snap.data();
  return data.status === 'pending' ? { email: snap.id, ...data } : null;
}

export async function submitJoinRequest({ email, displayName, studentId }) {
  const cleanMail = cleanEmail(email);
  const cleanId = String(studentId || '').trim();
  const payload = {
    email: cleanMail,
    displayName: String(displayName || '').trim() || cleanMail,
    studentId: cleanId,
    status: 'pending',
    requestedAt: new Date().toISOString(),
  };
  await setDoc(doc(db, 'joinRequests', cleanMail), payload);
  return payload;
}

export async function cancelJoinRequest(email) {
  const cleanMail = cleanEmail(email);
  if (!cleanMail) return;
  await deleteDoc(doc(db, 'joinRequests', cleanMail));
}

export async function declineJoinRequest(email) {
  return cancelJoinRequest(email);
}

export async function importRosterRows(
  validRows,
  { archivePreviousCurrent = false } = {},
  existingRoster = null
) {
  const baseRoster = existingRoster
    ? existingRoster.map(normalizeEntry)
    : await fetchRoster();

  const byStudentId = new Map();
  const byEmail = new Map();

  for (const entry of baseRoster) {
    if (entry.studentId) {
      byStudentId.set(entry.studentId, entry);
    }
    for (const email of entry.linkedEmails) {
      byEmail.set(email, entry);
    }
  }

  const archivedKeys = new Set();
  const touchedStudents = new Map();

  for (const row of validRows) {
    const emailKey = cleanEmail(row.email || row.predictedEmail);
    let existing =
      (row.studentId && byStudentId.get(row.studentId)) ||
      (emailKey && byEmail.get(emailKey)) ||
      null;

    const keyForArchive = row.studentId || emailKey;

    if (!existing) {
      const generatedId =
        row.studentId ||
        `ext-${emailKey.replace(/[^a-z0-9]/g, '').slice(0, 12)}`;
      existing = normalizeEntry({
        studentId: generatedId,
        name: row.name,
        sortName: row.sortName,
        grade: row.grade,
        predictedEmail: row.predictedEmail || emailKey,
        linkedEmails: emailKey ? [emailKey] : [],
        currentCourses: [],
        pastCourses: [],
        periods: {},
      });
      baseRoster.push(existing);
      byStudentId.set(existing.studentId, existing);
      if (emailKey) byEmail.set(emailKey, existing);
    }

    if (archivePreviousCurrent && !archivedKeys.has(keyForArchive)) {
      existing.pastCourses = orderCourses([
        ...existing.pastCourses,
        ...existing.currentCourses,
      ]);
      existing.currentCourses = [];
      archivedKeys.add(keyForArchive);
    }

    if (row.name) existing.name = row.name;
    if (row.sortName) existing.sortName = row.sortName;
    if (row.grade) existing.grade = row.grade;
    if (row.predictedEmail && !existing.predictedEmail) {
      existing.predictedEmail = row.predictedEmail;
    }
    if (emailKey && !existing.linkedEmails.includes(emailKey)) {
      existing.linkedEmails.push(emailKey);
      byEmail.set(emailKey, existing);
    }

    existing.pastCourses = existing.pastCourses.filter(
      (id) => id !== row.courseId
    );
    existing.currentCourses = orderCourses([
      ...existing.currentCourses,
      row.courseId,
    ]);
    if (row.period) {
      existing.periods = { ...existing.periods, [row.courseId]: row.period };
    }

    touchedStudents.set(existing.studentId, normalizeEntry(existing));
  }

  const ops = [];
  for (const student of touchedStudents.values()) {
    ops.push({
      type: 'set',
      ref: doc(db, 'students', student.studentId),
      data: buildStudentDocPayload(student),
    });
    ops.push(...buildEmailIndexOps(student));
  }

  await commitBatchedOps(ops);
  return sortRosterEntries(baseRoster.map(normalizeEntry));
}

export async function approveJoinRequest(email, overrideStudentId = '') {
  const cleanMail = cleanEmail(email);
  const targetId = String(overrideStudentId || '').trim();

  if (!targetId) {
    return { approved: false, error: 'Missing Student ID to match.' };
  }

  const studentRef = doc(db, 'students', targetId);
  const snap = await getDoc(studentRef);
  if (!snap.exists()) {
    return {
      approved: false,
      error: `No roster student found with Student ID "${targetId}". Upload the class roster CSV or add the student first.`,
    };
  }

  const current = normalizeEntry({ studentId: snap.id, ...snap.data() });
  const updated = normalizeEntry({
    ...current,
    linkedEmails: Array.from(new Set([...current.linkedEmails, cleanMail])),
  });

  const ops = [
    {
      type: 'set',
      ref: studentRef,
      data: buildStudentDocPayload(updated),
    },
    ...buildEmailIndexOps(updated),
    {
      type: 'delete',
      ref: doc(db, 'joinRequests', cleanMail),
    },
  ];

  await commitBatchedOps(ops);
  return { approved: true, student: updated };
}

export async function setStudentCourseStatus(entry, courseId, status) {
  let currentCourses = entry.currentCourses.filter((id) => id !== courseId);
  let pastCourses = entry.pastCourses.filter((id) => id !== courseId);

  if (status === 'current') {
    currentCourses = [...currentCourses, courseId];
  } else if (status === 'past') {
    pastCourses = [...pastCourses, courseId];
  }

  const updated = normalizeEntry({
    ...entry,
    currentCourses,
    pastCourses,
  });

  const ops = [
    {
      type: 'set',
      ref: doc(db, 'students', updated.studentId),
      data: buildStudentDocPayload(updated),
    },
    ...buildEmailIndexOps(updated),
  ];

  await commitBatchedOps(ops);
  return updated;
}

export async function upsertStudent(
  {
    studentId,
    email,
    name,
    grade = '',
    currentCourses = [],
    pastCourses = [],
  },
  existingRoster = null
) {
  const cleanId = String(studentId || '').trim();
  const cleanMail = cleanEmail(email);
  const roster = existingRoster
    ? existingRoster.map(normalizeEntry)
    : await fetchRoster();

  const idx = roster.findIndex(
    (entry) =>
      (cleanId && entry.studentId === cleanId) ||
      (cleanMail && entry.linkedEmails.includes(cleanMail))
  );

  let savedEntry;
  if (idx >= 0) {
    const current = roster[idx];
    const mergedEmails = Array.from(
      new Set([...current.linkedEmails, cleanMail].filter(Boolean))
    );
    savedEntry = normalizeEntry({
      ...current,
      name: name || current.name,
      grade: grade || current.grade,
      linkedEmails: mergedEmails,
      currentCourses: orderCourses([
        ...current.currentCourses,
        ...currentCourses,
      ]),
      pastCourses: orderCourses([...current.pastCourses, ...pastCourses]),
    });
    roster[idx] = savedEntry;
  } else {
    savedEntry = normalizeEntry({
      studentId:
        cleanId || `manual-${Math.floor(100000 + Math.random() * 900000)}`,
      name: name || (cleanMail ? cleanMail.split('@')[0] : 'Student'),
      sortName: name || (cleanMail ? cleanMail.split('@')[0] : 'Student'),
      grade,
      predictedEmail: cleanMail,
      linkedEmails: cleanMail ? [cleanMail] : [],
      currentCourses,
      pastCourses,
    });
    roster.unshift(savedEntry);
  }

  const ops = [
    {
      type: 'set',
      ref: doc(db, 'students', savedEntry.studentId),
      data: buildStudentDocPayload(savedEntry),
    },
    ...buildEmailIndexOps(savedEntry),
  ];

  await commitBatchedOps(ops);
  return sortRosterEntries(roster);
}

export async function removeStudent(entry) {
  const ops = [
    {
      type: 'delete',
      ref: doc(db, 'students', entry.studentId),
    },
    ...entry.linkedEmails.map((email) => ({
      type: 'delete',
      ref: doc(db, 'emailIndex', email),
    })),
  ];

  await commitBatchedOps(ops);
}

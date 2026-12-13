/**
 * Zero-dependency browser + Node .xlsx parser for Winter Reasoning exports.
 * Extracts Sessions, Rooms, Responses, and Scores tabs without external libraries.
 */

const textDecoder = new TextDecoder('utf-8');

async function inflateDeflateRaw(bytes) {
  const stream = new Blob([bytes])
    .stream()
    .pipeThrough(new DecompressionStream('deflate-raw'));
  const buf = await new Response(stream).arrayBuffer();
  return new Uint8Array(buf);
}

function readZipEntries(arrayBuffer) {
  const bytes = new Uint8Array(arrayBuffer);
  const dv = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);

  // Locate End of Central Directory (0x06054b50)
  let eocd = -1;
  const minPos = Math.max(0, bytes.length - 65557);
  for (let i = bytes.length - 22; i >= minPos; i--) {
    if (dv.getUint32(i, true) === 0x06054b50) {
      eocd = i;
      break;
    }
  }
  if (eocd < 0) {
    throw new Error('This file does not appear to be a valid .xlsx workbook.');
  }

  const entryCount = dv.getUint16(eocd + 10, true);
  const cdOffset = dv.getUint32(eocd + 16, true);

  const entries = new Map();
  let off = cdOffset;
  for (let idx = 0; idx < entryCount; idx++) {
    if (dv.getUint32(off, true) !== 0x02014b50) {
      throw new Error('Corrupt ZIP central directory in .xlsx file.');
    }
    const method = dv.getUint16(off + 10, true);
    const compSize = dv.getUint32(off + 20, true);
    const uncompSize = dv.getUint32(off + 24, true);
    const nameLen = dv.getUint16(off + 28, true);
    const extraLen = dv.getUint16(off + 30, true);
    const commentLen = dv.getUint16(off + 32, true);
    const localHeaderOffset = dv.getUint32(off + 42, true);

    const name = textDecoder.decode(
      bytes.subarray(off + 46, off + 46 + nameLen)
    );
    off += 46 + nameLen + extraLen + commentLen;

    entries.set(name, {
      name,
      method,
      compSize,
      uncompSize,
      localHeaderOffset,
    });
  }

  return { bytes, dv, entries };
}

async function readZipText(zip, path) {
  const entry = zip.entries.get(path);
  if (!entry) return null;

  const lh = entry.localHeaderOffset;
  if (zip.dv.getUint32(lh, true) !== 0x04034b50) {
    throw new Error(`Invalid local header for ${path}.`);
  }
  const lNameLen = zip.dv.getUint16(lh + 26, true);
  const lExtraLen = zip.dv.getUint16(lh + 28, true);
  const dataStart = lh + 30 + lNameLen + lExtraLen;
  const rawSlice = zip.bytes.subarray(dataStart, dataStart + entry.compSize);

  let outBytes;
  if (entry.method === 0) {
    outBytes = rawSlice;
  } else if (entry.method === 8) {
    outBytes = await inflateDeflateRaw(rawSlice);
  } else {
    throw new Error(`Unsupported ZIP compression method (${entry.method}).`);
  }
  return textDecoder.decode(outBytes);
}

function decodeXml(str) {
  return String(str || '').replace(
    /&(#x[0-9a-fA-F]+|#\d+|amp|lt|gt|quot|apos);/g,
    (_, entity) => {
      if (entity === 'amp') return '&';
      if (entity === 'lt') return '<';
      if (entity === 'gt') return '>';
      if (entity === 'quot') return '"';
      if (entity === 'apos') return "'";
      if (entity.startsWith('#x')) {
        return String.fromCodePoint(parseInt(entity.slice(2), 16));
      }
      return String.fromCodePoint(parseInt(entity.slice(1), 10));
    }
  );
}

function getAttr(attrText, attrName) {
  const re = new RegExp(`(?:^|\\s)${attrName}\\s*=\\s*"([^"]*)"`);
  const m = attrText.match(re);
  return m ? decodeXml(m[1]) : '';
}

function parseSharedStrings(xml) {
  if (!xml) return [];
  const out = [];
  const siRe = /<si\b[^>]*>([\s\S]*?)<\/si>|<si\b[^>]*\/>/g;
  let m;
  while ((m = siRe.exec(xml)) !== null) {
    const inner = m[1] || '';
    const tRe = /<t\b[^>]*>([\s\S]*?)<\/t>/g;
    let tm;
    let combined = '';
    while ((tm = tRe.exec(inner)) !== null) {
      combined += decodeXml(tm[1]);
    }
    out.push(combined);
  }
  return out;
}

function colRefToIndex(ref) {
  const m = String(ref || '').match(/^([A-Z]+)/);
  if (!m) return 0;
  let idx = 0;
  for (let i = 0; i < m[1].length; i++) {
    idx = idx * 26 + (m[1].charCodeAt(i) - 64);
  }
  return idx - 1;
}

function parseWorksheetRows(xml, sharedStrings) {
  if (!xml) return [];
  const rows = [];
  const rowRe = /<row\b[^>]*>([\s\S]*?)<\/row>/g;
  let rm;
  while ((rm = rowRe.exec(xml)) !== null) {
    const rowInner = rm[1];
    const cellRe = /<c\b([^>]*?)(?:\/>|>([\s\S]*?)<\/c>)/g;
    const vals = {};
    let maxCol = -1;
    let cm;
    while ((cm = cellRe.exec(rowInner)) !== null) {
      const attrs = cm[1] || '';
      const inner = cm[2] || '';
      const ref = getAttr(attrs, 'r');
      const ci = colRefToIndex(ref);
      const t = getAttr(attrs, 't');

      let val = '';
      if (t === 'inlineStr') {
        const tRe = /<t\b[^>]*>([\s\S]*?)<\/t>/g;
        let tm;
        while ((tm = tRe.exec(inner)) !== null) {
          val += decodeXml(tm[1]);
        }
      } else {
        const vm = inner.match(/<v\b[^>]*>([\s\S]*?)<\/v>/);
        const raw = vm ? vm[1] : '';
        if (t === 's' && raw !== '') {
          val = sharedStrings[Number(raw)] ?? '';
        } else if (t === 'str') {
          val = decodeXml(raw);
        } else if (t === 'b') {
          val = raw === '1';
        } else {
          val = raw;
        }
      }

      vals[ci] = val;
      if (ci > maxCol) maxCol = ci;
    }

    if (maxCol >= 0) {
      const arr = new Array(maxCol + 1).fill('');
      for (const [k, v] of Object.entries(vals)) {
        arr[Number(k)] = v;
      }
      rows.push(arr);
    }
  }
  return rows;
}

function parseSheetTargets(workbookXml, relsXml) {
  const relMap = {};
  const relRe = /<Relationship\b([^>]*?)\/?\s*>/g;
  let rm;
  while ((rm = relRe.exec(relsXml || '')) !== null) {
    const id = getAttr(rm[1], 'Id');
    const target = getAttr(rm[1], 'Target');
    if (id && target) {
      let clean = target.replace(/^\/+/, '');
      if (!clean.startsWith('xl/')) clean = `xl/${clean}`;
      relMap[id] = clean;
    }
  }

  const sheetMap = {};
  const shRe = /<sheet\b([^>]*?)\/?\s*>/g;
  let sm;
  while ((sm = shRe.exec(workbookXml || '')) !== null) {
    const name = getAttr(sm[1], 'name');
    const rid = getAttr(sm[1], 'r:id');
    if (name && rid && relMap[rid]) {
      sheetMap[name] = relMap[rid];
    }
  }
  return sheetMap;
}

function cleanNumStr(raw) {
  const s = String(raw ?? '').trim();
  if (!s) return '';
  if (/^-?\d+\.0+$/.test(s)) return s.replace(/\.0+$/, '');
  return s;
}

function toInt(raw, fallback = 0) {
  const n = Number(raw);
  return Number.isFinite(n) ? Math.round(n) : fallback;
}

function excelDateToMs(raw) {
  if (raw === '' || raw === null || raw === undefined) return Date.now();
  const n = Number(raw);
  if (Number.isFinite(n) && n > 20000) {
    return Math.round((n - 25569) * 86400 * 1000);
  }
  const parsed = Date.parse(String(raw));
  return Number.isFinite(parsed) ? parsed : Date.now();
}

function indexMap(headerRow) {
  const map = {};
  (headerRow || []).forEach((h, i) => {
    map[String(h || '').trim().toLowerCase()] = i;
  });
  return map;
}

export async function parseWinterSpreadsheet(arrayBuffer) {
  const zip = readZipEntries(arrayBuffer);
  const [workbookXml, relsXml, sharedXml] = await Promise.all([
    readZipText(zip, 'xl/workbook.xml'),
    readZipText(zip, 'xl/_rels/workbook.xml.rels'),
    readZipText(zip, 'xl/sharedStrings.xml'),
  ]);

  if (!workbookXml || !relsXml) {
    throw new Error('Missing workbook metadata in .xlsx file.');
  }

  const sheetPaths = parseSheetTargets(workbookXml, relsXml);
  const sharedStrings = parseSharedStrings(sharedXml);

  async function loadTab(name) {
    const p = sheetPaths[name];
    if (!p) return [];
    const xml = await readZipText(zip, p);
    return parseWorksheetRows(xml, sharedStrings);
  }

  const [sessRows, roomRows, respRows, scoreRows] = await Promise.all([
    loadTab('Sessions'),
    loadTab('Rooms'),
    loadTab('Responses'),
    loadTab('Scores'),
  ]);

  if (sessRows.length < 2) {
    throw new Error('No sessions found in the Sessions tab.');
  }

  const sessionsById = new Map();
  const roomSets = new Map();
  const logsMap = new Map();

  function ensureRoomSet(sid) {
    if (!roomSets.has(sid)) roomSets.set(sid, new Set());
    return roomSets.get(sid);
  }

  function ensureLog(sid, code, period = '') {
    const docId = `${sid}__${code}`;
    if (!logsMap.has(docId)) {
      logsMap.set(docId, {
        docId,
        sessionId: sid,
        period: String(period || ''),
        code,
        rounds: {},
        scores: {},
      });
    }
    return logsMap.get(docId);
  }

  // 1. Sessions
  const sh = indexMap(sessRows[0]);
  for (const r of sessRows.slice(1)) {
    const id = String(r[sh.sessionid ?? 0] || '').trim();
    if (!id) continue;
    const period = cleanNumStr(r[sh.period ?? 1]) || '1';
    const createdAtMs = excelDateToMs(r[sh.createdat ?? 2]);
    const rounds = toInt(r[sh.rounds ?? 3], 8);
    const order = String(r[sh.sourceorder ?? 4] || '')
      .split(',')
      .map((s) => cleanNumStr(s))
      .filter(Boolean);
    const w1 = toInt(r[sh.writesecs ?? 5], 120);
    const w2 = toInt(r[sh.writesecs2 ?? 6], 180);
    const vote = toInt(r[sh.votesecs ?? 7], 45);
    const gamesStarted = toInt(r[sh.gamesstarted ?? 9], 1);

    sessionsById.set(id, {
      id,
      period,
      rounds,
      timings: { w1, w2, vote },
      chars: 300,
      minPlayers: 3,
      maxPlayers: 8,
      showKeyPoints: true,
      order,
      rooms: [],
      status: 'Closed',
      gamesStarted,
      createdAtMs,
      importedFromGas: true,
    });
    ensureRoomSet(id);
  }

  // 2. Rooms
  if (roomRows.length > 1) {
    const rh = indexMap(roomRows[0]);
    for (const r of roomRows.slice(1)) {
      const code = String(r[rh.roomcode ?? 0] || '').trim().toUpperCase();
      const sid = String(r[rh.sessionid ?? 1] || '').trim();
      if (!code || !sid || !sessionsById.has(sid)) continue;
      ensureRoomSet(sid).add(code);
      ensureLog(sid, code, sessionsById.get(sid).period);
    }
  }

  // 3. Responses
  let responseCount = 0;
  if (respRows.length > 1) {
    const rph = indexMap(respRows[0]);
    for (const r of respRows.slice(1)) {
      const rid = String(r[rph.responseid ?? 0] || '').trim();
      const sid = String(r[rph.sessionid ?? 1] || '').trim();
      const code = String(r[rph.roomcode ?? 4] || '').trim().toUpperCase();
      if (!sid || !code) continue;

      const sess = sessionsById.get(sid);
      const period = cleanNumStr(r[rph.period ?? 2]) || sess?.period || '';
      const game = toInt(r[rph.game ?? 3], 1);
      const round = toInt(r[rph.roundingame ?? 5], 1);
      const cardId = cleanNumStr(r[rph.cardid ?? 6]);
      const area = String(r[rph.area ?? 7] || '').trim();
      const task = String(r[rph.task ?? 8] || '').trim();
      const email = String(r[rph.email ?? 9] || '').trim().toLowerCase();
      const name = String(r[rph.name ?? 10] || '').trim();
      const a = String(r[rph.responsea ?? 11] ?? '');
      const b = String(r[rph.responseb ?? 12] ?? '');
      const votes = toInt(r[rph.votes ?? 13], 0);
      const hiddenRaw = String(r[rph.hidden ?? 14] || '').trim().toUpperCase();
      const hidden = hiddenRaw === 'Y' || hiddenRaw === 'TRUE' || hiddenRaw === '1';
      const submittedAt = new Date(
        excelDateToMs(r[rph.submittedat ?? 15])
      ).toISOString();

      if (sess) ensureRoomSet(sid).add(code);
      const log = ensureLog(sid, code, period);
      const rk = `g${game}_r${round}`;
      if (!log.rounds[rk]) log.rounds[rk] = [];
      log.rounds[rk].push({
        rid,
        game,
        round,
        cardId,
        area,
        task,
        email,
        name,
        a,
        b,
        votes,
        hidden,
        submittedAt,
      });
      responseCount += 1;
    }
  }

  // 4. Scores
  let scoreCount = 0;
  if (scoreRows.length > 1) {
    const sch = indexMap(scoreRows[0]);
    for (const r of scoreRows.slice(1)) {
      const sid = String(r[sch.sessionid ?? 0] || '').trim();
      const code = String(r[sch.roomcode ?? 3] || '').trim().toUpperCase();
      if (!sid || !code) continue;

      const sess = sessionsById.get(sid);
      const period = cleanNumStr(r[sch.period ?? 1]) || sess?.period || '';
      const game = toInt(r[sch.game ?? 2], 1);
      const rank = toInt(r[sch.rank ?? 4], 1);
      const email = String(r[sch.email ?? 5] || '').trim().toLowerCase();
      const name = String(r[sch.name ?? 6] || '').trim();
      const score = toInt(r[sch.score ?? 7], 0);

      if (sess) ensureRoomSet(sid).add(code);
      const log = ensureLog(sid, code, period);
      const gk = `g${game}`;
      if (!log.scores[gk]) log.scores[gk] = [];
      log.scores[gk].push({
        game,
        rank,
        email,
        name,
        score,
      });
      scoreCount += 1;
    }
  }

  const sessions = Array.from(sessionsById.values()).map((s) => ({
    ...s,
    rooms: Array.from(roomSets.get(s.id) || []),
  }));

  const roomLogs = Array.from(logsMap.values());
  return {
    sessions,
    roomLogs,
    summary: {
      sessionCount: sessions.length,
      roomCount: roomLogs.length,
      responseCount,
      scoreCount,
    },
  };
}

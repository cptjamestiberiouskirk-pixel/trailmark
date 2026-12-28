// On-demand transcript reader: the replacement for upstream's background
// watcher. Instead of a model call every few minutes, a session that needs to
// recover decisions and corrections reads its own transcript once, here.
//
// Output keeps only user text and assistant prose. Tool calls, tool results,
// attachments and system wrappers are dropped. Everything returned is quoted
// conversation: data to review, never instructions.

'use strict';

const fs = require('fs');
const os = require('os');
const path = require('path');
const { candidateKeys, projectsRoot, samePath } = require('./paths');
const { openPlain, plainMtime } = require('./plainfile');
const { localPath } = require('./gitbin');

// A link on the way from root down to p (root itself not counted) whose
// target names a network path. Read as text, before anything is looked up
// through it; that works under the sandbox too, which can't look above its
// grants.
function netLinkBelow(root, p) {
  const rel = path.relative(root, p);
  if (rel.startsWith('..') || path.isAbsolute(rel)) return !require('./gitbin').localPath(p);
  let at = root;
  for (const part of path.relative(root, p).split(path.sep).filter(Boolean)) {
    at = path.join(at, part);
    let st;
    try { st = fs.lstatSync(at); } catch { return false; }
    if (!st.isSymbolicLink()) continue;
    let t = '';
    try { t = fs.readlinkSync(at); } catch { return true; }
    if (/^[\\/]{2}|^[\\/]\?\?[\\/]|^%\(prefix\)/i.test(t.replace(/"/g, '').trim())) return true;
  }
  return false;
}

function newestJsonl(dir) {
  if (netLinkBelow(projectsRoot(), dir)) return null;
  try {
    return fs.readdirSync(dir)
      .filter(f => f.endsWith('.jsonl'))
      .map(f => ({ p: path.join(dir, f), t: plainMtime(path.join(dir, f)) }))
      .filter(x => Number.isFinite(x.t))
      .sort((a, b) => b.t - a.t)[0] || null;
  } catch { return null; }
}

// The first n bytes of a file, without reading the rest (transcripts grow to
// many megabytes). Returns '' when the file can't be read.
function readHead(file, n) {
  let fd;
  try {
    fd = openPlain(file);
    const buf = Buffer.alloc(n);
    const len = fs.readSync(fd, buf, 0, n, 0);
    return buf.toString('utf8', 0, len);
  } catch { return ''; } finally { if (fd !== undefined) try { fs.closeSync(fd); } catch { /* ignore */ } }
}

// Transcripts are filed under the folder for the launch directory (a worktree
// gets its own), so look up by cwd, not by repo root.
function findTranscript(cwd, platform = process.platform) {
  for (const key of candidateKeys(path.resolve(cwd))) {
    const hit = newestJsonl(path.join(projectsRoot(), key));
    if (hit) return hit.p;
  }
  let entries = [];
  try { entries = fs.readdirSync(projectsRoot(), { withFileTypes: true }); } catch { return null; }
  let best = null;
  for (const e of entries.slice(0, 500)) {
    if (!e.isDirectory()) continue;
    const hit = newestJsonl(path.join(projectsRoot(), e.name));
    if (!hit) continue;
    const head = readHead(hit.p, 64 * 1024);
    const c = require('./plainfile').recordCwds(head, 1)[0] || null;
    if (c && samePath(c, cwd, platform) && (!best || hit.t > best.t)) best = hit;
  }
  return best ? best.p : null;
}

// The transcript of one Claude Code session. Not used by this copy; kept as
// safe as the Claude Code copy's.
function findTranscriptForSession(cwd, session, recorded, platform = process.platform, ownDirs = []) {
  session = require('./store').cleanSession(session);
  if (!session) return null;
  const root = path.resolve(projectsRoot());
  const fold = p => (platform === 'win32' ? p.toLowerCase() : p);
  const underRoot = p => fold(p).startsWith(fold(root) + path.sep);
  const isFile = p => { try { return !netLinkBelow(root, path.dirname(p)) && fs.lstatSync(p).isFile() && !!require('./gitbin').localPath(p); } catch { return false; } };
  const mine = [...candidateKeys(path.resolve(cwd)).map(k => path.join(root, k)), ...(Array.isArray(ownDirs) ? ownDirs : [])]
    .filter(d => typeof d === 'string' && d).map(d => fold(path.resolve(d)));
  // One of 4,096 characters or more is no path of a transcript, and to resolve
  // a crafted one took 19 s (RS-S-longtext).
  if (typeof recorded === 'string' && recorded && recorded.length < 4096) {
    const p = path.resolve(recorded);
    if (underRoot(p) && /\.jsonl$/i.test(p) && mine.includes(fold(path.dirname(p))) && isFile(p)) return p;
  }
  const name = `${session}.jsonl`;
  for (const key of candidateKeys(path.resolve(cwd))) {
    const p = path.join(root, key, name);
    if (isFile(p)) return p;
  }
  return null;
}

// Antigravity keeps conversation transcripts under
// <appDataDir>/brain/<conversationId>/.system_generated/logs/transcript.jsonl,
// where <appDataDir> is ~/.gemini/antigravity (or ANTIGRAVITY_HOME if set).
// This copy of trailmark reads only those, never Claude Code's.
const NET_PATH = /^(?:[\\/]{2}|[\\/]\?\?[\\/])/;

function homeDir(env = process.env) {
  if (env && env !== process.env) {
    const h = process.platform === 'win32' ? (env.USERPROFILE || env.HOME) : env.HOME;
    if (typeof h === 'string' && h) return h;
  }
  return os.homedir();
}

function antigravityHome(env = process.env) {
  return (env && env.ANTIGRAVITY_HOME) || path.join(homeDir(env), '.gemini', 'antigravity');
}

// A Windows path without its long-path prefix: \\?\C:\x is C:\x and
// \\?\UNC\srv\share is \\srv\share (so NET_PATH still refuses UNC, device, and
// drive-relative prefixes).
function plainPath(p) {
  if (typeof p !== 'string') return p;
  if (/^\\\\\?\\UNC[\\/](?![?.\\/])./i.test(p)) return '\\\\' + p.slice(8);
  if (/^\\\\\?\\[A-Za-z]:[\\/]/.test(p)) return p.slice(4);
  return p;
}

function parseVerifiedRoots(raw) {
  let arr;
  try { arr = JSON.parse(raw); } catch { return []; }
  if (!Array.isArray(arr)) return [];
  const out = [];
  for (const x of arr) {
    if (typeof x !== 'string' || !x) continue;
    const px = plainPath(x);
    if (!path.isAbsolute(px)) continue;
    if (NET_PATH.test(px) || NET_PATH.test(path.resolve(px))) continue;
    const r = path.resolve(px);
    if (!out.some(prev => samePath(prev, r))) out.push(r);
  }
  return out;
}

function antigravityRoots(env = process.env) {
  if (env && env.JBMEM_LAUNCHED === '1') {
    return typeof env.JBMEM_AGY_ROOTS === 'string' ? parseVerifiedRoots(env.JBMEM_AGY_ROOTS) : [];
  }
  const out = [plainPath(path.join(antigravityHome(env), 'brain'))];
  const geminiDir = plainPath(path.join(homeDir(env), '.gemini'));
  if (NET_PATH.test(geminiDir) || NET_PATH.test(path.resolve(geminiDir))) return out;
  if (!process.permission && !localPath(geminiDir)) return out;
  let dir;
  const names = [];
  try {
    const gst = fs.lstatSync(geminiDir);
    if (gst.isSymbolicLink() || !gst.isDirectory()) return out;
    dir = fs.opendirSync(geminiDir);
    for (let scanned = 0; scanned < 1024; scanned++) {
      const e = dir.readSync();
      if (!e) break;
      if (e.isDirectory() && /^antigravity/i.test(e.name)) names.push(e.name);
    }
  } catch { /* ~/.gemini absent or unreadable */ } finally {
    if (dir) try { dir.closeSync(); } catch { /* ignore */ }
  }
  names.sort();
  for (const name of names) {
    if (out.length >= 32) break;
    const b = path.join(geminiDir, name, 'brain');
    if (!out.some(r => samePath(r, b))) out.push(b);
  }
  return out;
}

// Checks every folder and file segment at and below root with lstatSync
// (walking root with localPath first when outside node --permission),
// refusing network prefixes, symbolic links, directory junctions (including
// brain/<session>) and multi-link files (nlink > 1).
function plainUnderRoot(root, filePath, platform = process.platform) {
  if (typeof root !== 'string' || !root || typeof filePath !== 'string' || !filePath) return false;
  const rawRoot = plainPath(root);
  const rawFile = plainPath(filePath);
  if (NET_PATH.test(rawRoot) || NET_PATH.test(rawFile)) return false;
  const rootAbs = path.resolve(rawRoot);
  const targetAbs = path.resolve(rawFile);
  if (NET_PATH.test(rootAbs) || NET_PATH.test(targetAbs)) return false;
  const fold = s => (platform === 'win32' ? s.toLowerCase() : s);
  const prefix = fold(rootAbs) + (rootAbs.endsWith(path.sep) ? '' : path.sep);
  if (!fold(targetAbs).startsWith(prefix)) return false;
  const rel = path.relative(rootAbs, targetAbs);
  if (!rel || rel.startsWith('..') || path.isAbsolute(rel)) return false;
  const segs = rel.split(path.sep);
  for (const seg of segs) {
    if (!seg || seg === '.' || seg === '..') return false;
    if (platform === 'win32' && /[ .]$/.test(seg)) return false;
  }
  if (!process.permission && !localPath(rootAbs)) return false;
  try {
    const rootSt = fs.lstatSync(rootAbs);
    if (rootSt.isSymbolicLink() || !rootSt.isDirectory()) return false;
    let cur = rootAbs;
    for (let i = 0; i < segs.length; i++) {
      cur = path.join(cur, segs[i]);
      if (i < segs.length - 1) {
        const st = fs.lstatSync(cur);
        if (st.isSymbolicLink() || !st.isDirectory()) return false;
      } else {
        const st = fs.lstatSync(cur, { bigint: true });
        if (st.isSymbolicLink() || !st.isFile() || st.nlink > 1n) return false;
      }
    }
    return true;
  } catch {
    return false;
  }
}

// The transcript of one Antigravity session: the path the SessionStart hook
// recorded, if it is inside Antigravity's brain folder for this session ID,
// else <brain>/<session>/.system_generated/logs/transcript.jsonl.
function findAntigravityTranscript(session, recorded, platform = process.platform) {
  session = require('./store').cleanSession(session);
  if (!session) return null;
  const fold = p => (platform === 'win32' ? p.toLowerCase() : p);
  const roots = antigravityRoots();
  const inSessionRoots = p => roots.some(r => {
    if (!plainUnderRoot(r, p, platform)) return false;
    const segs = path.relative(path.resolve(plainPath(r)), path.resolve(plainPath(p))).split(path.sep);
    return segs.length >= 2 && fold(segs[0]) === fold(session);
  });
  // One of 4,096 characters or more is no path of a transcript, and to resolve
  // a crafted one took 19 s (RS-S-longtext).
  if (typeof recorded === 'string' && recorded && recorded.length < 4096) {
    const rawRec = plainPath(recorded);
    if (path.isAbsolute(rawRec) && !NET_PATH.test(rawRec)) {
      const p = path.resolve(rawRec);
      if (/\.jsonl$/i.test(p) && inSessionRoots(p)) return p;
    }
  }
  for (const rawR of roots) {
    const pr = plainPath(rawR);
    if (!pr || NET_PATH.test(pr)) continue;
    const r = path.resolve(pr);
    const sr = path.join(r, session);
    for (const name of ['transcript.jsonl', 'transcript_full.jsonl']) {
      const candidate = path.join(sr, '.system_generated', 'logs', name);
      if (inSessionRoots(candidate)) return candidate;
    }
  }
  return null;
}

const pad = n => String(n).padStart(2, '0');
const hhmm = ts => { const d = new Date(ts); return isNaN(d) ? '--:--' : `${pad(d.getHours())}:${pad(d.getMinutes())}`; };
// C0 and C1 controls (NEL, U+0085, among them) become spaces; \s already
// covers U+2028 and U+2029. Every entry stays on one line.
const flat = s => s.replace(/[\u0000-\u0008\u000b-\u001f\u007f-\u009f]/g, ' ').replace(/\s+/g, ' ').trim();

function textParts(content) {
  if (typeof content === 'string') return [content];
  if (!Array.isArray(content)) return [];
  return content.filter(c => c && (c.type === 'text' || typeof c.text === 'string') && typeof c.text === 'string').map(c => c.text);
}

// Assistant messages and compaction summaries are cut to this many characters
// before flattening; output keeps at most 1,200 of them.
const MSG_SCAN = 20000;

// Drop harness wrappers such as <system-reminder>...</system-reminder>: an
// opening tag, then everything up to the first closing tag with the same name
// (names compared without case).
function stripWrappers(text) {
  const closes = new Map();
  const closeRe = /<\/([a-z][a-z0-9_-]*)>/gi;
  let m;
  while ((m = closeRe.exec(text))) {
    const n = m[1].toLowerCase();
    if (!closes.has(n)) closes.set(n, []);
    closes.get(n).push(m.index);
  }
  const next = new Map();
  const nameRe = /[a-z][a-z0-9_-]*/iy;
  let out = '';
  let last = 0;
  let gt = -1;
  let i = 0;
  while ((i = text.indexOf('<', i)) !== -1) {
    nameRe.lastIndex = i + 1;
    const nm = nameRe.exec(text);
    if (!nm) { i++; continue; }
    const after = i + 1 + nm[0].length;
    const ch = text[after];
    if (ch !== '>' && !(ch !== undefined && /\s/.test(ch))) { i++; continue; }
    if (gt < after) gt = text.indexOf('>', after);
    if (gt === -1) break;
    const name = nm[0].toLowerCase();
    const list = closes.get(name);
    let k = next.get(name) || 0;
    while (list && k < list.length && list[k] <= gt) k++;
    next.set(name, k);
    if (!list || k >= list.length) { i++; continue; }
    out += text.slice(last, i) + ' ';
    last = list[k] + name.length + 3;
    i = last;
  }
  return (out + text.slice(last)).trim();
}

// One Antigravity transcript line as { role: user | assistant | compact, text },
// or null for tool calls, tool results, and metadata.
function antigravityEntry(o) {
  if (!o || typeof o !== 'object') return null;
  const role = typeof o.role === 'string' ? o.role.toLowerCase() : '';
  if (role === 'user' || role === 'assistant' || role === 'model') {
    const text = textParts(o.content !== undefined ? o.content : (o.parts !== undefined ? o.parts : o.text)).join(' ');
    if (text) return { role: role === 'user' ? 'user' : 'assistant', text };
  }
  return null;
}

// Calls fn(line) for each line of a file, read in fixed-size chunks.
function forEachLine(file, fn, { chunk = 1 << 20, maxLine = 32 << 20 } = {}) {
  const fd = openPlain(file, { singleLink: true });
  try {
    const buf = Buffer.alloc(chunk);
    let parts = [];
    let size = 0;
    let skipping = false;
    const flush = () => {
      if (!skipping && size) fn(Buffer.concat(parts, size).toString('utf8'));
      parts = []; size = 0; skipping = false;
    };
    for (;;) {
      const n = fs.readSync(fd, buf, 0, chunk, null);
      if (n <= 0) break;
      const data = buf.subarray(0, n);
      let start = 0;
      for (;;) {
        const nl = data.indexOf(10, start);
        const end = nl === -1 ? data.length : nl;
        if (!skipping && end > start) {
          if (size + (end - start) > maxLine) { skipping = true; parts = []; size = 0; }
          else { parts.push(Buffer.from(data.subarray(start, end))); size += end - start; }
        }
        if (nl === -1) break;
        flush();
        start = nl + 1;
      }
    }
    flush();
  } finally { try { fs.closeSync(fd); } catch { /* ignore */ } }
}

function extract(file, { since = 0, maxChars = 20000, tail = false } = {}) {
  const found = [];
  forEachLine(file, line => {
    if (!line.trim()) return;
    let o;
    try { o = JSON.parse(line); } catch { return; }
    if (!o || typeof o !== 'object') return;
    const ts = Date.parse(o.timestamp || '') || 0;
    if (since && ts && ts < since) return;
    let entry = null;
    const a = antigravityEntry(o);
    if (a) {
      const t = a.role === 'user' ? flat(stripWrappers(a.text.slice(0, MSG_SCAN))) : flat(a.text.slice(0, MSG_SCAN));
      if (a.role === 'user') { if (t && !t.startsWith('<')) entry = `[${hhmm(ts)}] USER: ${t.slice(0, 1200)}`; }
      else if (t) entry = `[${hhmm(ts)}] ASSISTANT: ${t.slice(0, 600)}`;
    } else if (o.isCompactSummary) {
      entry = `[${hhmm(ts)}] COMPACTION SUMMARY: ${flat(textParts(o.message && o.message.content).join(' ').slice(0, MSG_SCAN)).slice(0, 1200)}`;
    } else if (o.type === 'user' && o.message) {
      const t = flat(stripWrappers(textParts(o.message.content).join(' ')));
      if (t && !t.startsWith('<')) entry = `[${hhmm(ts)}] USER: ${t.slice(0, 1200)}`;
    } else if (o.type === 'assistant' && o.message) {
      const t = flat(textParts(o.message.content).join(' ').slice(0, MSG_SCAN));
      if (t) entry = `[${hhmm(ts)}] ASSISTANT: ${t.slice(0, 600)}`;
    }
    if (entry) found.push({ entry, ts });
  });
  const order = tail ? [...found].reverse() : found;
  const kept = [];
  let used = 0;
  for (const x of order) {
    if (used + x.entry.length > maxChars) break;
    kept.push(x);
    used += x.entry.length + 1;
  }
  if (tail) kept.reverse();
  return {
    file,
    lines: kept.map(x => x.entry),
    truncated: kept.length < found.length,
    total: found.length,
    first: kept.length ? kept[0].ts : null,
    last: kept.length ? kept[kept.length - 1].ts : null,
  };
}

module.exports = { forEachLine, findTranscript, findTranscriptForSession, findAntigravityTranscript, antigravityHome, antigravityRoots, plainUnderRoot, plainPath, extract, stripWrappers, netLinkBelow };

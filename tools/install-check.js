#!/usr/bin/env node
// install-check.js -- small checks for install.sh and install.ps1, kept in a
// file so the installers never pass JavaScript on a command line (Windows
// PowerShell 5.1 mangles quotes in native arguments). Every mode but
// clear-cache only reads; each prints one line.
//
//   node install-check.js node-advice      '' or one sentence on updating Node
//   node install-check.js others           reads `claude plugin list --json` on
//                                          stdin; prints each other copy once
//                                          (trailmark from another marketplace,
//                                          trailmark@trailmark at a scope other
//                                          than user, or jb-memory) with its
//                                          scopes: "id (scope[ in path], ...); ..."
//   node install-check.js others-new       the same, leaving jb-memory out (the
//                                          migration removes it after the checks)
//   node install-check.js old-install      reads `claude plugin list --json` on
//                                          stdin; for trailmark@trailmark (the
//                                          id up to 0.6.3) at user scope prints
//                                          "on|off|none<TAB>keep<TAB>installPath",
//                                          none when it isn't installed there,
//                                          keep 1 when another installed plugin
//                                          comes from the trailmark marketplace;
//                                          the path is last because it can be
//                                          empty, and sh's read with a tab IFS
//                                          joins two tabs into one
//   node install-check.js real <path>      the real path of a folder
//   node install-check.js marketplace [name]  reads `claude plugin marketplace
//                                          list --json` on stdin; prints the real
//                                          path the marketplace named name
//                                          (trailmark-claude when left out)
//                                          points at, or '' when there is none
//   node install-check.js clear-cache <installPath>
//                                          changes files: removes the copies of
//                                          trailmark@trailmark that Claude Code
//                                          left in its plugin cache, see below
//   node install-check.js agy-installed    reads `agy plugin list --json` on
//                                          stdin; prints the folder of the
//                                          installed trailmark-antigravity, or
//                                          '' when it isn't installed
//
// Exit code 3 means the input wasn't the JSON list expected, so the caller can
// stop instead of taking it as "nothing installed".

'use strict';

const fs = require('fs');
const path = require('path');

const ID = 'trailmark@trailmark-claude';
const OLD_ID = 'trailmark@trailmark';
const OLD_MKT = 'trailmark';

function readList() {
  let s = '';
  try { s = fs.readFileSync(0, 'utf8'); } catch { /* empty */ }
  let j;
  try { j = JSON.parse(s.replace(new RegExp('^' + String.fromCharCode(0xFEFF)), '').trim()); } catch { process.stdout.write('unreadable'); process.exit(3); }
  if (!Array.isArray(j)) { process.stdout.write('unreadable'); process.exit(3); }
  return j;
}
const idOf = p => String((p && p.id) || '');
const scopeOf = p => String((p && p.scope) || 'user');

// clear-cache: after `claude plugin uninstall trailmark@trailmark`, Claude
// Code keeps that copy at <config>/plugins/cache/trailmark/trailmark/<version>
// with a .orphaned_at mark, and Trailmark's check for other copies reports it
// at every session start. Given the uninstalled copy's installPath, this
// removes each version folder beside it that carries the mark, then the
// trailmark/trailmark and trailmark folders if that left them empty. It
// refuses a path of any other shape, a link or junction on the way, and a
// version folder without the mark (that one is kept and named). Prints one
// line per folder; exit 4 when something was kept or could not be removed.
function clearCache(installPath) {
  const out = [];
  let bad = false;
  const ver = path.resolve(String(installPath || ''));
  const plug = path.dirname(ver);
  const mkt = path.dirname(plug);
  const cache = path.dirname(mkt);
  const same = (a, b) => (process.platform === 'win32' ? a.toLowerCase() === b.toLowerCase() : a === b);
  if (!installPath || !same(path.basename(plug), 'trailmark') || !same(path.basename(mkt), OLD_MKT) || !same(path.basename(cache), 'cache') || !same(path.basename(path.dirname(cache)), 'plugins')) {
    process.stdout.write(`refused: ${ver} is not a folder under plugins/cache/trailmark/trailmark\n`);
    process.exit(4);
  }
  for (const d of [path.dirname(cache), cache, mkt, plug]) {
    let st;
    try { st = fs.lstatSync(d); } catch { process.stdout.write(`nothing to remove: ${d} is not there\n`); process.exit(0); }
    if (st.isSymbolicLink() || !st.isDirectory()) { process.stdout.write(`refused: ${d} is a link or not a folder\n`); process.exit(4); }
  }
  let names = [];
  try { names = fs.readdirSync(plug); } catch (e) { process.stdout.write(`could not read ${plug}: ${e.code || e.message}\n`); process.exit(4); }
  for (const n of names) {
    const d = path.join(plug, n);
    let st;
    try { st = fs.lstatSync(d); } catch { continue; }
    if (st.isSymbolicLink() || !st.isDirectory()) { out.push(`kept ${d}: not a plain folder`); bad = true; continue; }
    let marked = false;
    try { marked = fs.lstatSync(path.join(d, '.orphaned_at')).isFile(); } catch { marked = false; }
    if (!marked) { out.push(`kept ${d}: Claude Code has not marked it unused (.orphaned_at)`); bad = true; continue; }
    try { fs.rmSync(d, { recursive: true, force: false }); out.push(`removed ${d}`); } catch (e) { out.push(`could not remove ${d}: ${e.code || e.message}`); bad = true; }
  }
  for (const d of [plug, mkt]) {
    try { if (fs.readdirSync(d).length === 0) fs.rmdirSync(d); } catch { /* kept */ }
  }
  process.stdout.write(out.join('\n') + (out.length ? '\n' : ''));
  process.exit(bad ? 4 : 0);
}

const cmd = process.argv[2];
if (cmd === 'node-advice') {
  const { nodeAdvice } = require(path.join(__dirname, '..', 'plugins', 'trailmark', 'scripts', 'lib', 'health.js'));
  process.stdout.write(nodeAdvice(process.version));
} else if (cmd === 'others' || cmd === 'others-new') {
  // others-new, for the migration's preflight: jb-memory is about to be
  // removed, so only another Trailmark install counts. Each id once, with the
  // scopes it is installed at (jb-memory: the name before 0.5.0). The old id
  // at user scope is left out: the installer moves it to the new one.
  const want = cmd === 'others' ? /^(?:trailmark|jb-memory)@/i : /^trailmark@/i;
  const by = new Map();
  for (const p of readList()) {
    const id = idOf(p);
    if (!want.test(id) || id === ID || (id === OLD_ID && scopeOf(p) === 'user')) continue;
    const sc = scopeOf(p) + (p && p.projectPath ? ` in ${p.projectPath}` : '');
    if (!by.has(id)) by.set(id, []);
    if (!by.get(id).includes(sc)) by.get(id).push(sc);
  }
  process.stdout.write([...by].map(([id, s]) => `${id} (${s.join(', ')})`).join('; '));
} else if (cmd === 'old-install') {
  const list = readList();
  const old = list.find(p => idOf(p) === OLD_ID && scopeOf(p) === 'user');
  const keep = list.some(p => p !== old && idOf(p).toLowerCase().endsWith('@' + OLD_MKT)) ? 1 : 0;
  process.stdout.write(`${!old ? 'none' : old.enabled === false ? 'off' : 'on'}\t${keep}\t${old ? String(old.installPath || '') : ''}`);
} else if (cmd === 'real') {
  // A folder's real path (junctions and subst drives resolved), so it can be
  // compared with the marketplace's, which is printed the same way.
  let r = String(process.argv[3] || '');
  try { r = fs.realpathSync.native(r); } catch { /* as given */ }
  process.stdout.write(r);
} else if (cmd === 'marketplace') {
  const name = process.argv[3] || 'trailmark-claude';
  const m = readList().find(x => x && x.name === name);
  if (!m) process.exit(0);
  const p = String(m.path || m.installLocation || '');
  if (!p) { process.stdout.write(String(m.source || 'unknown source')); process.exit(0); }
  let r = p;
  try { r = fs.realpathSync.native(p); } catch { /* shown as recorded */ }
  process.stdout.write(r);
} else if (cmd === 'agy-installed') {
  // Printed on one line whatever it holds, so a name or path with a line
  // break can't add a line of its own to the installer's output.
  const m = readList().find(x => x && x.name === 'trailmark-antigravity');
  if (!m) process.exit(0);
  // C0, DEL, the C1 range (NEL, CSI and the rest) and the two Unicode line
  // and paragraph separators become spaces. A path left blank prints as
  // "path not given", since the installers take any text as "installed".
  const p = [...String(m.path || '')].map(c => { const k = c.codePointAt(0); return k < 32 || (k >= 127 && k <= 159) || k === 8232 || k === 8233 ? ' ' : c; }).join('');
  process.stdout.write(p.trim() ? p : 'path not given');
} else if (cmd === 'clear-cache') {
  clearCache(process.argv[3]);
} else {
  process.stderr.write('usage: node install-check.js node-advice|others|others-new|old-install|marketplace [name]|agy-installed|real <path>|clear-cache <installPath>\n');
  process.exit(2);
}

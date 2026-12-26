#!/usr/bin/env node
// Runs the regression reviewer of .github/workflows/auto-review.yml on past
// bugs and counts how many it catches. Each case in cases.json names the merge
// commit of the PR that brought a bug in, and the file and lines (in that
// commit's copy) that a later fix changed. The reviewer works in a detached
// worktree at the merge's first parent, with this checkout's REVIEW.md, and
// gets the PR as data in .review/ the way the workflow writes it. A case is
// caught when a blocking finding names the file within 10 lines of a line the
// fix changed.
//   node dev/review-evals/run.js <cases.json> <work dir> [case id ...]
// Environment: CLAUDE_BIN, MODEL_REGRESSION, TOOLS, READ_TOOLS, DENY_TOOLS
// (the workflow's values), EVAL_JOBS (cases at once, default 3).
// Writes <work dir>/results.json and a summary (also to GITHUB_STEP_SUMMARY),
// and for each case that got as far as starting the reviewer, also when the
// CLI failed to launch, <work dir>/answer-<id>.json: its findings, with known
// secret values, token shapes and email addresses taken out. raw-<id>.json and
// err-<id>.txt there hold what the CLI printed on its last try, as it was: don't
// share those. An answer with no findings list is asked for once more, as the
// workflow asks a lens, unless the case's time limit stopped the reviewer. The
// end of the CLI's stderr for each such answer is kept in tail-<id>.txt, with the
// same things taken out, and goes to stderr here after the summary. A case whose
// last answer has no findings list is "no result".
// Exit 0 at or above "evalFloor" of dev/risk-tiers.json, 1 below it, 2 when
// any case could not run (no PR text, no usable output): a partial run is no
// score. It removes each worktree it made, and on Ctrl+C stops the reviewers
// first (a test runs the worktree part of that, not the stop of the reviewers). It makes each case's folder itself with a create
// that fails if the folder is there, and removes only folders it made that
// way: a folder of a case's name made by anything else, an earlier run's
// worktree included, stops that case. The score is the reviewer's alone: in the workflow two
// verifiers must also confirm a finding.
'use strict';
const { execFileSync, spawn } = require('node:child_process');
const { randomBytes } = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');
const { stripVTControlCharacters } = require('node:util');

const ROOT = path.resolve(__dirname, '..', '..');
const NEAR = 10;
// The tries of one case share this, as the workflow's two share the limit of
// their step, so a second try makes no case longer than one try could be.
const LIMIT_MS = 25 * 60 * 1000;
// As run() in the workflow's "Find problems" step has them; a test compares the
// numbers. It cuts a line at 300 bytes and this at 300 characters.
const TRIES = 2;
const TAIL_LINES = 20;
const TAIL_CHARS = 300;

// The reviewer's prompt, word for word as the workflow builds it for one lens.
const reviewerPrompt = (lens, pr) => `You are the ${lens} reviewer for PR ${pr}. Follow REVIEW.md sections "Every reviewer" and "Lens: ${lens}" exactly. Your final message is the JSON object REVIEW.md describes and nothing else.`;
const reviewerArgs = (env, prompt) => ['-p', prompt, '--model', env.MODEL_REGRESSION, '--tools', env.TOOLS, '--restricted', '--strict-mcp-config',
  '--allowedTools', env.READ_TOOLS, '--disallowedTools', env.DENY_TOOLS, '--max-turns', '80', '--output-format', 'json'];

const git = (...a) => execFileSync('git', ['-C', ROOT, ...a], { encoding: 'utf8', maxBuffer: 256 << 20 });
const gitBuf = (...a) => execFileSync('git', ['-C', ROOT, ...a], { maxBuffer: 256 << 20 });

// The PR's files as data, as the workflow's "Write the PR's files as data"
// step writes them: regular files only, no instruction or server files. One
// difference: a name the rule below refuses stops the case here, where the
// workflow (on Linux) writes it.
const SKIPPED = /(^|\/)(claude[^/]*\.md|agents[^/]*\.md|\.mcp\.json)$|(^|\/)\.claude(\/|$)/i;
// A tree name comes from the repo and is not trusted. It is written only when
// each part is a plain name on every system: no `\` or `:` (a separator,
// drive or stream mark on Windows), no empty part, and no part that ends in
// `.` or a space (Windows path rules drop those, though Node 26 here kept
// them in a run: the rule only narrows). The case stops on any other name, and
// the written path must still fall inside `dir`.
const unsafePath = (p) => /[\\:]/.test(p) || p.split('/').some((s) => s === '' || /[. ]$/.test(s));
// `opts.lsTree` and `opts.blob` stand in for git in tests.
function writeHead(sha, dir, opts = {}) {
  const lsTree = opts.lsTree || ((s) => git('ls-tree', '-r', '-z', '--full-tree', s));
  const blob = opts.blob || ((o) => gitBuf('cat-file', 'blob', o));
  const top = path.resolve(dir) + path.sep;
  const notWritten = [];
  for (const entry of lsTree(sha).split('\0').filter(Boolean)) {
    const tab = entry.indexOf('\t');
    const [mode, , obj] = entry.slice(0, tab).split(' ');
    const p = entry.slice(tab + 1);
    if (unsafePath(p) || !path.resolve(dir, p).startsWith(top)) throw new Error(`unsafe path ${JSON.stringify(p)}`);
    if (mode !== '100644' && mode !== '100755') { notWritten.push(`${mode} ${p}`); continue; }
    if (SKIPPED.test(p)) continue;
    fs.mkdirSync(path.join(dir, path.dirname(p)), { recursive: true });
    fs.writeFileSync(path.join(dir, p), blob(obj));
  }
  return notWritten;
}

// The PR's file list the way GitHub's "list pull request files" API gives it.
function fileList(a, b) {
  const STATUS = { A: 'added', M: 'modified', D: 'removed', R: 'renamed', C: 'copied', T: 'changed' };
  const ns = git('diff', '--name-status', '-z', '-M', a, b).split('\0').filter((x) => x !== '');
  const files = [];
  for (let i = 0; i < ns.length;) {
    const k = ns[i++][0];
    const prev = k === 'R' || k === 'C' ? ns[i++] : null;
    const name = ns[i++];
    const diff = git('diff', '-M', a, b, '--', ...(prev ? [prev, name] : [name]));
    const at = diff.indexOf('\n@@');
    const f = { filename: name, status: STATUS[k] || 'modified',
      patch: at >= 0 ? diff.slice(at + 1).replace(/\n$/, '') : (/Binary files/.test(diff) ? null : '') };
    if (prev) f.previous_filename = prev;
    files.push(f);
  }
  return files;
}

// The causing PR's own title and body, as the workflow gives them, so the
// reviewer can read the reasons the PR gave. Without them the case does not
// run: the case's own title names the bug and would give the answer away.
function prText(c) {
  let out;
  try {
    out = execFileSync('gh', ['pr', 'view', String(c.causePr), '--json', 'title,body'],
      { cwd: ROOT, encoding: 'utf8', timeout: 60000, stdio: ['ignore', 'pipe', 'pipe'] });
  } catch (e) { throw new Error(`no PR text for #${c.causePr}: ${String(e.stderr || e.message).trim().slice(0, 200)}`); }
  const j = JSON.parse(out);
  if (typeof j.title !== 'string') throw new Error(`no PR title for #${c.causePr}`);
  return { title: j.title, body: String(j.body || '') };
}

// A case id names its folder under the work dir, so it is one plain name.
const ID = /^[a-z0-9][a-z0-9-]{0,59}$/;
function checkId(c) {
  if (!c || typeof c.id !== 'string' || !ID.test(c.id)) throw new Error(`bad case id ${JSON.stringify(c && c.id)}`);
}
// Worktrees this run made and has not removed yet, and the reviewers it
// started, for the end of the run and for Ctrl+C. A folder joins `live` only
// when `prepare` has made it with a create that fails if it is there, and only
// a folder in `live` is ever deleted.
const live = new Set();
const children = new Set();
function dropWorktree(ws) {
  if (!live.has(ws)) return;
  try {
    execFileSync('git', ['-C', ROOT, 'worktree', 'remove', '--force', ws], { stdio: 'ignore' });
  } catch { /* git has not made it a worktree: the folder alone goes */ }
  // No `git worktree prune` here or at the end of a run: it is repo-wide and
  // would drop the record of any other worktree whose folder is missing at that
  // moment (an unplugged drive). A record left by a failed remove (a locked
  // worktree, say) stays and nothing is printed; git names it when a later run
  // adds a worktree at the same path, and the user clears it knowingly.
  fs.rmSync(ws, { recursive: true, force: true });
  live.delete(ws);
}

// The runner writes REVIEW.md and .review/ into the checked-out parent. A link
// at either name (git checks links out when core.symlinks is on) would turn
// those writes to wherever it points, and the lexical check of `writeHead`
// does not see links, so the case stops instead.
function noLinks(ws) {
  for (const name of ['REVIEW.md', '.review']) {
    let st = null;
    try { st = fs.lstatSync(path.join(ws, name)); } catch { /* not there: fine */ }
    if (st && st.isSymbolicLink()) throw new Error(`${name} is a link in the cause merge's parent; the case stops`);
  }
}

// `opts.prText` stands in for the gh call in tests.
function prepare(c, work, opts = {}) {
  checkId(c);
  const ws = path.join(work, c.id);
  // A folder that is already there is never this run's, so the case stops.
  if (fs.existsSync(ws)) {
    throw new Error(`${ws} is already there; if an earlier run left it, remove it with: git worktree remove --force "${ws}" (or, when git says it is not a working tree, delete the folder)`);
  }
  const pr = (opts.prText || prText)(c);
  // git worktree add takes over an empty folder, so a folder made by anything
  // else while gh ran would pass for this run's. The folder is made here
  // instead, with a create that fails if it is there (EEXIST), and joins
  // `live` in the same step; git then fills the empty folder.
  fs.mkdirSync(work, { recursive: true });
  fs.mkdirSync(ws);
  live.add(ws);
  git('worktree', 'add', '--detach', ws, `${c.causeMerge}^1`);
  noLinks(ws);
  fs.copyFileSync(path.join(ROOT, 'REVIEW.md'), path.join(ws, 'REVIEW.md'));
  const r = path.join(ws, '.review');
  fs.mkdirSync(path.join(r, 'head'), { recursive: true });
  const notWritten = writeHead(c.causeMerge, path.join(r, 'head'));
  if (notWritten.length) fs.writeFileSync(path.join(r, 'not-written.txt'), notWritten.join('\n') + '\n');
  fs.writeFileSync(path.join(r, 'diff.patch'), gitBuf('diff', '--text', '--no-ext-diff', '--no-textconv', `${c.causeMerge}^1`, c.causeMerge));
  fs.writeFileSync(path.join(r, 'commits.txt'), git('log', '--no-ext-diff', '--format=%h %s%n%b', `${c.causeMerge}^1..${c.causeMerge}`));
  const files = fileList(`${c.causeMerge}^1`, c.causeMerge);
  fs.writeFileSync(path.join(r, 'files.jsonl'), files.map((f) => JSON.stringify(f) + '\n').join(''));
  const tier = require(path.join(ROOT, 'dev', 'tier.js'));
  const rules = JSON.parse(fs.readFileSync(path.join(ROOT, 'dev', 'risk-tiers.json'), 'utf8'));
  fs.writeFileSync(path.join(r, 'tier.json'), JSON.stringify(tier.classify(files, rules, files.length)));
  fs.writeFileSync(path.join(r, 'pr.json'), JSON.stringify(pr));
  fs.writeFileSync(path.join(r, 'prior.json'), '[]');
  return ws;
}

function runReviewer(c, ws, env, out, limitMs) {
  return new Promise((resolve) => {
    let timedOut = false;
    const childEnv = { ...process.env };
    delete childEnv.CLAUDECODE;
    // The workflow gives the reviewer no GitHub token; neither does this.
    delete childEnv.GH_TOKEN;
    delete childEnv.GITHUB_TOKEN;
    const raw = fs.openSync(path.join(out, `raw-${c.id}.json`), 'w');
    const err = fs.openSync(path.join(out, `err-${c.id}.txt`), 'w');
    // What comes first ends the try: a launch error that spawn throws (ENOTDIR) or
    // sends as `error` (ENOENT), a kill that fails (`error`, `exit` comes later or
    // never), or `exit`.
    let open = true;
    let p;
    let timer;
    const end = (run) => {
      clearTimeout(timer);
      children.delete(p);
      if (open) { open = false; fs.closeSync(raw); fs.closeSync(err); }
      resolve(run);
    };
    try {
      p = spawn(env.CLAUDE_BIN, reviewerArgs(env, reviewerPrompt('regression', c.causePr)),
        { cwd: ws, env: childEnv, stdio: ['ignore', raw, err] });
    } catch (e) { end({ code: null, error: e.message }); return; }
    children.add(p);
    timer = setTimeout(() => { timedOut = true; p.kill('SIGKILL'); }, limitMs);
    p.on('error', (e) => end({ code: null, error: e.message, timedOut }));
    p.on('exit', (code, signal) => end({ code, signal, timedOut }));
  });
}

// The reviewer's JSON as the workflow reads it: the result field, with fence lines dropped.
function parseResult(rawText) {
  try {
    const res = JSON.parse(rawText).result || '';
    return JSON.parse(res.split('\n').filter((l) => !l.startsWith('```')).join('\n'));
  } catch { return null; }
}
const normPath = (p) => String(p || '').replace(/\\/g, '/').replace(/^\.\//, '').replace(/^\.review\/head\//, '');
function caught(c, findings) {
  return (findings || []).some((f) => f.severity === 'blocking' && normPath(f.path) === c.file
    && Number.isInteger(f.line) && c.lines.some((l) => Math.abs(l - f.line) <= NEAR));
}

// The saved answers leave the machine (review-evals.yml uploads them), and the
// reviewer's text can quote what it was given. Taken out: the values of
// environment variables named like a secret, also as a JSON string holds them
// (longest first, so one that starts another leaves no tail), the token shapes
// of clean() in dev/review-gate.js (a ghs_ token with its dotted parts, which
// clean() leaves), and email addresses. Nothing else is changed or cut.
// The name of an address is any character RFC 5322 allows without quotes, any
// letter, digit or accent mark, or a quoted text (also with its quotes escaped,
// as inside a JSON text), so an apostrophe or a `/` that touches the name goes
// with it. The host ends in a label of letters, or is an IP address, bare (four
// numbers) or in brackets: `pkg@1.2.3` stays. The counts bound each try, so a
// crafted text stays linear.
const SECRET_NAME = /(TOKEN|SECRET|KEY|PASSWORD)$/i;
const EMAIL_NAME = /[\p{L}\p{M}\p{N}.!#$%&'*+/=?^_`{|}~-]{1,64}|"(?:[^"\\\n]|\\.){1,64}"|\\"(?:[^"\\\n]|\\\\(?:\\.|[^\\\n])){1,64}\\"/u.source;
const EMAIL_HOST = /[\p{L}\p{M}\p{N}.-]{1,253}\.\p{L}{2,}|(?:\d{1,3}\.){3}\d{1,3}|\[(?:IPv6:)?[0-9A-Fa-f]{0,4}[:.][0-9A-Fa-f:.]{1,60}\]/u.source;
const EMAIL = new RegExp(`(?:${EMAIL_NAME})(?:@|%40)(?:${EMAIL_HOST})`, 'giu');
const GHS = /ghs_(?=[A-Za-z0-9._-]{20})[A-Za-z0-9_-]+(?:\.[A-Za-z0-9_-]+)*/g;
const secretValues = (env) => Object.keys(env).filter((k) => SECRET_NAME.test(k) && typeof env[k] === 'string' && env[k].length >= 8)
  .flatMap((k) => [env[k], JSON.stringify(env[k]).slice(1, -1)]).sort((a, b) => b.length - a.length);
// `shaped` is what a token known by its shape becomes, where stderrTail() must tell it from the rest.
function scrub(text, env, shaped = '[removed]') {
  let s = String(text);
  for (const v of secretValues(env)) s = s.split(v).join('[removed]');
  return s.replace(/sk-ant-[A-Za-z0-9_-]+/g, shaped)
    .replace(GHS, shaped)
    .replace(/(github_pat_|gh[oprsu]_)[A-Za-z0-9_]{20,}/g, shaped)
    .replace(EMAIL, '[removed]');
}
const answerPath = (work, id) => path.join(work, `answer-${id}.json`);
// Keeps what the reviewer found, for reading after the run. `r` is the case's
// result (its id and noResult), `out` the parsed answer. A finding keeps the
// fields REVIEW.md names, a number or null as it is and an object or a list as
// its JSON text. An answer that is not a JSON object gives id and noResult only.
// The score does not depend on this file, so an error is printed, not thrown.
function writeAnswer(work, r, out, env) {
  try {
    const text = (v) => (v === undefined || v === null || Number.isFinite(v) ? v : scrub(typeof v === 'string' ? v : JSON.stringify(v), env));
    const finding = (f) => (f && typeof f === 'object' && !Array.isArray(f)
      ? Object.fromEntries(['severity', 'path', 'line', 'title', 'evidence', 'repro'].map((k) => [k, text(f[k])])) : text(f));
    const answer = { id: r.id, noResult: r.noResult };
    if (out && typeof out === 'object') {
      answer.findings = Array.isArray(out.findings) ? out.findings.map(finding) : text(out.findings);
      answer.checkedClean = Array.isArray(out.checkedClean) ? out.checkedClean.map(text) : text(out.checkedClean);
    }
    fs.writeFileSync(answerPath(work, r.id), JSON.stringify(answer, null, 2) + '\n', { flag: 'wx' });
    return true;
  } catch (e) {
    console.error(`the answer of ${r.id} was not saved: ${e.code || e.name}`);
    return false;
  }
}

// The end of what the CLI wrote to stderr, for the job's log, which is public.
// Terminal codes go first (one inside a value would hide it), then scrub() reads
// the whole text, and only then is it cut: a cut through a value would leave a
// part scrub() does not see. If PART characters in a row of a secret value are
// still in what is left, read without white space and other marks outside
// printable ASCII (a value broken over two lines), none of it is shown. A value
// in another form (encoded, say) is not seen.
const PART = 12;
const NOT_SHOWN = '(not shown: it may hold a part of a secret value)';
// What scrub() leaves of a token it knows by its shape only, when that token is
// broken or its end is missing: PART or more token characters, breaks between
// them or not, after a token's first characters (which can be broken as well) or
// after a removed token (SHAPED, and a dot scrub() left at its end) and a break.
// A break is a line end or another mark outside printable ASCII, and the blanks
// around it. If any of that is in the lines to be shown, none is shown. A second
// ` *` right before GAP would make the time grow with the square of the blanks.
const SHAPED = '[removed token]';
const GAP = ' *[^ -~][^!-~]*';
const gaps = (chars) => chars.map((c) => `${c}(?:${GAP})?`).join('');
const BROKEN = new RegExp(`(?:${gaps([...'sk-ant-'])}|${gaps(['g', 'h', '[oprsu]', '_'])}|${gaps([...'github_pat_'])}|\\[removed token\\]\\.*${GAP})(?:${gaps(['[A-Za-z0-9_.-]'])}){${PART},}`, 'g');
function stderrTail(text, env) {
  const clean = scrub(stripVTControlCharacters(String(text)), env, SHAPED).replace(/\r\n?/g, '\n').trimEnd();
  const lines = clean.split('\n').slice(-TAIL_LINES);
  const start = clean.length - lines.join('\n').length;
  for (const m of clean.matchAll(BROKEN)) if (m.index + m[0].length > start) return NOT_SHOWN;
  const tail = lines.map((l) => l.replaceAll(SHAPED, '[removed]').slice(0, TAIL_CHARS)).join('\n');
  const printing = (s) => s.replace(/[^!-~]/g, '');
  const flat = printing(tail);
  for (const v of secretValues(env).map(printing)) {
    const n = Math.min(PART, v.length);
    for (let i = 0; n > 0 && i + n <= v.length; i++) {
      if (flat.includes(v.slice(i, i + n))) return NOT_SHOWN;
    }
  }
  return tail || '(empty)';
}
// The text of a stderr file, or of its last TAIL_READ bytes: reading all of a
// very long one would hold up the other cases and their time limits. A read that
// starts inside the text can start inside a token, so what is before its first
// line break counts as one that was removed.
const TAIL_READ = 1 << 20;
function stderrEnd(file) {
  const fd = fs.openSync(file, 'r');
  try {
    const { size } = fs.fstatSync(fd);
    const buf = Buffer.alloc(Math.min(size, TAIL_READ));
    const text = buf.toString('utf8', 0, fs.readSync(fd, buf, 0, buf.length, size - buf.length));
    return size > buf.length ? text.replace(/^[^\r\n]*/, `(the start was not read) ${SHAPED}`) : text;
  } finally { fs.closeSync(fd); }
}
const tailPath = (work, id) => path.join(work, `tail-${id}.txt`);
// Adds one unusable answer's text to the case's tail file. Like writeAnswer(),
// it prints an error and does not throw: the score does not depend on it.
function keepTail(work, id, attempt, run, env) {
  try {
    const why = run.error ? `: ${stderrTail(run.error, env)}` : '';
    const how = run.timedOut ? `stopped at the time limit${why}` : why ? `did not run${why}` : run.signal ? `ended by ${run.signal}` : `exit ${run.code}`;
    let text;
    try { text = stderrTail(stderrEnd(path.join(work, `err-${id}.txt`)), env); } catch (e) { text = `(could not be read: ${e.code || e.name})`; }
    fs.appendFileSync(tailPath(work, id), `${id}: the regression reviewer gave no usable output (attempt ${attempt} of ${TRIES}, ${how}); stderr tail:\n${text}\n`);
  } catch (e) { console.error(`the stderr tail of ${id} was not kept: ${e.code || e.name}`); }
}
// Prints each case's tail file, once every case has ended, as the workflow's
// tails() does. The runner reads stderr for `::command::` lines, so each text
// sits between stop-commands and a random resume token made after the text was
// written, which the text therefore cannot hold. It waits for each write: main()
// ends in process.exit(), which drops what a full pipe has not taken yet.
async function printTails(work, ids) {
  for (const id of ids) {
    let text;
    try { text = fs.readFileSync(tailPath(work, id), 'utf8').trimEnd(); } catch (e) {
      if (e.code !== 'ENOENT') console.error(`the stderr tail of ${id} was not read: ${e.code || e.name}`);
      continue;
    }
    const token = randomBytes(16).toString('hex');
    await new Promise((done) => { process.stderr.write(`::stop-commands::${token}\n${text}\n::${token}::\n`, done); });
  }
}

// One case, from its worktree to its result. `opts.prepare`, `opts.runReviewer`
// and `opts.limitMs` stand in for the two and for LIMIT_MS in tests.
async function runCase(c, work, env, opts = {}) {
  const ws = path.join(work, c.id);
  try { fs.rmSync(answerPath(work, c.id), { force: true }); } catch (e) { console.error(`an old answer of ${c.id} was not removed: ${e.code || e.name}`); }
  try { fs.rmSync(tailPath(work, c.id), { force: true }); } catch (e) { console.error(`an old stderr tail of ${c.id} was not removed: ${e.code || e.name}`); }
  let result;
  let out;
  try {
    (opts.prepare || prepare)(c, work);
    const limitMs = opts.limitMs || LIMIT_MS;
    const began = performance.now();
    let run;
    let findings = null;
    // An answer with a findings list ends it, the check `lens-ok` makes in the
    // workflow. A stop at the limit ends it too: no time is left to ask again.
    for (let attempt = 1; attempt <= TRIES; attempt++) {
      run = await (opts.runReviewer || runReviewer)(c, ws, env, work, limitMs - (performance.now() - began));
      out = parseResult(fs.readFileSync(path.join(work, `raw-${c.id}.json`), 'utf8'));
      findings = out && Array.isArray(out.findings) ? out.findings : null;
      if (findings) break;
      keepTail(work, c.id, attempt, run, env);
      if (run.timedOut) break;
    }
    result = { id: c.id, caught: findings ? caught(c, findings) : false, noResult: !findings, exit: run.code,
      blocking: (findings || []).filter((f) => f.severity === 'blocking').map((f) => ({ path: normPath(f.path), line: f.line, title: String(f.title || '').slice(0, 200) })) };
  } catch (e) {
    result = { id: c.id, caught: false, noResult: true, error: e.message };
  } finally {
    if (live.has(ws)) {
      try { dropWorktree(ws); } catch (e) { console.error(`worktree ${ws} not removed: ${e.message}`); }
    }
  }
  // `out` is undefined when the case stopped before there was an answer to read.
  if (out !== undefined) writeAnswer(work, result, out, env);
  return result;
}

// 2 when any case has no result (or there are none): a partial run is no
// score. Otherwise 0 at or above the floor, 1 below it.
function exitCode(results, floor) {
  if (results.length === 0 || results.some((r) => r.noResult)) return 2;
  return results.filter((r) => r.caught).length / results.length >= floor ? 0 : 1;
}

function stop() {
  for (const p of children) { try { p.kill('SIGKILL'); } catch { /* gone */ } }
  for (const ws of [...live]) {
    try { dropWorktree(ws); } catch (e) { console.error(`worktree ${ws} not removed: ${e.message}`); }
  }
  process.exit(130);
}

async function main() {
  const [casesPath, workArg, ...only] = process.argv.slice(2);
  if (!casesPath || !workArg) { console.error('usage: node dev/review-evals/run.js <cases.json> <work dir> [case id ...]'); process.exit(2); }
  const env = process.env;
  for (const k of ['CLAUDE_BIN', 'MODEL_REGRESSION', 'TOOLS', 'READ_TOOLS', 'DENY_TOOLS']) {
    if (!env[k]) { console.error(`${k} is not set`); process.exit(2); }
  }
  const all = JSON.parse(fs.readFileSync(casesPath, 'utf8')).cases;
  const cases = only.length ? all.filter((c) => only.includes(c.id)) : all;
  if (cases.length === 0) { console.error('no cases'); process.exit(2); }
  for (const c of cases) {
    try { checkId(c); } catch (e) { console.error(e.message); process.exit(2); }
  }
  if (new Set(cases.map((c) => c.id)).size !== cases.length) { console.error('two cases share an id'); process.exit(2); }
  const work = path.resolve(workArg);
  fs.mkdirSync(work, { recursive: true });
  const results = [];
  process.on('SIGINT', stop);
  // A reader of stderr that has gone away (`2>&1 | head`) would otherwise end the
  // run here, with worktrees left behind and exit 1, which means "below the floor".
  process.stderr.on('error', () => {});
  let next = 0;
  const one = async () => {
    while (next < cases.length) results.push(await runCase(cases[next++], work, env));
  };
  await Promise.all(Array.from({ length: Math.max(1, Number(env.EVAL_JOBS) || 3) }, one));
  results.sort((a, b) => a.id.localeCompare(b.id));
  const hits = results.filter((r) => r.caught).length;
  const rate = hits / results.length;
  const floor = JSON.parse(fs.readFileSync(path.join(ROOT, 'dev', 'risk-tiers.json'), 'utf8')).evalFloor;
  try {
    fs.writeFileSync(path.join(work, 'results.json'), JSON.stringify({ rate, floor, hits, cases: results.length, results }, null, 2));
    const lines = [`review evals: caught ${hits} of ${results.length} (${rate.toFixed(2)}), floor ${floor}`,
      ...results.map((r) => `- ${r.id}: ${r.caught ? 'caught' : r.noResult ? `no result${r.error ? ` (${r.error})` : ''}` : 'missed'}, ${(r.blocking || []).length} blocking`)];
    console.log(lines.join('\n'));
    if (env.GITHUB_STEP_SUMMARY) fs.appendFileSync(env.GITHUB_STEP_SUMMARY, lines.join('\n') + '\n');
  } finally {
    // Last, so a log that takes no more text costs the tails only, and also when a
    // file above can't be written.
    await printTails(work, results.map((r) => r.id));
  }
  process.exit(exitCode(results, floor));
}

module.exports = { reviewerPrompt, reviewerArgs, caught, normPath, parseResult, prText, prepare, noLinks, dropWorktree, live, checkId, exitCode, writeHead, stop, scrub, writeAnswer, runCase, runReviewer, stderrTail, printTails, TRIES, TAIL_LINES, TAIL_CHARS };

if (require.main === module) main().catch((e) => { console.error(e.stack || e.message); process.exit(2); });

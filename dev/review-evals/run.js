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
// secret values, token shapes and email addresses taken out, or, for an answer
// with no findings list, only that it has no result. A list with a finding that
// can't be scored is saved too, though its case has no result. raw-<id>.json and
// err-<id>.txt there hold what the CLI printed on its last try, as it was: don't
// share those. An answer with no findings list is asked for once more, as the
// workflow asks a lens, unless the case's time limit stopped the reviewer. The
// summary has a line for each such answer that says why in fixed facts (see KNOWN
// below). A case whose last answer has no findings list is "no result".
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
const fs = require('node:fs');
const { constants } = require('node:os');
const path = require('node:path');

const ROOT = path.resolve(__dirname, '..', '..');
const NEAR = 10;
// The tries of one case share this, as the workflow's two share the limit of
// their step, so a second try makes no case longer than one try could be.
const LIMIT_MS = 25 * 60 * 1000;
// As run() in the workflow's "Find problems" step has it; a test compares them.
const TRIES = 2;

// The reviewer's prompt, word for word as the workflow builds it for one lens.
const reviewerPrompt = (lens, pr) => `You are the ${lens} reviewer for PR ${pr}. Follow REVIEW.md sections "Every reviewer" and "Lens: ${lens}" exactly. Your final message is the JSON object REVIEW.md describes and nothing else.`;
const reviewerArgs = (env, prompt) => ['-p', prompt, '--model', env.MODEL_REGRESSION, '--tools', env.TOOLS, '--restricted', '--strict-mcp-config',
  '--allowedTools', env.READ_TOOLS, '--disallowedTools', env.DENY_TOOLS, '--max-turns', '80', '--output-format', 'json'];

// The job's log, its summary and the uploaded answers are public. What a failed
// step printed (the CLI, gh, git, or Node's own error message) can hold a secret
// in any form, so none of it goes there, not even cleaned. Printed are fixed
// facts only: how the program ended (a number, or a name from Node's own lists),
// how many bytes it printed, and which texts of the lists below it holds. The
// text shown is always the one written here, never the one that was read. An answer
// in prose that quotes a text of KNOWN counts as holding it. Exit 0 points to that:
// the CLI's own errors in cli-outputs.json all came with exit 1.
//
// The CLI's messages. The first group is what the real CLI printed (2.1.358): the
// whole outputs are in cli-outputs.json, which says how each was made.
const KNOWN = [
  '"subtype":"error_max_turns"', '"api_error":"no_credential"', '"api_error":"connection_failed"',
  '"api_error_status":400', '"api_error_status":401', '"api_error_status":403', '"api_error_status":404',
  '"api_error_status":429', '"api_error_status":500', '"api_error_status":529',
  'Not logged in', 'Invalid API key', 'Credit balance is too low', 'Prompt is too long',
  'issue with the selected model', 'Request rejected (429)', 'error: unknown option',
  // From the CLI's documentation, not seen here: "Handle the result" in
  // https://code.claude.com/docs/en/agent-sdk/agent-loop
  '"subtype":"error_during_execution"',
  // and "Find your error" in https://code.claude.com/docs/en/errors
  'hit your session limit', 'hit your weekly limit', 'hit your Opus limit', 'temporarily limiting requests',
  'OAuth token revoked', 'OAuth session expired', 'Login expired', 'Request timed out', 'Unable to connect to API',
];
// How this file's own errors begin, for the reason a case stopped.
const LINKS = ['REVIEW.md', '.review'];
const FOLDER_THERE = 'the case\'s folder is already there; if an earlier run left it, remove it with git worktree remove --force (or, when git says it is not a working tree, delete the folder)';
const STOPS = ['no PR text', 'no PR title', 'bad case id', 'unsafe path', FOLDER_THERE, ...LINKS.map((name) => `${name} is a link`),
  ...['worktree', 'ls-tree', 'cat-file', 'diff', 'log'].map((command) => `git ${command} failed`)];
// Of a text over two times this, only this much of its start and of its end is read.
const END = 1 << 20;
// One output of a program. `part(at, length)` gives bytes of it.
function output(name, size, part) {
  if (size === 0) return `${name} 0 bytes`;
  const cut = size > 2 * END;
  const text = cut ? `${part(0, END)}\n${part(size - END, END)}` : String(part(0, size));
  const said = KNOWN.filter((k) => text.includes(k));
  if (text.split(/[\r\n]+/).some((line) => line.trim() && !said.some((k) => line.includes(k)))) said.push('an unknown message');
  return `${name} ${size} bytes (${cut ? 'its first and last 1 MiB: ' : ''}${said.join(', ') || 'blank'})`;
}
function outputFile(name, file) {
  let fd;
  try {
    fd = fs.openSync(file, 'r');
    return output(name, fs.fstatSync(fd).size, (at, length) => {
      const buf = Buffer.alloc(length);
      return buf.subarray(0, fs.readSync(fd, buf, 0, length, at));
    });
  } catch (e) { return `${name} not read (${codeOf(e)})`; } finally { if (fd !== undefined) fs.closeSync(fd); }
}
// An error's code when Node's list of system errors or the first list here has it,
// else its kind when the second has it.
const NODE_CODES = ['ERR_FS_EISDIR', 'ERR_FS_FILE_TOO_LARGE', 'ERR_STRING_TOO_LONG'];
const KINDS = ['TypeError', 'SyntaxError', 'RangeError', 'ReferenceError'];
const codeOf = (e) => (Object.hasOwn(constants.errno, String(e.code)) || NODE_CODES.includes(e.code) ? e.code
  : KINDS.includes(e.name) ? e.name : 'an unknown error');
// How a program ended. `error` is what codeOf() gave.
function ended({ code, signal, error, timedOut }) {
  if (timedOut) return `stopped at the time limit${error ? ` (${error})` : ''}`;
  if (error) return `failed with ${error}`;
  if (signal) return `ended by ${Object.hasOwn(constants.signals, signal) ? signal : 'an unknown signal'}`;
  return Number.isInteger(code) ? `exit ${code}` : 'ended with no exit code';
}
// Why something failed. An error of this file has a text of STOPS, and as its
// `cause` the one it stands for. One of execFileSync has the program's end and
// its stderr. Of any other, the line of this file it came from is given too: the
// message is cut off the stack first, so that no digits in it pass for a line.
function why(e) {
  if (!(e instanceof Error)) return 'an unknown error';
  const own = STOPS.find((s) => String(e.message).startsWith(s));
  if (own) return e.cause ? `${own}: ${why(e.cause)}` : own;
  if ('status' in e && 'stderr' in e) {
    const timedOut = e.code === 'ETIMEDOUT';
    const err = Buffer.from(e.stderr || '');
    return `${ended({ code: e.status, signal: e.signal, error: e.code && !timedOut ? codeOf(e) : '', timedOut })}, ${output('stderr', err.length, (at, length) => err.subarray(at, at + length))}`;
  }
  const stack = String(e.stack);
  const at = stack.indexOf(e.message);
  const line = at < 0 ? null : stack.slice(at + e.message.length).match(/[\\/]run\.js:(\d+):\d+/);
  return `${codeOf(e)}${line ? ` at line ${line[1]} of run.js` : ''}`;
}

// `stdio: 'pipe'` also keeps git's stderr out of the log: with no `stdio` Node passes it on.
// No `encoding` here or for gh: an error's stderr is then its bytes, which why() counts.
const gitBuf = (...a) => {
  try { return execFileSync('git', ['-C', ROOT, ...a], { maxBuffer: 256 << 20, stdio: 'pipe' }); } catch (e) { throw new Error(`git ${a[0]} failed`, { cause: e }); }
};
const git = (...a) => gitBuf(...a).toString();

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
  let j;
  try {
    j = JSON.parse(execFileSync('gh', ['pr', 'view', String(c.causePr), '--json', 'title,body'],
      { cwd: ROOT, timeout: 60000, stdio: ['ignore', 'pipe', 'pipe'] }).toString());
  } catch (e) { throw new Error(`no PR text for #${c.causePr}`, { cause: e }); }
  if (!j || typeof j.title !== 'string') throw new Error(`no PR title for #${c.causePr}`);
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
  for (const name of LINKS) {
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
  if (fs.existsSync(ws)) throw new Error(`${FOLDER_THERE}: ${ws}`);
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
    } catch (e) { end({ code: null, error: codeOf(e) }); return; }
    children.add(p);
    timer = setTimeout(() => { timedOut = true; p.kill('SIGKILL'); }, limitMs);
    p.on('error', (e) => end({ code: null, error: codeOf(e), timedOut }));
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
function scrub(text, env) {
  const values = Object.keys(env).filter((k) => SECRET_NAME.test(k) && typeof env[k] === 'string' && env[k].length >= 8)
    .flatMap((k) => [env[k], JSON.stringify(env[k]).slice(1, -1)]).sort((a, b) => b.length - a.length);
  let s = String(text);
  for (const v of values) s = s.split(v).join('[removed]');
  return s.replace(/sk-ant-[A-Za-z0-9_-]+/g, '[removed]')
    .replace(GHS, '[removed]')
    .replace(/(github_pat_|gh[oprsu]_)[A-Za-z0-9_]{20,}/g, '[removed]')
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
    console.error(`the answer of ${r.id} was not saved: ${codeOf(e)}`);
    return false;
  }
}

// One case, from its worktree to its result. `opts.unusable` is called with a line
// of fixed facts for each answer with no findings list. `opts.prepare`,
// `opts.runReviewer` and `opts.limitMs` stand in for the two and for LIMIT_MS in
// tests.
async function runCase(c, work, env, opts = {}) {
  const ws = path.join(work, c.id);
  try { fs.rmSync(answerPath(work, c.id), { force: true }); } catch (e) { console.error(`an old answer of ${c.id} was not removed: ${codeOf(e)}`); }
  let result;
  // What the last try's answer saves: undefined when there was none to read, null
  // when it had no findings list. Such an answer is a failed step's text as well,
  // so nothing of it is saved.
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
      const raw = path.join(work, `raw-${c.id}.json`);
      const answer = parseResult(fs.readFileSync(raw, 'utf8'));
      findings = answer && Array.isArray(answer.findings) ? answer.findings : null;
      out = findings && answer;
      if (findings) break;
      if (opts.unusable) opts.unusable(`try ${attempt} of ${TRIES} gave no usable answer: ${ended(run)}, ${outputFile('stdout', raw)}, ${outputFile('stderr', path.join(work, `err-${c.id}.txt`))}`);
      if (run.timedOut) break;
    }
    result = { id: c.id, caught: findings ? caught(c, findings) : false, noResult: !findings, exit: run.code,
      blocking: (findings || []).filter((f) => f.severity === 'blocking').map((f) => ({ path: normPath(f.path), line: f.line, title: String(f.title || '').slice(0, 200) })) };
  } catch (e) {
    result = { id: c.id, caught: false, noResult: true, error: why(e) };
  } finally {
    if (live.has(ws)) {
      try { dropWorktree(ws); } catch (e) { console.error(`worktree ${ws} not removed: ${why(e)}`); }
    }
  }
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
    try { dropWorktree(ws); } catch (e) { console.error(`worktree ${ws} not removed: ${why(e)}`); }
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
  // A reader of the output that has gone away (`2>&1 | head`) would otherwise end the
  // run here, with worktrees left behind and exit 1, which means "below the floor".
  for (const stream of [process.stdout, process.stderr]) stream.on('error', () => {});
  const unusable = new Map(cases.map((c) => [c.id, []]));
  let next = 0;
  const one = async () => {
    while (next < cases.length) {
      const c = cases[next++];
      results.push(await runCase(c, work, env, { unusable: (line) => unusable.get(c.id).push(`  - ${line}`) }));
    }
  };
  await Promise.all(Array.from({ length: Math.max(1, Number(env.EVAL_JOBS) || 3) }, one));
  results.sort((a, b) => a.id.localeCompare(b.id));
  const hits = results.filter((r) => r.caught).length;
  const rate = hits / results.length;
  const floor = JSON.parse(fs.readFileSync(path.join(ROOT, 'dev', 'risk-tiers.json'), 'utf8')).evalFloor;
  const lines = [`review evals: caught ${hits} of ${results.length} (${rate.toFixed(2)}), floor ${floor}`,
    ...results.flatMap((r) => [`- ${r.id}: ${r.caught ? 'caught' : r.noResult ? `no result${r.error ? ` (${r.error})` : ''}` : 'missed'}, ${(r.blocking || []).length} blocking`, ...unusable.get(r.id)])];
  try {
    fs.writeFileSync(path.join(work, 'results.json'), JSON.stringify({ rate, floor, hits, cases: results.length, results }, null, 2));
  } finally {
    // Also when results.json can't be written, so that the log says why a case has no
    // result. It waits for the write: process.exit() drops what a full pipe has not taken.
    await new Promise((done) => { process.stdout.write(lines.join('\n') + '\n', done); });
  }
  if (env.GITHUB_STEP_SUMMARY) fs.appendFileSync(env.GITHUB_STEP_SUMMARY, lines.join('\n') + '\n');
  process.exit(exitCode(results, floor));
}

module.exports = { reviewerPrompt, reviewerArgs, caught, normPath, parseResult, prText, prepare, noLinks, dropWorktree, live, checkId, exitCode, writeHead, stop, scrub, writeAnswer, runCase, runReviewer, output, why, KNOWN, STOPS, END, TRIES };

if (require.main === module) main().catch((e) => { console.error(`the run stopped: ${why(e)}`); process.exit(2); });

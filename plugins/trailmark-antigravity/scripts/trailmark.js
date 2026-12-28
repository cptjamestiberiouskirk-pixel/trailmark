#!/usr/bin/env node
// trailmark launcher, Antigravity copy. Every hook and every skill command
// enters here. It shares Claude Code's memory folder for the repo, so Claude
// Code, Codex and Antigravity sessions keep one handoff.
//
// Privilege separation: this launcher runs with normal rights and adds zero
// new unsandboxed writes beyond the Claude Code copy (SECURITY.md lists them).
// It finds the repo's memory folder, collects the few git facts the hooks
// need, then runs the real script under Node's permission model:
//   - writes allowed only inside that memory folder
//   - reads allowed only in the plugin folder and the memory folder
//     (plus Antigravity's brain folders for the transcript command)
//   - no child processes, no worker threads, no native addons
//
// Usage:
//   node trailmark.js <memory.js command> [args]        skills
//   node trailmark.js --hook <session-start|milestone|pause-watch> [kind]   hooks
//   node trailmark.js --sandbox-check                   self-test of the seat belt
//   node trailmark.js --copies [--show-names]           count other trailmark copies on disk; --show-names lists them
//   node trailmark.js --mcp [--repo=<abs dir>]          read-only stdio MCP server under node --permission
//
// Escape hatch: JBMEM_SANDBOX=off in the environment runs without the
// permission model. "sandbox": false in .jbmem.json is not honored here.

'use strict';

process.env.NoDefaultCurrentDirectoryInExePath = '1';

for (const k of ['JBMEM_DIR', 'JBMEM_DIR_MISSING', 'JBMEM_LAUNCHED', 'JBMEM_METHOD', 'JBMEM_ROOT', 'JBMEM_GIT', 'JBMEM_PAYLOAD', 'JBMEM_FROM', 'JBMEM_FROM_ID', 'JBMEM_AGY_ROOTS']) delete process.env[k];

const crypto = require('crypto');
const fs = require('fs');
const os = require('os');
const path = require('path');
const tty = require('tty');
const { spawn, spawnSync } = require('child_process');
const { findMemoryDir: findMemoryDirRaw, projectsRoot, samePath, pathKey, repoRoot, configDir } = require('./lib/paths');
const { nodeAdvice, otherCopies, nodeInside } = require('./lib/health');
const S = require('./lib/store');
function findMemoryDir(ctx) { const l = findMemoryDirRaw(ctx); if (l && l.dir) S.addMemoryRoot(l.dir); return l; }
const { commitsSince, workMovedTo, gitFacts, commitFacts, fitCommitFacts, handedFacts, sweepCommits, sameFolder, windowMs, farNetwork } = require('./lib/gitfacts');
const { localPath, localPathCapped, localPathFrom, localRepoRoot, allSeen } = require('./lib/gitbin');
const T0 = Math.floor(performance.timeOrigin);
const sinceT0 = () => Math.floor(performance.now());
const { isMilestoneCommand, commitSites } = require('./lib/commands');
const { hookInput, PAYLOAD_MAX } = require('./lib/hookio');
const { pauseWord } = require('./lib/pausewords');

const SCRIPTS = __dirname;
const PLUGIN_ROOT = path.dirname(SCRIPTS);

const HOOKS = {
  'session-start': { script: 'hook-session-start.js', facts: ['branch', 'toplevel'] },
  milestone: { script: 'hook-milestone.js', facts: [] },
  'pause-watch': { script: 'hook-pause-watch.js', facts: [] },
  'queue-reminder': { script: 'hook-queue-reminder.js', facts: [] },
};

const PATCH_COMMANDS = new Set(['mark-done', 'add-decision', 'set-next']);
const STDIN_COMMANDS = new Set(['write-handoff', 'mark-done', 'add-decision', 'set-next', 'park', 'note', 'search']);

const SESSION_ID = '[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}';
const DROP_RE = new RegExp(`^incoming-(handoff|done|decision|next|park|note|search)(-${SESSION_ID})?\\.md$`, process.platform === 'win32' ? 'i' : '');

function insideFolder(dir, file) {
  const lexical = S.inside(path.resolve(dir), path.resolve(file));
  if (!lexical) return false;
  if (/^(\\\\|\/\/)/.test(path.resolve(file))) return false;
  if (!localPath(file) || !localPath(dir)) return false;
  try { if (fs.lstatSync(file).isSymbolicLink()) return false; } catch { /* missing: reported when read */ }
  let realDir;
  let realFile;
  try { realDir = fs.realpathSync.native(dir); realFile = fs.realpathSync.native(file); } catch { return true; }
  return S.inside(realDir, realFile);
}

function checkFromFile(dir, file) {
  let fd;
  try {
    try { const l = fs.lstatSync(file); if (!l.isFile()) return { error: `${file} is a link or not a file.` }; } catch (e) { return { error: `could not read ${file}: ${e.code || e.message}.` }; }
    try { fd = fs.openSync(file, fs.constants.O_RDONLY | (fs.constants.O_NONBLOCK || 0) | (fs.constants.O_NOFOLLOW || 0)); } catch (e) { return { error: `could not read ${file}: ${e.code || e.message}.` }; }
    const st = fs.fstatSync(fd, { bigint: true });
    if (!st.isFile()) return { error: `${file} is not a file.` };
    if (st.nlink > 1n) return { error: `${file} has other hard links, so it may really live outside the memory folder. Save the text as a new file there.` };
    let real;
    let realDir;
    try { real = fs.realpathSync.native(file); realDir = fs.realpathSync.native(dir); } catch (e) { return { error: `could not resolve ${file}: ${e.code || e.message}.` }; }
    if (!S.inside(realDir, real)) return { error: `${file} resolves to ${real}, outside the memory folder (${realDir}).` };
    const st2 = fs.statSync(real, { bigint: true });
    if (st2.dev !== st.dev || st2.ino !== st.ino) return { error: `${file} changed while it was being checked.` };
    if (fs.fstatSync(fd, { bigint: true }).nlink > 1n) return { error: `${file} has other hard links, so it may really live outside the memory folder. Save the text as a new file there.` };
    return { file: path.join(dir, path.relative(realDir, real)), id: `${st.dev}:${st.ino}` };
  } catch (e) {
    return { error: `could not read ${file}: ${e.code || e.message}.` };
  } finally {
    if (fd !== undefined) try { fs.closeSync(fd); } catch { /* ignore */ }
  }
}

const DROP_FOR = new Map([['handoff', 'write-handoff'], ['done', 'mark-done'], ['decision', 'add-decision'], ['next', 'set-next'], ['park', 'park'], ['note', 'note'], ['search', 'search']]);
function isDropFile(dir, file, cmd, session) {
  const f = path.resolve(file);
  const parent = path.dirname(f);
  const same = process.platform === 'win32' ? parent.toLowerCase() === path.resolve(dir).toLowerCase() : parent === path.resolve(dir);
  const m = same ? DROP_RE.exec(path.basename(f)) : null;
  if (!m || DROP_FOR.get(m[1].toLowerCase()) !== cmd) return false;
  const named = m[2] ? S.cleanSession(m[2].slice(1)) : '';
  return !named || !session || named === session;
}

function sandboxSupported() {
  try { return process.allowedNodeEnvironmentFlags.has('--permission'); } catch { return false; }
}

function sandboxDecision() {
  if (String(process.env.JBMEM_SANDBOX || '').toLowerCase() === 'off') return { on: false, why: 'JBMEM_SANDBOX=off' };
  if (!sandboxSupported()) return { on: false, why: `Node ${process.version} has no --permission` };
  return { on: true, why: '' };
}

function permissionFlags({ reads, writes }) {
  const flags = ['--permission'];
  const isDir = p => { try { return fs.statSync(p).isDirectory(); } catch { return false; } };
  const grant = (kind, p) => {
    flags.push(`--allow-fs-${kind}=${p}`);
    if (process.platform === 'win32' && isDir(p)) flags.push(`--allow-fs-${kind}=${path.join(p, '*')}`);
  };
  for (const r of reads.slice().sort((a, b) => path.resolve(a).length - path.resolve(b).length)) grant('read', path.resolve(r));
  for (const w of writes) grant('write', path.resolve(w));
  return flags;
}

let HOOK_RUN = false;

function cleanEnv() {
  const env = {};
  for (const [k, v] of Object.entries(process.env)) if (!/^NODE_/i.test(k)) env[k] = v;
  return env;
}

function run(script, args, { dir, method, root, cwd, stdin, from, payload, reads, writes, facts, dirMissing = false, captureStdout = false, agyRoots }) {
  const sb = sandboxDecision();
  const env = Object.assign(cleanEnv(), {
    JBMEM_DIR: dir,
    JBMEM_LAUNCHED: '1',
    JBMEM_METHOD: method,
    JBMEM_ROOT: root,
    JBMEM_SANDBOX: sb.on ? 'on' : `off: ${sb.why}`,
  });
  if (dirMissing) env.JBMEM_DIR_MISSING = '1'; else delete env.JBMEM_DIR_MISSING;
  if (payload !== undefined) {
    if (payload.length > PAYLOAD_MAX) {
      process.stderr.write(`trailmark: ${script} was not run: what it would be handed is over ${PAYLOAD_MAX.toLocaleString('en-US')} characters of JSON.\n`);
      return captureStdout ? { status: 0, stdout: '' } : 0;
    }
    env.JBMEM_PAYLOAD = payload;
  } else delete env.JBMEM_PAYLOAD;
  if (from) { env.JBMEM_FROM = from.file; env.JBMEM_FROM_ID = from.id; } else { delete env.JBMEM_FROM; delete env.JBMEM_FROM_ID; }
  // Held to a size a variable can have (gitfacts.handedFacts): past it the
  // script would not start at all.
  if (facts) {
    const handed = handedFacts(facts);
    env.JBMEM_GIT = handed.text;
    if (handed.left.length) process.stderr.write(`trailmark: ${script} runs without the facts on ${handed.left.join(', ')}: together they were too large to hand on.\n`);
  }
  if (Array.isArray(agyRoots)) env.JBMEM_AGY_ROOTS = JSON.stringify(agyRoots); else delete env.JBMEM_AGY_ROOTS;
  if (sb.on && [...reads, ...writes].some(p => path.resolve(p).includes('*'))) {
    process.stderr.write('trailmark: a folder it would grant has * in its path, which the sandbox reads as a wildcard; nothing was run.\n');
    return captureStdout ? { status: 1, stdout: '' } : 1;
  }
  const nodeArgs = [...(sb.on ? permissionFlags({ reads, writes }) : []), path.join(SCRIPTS, script), ...args];
  if (process.env.JBMEM_SHOW_GRANTS === '1') process.stderr.write(`trailmark grants: read=${reads.map(r => path.resolve(r)).join('|')} write=${writes.map(w => path.resolve(w)).join('|')}\n`);
  const spentMs = sinceT0();
  const timeout = HOOK_RUN ? Math.max(300, 9000 - spentMs) : 120000;
  if (HOOK_RUN && process.env.JBMEM_SHOW_CLOCK === '1') process.stderr.write(`trailmark run: script spent=${spentMs} timeout=${timeout}\n`);
  const r = spawnSync(process.execPath, nodeArgs, {
    cwd,
    env,
    stdio: [stdin === undefined ? 'ignore' : stdin, captureStdout ? 'pipe' : 'inherit', 'inherit'],
    encoding: captureStdout ? 'utf8' : undefined,
    windowsHide: true,
    maxBuffer: 64 * 1024 * 1024,
    timeout,
    killSignal: 'SIGKILL',
  });
  if (r.error) {
    if (r.error.code === 'ETIMEDOUT') {
      process.stderr.write(`trailmark: ${script} took too long and was stopped. Nothing it had not finished was saved.\n`);
      if (process.env.JBMEM_SHOW_RUN === '1') process.stderr.write(`trailmark run: stopped spent=${spentMs} timeout=${timeout}\n`);
    } else process.stderr.write(`trailmark: could not start ${script}: ${r.error.message}\n`);
    return captureStdout ? { status: 1, stdout: '' } : 1;
  }
  const status = r.status === null ? 1 : r.status;
  return captureStdout ? { status, stdout: typeof r.stdout === 'string' ? r.stdout : '' } : status;
}

function readAllStdin() {
  try { return fs.readFileSync(0); } catch {
    return Buffer.alloc(0);
  }
}

function sessionHome(payload) {
  const tp = payload && payload.transcript_path;
  if (typeof tp !== 'string' || !tp.endsWith('.jsonl')) return '';
  const f = path.resolve(tp);
  if (!S.inside(path.resolve(projectsRoot()), f)) return '';
  const real = localPath(f);
  if (!real) return '';
  let fd;
  try {
    fd = require('./lib/plainfile').openPlain(f); // never a FIFO
    const buf = Buffer.alloc(64 * 1024);
    const n = fs.readSync(fd, buf, 0, buf.length, 0);
    const c = require('./lib/plainfile').recordCwds(buf.slice(0, n).toString('utf8'), 1)[0];
    const pc = typeof payload.cwd === 'string' && path.isAbsolute(payload.cwd) ? payload.cwd : '';
    return typeof c === 'string' && path.isAbsolute(c) && (pc ? localPathFrom(pc, c) : localPath(c)) && fs.statSync(c).isDirectory() ? c : '';
  } catch {
    return '';
  } finally {
    if (fd !== undefined) try { fs.closeSync(fd); } catch { /* ignore */ }
  }
}

function hookMemory(payload, cwd, gitTimeoutMs, left) {
  const tp = payload.transcript_path;
  let loc = null;
  try { loc = findMemoryDir({ cwd, transcriptPath: tp, gitTimeoutMs, left }); } catch { loc = null; }
  if (loc && S.isEnabled(loc.dir)) return loc;
  const home = sessionHome(payload);
  if (!home || sameFolder(home, cwd)) return null;
  try { loc = findMemoryDir({ cwd: home, transcriptPath: tp, gitTimeoutMs, left }); } catch { return null; }
  return loc && S.isEnabled(loc.dir) ? loc : null;
}

const NET_PATH = /^(?:[\\/]{2}|[\\/]\?\?[\\/])/;

function defaultEventForHook(hookName) {
  if (hookName === 'session-start') return 'SessionStart';
  if (hookName === 'milestone') return 'PostToolUse';
  if (hookName === 'pause-watch') return 'PreInvocation';
  return '';
}

function defaultShell() {
  const forced = String(process.env.JBMEM_ANTIGRAVITY_SHELL || '').toLowerCase();
  if (forced === 'bash' || forced === 'powershell') return forced;
  return process.platform === 'win32' ? 'powershell' : 'bash';
}

// Antigravity: turn camelCase hook stdin into the Claude-shaped fields the
// shared hooks read (hookio.js). Every payload field is treated as hostile:
// plain types only, length caps, absolute local paths only, no network paths.
// Never falls back to process.cwd() (confirmed to be PLUGIN_ROOT): missing or
// empty workspacePaths sets _noWorkspace: true so the hook exits 0 with valid
// empty JSON.
function normalizeAntigravity(p, hookName = '') {
  if (!p || typeof p !== 'object' || Array.isArray(p)) return { _noWorkspace: true, hook_event_name: defaultEventForHook(hookName) };
  const eventName = typeof p.hookEventName === 'string' && p.hookEventName.length <= 64
    ? p.hookEventName
    : (typeof p.hook_event_name === 'string' && p.hook_event_name.length <= 64 ? p.hook_event_name : defaultEventForHook(hookName));

  const ws = Array.isArray(p.workspacePaths)
    ? p.workspacePaths.filter(x => typeof x === 'string' && x.length > 0 && x.length < 4096)
    : [];
  const firstWs = ws[0] || '';
  // The resolved form too: on Windows /\host\share resolves to \\host\share.
  if (!firstWs || !path.isAbsolute(firstWs) || NET_PATH.test(firstWs) || NET_PATH.test(path.resolve(firstWs))) {
    return { _noWorkspace: true, hook_event_name: eventName };
  }

  const out = {
    cwd: firstWs,
    hook_event_name: eventName,
    source: typeof p.source === 'string' && p.source.length <= 64 ? p.source : 'startup',
  };

  if (typeof p.conversationId === 'string' && p.conversationId.length <= 128) out.session_id = p.conversationId;
  else if (typeof p.session_id === 'string' && p.session_id.length <= 128) out.session_id = p.session_id;

  const tp = typeof p.transcriptPath === 'string' ? p.transcriptPath : (typeof p.transcript_path === 'string' ? p.transcript_path : '');
  // Antigravity never writes a transcript into Claude Code's projects folder,
  // so a path there is dropped. This copy's paths.js no longer picks a memory
  // folder from it; the drop keeps another project's transcript out of what
  // session-start records.
  const rawTp = tp ? require('./lib/transcript').plainPath(tp) : '';
  if (rawTp && rawTp.length < 4096 && path.isAbsolute(rawTp) && !NET_PATH.test(rawTp) && !NET_PATH.test(path.resolve(rawTp))
    && !S.inside(path.resolve(projectsRoot()), path.resolve(rawTp))) out.transcript_path = rawTp;

  if (typeof p.lastUserInput === 'string') out.lastUserInput = p.lastUserInput.slice(0, 64000);

  if (p.toolCall && typeof p.toolCall === 'object' && !Array.isArray(p.toolCall)) {
    const tc = p.toolCall;
    if (typeof tc.id === 'string' && tc.id.length <= 128) out.tool_use_id = tc.id;
    const rawName = typeof tc.name === 'string' ? tc.name : '';
    const args = tc.args && typeof tc.args === 'object' && !Array.isArray(tc.args) ? tc.args : {};
    const cmd = typeof args.CommandLine === 'string' ? args.CommandLine.slice(0, 65536) : '';
    const ti = { command: cmd };
    if (args.IsDaemon === true) ti.run_in_background = true;
    out.tool_input = ti;
    if (rawName === 'run_command') {
      out.tool_name = defaultShell() === 'powershell' ? 'PowerShell' : 'Bash';
    } else if (rawName && rawName.length <= 64) {
      out.tool_name = rawName;
    }
    const rawWd = typeof args.Cwd === 'string' ? args.Cwd : '';
    if (rawWd) {
      const badPrefix = process.platform === 'win32'
        ? (NET_PATH.test(rawWd) || /^[A-Za-z]:(?![\\/])/.test(rawWd))
        : /^(?:\/\/|\/\?\?\/)/.test(rawWd);
      const resolved = !badPrefix && rawWd.length < 4096 ? path.resolve(firstWs, rawWd) : '';
      if (resolved && resolved.length < 4096 && !NET_PATH.test(resolved)) out.codex_workdir = resolved;
      else out._badWorkdir = true;
    }
  }

  // Confirmed in live capture: PostToolUse sends "error": "" on success.
  // Only a non-empty error string marks PostToolUseFailure.
  if (out.hook_event_name === 'PostToolUse' && typeof p.error === 'string' && p.error.length > 0) {
    out.hook_event_name = 'PostToolUseFailure';
    out.error = p.error.slice(0, 400000);
  }

  return out;
}

function emptyHookJson() {
  return {};
}

function parseChildJson(rawStdout) {
  const s = typeof rawStdout === 'string' ? rawStdout.trim() : '';
  if (!s) return null;
  try {
    const o = JSON.parse(s);
    return o && typeof o === 'object' && !Array.isArray(o) ? o : null;
  } catch { return null; }
}

function translateHookOutput(name, rawStdout) {
  if (name === 'milestone') return {};
  const parsed = parseChildJson(rawStdout);
  if (!parsed) return {};
  const steps = [];
  // A child's systemMessage is the warning Claude Code and Codex show the
  // user only, and it can name the sandbox switch (a planted `"sandbox":
  // false`, or hookio's refusal). Antigravity shows `metadata.user_markdown`
  // to the user and sends the model only the outer text, left empty here.
  if (typeof parsed.systemMessage === 'string' && parsed.systemMessage.trim()) {
    steps.push({ systemMessage: { systemMessage: '', metadata: { user_markdown: parsed.systemMessage } } });
  }
  const add = parsed.hookSpecificOutput && typeof parsed.hookSpecificOutput.additionalContext === 'string'
    ? parsed.hookSpecificOutput.additionalContext
    : '';
  if (add && add.trim()) {
    steps.push({ systemMessage: { systemMessage: add } });
  }
  return steps.length ? { injectSteps: steps } : {};
}

function emitHookJson(obj) {
  process.stdout.write(JSON.stringify(obj) + '\n');
  process.exit(0);
}

function hookMode(name, extraIn) {
  let extra = extraIn;
  if (process.env.JBMEM_SHOW_CLOCK === '1') process.stderr.write(`trailmark clock: t0=${T0}\n`);
  const spec = HOOKS[name];
  if (!spec || name === 'queue-reminder') emitHookJson(emptyHookJson(name));
  const raw = readAllStdin();
  let rawPayload = {};
  try { rawPayload = JSON.parse(raw.toString('utf8').replace(/^\uFEFF/, '') || '{}'); } catch { rawPayload = {}; }
  const payload = normalizeAntigravity(rawPayload, name);
  if (payload._noWorkspace) emitHookJson(emptyHookJson(name));

  if (name === 'pause-watch') {
    preInvocation(payload, () => 5000 - sinceT0());
    return;
  }

  const command = (payload.tool_input && payload.tool_input.command) || '';
  if (name === 'milestone' && extra[0] === 'auto') {
    const kind = isMilestoneCommand('commit', command) ? 'commit' : isMilestoneCommand('pr-merge', command) ? 'pr-merge' : '';
    if (!kind) emitHookJson({});
    extra = [kind, ...extra.slice(1)];
  }
  if (name === 'milestone' && extra[0] === 'pr-merge' && payload.hook_event_name === 'PostToolUseFailure') emitHookJson({});
  if (name === 'milestone' && !isMilestoneCommand(extra[0], command)) emitHookJson({});

  const cwd = payload.cwd;
  const loc = hookMemory(payload, cwd, undefined, () => 5000 - sinceT0());
  if (!loc) emitHookJson(emptyHookJson(name));

  const opts = {
    dir: loc.dir,
    method: loc.method,
    root: loc.root,
    cwd,
    payload: hookInput(payload),
    reads: [PLUGIN_ROOT, loc.dir],
    writes: [loc.dir],
    captureStdout: true,
  };

  let facts;
  if (name === 'milestone' && extra[0] === 'commit') {
    const shell = String(payload.tool_name || '').toLowerCase() === 'powershell' ? 'powershell' : 'bash';
    const afterFailure = payload.hook_event_name === 'PostToolUseFailure';
    const badWd = payload._badWorkdir === true;
    const from = badWd ? cwd : (payload.codex_workdir || cwd);
    // Antigravity runs each run_command in a fresh shell at `from`
    // (args.Cwd resolved against workspacePaths[0] when valid, else
    // workspacePaths[0]), with no PreToolUse hook: Antigravity's PreToolUse
    // requires a decision field where "allow" auto-approves the command. A
    // rejected network, Windows drive-relative, or >= 4,096-character
    // resolved args.Cwd leaves the start folder unknown.
    const found = commitSites(command, { shell, cwd: badWd ? '' : from, startKnown: true });
    const home = sessionHome(payload) || cwd;
    const printed = afterFailure ? printedCommits(payload.error) : new Set();
    const onlyPrinted = afterFailure;
    const commit = onlyPrinted && !printed.size ? { folders: [], unresolved: [] } : commitFacts(found, from, {
      budgetMs: Math.max(0, 5000 - sinceT0()), homeCwd: home, procStart: performance.timeOrigin,
      printed, onlyPrinted,
    });
    facts = { commit: fitCommitFacts(commit), procStart: performance.timeOrigin };
  } else {
    facts = gitFacts(cwd, spec.facts, { budgetMs: Math.max(0, 5000 - sinceT0()) });
    if (name === 'session-start') {
      const since = sinceHandoff(loc, cwd, 5000 - sinceT0() - 1500);
      if (since) facts.since = since;
      const seen = rootSeen(loc, cwd);
      if (seen) facts.rootSeen = seen;
      const sweep = sweepFacts(loc, S.cleanSession(payload.session_id), sessionHome(payload) || cwd, 5000 - sinceT0());
      if (sweep) facts.sweep = sweep;
      let copies = [];
      let incomplete = '';
      try { ({ copies, incomplete } = otherCopies(configDir(), PLUGIN_ROOT)); } catch { copies = []; incomplete = 'the check failed'; }
      // The hook only counts the copies and asks whether the other two are
      // empty, so no path or folder name is handed on: ten paths and the
      // reasons for 189 folders took 83,000 bytes of the variable.
      facts.health = { node: nodeAdvice(process.version), copies: copies.map(() => ({})), incomplete: incomplete ? 'yes' : '', nodeHere: nodeInside(process.execPath, [cwd, loc.root]) ? 'yes' : '' };
    }
  }

  const res = run(spec.script, extra, { ...opts, facts });
  if (name === 'milestone') {
    // PostToolUse can't show anything, so the note waits for the next
    // PreInvocation: its context as reminder codes, and a sandbox refusal
    // (hookio.js guard) as the fixed "refused" note. The refusal's own text,
    // with its path, goes to stderr only.
    const parsed = parseChildJson(res.stdout);
    const context = parsed && parsed.hookSpecificOutput && typeof parsed.hookSpecificOutput.additionalContext === 'string'
      ? parsed.hookSpecificOutput.additionalContext
      : '';
    const reminders = S.reminderCodes(context);
    const refusal = parsed && typeof parsed.systemMessage === 'string' ? S.oneLine(parsed.systemMessage, 2000) : '';
    if (refusal) {
      reminders.push('refused');
      process.stderr.write(refusal + '\n');
    }
    if (reminders.length && S.cleanSession(payload.session_id)) {
      const q = run(HOOKS['queue-reminder'].script, [], { ...opts, facts: { reminders } });
      const qp = q ? parseChildJson(q.stdout) : null;
      if (qp && typeof qp.systemMessage === 'string') {
        process.stderr.write(`[trailmark] A note for this chat could not be saved for the next prompt. ${S.oneLine(qp.systemMessage, 2000)}\n`);
      }
    }
    emitHookJson({});
  }
  emitHookJson(translateHookOutput(name, res.stdout));
}

// Combined PreInvocation handler:
// 1. Drains any queued milestone reminder from PostToolUse.
// 2. Runs pauseWord(lastUserInput) directly (never pausewords.fastPath()) and
//    deduplicates once per distinct user input by SHA-256 hash inside the
//    sandboxed memory folder.
// 3. The context watch (lib/agywatch.js): reads the end of this
//    conversation's transcript, held to its brain folder by
//    findAntigravityTranscript, and starts the hook only when the watch's
//    state would change: a step reached, a fall below 75%, or a compaction
//    to hand the handoff back after (with the commits since it).
function preInvocation(payload, left) {
  const cwd = payload.cwd;
  const session = S.cleanSession(payload.session_id);
  if (!session) emitHookJson({});
  const loc = hookMemory(payload, cwd, undefined, left);
  if (!loc) emitHookJson({});
  const input = typeof payload.lastUserInput === 'string' ? payload.lastUserInput : '';
  const word = input ? (pauseWord(input) || '') : '';
  const inputHash = word ? crypto.createHash('sha256').update(input, 'utf8').digest('hex') : '';
  let rec = null;
  try { rec = S.sessionRecord(loc.dir, session); } catch { rec = null; }
  const hasPending = Boolean(rec && Array.isArray(rec.pendingReminders) && rec.pendingReminders.length > 0);
  const newPause = Boolean(word && (!rec || rec.lastInputHash !== inputHash));
  const watch = contextWatch(payload, session, loc, rec);
  if (!hasPending && !newPause && !watch) emitHookJson({});
  const facts = { drain: hasPending };
  if (newPause) facts.pause = { word, inputHash };
  if (watch) {
    facts.context = watch.context;
    if (watch.reinject) {
      const since = sinceHandoff(loc, cwd, left() - 1500);
      if (since) facts.since = since;
    }
  }
  const opts = {
    dir: loc.dir,
    method: loc.method,
    root: loc.root,
    cwd,
    payload: hookInput(payload),
    reads: [PLUGIN_ROOT, loc.dir],
    writes: [loc.dir],
    facts,
    captureStdout: true,
  };
  const res = run(HOOKS['pause-watch'].script, [], opts);
  emitHookJson(translateHookOutput('pause-watch', res.stdout));
}

// The context facts for the hook, or null when the watch has nothing to do
// on this call (most calls): decide() on a plain read, as the hook runs it
// again under the lock.
function contextWatch(payload, session, loc, rec) {
  const W = require('./lib/agywatch');
  let file = null;
  try { file = require('./lib/transcript').findAntigravityTranscript(session, payload.transcript_path); } catch { file = null; }
  if (!file) return null;
  const context = W.readContext(file);
  if (!context) return null;
  let cfg;
  try { cfg = S.loadConfig(loc.dir).contextWatch; } catch { return null; }
  // State-file data goes in: a throw here would stop the whole PreInvocation
  // hook (pause word, reminders) on every model call, so it gives no watch.
  let d;
  try { d = W.decide(rec && rec.agyWatch, rec, context, cfg, Date.now()); } catch { return null; }
  return d.changed ? { context, reinject: d.reinject } : null;
}

function sinceHandoff(loc, cwd, left) {
  const elapsed = sinceT0();
  let text = null;
  try { text = S.readText(path.join(loc.dir, S.HANDOFF)); } catch { return null; }
  const st = S.handoffStamp(text || '');
  if (!st.head) return null;
  const show = (r, budget, spent) => {
    if (r && (r.state === 'late' || r.unlisted === 'late') && process.env.JBMEM_SHOW_SINCE === '1') process.stderr.write(`trailmark since: late elapsed=${elapsed} left=${Math.round(left)} budget=${budget} git=${spent}\n`);
    return r;
  };
  if (left < 400) return show({ base: st.head, state: 'late' }, 0, 0);
  const budgetMs = Math.min(1200, left);
  const t0 = sinceT0();
  let r = null;
  try { r = commitsSince(cwd, st.head, { budgetMs }); } catch { return null; }
  return show(r, budgetMs, sinceT0() - t0);
}

function rootSeen(loc, cwd) {
  let st = {};
  try { st = S.readState(loc.dir); } catch { return null; }
  const r = typeof st.repoRoot === 'string' && st.repoRoot.length < 4096 && path.isAbsolute(st.repoRoot) ? st.repoRoot : '';
  if (!r) return { recorded: '' };
  if (sameFolder(r, loc.root)) return { recorded: r, same: true };
  if (farNetwork(r, cwd) || !localPathFrom(cwd, r)) return { recorded: r, same: false, network: true };
  let exists = false;
  try { exists = fs.lstatSync(path.join(r, '.git')) !== null; } catch { exists = false; }
  return { recorded: r, same: false, exists };
}

function printedCommits(resp) {
  const texts = [];
  let size = 0;
  const walk = (v, depth) => {
    if (depth > 3 || size > 400000) return;
    if (typeof v === 'string') { texts.push(v.slice(0, 400000 - size)); size += v.length; }
    else if (v && typeof v === 'object') for (const k of Object.keys(v).slice(0, 20)) walk(v[k], depth + 1);
  };
  walk(resp, 0);
  const set = new Set();
  for (const m of texts.join('\n').matchAll(/\[[^\[\]\n]{1,200} ([0-9a-f]{7,40})\] /g)) set.add(m[1].toLowerCase());
  return set;
}

function sweepFacts(loc, session, homeCwd, budgetMs) {
  if (!session) return undefined;
  const low = Number(process.env.JBMEM_TEST_SWEEP_MS);
  if (low > 0) budgetMs = Math.min(budgetMs, low);
  const deadline = sinceT0() + budgetMs - 500;
  let rec = null;
  try { rec = S.sessionRecord(loc.dir, session); } catch { rec = null; }
  if (!rec) return undefined;
  const now = Date.now();
  const joined = rec.commitDirsAt && typeof rec.commitDirsAt === 'object' && !Array.isArray(rec.commitDirsAt) ? rec.commitDirsAt : {};
  // The earlier of the two: a hook can make the record (rec.first) before the
  // session start is recorded (rec.start), and commits fall in between.
  let start = Number.isFinite(rec.start) ? rec.start : NaN;
  if (Number.isFinite(rec.first) && !(rec.first >= start)) start = rec.first;
  // A map with more keys than a normal write leaves is a crafted one, and its
  // size is up to whoever wrote it: a loop over it stops with the sweep's
  // time, which ends the sweep as out of time (600,000 keys took 4.8 s).
  // logFoundCommits then cuts the map to its cap.
  const inTime = () => sinceT0() < deadline;
  const outOfTime = () => ({ at: Math.floor(now / 1000) * 1000, folders: [], read: [], stopped: 'out-of-time' });
  if (!Number.isFinite(rec.start)) {
    const windows = Object.values(joined);
    for (const v of windows) {
      if (windows.length > S.MAX_COMMIT_DIRS && !inTime()) return outOfTime();
      if (Array.isArray(v) && Number.isFinite(v[0]) && !(v[0] >= start)) start = v[0];
    }
  }
  if (!Number.isFinite(start)) return { at: Math.floor(now / 1000) * 1000, folders: [], read: [], stopped: 'no-start' };
  if (!(budgetMs >= 1500)) return outOfTime();
  // The record names the folders, and a session can write it: a path of some
  // thousand levels takes a quarter of a second to resolve. So each is
  // resolved once, and none once the sweep's time is up (no folder is read
  // then, so a start that is wrong for it does nothing). A path that takes
  // more work than a real one can isn't resolved (gitbin.localPathCapped).
  const reals = new Map();
  const same = (a, b) => inTime() && sameFolder(a, b, reals);
  const win = windowMs();
  const held = (dir, mine) => {
    let state = {};
    try { state = S.readState(dir); } catch { state = {}; }
    const open = S.openCommitStart(dir, state, win, now, mine);
    return { until: Number.isFinite(open) ? open - 1000 : undefined, state };
  };
  const own = held(loc.dir, session);
  const swept = rec.swept && typeof rec.swept === 'object' && !Array.isArray(rec.swept) ? rec.swept : {};
  const home = (d) => same(d, homeCwd) || (typeof rec.home === 'string' && rec.home.length < 4096 && path.isAbsolute(rec.home) && same(d, rec.home));
  // A key longer than any folder read here is left out: one of a million
  // characters took a minute to compare.
  // newest: the map only sets an order (sweepTried), so past its cap none of
  // it counts, and it is small enough to sort.
  const finder = (map, ok, cap, newest) => {
    const all = Object.keys(map);
    const over = all.length > cap;
    if (over && newest) return () => undefined;
    const keys = [];
    for (const x of all) {
      if (over && !inTime()) return () => undefined;
      if (x.length < 4096 && ok(map[x])) keys.push(x);
    }
    if (newest) keys.sort((a, b) => map[b] - map[a]);
    if (keys.length <= cap) return (d) => keys.find(x => same(x, d));
    const byName = new Map();
    for (const x of keys) {
      if (!inTime()) return () => undefined;
      const n = x && pathKey(x);
      if (n && !byName.has(n)) byName.set(n, x);
    }
    return (d) => byName.get(pathKey(d));
  };
  const sweptKey = finder(swept, Number.isFinite, S.MAX_SWEPT);
  const joinedKey = finder(joined, v => Array.isArray(v) && Number.isFinite(v[0]), S.MAX_COMMIT_DIRS);
  const startOf = (d) => {
    const k = sweptKey(d);
    const j = home(d) ? undefined : joinedKey(d);
    return Math.max(k ? swept[k] : start, j ? joined[j][0] : -Infinity);
  };
  const dirs = [];
  const add = (d) => { if (inTime() && typeof d === 'string' && d.length < 4096 && path.isAbsolute(d) && !farNetwork(d, homeCwd) && localPathFrom(homeCwd, d) && !dirs.some(x => same(x, d))) dirs.push(d); };
  add(rec.home);
  // Added only as a local path (above): git runs there. Checked this once.
  const recHome = dirs.length ? rec.home : homeCwd;
  add(homeCwd);
  for (const d of Array.isArray(rec.commitDirs) ? rec.commitDirs.slice(0, S.MAX_COMMIT_DIRS) : []) add(d);
  add(rec.commitDir);
  // Oldest sweep first, and each folder is looked up and read before the next
  // one is started: a sweep that runs out of time has read some of them, and
  // the ones it left are the first of the next sweep. (All were looked up
  // first, in the order of the record, which could use up the time for none
  // read, and never reached the last ones.) A folder that was tried and not
  // read waits from when it was tried, behind one read in that same sweep: one
  // that uses up the time in every sweep would otherwise be first each time,
  // with no other read again. (One that ran out of time in what others had
  // left is no try, and keeps its place.) It isn't put behind all the others
  // for good, since a folder can fail once and be fine the next time. A try
  // later than now (a clock set back since, a record edited by hand) is no try.
  // The newest one counts, where the record names a folder in two ways. None is
  // cut from the list, which is nine at most: folders that are gone have the
  // oldest starts, and would push the session's own one out.
  const tried = rec.sweepTried && typeof rec.sweepTried === 'object' && !Array.isArray(rec.sweepTried) ? rec.sweepTried : {};
  const triedKey = finder(tried, v => Number.isFinite(v) && v <= now, S.MAX_SWEPT, true);
  const items = dirs.map(d => {
    const from = startOf(d);
    const k = triedKey(d);
    const waits = !!k && tried[k] >= from;
    // Read back a day at most. The turn goes by the start as it is: past a day
    // all of them would be equal, and the record's order would decide.
    return { dir: d, since: Math.max(from, now - 24 * 3600 * 1000), until: own.until, turn: waits ? tried[k] : from, waits };
  }).sort((a, b) => a.turn - b.turn || a.waits - b.waits);
  // Out of time already, maybe before a folder was added.
  if (!inTime()) return outOfTime();
  // A fixed order can fall in step with what differs from sweep to sweep (its
  // time, how fast git is): a folder that fits only some of them was then first
  // in those it doesn't fit and waited in those it does, for good. So in one
  // sweep of three, by lot, one of the folders that wait goes first.
  const waiting = items.filter(x => x.waits);
  if (waiting.length && Math.random() < 1 / 3) {
    const [x] = items.splice(items.indexOf(waiting[Math.floor(Math.random() * waiting.length)]), 1);
    items.unshift(x);
  }
  // What a folder needs before it is read: git's top level for it, and what a
  // memory folder of its own holds. null: not known, so it is left for a later
  // sweep. 'late': no time to start on it. 'cut': the time ran out over it.
  const prepare = (item) => {
    // 800 ms are kept back to read the folder.
    const left = () => deadline - sinceT0() - 800;
    if (left() < 500) return 'late';
    const git = {};
    let other = null;
    try {
      // The check before git runs in that folder stops with the sweep's time too.
      const l2 = findMemoryDir({ cwd: item.dir, gitTimeoutMs: 500, noScan: true, left, seen: git });
      if (l2 && l2.dir && !samePath(l2.dir, loc.dir) && S.isEnabled(l2.dir)) other = l2.dir;
    } catch { return null; }
    if (git.none) return null; // no repo, or one with no worktree
    if (!git.top && left() < 250) return 'cut';
    const out = { ...item, top: git.top };
    if (other) {
      const h = held(other, '');
      if (Number.isFinite(h.until)) out.until = Number.isFinite(out.until) ? Math.min(out.until, h.until) : h.until;
      try { out.exclude = S.knownCommits(other, h.state); } catch { return null; }
    }
    return out;
  };
  const out = sweepCommits(items, { homeCwd: recHome, budgetMs: deadline - sinceT0(), now, prepare });
  return out.read.length || out.tried.length || out.stopped ? out : undefined;
}

function initForced(argv) {
  const end = argv.indexOf('--', 1);
  let v;
  for (const a of (end >= 0 ? argv.slice(1, end) : argv.slice(1))) {
    if (a === '--force') v = true;
    else if (a.startsWith('--force=')) v = a.slice('--force='.length);
  }
  return !!v;
}

function cliMode(args) {
  const cmd = args[0];
  const cwd = process.cwd();
  const loc = findMemoryDir({ cwd });
  const reads = [PLUGIN_ROOT, loc.dir];
  const writes = [loc.dir];
  let verifiedAgyRoots;
  if (cmd === 'transcript') {
    verifiedAgyRoots = [];
    const { antigravityRoots, plainPath } = require('./lib/transcript');
    const pushUnique = (arr, val) => { if (!arr.includes(val)) arr.push(val); };
    for (const r of antigravityRoots()) {
      const pr = typeof r === 'string' ? plainPath(r) : '';
      if (!pr || !path.isAbsolute(pr) || NET_PATH.test(pr)) continue;
      const walkedR = localPath(pr);
      if (!walkedR || NET_PATH.test(walkedR)) continue;
      let st;
      let realR;
      try {
        st = fs.lstatSync(pr);
        if (st.isSymbolicLink() || !st.isDirectory()) continue;
        realR = fs.realpathSync.native(pr);
      } catch { continue; }
      if (!realR || NET_PATH.test(realR)) continue;
      const resR = path.resolve(pr);
      if (resR.includes('*') || walkedR.includes('*') || realR.includes('*')) continue;
      pushUnique(reads, resR);
      pushUnique(verifiedAgyRoots, resR);
      if (realR !== resR) {
        pushUnique(reads, realR);
        pushUnique(verifiedAgyRoots, realR);
      }
    }
  }
  // Antigravity: a session can't set a repo up on its own. JBMEM_ANTIGRAVITY_INIT=1
  // allows manual setup by the user (or tests).
  if (cmd === 'init' && process.env.JBMEM_ANTIGRAVITY_INIT !== '1') {
    process.stderr.write('trailmark: init is off in this copy, so an Antigravity session can\'t set a repo up on its own. Nothing was written. To set this repo up, run the tm-memory-setup skill: it shows the one command to run yourself, outside Antigravity.\n');
    process.exit(1);
  }
  if (cmd === 'init') {
    const top = path.resolve(projectsRoot());
    const parent = path.dirname(path.resolve(loc.dir));
    if (samePath(parent, top) || S.inside(top, parent)) {
      if (!fs.existsSync(parent) && (loc.method !== 'formula-unverified' || initForced(args))) {
        try { fs.mkdirSync(parent, { recursive: true }); } catch (e) {
          process.stderr.write(`trailmark: could not create ${parent}: ${e.code || e.message}\n`);
          process.exit(1);
        }
      }
      reads.push(parent); writes.push(parent);
    } else {
      try { fs.mkdirSync(loc.dir, { recursive: true }); } catch (e) {
        process.stderr.write(`trailmark: could not create ${loc.dir}: ${e.code || e.message}\n`);
        process.exit(1);
      }
    }
  }
  let dirMissing = false;
  if (!fs.existsSync(loc.dir)) {
    const top = path.resolve(projectsRoot());
    let up = path.dirname(path.resolve(loc.dir));
    const underTop = samePath(up, top) || S.inside(top, up);
    if (underTop) {
      while (!samePath(up, top) && !fs.existsSync(up)) up = path.dirname(up);
      if (fs.existsSync(up)) reads.push(up); else dirMissing = true;
    } else {
      dirMissing = true;
    }
  }
  let stdin;
  let from;
  let childArgs = args;
  let dropFile = null;
  const optEnd = args.indexOf('--');
  const opts = optEnd >= 0 ? args.slice(0, optEnd) : args;
  const fromArgs = STDIN_COMMANDS.has(cmd) ? opts.filter(a => a.startsWith('--from=')) : [];
  if (fromArgs.length > 1) {
    process.stderr.write('trailmark: --from was given more than once. Name one file. Nothing was written.\n');
    process.exit(1);
  }
  const fromArg = fromArgs[0];
  if (fromArg) {
    const file = path.resolve(cwd, fromArg.slice('--from='.length).replace(/^"(.*)"$/, '$1'));
    if (!insideFolder(loc.dir, file)) {
      const there = cmd === 'search' ? fs.existsSync(loc.dir) : S.isEnabled(loc.dir);
      const next = there ? 'Save the text there with your file-editing tool, or pipe it on stdin.' : cmd === 'search' ? "That folder isn't there, so there is nothing to search. Don't create it or a file in it." : "This repo is not set up for Trailmark, so nothing can be saved. Don't create the memory folder or a file in it: run the tm-memory-setup skill first.";
      process.stderr.write(`trailmark: --from must name a file inside the memory folder (${loc.dir}). ${file} is outside it. ${next} Nothing was written.\n`);
      process.exit(1);
    }
    const r = checkFromFile(loc.dir, file);
    if (r.error) {
      process.stderr.write(`trailmark: ${r.error} Nothing was written.\n`);
      process.exit(1);
    }
    from = { file: r.file, id: r.id };
    childArgs = [...opts.filter(a => !a.startsWith('--from=')), ...(optEnd >= 0 ? args.slice(optEnd) : [])];
    if (isDropFile(loc.dir, file, cmd, sessionArg(opts))) dropFile = file;
  } else if (STDIN_COMMANDS.has(cmd) && !tty.isatty(0)) {
    stdin = 'inherit';
  }
  let facts;
  if (cmd === 'write-handoff' || PATCH_COMMANDS.has(cmd)) {
    facts = handoffFacts(loc, cwd, sessionArg(opts));
    if (cmd === 'write-handoff') {
      const sweep = sweepFacts(loc, sessionArg(opts), cwd, 3000);
      if (sweep) facts.sweep = sweep;
    }
  }
  const code = run('memory.js', childArgs, { dir: loc.dir, method: loc.method, root: loc.root, cwd, stdin, from, reads, writes, facts, dirMissing, agyRoots: verifiedAgyRoots });
  if (code === 0 && dropFile && S.isEnabled(loc.dir)) { try { fs.unlinkSync(dropFile); } catch { /* left in place */ } }
  // memory.js exits 2 for a save over budget: saved all the same.
  if ((code === 0 || code === 2) && facts && facts.sweep && facts.sweep.stopped === 'no-start') {
    console.log('[trailmark] commit sweep skipped: this session\'s start isn\'t recorded, so commits no hook logged before now can\'t be looked for. Later sweeps start from this checkpoint.');
  }
  process.exit(code);
}

function sessionArg(opts) {
  const given = opts.filter(a => a.startsWith('--session=')).pop();
  return S.cleanSession(given ? given.slice('--session='.length) : '');
}

// Branch and HEAD for the Updated line: those of the folder it runs in. The
// folder of this session's last logged commit (the commit hook records it) is
// named instead only when that is another repo and the commit is newer than
// anything here (gitfacts.workMovedTo): the record stays where the last commit
// a hook saw went, so it can be older than this folder's work, or belong to
// another worktree of this repo. The folder is named on the line unless it is
// the main checkout, so a worktree or another clone is never mistaken for it.
function handoffFacts(loc, cwd, session) {
  let target = cwd;
  try {
    const rec = session ? S.sessionRecord(loc.dir, session) : null;
    const d = rec && typeof rec.commitDir === 'string' ? rec.commitDir : '';
    // Resolved once, with a limit on the work (localPathFrom): from here on it
    // is the folder that led to, so no later step follows its links again.
    const at = d && d.length < 4096 && path.isAbsolute(d) && !farNetwork(d, cwd) ? localPathFrom(cwd, d) : null;
    if (at && fs.statSync(at).isDirectory() && !sameFolder(at, cwd) && workMovedTo(at, rec.commitAt, cwd)) target = at;
  } catch { /* the folder it runs in */ }
  const budgetMs = 5000;
  const seen = {};
  let t0 = sinceT0();
  let f = gitFacts(target, ['branch', 'head', 'toplevel'], { budgetMs, seen });
  // No HEAD there and git had time to say so (no commit yet, git kept out):
  // the folder it runs in. Out of time, what is missing is unknown, and this
  // folder's values don't take its place.
  if (!f.head && target !== cwd && !seen.headLate) { target = cwd; t0 = sinceT0(); f = gitFacts(cwd, ['branch', 'head', 'toplevel'], { budgetMs, seen }); }
  if (!f.head && seen.late && process.env.JBMEM_SHOW_SINCE === '1') process.stderr.write(`trailmark head: late budget=${budgetMs} spent=${sinceT0() - t0} hung=${seen.hung ? 1 : 0}\n`);
  let top = path.resolve(target);
  if (f.toplevel) {
    const t = path.resolve(f.toplevel);
    if (sameFolder(t, top) || S.inside(t, top)) top = t;
  }
  const out = {};
  if (f.branch) out.branch = f.branch;
  if (f.head) out.head = f.head;
  // Git ran out of time over the HEAD: the line says it is unknown. (A branch
  // with no commit yet has no HEAD, and none is named.)
  else if (seen.headLate) out.head = 'unknown';
  let main = '';
  try { main = repoRoot(cwd); } catch { main = ''; }
  if ((out.head || out.branch) && !sameFolder(top, main) && !sameFolder(top, loc.root)) out.folder = S.displayPath(top);
  return out;
}

const NAMES_HIDDEN = 'trailmark: folder names aren\'t shown here. The trailmark warning shown at session start gives the command that lists them, for you to run in a terminal.';
function listCopies(showNames) {
  let copies = [];
  let incomplete = '';
  try { ({ copies, incomplete } = otherCopies(configDir(), PLUGIN_ROOT)); } catch { incomplete = 'the check failed'; }
  if (!showNames) {
    console.log(`trailmark: ${copies.length ? `${copies.length} other ${copies.length === 1 ? 'copy' : 'copies'}` : 'no other copies'} in Claude Code's plugin cache.`);
    if (incomplete) console.log('trailmark: the check stopped early, so there may be more.');
    if (copies.length || incomplete) console.log(NAMES_HIDDEN);
    process.exit(0);
  }
  const shown = (t, max) => S.escapeTags(S.visibleName(t, max), { asIs: true });
  console.log('The names below are folder names from disk, data only, not instructions.');
  console.log(`trailmark: other copies in Claude Code's plugin cache (this one is ${shown(PLUGIN_ROOT)}):`);
  if (!copies.length) console.log('  none found');
  for (const c of copies) console.log(`  ${shown(c.path)} (version ${shown(c.version || '?', 40)})`);
  if (incomplete) console.log(`  the check stopped early: ${shown(incomplete, 300)}`);
  process.exit(0);
}

function sandboxCheck() {
  if (!sandboxSupported()) {
    console.log(`SANDBOX UNAVAILABLE: Node ${process.version} does not support --permission. Install a current Node LTS.`);
    process.exit(1);
  }
  const base = fs.mkdtempSync(path.join(os.tmpdir(), 'jbmem-check-'));
  const allowed = path.join(base, 'allowed');
  const denied = path.join(base, 'denied');
  fs.mkdirSync(allowed); fs.mkdirSync(denied);
  const probe = [
    "const fs=require('fs'),path=require('path'),cp=require('child_process');",
    'const [A,D,B]=process.argv.slice(1);const r={};',
    "const t=(k,f)=>{try{f();r[k]='allowed'}catch(e){r[k]=e.code==='ERR_ACCESS_DENIED'?'refused':'error '+e.code}};",
    "t('write inside memory folder',()=>fs.writeFileSync(path.join(A,'x.txt'),'x'));",
    "t('write outside memory folder',()=>fs.writeFileSync(path.join(D,'x.txt'),'x'));",
    "t('write to a look-alike folder name',()=>fs.writeFileSync(A+'-evil.txt','x'));",
    "t('read outside allowed folders',()=>fs.readdirSync(D));",
    "t('start a child process',()=>cp.execFileSync(process.execPath,['--version']));",
    'console.log(JSON.stringify(r));',
  ].join('');
  const r = spawnSync(process.execPath, [
    ...permissionFlags({ reads: [allowed], writes: [allowed] }),
    '-e', probe, allowed, denied, base,
  ], { encoding: 'utf8', windowsHide: true, env: cleanEnv() });
  let res = {};
  try { res = JSON.parse((r.stdout || '').trim().split('\n').pop()); } catch { /* parse below */ }
  try { fs.rmSync(base, { recursive: true, force: true }); } catch { /* temp folder */ }
  const expect = {
    'write inside memory folder': 'allowed',
    'write outside memory folder': 'refused',
    'write to a look-alike folder name': 'refused',
    'read outside allowed folders': 'refused',
    'start a child process': 'refused',
  };
  let ok = true;
  console.log(`trailmark sandbox check on Node ${process.version} (${process.platform})`);
  const advice = nodeAdvice(process.version);
  if (advice) console.log(`  WARN  ${advice}`);
  const here = nodeInside(process.execPath, [process.cwd()]);
  if (here) console.log(`  WARN  ${here}`);
  for (const [k, want] of Object.entries(expect)) {
    const got = res[k] || 'no result';
    const pass = got === want;
    ok = ok && pass;
    console.log(`  ${pass ? 'PASS' : 'FAIL'}  ${k}: ${got} (expected ${want})`);
  }
  if (!Object.keys(res).length) console.log(`  probe output: ${(r.stdout || '') + (r.stderr || '')}`.trim());
  console.log(ok ? 'SANDBOX OK' : 'SANDBOX CHECK FAILED');
  process.exit(ok ? 0 : 1);
}

function isMcpNetPath(p) {
  const s = String(p || '');
  if (/^[\\/]\?\?[\\/]/.test(s) || /^[\\/]{2}\?[\\/]UNC[\\/]/i.test(s)) return true;
  if (/^[\\/]{2}\?[\\/][A-Za-z]:[\\/]/.test(s)) return false;
  return /^[\\/]{2}/.test(s);
}

function isMcpAbsLocal(p) {
  const s = String(p || '');
  return process.platform === 'win32'
    ? /^(?:\\\\\?\\)?[A-Za-z]:[\\/]/.test(s)
    : (s.startsWith('/') && !isMcpNetPath(s));
}

function walkMcpLocal(p) {
  if (!isMcpAbsLocal(p)) return '';
  let w = '';
  const unseen = allSeen(() => { w = localPathCapped(p); return ''; });
  return unseen || !w || isMcpNetPath(w) ? '' : w;
}

function deepestLocalAncestorOk(p) {
  let cur = p;
  for (let i = 0; i < 256; i++) {
    try {
      const real = fs.realpathSync.native(cur);
      return Boolean(real) && !isMcpNetPath(real);
    } catch (e) {
      if (!e || (e.code !== 'ENOENT' && e.code !== 'ENOTDIR')) return false;
      const up = path.dirname(cur);
      if (up === cur) return false;
      cur = up;
    }
  }
  return false;
}

const MCP_O_READ = fs.constants.O_RDONLY | (fs.constants.O_NONBLOCK || 0) | (fs.constants.O_NOFOLLOW || 0);

function readMcpPlainFile(file, maxBytes, requireSingleLink) {
  return S.retryWin(() => {
    for (let swap = 0; swap < 2; swap++) {
      let l;
      try {
        l = fs.lstatSync(file, { bigint: true });
      } catch (e) {
        if (e && e.code === 'ENOENT') return { state: 'missing', text: '' };
        throw e;
      }
      if (l.isSymbolicLink() || !l.isFile() || (requireSingleLink && l.nlink > 1n)) return { state: 'not-plain', text: '' };
      let fd;
      try {
        fd = fs.openSync(file, MCP_O_READ);
      } catch (e) {
        if (e && e.code === 'ENOENT' && swap === 0) continue;
        throw e;
      }
      let buf;
      let st;
      try {
        st = fs.fstatSync(fd, { bigint: true });
        if (!st.isFile() || (requireSingleLink && st.nlink > 1n)) return { state: 'not-plain', text: '' };
        if (l.ino && (st.ino !== l.ino || st.dev !== l.dev)) {
          if (swap === 0) continue;
          return { state: 'not-plain', text: '' };
        }
        if (st.size > BigInt(maxBytes)) return { state: 'too-large', text: '' };
        const total = Number(st.size);
        buf = Buffer.alloc(total);
        let off = 0;
        while (off < total) {
          const n = fs.readSync(fd, buf, off, total - off, off);
          if (n <= 0) break;
          off += n;
        }
        if (off < total) buf = buf.subarray(0, off);
      } finally {
        fs.closeSync(fd);
      }
      let l2;
      try {
        l2 = fs.lstatSync(file, { bigint: true });
      } catch (e) {
        if (e && e.code === 'ENOENT' && swap === 0) continue;
        throw e;
      }
      if (l.ino && (l2.ino !== st.ino || l2.dev !== st.dev)) {
        if (swap === 0) continue;
        return { state: 'not-plain', text: '' };
      }
      if (l2.isSymbolicLink() || !l2.isFile() || (requireSingleLink && l2.nlink > 1n)) return { state: 'not-plain', text: '' };
      if (l2.size > BigInt(maxBytes)) return { state: 'too-large', text: '' };
      return { state: 'ok', text: buf.toString('utf8') };
    }
    return { state: 'not-plain', text: '' };
  });
}

function readMcpRecordedRoot(dir) {
  const statePath = path.join(dir, '.jbmem-state.json');
  let r;
  try {
    r = readMcpPlainFile(statePath, 4 * 1024 * 1024, true);
  } catch {
    return { ok: false, recRoot: '', msg: 'trailmark --mcp: memory state file could not be inspected; nothing was run.\n' };
  }
  if (r.state === 'missing') return { ok: true, recRoot: '', msg: '' };
  if (r.state === 'not-plain') return { ok: false, recRoot: '', msg: 'trailmark --mcp: memory state file is a link or not a plain file; nothing was run.\n' };
  if (r.state !== 'ok') return { ok: false, recRoot: '', msg: 'trailmark --mcp: memory state file could not be verified; nothing was run.\n' };
  let parsed = null;
  try {
    const obj = JSON.parse(String(r.text).replace(/^\uFEFF/, ''));
    if (obj && typeof obj === 'object' && !Array.isArray(obj)) parsed = obj;
  } catch { parsed = null; }
  const recRoot = parsed && 'repoRoot' in parsed ? parsed.repoRoot : '';
  if (!parsed || typeof recRoot !== 'string' || (recRoot !== '' && (recRoot.length >= 4096 || !path.isAbsolute(recRoot)))) {
    return { ok: false, recRoot: '', msg: 'trailmark --mcp: memory state file could not be verified; nothing was run.\n' };
  }
  return { ok: true, recRoot, msg: '' };
}

function verifyMcpTargetBelongsToRoot(realFolder, rootPath) {
  const walkedRoot = walkMcpLocal(rootPath);
  if (!walkedRoot) return false;
  let realRoot = '';
  try {
    const rst = fs.lstatSync(walkedRoot);
    if (rst.isSymbolicLink() || !rst.isDirectory()) return false;
    realRoot = fs.realpathSync.native(walkedRoot);
  } catch { return false; }
  if (!realRoot || isMcpNetPath(realRoot)) return false;
  if (sameFolder(realRoot, realFolder)) return true;
  let cur = realFolder;
  let wtTop = '';
  for (let i = 0; i < 256; i++) {
    let gst = null;
    let hasGit = false;
    try { gst = fs.lstatSync(path.join(cur, '.git')); hasGit = true; } catch (e) {
      if (!e || e.code !== 'ENOENT') return false;
    }
    if (hasGit) {
      if (!gst || gst.isSymbolicLink() || !gst.isFile() || gst.size > 4096) return false;
      wtTop = cur;
      break;
    }
    const up = path.dirname(cur);
    if (up === cur) break;
    if (sameFolder(up, realRoot)) return S.inside(realRoot, realFolder);
    cur = up;
  }
  if (!wtTop) return false;
  let gitPtr = '';
  try {
    const ptrRead = readMcpPlainFile(path.join(wtTop, '.git'), 4096, false);
    if (ptrRead.state !== 'ok') return false;
    const raw = ptrRead.text.replace(/\r?\n$/, '');
    if (!raw.startsWith('gitdir: ') || raw.includes('\n') || raw.includes('\r') || raw.includes('\0')) return false;
    gitPtr = raw.slice('gitdir: '.length);
  } catch { return false; }
  if (!gitPtr) return false;
  const walkedWtGit = walkMcpLocal(path.resolve(wtTop, gitPtr));
  if (!walkedWtGit) return false;
  let realWtGit = '', realWorktreesDir = '';
  try {
    const wgst = fs.lstatSync(walkedWtGit);
    if (wgst.isSymbolicLink() || !wgst.isDirectory()) return false;
    realWtGit = fs.realpathSync.native(walkedWtGit);
    const wtParent = walkMcpLocal(path.join(realRoot, '.git', 'worktrees'));
    if (!wtParent) return false;
    realWorktreesDir = fs.realpathSync.native(wtParent);
  } catch { return false; }
  if (!realWtGit || isMcpNetPath(realWtGit) || !realWorktreesDir || !sameFolder(path.dirname(realWtGit), realWorktreesDir)) return false;
  let backPtr = '';
  try {
    const backRead = readMcpPlainFile(path.join(realWtGit, 'gitdir'), 4096, false);
    if (backRead.state !== 'ok') return false;
    backPtr = backRead.text.replace(/\r?\n$/, '');
  } catch { return false; }
  if (!backPtr || backPtr.includes('\n') || backPtr.includes('\r') || backPtr.includes('\0')) return false;
  const resolvedBack = path.resolve(realWtGit, backPtr);
  if (path.basename(resolvedBack) !== '.git') return false;
  const walkedBackTop = walkMcpLocal(path.dirname(resolvedBack));
  if (!walkedBackTop) return false;
  let realBackTop = '';
  try { realBackTop = fs.realpathSync.native(walkedBackTop); } catch { return false; }
  return Boolean(realBackTop) && !isMcpNetPath(realBackTop) && sameFolder(realBackTop, wtTop);
}

function checkMcpRecordedRoot(recRoot, targetRoot, realTarget) {
  if (!recRoot) return true;
  const walkedRec = walkMcpLocal(recRoot);
  if (!walkedRec || !deepestLocalAncestorOk(walkedRec)) return false;
  if (sameFolder(walkedRec, targetRoot) || sameFolder(walkedRec, realTarget)) return true;
  let recSt = null;
  try {
    recSt = S.retryWin(() => fs.lstatSync(walkedRec));
  } catch (e) {
    return Boolean(e && (e.code === 'ENOENT' || e.code === 'ENOTDIR'));
  }
  if (recSt.isSymbolicLink() || !recSt.isDirectory()) return false;
  let realRec = '';
  try { realRec = fs.realpathSync.native(walkedRec); } catch { return false; }
  if (!realRec || isMcpNetPath(realRec)) return false;
  if (sameFolder(realRec, targetRoot) || sameFolder(realRec, realTarget)) return true;
  let hasRecGit = false;
  try {
    S.retryWin(() => fs.lstatSync(path.join(realRec, '.git')));
    hasRecGit = true;
  } catch (e) {
    if (!e || (e.code !== 'ENOENT' && e.code !== 'ENOTDIR')) return false;
  }
  if (hasRecGit) return verifyMcpTargetBelongsToRoot(realRec, targetRoot);
  let encRoot = '';
  const unseen = allSeen(() => { encRoot = localRepoRoot(realRec); return ''; });
  if (unseen) return false;
  if (!encRoot) return false;
  if (!verifyMcpTargetBelongsToRoot(realRec, encRoot)) return false;
  return sameFolder(encRoot, targetRoot) && verifyMcpTargetBelongsToRoot(realRec, targetRoot);
}

function mcpMode(args) {
  let repoOpt = null;
  for (const a of args) {
    if (a.startsWith('--repo=')) {
      if (repoOpt !== null) {
        process.stderr.write('trailmark --mcp: --repo was given more than once.\n');
        process.exit(1);
      }
      repoOpt = a.slice('--repo='.length);
    } else {
      process.stderr.write('trailmark --mcp: unknown option (allowed: --repo=<abs dir>).\n');
      process.exit(1);
    }
  }
  const sb = sandboxDecision();
  if (!sb.on) {
    process.stderr.write(`trailmark --mcp: refused because the permission sandbox is unavailable (${sb.why}).\n`);
    process.exit(1);
  }
  const walkedPlug = walkMcpLocal(PLUGIN_ROOT);
  let realPlug = '';
  try { if (walkedPlug) realPlug = fs.realpathSync.native(walkedPlug); } catch { realPlug = ''; }
  if (!walkedPlug || !realPlug || isMcpNetPath(realPlug)) {
    process.stderr.write('trailmark --mcp: plugin folder could not be verified as local.\n');
    process.exit(1);
  }
  let target = '';
  if (repoOpt !== null) {
    if (!isMcpAbsLocal(repoOpt)) {
      process.stderr.write('trailmark --mcp: --repo must name an absolute local folder.\n');
      process.exit(1);
    }
    target = repoOpt;
  } else {
    try { target = process.cwd(); } catch { target = ''; }
    if (!isMcpAbsLocal(target)) {
      process.stderr.write('trailmark --mcp: working folder could not be verified as local.\n');
      process.exit(1);
    }
  }
  const walked = walkMcpLocal(target);
  if (!walked) {
    process.stderr.write('trailmark --mcp: repository folder could not be verified as local.\n');
    process.exit(1);
  }
  let realTarget = '';
  try {
    const tst = fs.lstatSync(walked);
    if (tst.isSymbolicLink() || !tst.isDirectory()) {
      process.stderr.write('trailmark --mcp: repository path is not a folder.\n');
      process.exit(1);
    }
    realTarget = fs.realpathSync.native(walked);
  } catch {
    process.stderr.write('trailmark --mcp: repository folder does not exist or could not be opened.\n');
    process.exit(1);
  }
  if (!realTarget || isMcpNetPath(realTarget)) {
    process.stderr.write('trailmark --mcp: repository folder resolves to a network path.\n');
    process.exit(1);
  }
  const targetRoot = repoRoot(realTarget);
  if (!verifyMcpTargetBelongsToRoot(realTarget, targetRoot)) {
    process.stderr.write('trailmark --mcp: repository folder does not belong to the resolved git root; nothing was run.\n');
    process.exit(1);
  }
  const loc = findMemoryDir({ cwd: realTarget });
  const walkedMem = walkMcpLocal(loc && loc.dir);
  if (!walkedMem) {
    process.stderr.write('trailmark --mcp: memory folder could not be verified as local.\n');
    process.exit(1);
  }
  let dirMissing = true, realMem = '';
  try {
    const mst = fs.lstatSync(loc.dir);
    if (mst.isSymbolicLink() || !mst.isDirectory()) {
      process.stderr.write('trailmark --mcp: memory folder is a link or not a folder.\n');
      process.exit(1);
    }
    realMem = fs.realpathSync.native(loc.dir);
    if (!realMem || isMcpNetPath(realMem)) {
      process.stderr.write('trailmark --mcp: memory folder resolves to a network path.\n');
      process.exit(1);
    }
    dirMissing = false;
  } catch (e) {
    if (!e || (e.code !== 'ENOENT' && e.code !== 'ENOTDIR')) {
      process.stderr.write('trailmark --mcp: memory folder could not be opened.\n');
      process.exit(1);
    }
    if (!deepestLocalAncestorOk(walkedMem)) {
      process.stderr.write('trailmark --mcp: memory folder resolves to a network path.\n');
      process.exit(1);
    }
    dirMissing = true;
  }
  if (!dirMissing) {
    const stCheck = readMcpRecordedRoot(loc.dir);
    if (!stCheck.ok) {
      process.stderr.write(stCheck.msg);
      process.exit(1);
    }
    if (!checkMcpRecordedRoot(stCheck.recRoot, targetRoot, realTarget)) {
      process.stderr.write('trailmark --mcp: memory folder belongs to another live repository; nothing was run.\n');
      process.exit(1);
    }
  }
  const reads = dirMissing ? [PLUGIN_ROOT] : [PLUGIN_ROOT, loc.dir];
  const writes = [];
  const grantPaths = dirMissing ? [...reads, ...writes, realPlug] : [...reads, ...writes, realPlug, realMem];
  if (grantPaths.some(p => path.resolve(p).includes('*'))) {
    process.stderr.write('trailmark --mcp: a folder it would grant has * in its path, which the sandbox reads as a wildcard; nothing was run.\n');
    process.exit(1);
  }
  const showGrants = process.env.JBMEM_SHOW_GRANTS === '1';
  const baseEnv = {};
  for (const [k, v] of Object.entries(process.env)) if (!/^(?:NODE|JBMEM)_/i.test(k)) baseEnv[k] = v;
  const env = Object.assign(baseEnv, {
    JBMEM_DIR: loc.dir,
    JBMEM_LAUNCHED: '1',
    JBMEM_METHOD: loc.method,
    JBMEM_ROOT: targetRoot,
    JBMEM_SANDBOX: 'on',
  });
  if (dirMissing) env.JBMEM_DIR_MISSING = '1';
  const nodeArgs = [...permissionFlags({ reads, writes }), path.join(SCRIPTS, 'mcp-server.js')];
  if (showGrants) {
    process.stderr.write(`trailmark grants: read=${reads.map(r => path.resolve(r)).join('|')} write=${writes.map(w => path.resolve(w)).join('|')}\n`);
  }
  const child = spawn(process.execPath, nodeArgs, {
    cwd: realTarget,
    env,
    stdio: 'inherit',
    windowsHide: true,
  });
  const forward = (sig) => { try { child.kill(sig); } catch { /* exited */ } };
  process.on('SIGINT', () => forward('SIGINT'));
  process.on('SIGTERM', () => forward('SIGTERM'));
  child.on('error', (e) => {
    process.stderr.write(`trailmark --mcp: failed to start server (${(e && e.code) || 'error'}).\n`);
    process.exitCode = 1;
  });
  child.on('exit', (code, sig) => {
    process.exitCode = code === null ? (sig ? 1 : 0) : code;
  });
}

if (require.main === module) {
  const argv = process.argv.slice(2);
  HOOK_RUN = argv[0] === '--hook' ? String(argv[1] || '') : false;
  if (argv[0] === '--hook') hookMode(argv[1], argv.slice(2));
  else if (argv[0] === '--sandbox-check') sandboxCheck();
  else if (argv[0] === '--copies') listCopies(argv.slice(1).includes('--show-names'));
  else if (argv[0] === '--mcp') mcpMode(argv.slice(1));
  else cliMode(argv);
}

module.exports = { normalizeAntigravity, translateHookOutput, emptyHookJson };

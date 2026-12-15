#!/usr/bin/env node
// trailmark-cli.js -- unified release-folder CLI for install, init and doctor.
// Invoked by root ./trailmark (macOS, Linux) and .\trailmark.cmd (Windows).
//
//   trailmark install [flags]   delegates to install.ps1 (Windows) or install.sh (macOS, Linux)
//   trailmark init [flags]      sets up Trailmark for a repo (requires TTY typed folder name, or JBMEM_CLI_INIT=1)
//   trailmark doctor [flags]    runs install check, --sandbox-check, dir and status (read-only)
//
// Security invariants:
//   - Sets NoDefaultCurrentDirectoryInExePath=1 before any child spawn.
//   - Keeps only absolute local PATH entries (skipping ".", empty, relative,
//     drive-relative, network/UNC, internal-quote, trailing-dot/space alias,
//     release-folder and working-folder entries).
//   - Resolves pwsh, powershell.exe, bash and host CLIs to absolute verified
//     local paths and uses process.execPath for Node; never passes shell: true.
//   - Uses tty.isatty(0/1) so fd 0 stays blocking on Linux and macOS.
//   - Exits non-zero when a child fails to start or terminates on a signal.

'use strict';

process.env.NoDefaultCurrentDirectoryInExePath = '1';

function getEnvValue(env, name, platform = process.platform) {
  if (!env || typeof env !== 'object') return undefined;
  if (Object.prototype.hasOwnProperty.call(env, name) && env[name] !== undefined) {
    return env[name];
  }
  if (platform === 'win32') {
    const target = String(name).toUpperCase();
    for (const k of Object.keys(env)) {
      if (k.toUpperCase() === target && env[k] !== undefined) return env[k];
    }
  }
  return undefined;
}

const SCRIPT_INIT_OPT_IN = getEnvValue(process.env, 'JBMEM_CLI_INIT') === '1';
for (const k of Object.keys(process.env)) {
  if (k.toUpperCase() === 'JBMEM_CLI_INIT') delete process.env[k];
}

const fs = require('fs');
const os = require('os');
const path = require('path');
const tty = require('tty');
const { spawnSync } = require('child_process');

// Matches \\server, //server, mixed /\server or \/server, \\?\UNC\server and \??\...
function isNetworkPath(p) {
  const s = String(p || '');
  if (/^[\\/]\?\?[\\/]/.test(s)) return true;
  if (/^[\\/]{2}\?[\\/]UNC[\\/]/i.test(s)) return true;
  if (/^[\\/]{2}\?[\\/][A-Za-z]:[\\/]/.test(s)) return false;
  return /^[\\/]{2}/.test(s);
}

function hasWinDotEndSegment(p) {
  const s = String(p || '');
  return /[. ](?:[\\/]|$)/.test(s) && s.split(/[\\/]+/).some((x) => x !== '.' && x !== '..' && /[. ]$/.test(x));
}

function walkLocalPathNoFollow(targetPath, platform = process.platform) {
  const rawStr = String(targetPath || '');
  if (!rawStr || rawStr.length > 32767 || /[\0\uFFFD]/.test(rawStr) || isNetworkPath(rawStr)) return '';
  const isWin = platform === 'win32';
  const P = isWin ? path.win32 : path.posix;
  if (isWin && hasWinDotEndSegment(rawStr)) return '';
  let cur;
  if (isWin) {
    cur = P.resolve(rawStr);
  } else if (rawStr.startsWith('/')) {
    cur = rawStr;
  } else {
    let baseCwd = '';
    try { baseCwd = process.cwd(); } catch { return ''; }
    if (!baseCwd || !baseCwd.startsWith('/') || isNetworkPath(baseCwd) || /[\0\uFFFD]/.test(baseCwd)) return '';
    cur = /\/$/.test(baseCwd) ? baseCwd + rawStr : `${baseCwd}/${rawStr}`;
  }
  if (isNetworkPath(cur)) return '';
  for (let hop = 0; hop <= 40; hop++) {
    if (!cur || cur.length > 32767 || isNetworkPath(cur)) return '';
    if (isWin && hasWinDotEndSegment(cur)) return '';
    const root = P.parse(cur).root;
    if (!root) return '';
    const parts = cur.slice(root.length).split(isWin ? /[\\/]+/ : /\/+/).filter((x) => x && x !== '.');
    let at = root;
    let relinked = false;
    for (let i = 0; i < parts.length; i++) {
      if (parts[i] === '..') { at = P.dirname(at); continue; }
      const next = P.join(at, parts[i]);
      let st;
      try {
        st = fs.lstatSync(next);
      } catch (e) {
        const code = e && e.code;
        if (code === 'ENOENT' || code === 'ENOTDIR') {
          if (parts.slice(i + 1).includes('..')) return '';
          if (platform === process.platform) {
            try {
              const realAt = fs.realpathSync.native(at);
              if (!realAt || isNetworkPath(realAt)) return '';
            } catch {
              // Unmounted drive letter in synthetic unit tests throws ENOENT on at; keep if localPath accepted rawStr.
            }
          }
          return P.resolve(at, ...parts.slice(i));
        }
        return '';
      }
      if (st.isSymbolicLink()) {
        if (hop >= 40) return '';
        let t;
        try { t = fs.readlinkSync(next); } catch { return ''; }
        if (!t || /[\0\uFFFD]/.test(t) || isNetworkPath(t)) return '';
        if (isWin) {
          let normT = t;
          if (/^(?:\\\?\?\\|\\\\\?\\)[A-Za-z]:(?:[\\/]|$)/.test(normT)) {
            normT = normT.slice(4);
            if (normT.length === 2) normT += '\\';
          }
          const cleanT = normT.replace(/"/g, '').trim();
          if (/^[A-Za-z]:(?![\\/])/.test(cleanT) || /^[\\/](?![\\/])/.test(cleanT) || hasWinDotEndSegment(cleanT) || isNetworkPath(cleanT)) {
            return '';
          }
          t = normT;
        }
        const rest = parts.slice(i + 1).join(P.sep);
        if (isWin) {
          cur = P.isAbsolute(t) ? P.resolve(t) : P.resolve(at, t);
          if (rest) cur = P.resolve(cur, rest);
        } else {
          cur = t.startsWith('/') ? t : (/\/$/.test(at) ? at + t : `${at}/${t}`);
          if (rest) cur = /\/$/.test(cur) ? cur + rest : `${cur}/${rest}`;
        }
        if (isNetworkPath(cur)) return '';
        relinked = true;
        break;
      }
      at = next;
    }
    if (!relinked) return at;
  }
  return '';
}

const RAW_HERE = path.resolve(__dirname, '..');
let HERE = RAW_HERE;
let HERE_LOCAL_OK = false;
if (walkLocalPathNoFollow(RAW_HERE)) {
  try {
    const rp = fs.realpathSync.native(RAW_HERE);
    if (!isNetworkPath(rp)) {
      HERE = rp;
      HERE_LOCAL_OK = true;
    }
  } catch {
    HERE = RAW_HERE;
  }
}

const CC_LAUNCHER = path.join(HERE, 'plugins', 'trailmark', 'scripts', 'trailmark.js');
const HEALTH_PATH = path.join(HERE, 'plugins', 'trailmark', 'scripts', 'lib', 'health.js');
const GITBIN_PATH = path.join(HERE, 'plugins', 'trailmark', 'scripts', 'lib', 'gitbin.js');
const STORE_PATH = path.join(HERE, 'plugins', 'trailmark', 'scripts', 'lib', 'store.js');

// Secondary defense-in-depth layer for `trailmark init`: environment variables
// set inside Claude Code, Codex and Antigravity agent sessions. Primary gate is
// opt-in (interactive TTY + typed repo folder name, or JBMEM_CLI_INIT=1).
const AGENT_ENV_VARS = [
  'CLAUDECODE',
  'CLAUDE_CODE_ENTRYPOINT',
  'CODEX_SANDBOX',
  'CODEX_SANDBOX_NETWORK_DISABLED',
  'CODEX_THREAD_ID',
  'ANTIGRAVITY_AGENT',
  'ANTIGRAVITY_CONVERSATION_ID',
];

const JBMEM_INTERNAL_VARS = [
  'JBMEM_DIR',
  'JBMEM_DIR_MISSING',
  'JBMEM_LAUNCHED',
  'JBMEM_METHOD',
  'JBMEM_ROOT',
  'JBMEM_GIT',
  'JBMEM_PAYLOAD',
  'JBMEM_FROM',
  'JBMEM_FROM_ID',
  'JBMEM_CLI_INIT',
];

const INSTALL_COMMON_FLAGS = new Map([
  ['--claude', '-Claude'],
  ['--codex', '-Codex'],
  ['--antigravity', '-Antigravity'],
  ['--check', '-Check'],
  ['--uninstall', '-Uninstall'],
  ['--allow-old-node', '-AllowOldNode'],
  ['--repoint', '-Repoint'],
  ['--preflight', '-Preflight'],
]);

const INSTALL_WIN_FLAGS = new Map([
  ['--watchdog', '-Watchdog'],
  ['--set-no-cwd-lookup', '-SetNoCwdLookup'],
]);

const DOCTOR_FORWARD_FLAGS = new Map([
  ['--claude', '-Claude'],
  ['--codex', '-Codex'],
  ['--antigravity', '-Antigravity'],
  ['--allow-old-node', '-AllowOldNode'],
  ['--repoint', '-Repoint'],
]);

// Strips Windows per-segment trailing dots and spaces (RS-D-findgitdot), and
// marks segments that collapse to empty (e.g. "..." or " ") as invalid.
function cleanWinPathSegments(raw) {
  const s = String(raw || '').replace(/\//g, '\\');
  if (!s || isNetworkPath(s) || !/^[A-Za-z]:\\/.test(s)) {
    return { valid: false, value: '' };
  }
  const segs = s.split('\\');
  const out = [segs[0]];
  for (let i = 1; i < segs.length; i++) {
    const g = segs[i];
    if (!g || g === '.') continue;
    if (g === '..') {
      if (out.length > 1) out.pop();
      continue;
    }
    const trimmed = g.replace(/[. ]+$/, '');
    if (!trimmed) return { valid: false, value: '' };
    out.push(trimmed);
  }
  const joined = out.join('\\');
  return { valid: true, value: joined.length === 2 ? `${joined}\\` : joined };
}

function normDir(dir, platform = process.platform) {
  if (platform === 'win32') {
    const r0 = path.win32.resolve(String(dir || ''));
    const cw = cleanWinPathSegments(r0);
    const base = cw.valid ? cw.value : r0;
    const root = path.win32.parse(base).root;
    const trimmed = base.length > root.length ? base.replace(/(?<![\\/])[\\/]+$/, '') : base;
    return trimmed.toLowerCase();
  }
  const r = path.posix.resolve(String(dir || ''));
  const root = path.posix.parse(r).root;
  return r.length > root.length ? r.replace(/(?<![\\/])[\\/]+$/, '') : r;
}

function normVariants(dir, platform = process.platform) {
  const out = [normDir(dir, platform)];
  if (platform === process.platform && !isNetworkPath(dir)) {
    try {
      if (isLocalPathSafe(String(dir), platform)) {
        const rp = fs.realpathSync.native(String(dir));
        if (!isNetworkPath(rp)) {
          const nr = normDir(rp, platform);
          if (nr !== out[0]) out.push(nr);
        }
      }
    } catch { /* non-existent path or unmounted drive */ }
  }
  return out;
}

function sameDir(a, b, platform = process.platform) {
  if (!a || !b) return false;
  const va = normVariants(a, platform);
  const vb = normVariants(b, platform);
  return va.some((x) => vb.includes(x));
}

function insideOrSame(parent, child, platform = process.platform) {
  if (!parent || !child) return false;
  const sep = platform === 'win32' ? '\\' : '/';
  const vp = normVariants(parent, platform);
  const vc = normVariants(child, platform);
  for (const p of vp) {
    const prefix = p.endsWith(sep) ? p : p + sep;
    for (const c of vc) {
      if (p === c || c.startsWith(prefix)) return true;
    }
  }
  return false;
}

// Filters PATH down to absolute, local directory entries, excluding ".", empty,
// relative, drive-relative (C:foo), rootless (\foo on win32), internal quotes,
// invalid dot/space segments, network/UNC, the release folder and cwd.
function sanitizePathEntries(rawPath, { platform = process.platform, releaseRoot = HERE, cwd = process.cwd() } = {}) {
  const sep = platform === 'win32' ? ';' : ':';
  const parts = String(rawPath || '').split(sep);
  const keep = [];
  const dropped = [];
  for (const part of parts) {
    let t = platform === 'win32' ? part.trim() : part;
    if (platform === 'win32' && t.startsWith('"') && t.endsWith('"') && t.length >= 2) {
      t = t.slice(1, -1).trim();
    }
    if (!t) {
      if (part !== '' || parts.length > 1) dropped.push(part);
      continue;
    }
    if (platform === 'win32' && t.includes('"')) {
      dropped.push(t);
      continue;
    }
    if (isNetworkPath(t)) { dropped.push(t); continue; }
    if (platform === 'win32') {
      const cw = cleanWinPathSegments(t);
      if (!cw.valid) {
        dropped.push(t);
        continue;
      }
      t = cw.value;
    } else if (!t.startsWith('/') || t.startsWith('//')) {
      dropped.push(t);
      continue;
    }
    if (platform === process.platform) {
      if (!isLocalPathSafe(t, platform)) {
        dropped.push(t);
        continue;
      }
      try {
        const rp = fs.realpathSync.native(t);
        if (isNetworkPath(rp)) {
          dropped.push(t);
          continue;
        }
      } catch { /* non-existent PATH folder */ }
    }
    if ((releaseRoot && insideOrSame(releaseRoot, t, platform)) || (cwd && sameDir(cwd, t, platform))) {
      dropped.push(t);
      continue;
    }
    keep.push(t);
  }
  return { entries: keep, pathValue: keep.join(sep), dropped };
}

function isLocalPathSafe(filePath, platform = process.platform) {
  if (!filePath || isNetworkPath(filePath)) return false;
  if (platform === process.platform) {
    if (!walkLocalPathNoFollow(filePath, platform)) return false;
    if (HERE_LOCAL_OK) {
      try {
        const st = fs.lstatSync(GITBIN_PATH);
        if (!st.isSymbolicLink() && st.isFile() && !require(GITBIN_PATH).localPath(filePath)) return false;
      } catch {
        return false;
      }
    }
  }
  return true;
}

function isExecutableFile(filePath, platform = process.platform) {
  if (!isLocalPathSafe(filePath, platform)) return false;
  try {
    const st = fs.statSync(filePath);
    if (!st.isFile()) return false;
    if (platform !== 'win32') fs.accessSync(filePath, fs.constants.X_OK);
    return true;
  } catch {
    return false;
  }
}

function verifyResolvedExe(candidate, { platform = process.platform, releaseRoot = HERE, cwd = process.cwd(), extraCwd = '' } = {}) {
  if (!isExecutableFile(candidate, platform)) return '';
  const P = platform === 'win32' ? path.win32 : path.posix;
  let resolved = candidate;
  if (platform === process.platform) {
    try {
      resolved = fs.realpathSync.native(candidate);
    } catch {
      return '';
    }
  }
  if (!resolved || isNetworkPath(resolved)) return '';
  if (releaseRoot && (insideOrSame(releaseRoot, resolved, platform) || insideOrSame(releaseRoot, P.dirname(resolved), platform))) {
    return '';
  }
  if (cwd && (sameDir(cwd, P.dirname(resolved), platform) || sameDir(cwd, resolved, platform))) {
    return '';
  }
  if (extraCwd && (sameDir(extraCwd, P.dirname(resolved), platform) || sameDir(extraCwd, resolved, platform))) {
    return '';
  }
  return resolved;
}

// Resolves a binary name (or candidate names) to a verified absolute local path
// across sanitized PATH entries only, never looking in cwd or the release folder
// and refusing symlinks/junctions to network shares, cwd or the release folder.
function resolveExe(candidates, { entries, platform = process.platform, releaseRoot = HERE, cwd = process.cwd(), extraCwd = '' } = {}) {
  const names = Array.isArray(candidates) ? candidates : [candidates];
  const P = platform === 'win32' ? path.win32 : path.posix;
  const dirs = Array.isArray(entries) ? entries : sanitizePathEntries(process.env.PATH, { platform, releaseRoot, cwd }).entries;
  for (const dir of dirs) {
    if (!dir || isNetworkPath(dir)) continue;
    if ((releaseRoot && insideOrSame(releaseRoot, dir, platform)) || (cwd && sameDir(cwd, dir, platform)) || (extraCwd && sameDir(extraCwd, dir, platform))) continue;
    for (const name of names) {
      const full = P.join(dir, name);
      const ok = verifyResolvedExe(full, { platform, releaseRoot, cwd, extraCwd });
      if (ok) return ok;
    }
  }
  return '';
}

function resolveWindowsPowerShell({ entries, platform = process.platform, env = process.env, releaseRoot = HERE, cwd = process.cwd(), extraCwd = '' } = {}) {
  const pwsh = resolveExe(['pwsh.exe'], { entries, platform, releaseRoot, cwd, extraCwd });
  if (pwsh) return { exe: pwsh, kind: 'pwsh' };
  const sysRoot = String(getEnvValue(env, 'SystemRoot', 'win32') || getEnvValue(env, 'windir', 'win32') || '').trim();
  if (
    sysRoot &&
    !isNetworkPath(sysRoot) &&
    /^[A-Za-z]:[\\/]/.test(sysRoot) &&
    !(releaseRoot && insideOrSame(releaseRoot, sysRoot, platform)) &&
    !(cwd && insideOrSame(cwd, sysRoot, platform)) &&
    !(extraCwd && insideOrSame(extraCwd, sysRoot, platform))
  ) {
    const ps51 = path.win32.join(sysRoot, 'System32', 'WindowsPowerShell', 'v1.0', 'powershell.exe');
    const verified = verifyResolvedExe(ps51, { platform, releaseRoot, cwd, extraCwd });
    if (verified) return { exe: verified, kind: 'powershell51' };
  }
  const fallback = resolveExe(['powershell.exe'], { entries, platform, releaseRoot, cwd, extraCwd });
  if (fallback) return { exe: fallback, kind: 'powershell51' };
  return { exe: '', kind: '' };
}

function resolvePosixBash({ entries, platform = process.platform, releaseRoot = HERE, cwd = process.cwd(), extraCwd = '' } = {}) {
  const found = resolveExe(['bash'], { entries, platform, releaseRoot, cwd, extraCwd });
  if (found) return found;
  for (const std of ['/usr/bin/bash', '/bin/bash']) {
    const verified = verifyResolvedExe(std, { platform, releaseRoot, cwd, extraCwd });
    if (verified) return verified;
  }
  return '';
}

function resolveHostClis({ entries, platform = process.platform, releaseRoot = HERE, cwd = process.cwd(), extraCwd = '' } = {}) {
  const out = Object.create(null);
  for (const tool of ['claude', 'codex', 'agy']) {
    const names = platform === 'win32' ? [`${tool}.exe`, `${tool}.cmd`] : [tool];
    const p = resolveExe(names, { entries, platform, releaseRoot, cwd, extraCwd });
    if (p) out[tool] = p;
  }
  return out;
}

function buildChildEnv(baseEnv = process.env, { pathValue, clearPsModulePath = false } = {}) {
  const out = Object.create(null);
  for (const [k, v] of Object.entries(baseEnv)) {
    if (v === undefined) continue;
    const up = k.toUpperCase();
    if (up === 'PATH' || up === 'NODEFAULTCURRENTDIRECTORYINEXEPATH') continue;
    if (clearPsModulePath && up === 'PSMODULEPATH') continue;
    if (JBMEM_INTERNAL_VARS.includes(up)) continue;
    out[k] = v;
  }
  out.PATH = pathValue;
  out.NoDefaultCurrentDirectoryInExePath = '1';
  return out;
}

function exitCodeOf(r) {
  if (!r || r.error) return 1;
  if (r.signal) {
    const sigs = os.constants && os.constants.signals;
    const n = sigs && typeof sigs[r.signal] === 'number' ? sigs[r.signal] : 0;
    return n > 0 ? 128 + n : 1;
  }
  return typeof r.status === 'number' ? r.status : 1;
}

function runChild(exe, args, { cwd = process.cwd(), env, stdio = 'inherit', input } = {}) {
  if (!exe || !path.isAbsolute(exe) || isNetworkPath(exe)) {
    return { status: null, signal: null, stdout: '', stderr: '', error: new Error('refused non-absolute executable') };
  }
  const opts = {
    cwd,
    env,
    stdio,
    shell: false,
    windowsHide: true,
    encoding: stdio === 'pipe' ? 'utf8' : undefined,
    maxBuffer: stdio === 'pipe' ? 16 * 1024 * 1024 : undefined,
  };
  if (input !== undefined) opts.input = input;
  return spawnSync(exe, args, opts);
}

// Control characters (C0, DEL, C1), LS/PS line separators, and Unicode bidi
// override/isolate/mark characters (U+061C, U+200E, U+200F, U+202A..U+202E, U+2066..U+2069).
function isUnsafeCodePoint(cp) {
  return (
    cp < 32 ||
    (cp >= 127 && cp <= 159) ||
    cp === 0x061c ||
    cp === 0x200e ||
    cp === 0x200f ||
    cp === 0x2028 ||
    cp === 0x2029 ||
    (cp >= 0x202a && cp <= 0x202e) ||
    (cp >= 0x2066 && cp <= 0x2069)
  );
}

function sanitizeTextOneLine(s, max = 500) {
  const str = String(s || '');
  let out = '';
  for (const ch of str) {
    if (out.length >= max) { out += '...'; break; }
    const cp = ch.codePointAt(0);
    if (isUnsafeCodePoint(cp)) out += ' ';
    else if (ch === '<') out += '<\\';
    else out += ch;
  }
  return out;
}

function cleanMultilineText(txt, maxPerLine = 1000) {
  return String(txt || '')
    .split(/\r?\n/)
    .map((l) => sanitizeTextOneLine(l, maxPerLine))
    .join('\n');
}

function sanitizeJsonValue(val) {
  if (typeof val === 'string') return sanitizeTextOneLine(val, 1000);
  if (Array.isArray(val)) return val.map(sanitizeJsonValue);
  if (val && typeof val === 'object') {
    const out = {};
    for (const [k, v] of Object.entries(val)) {
      out[sanitizeTextOneLine(k, 120)] = sanitizeJsonValue(v);
    }
    return out;
  }
  return val;
}

function hasBadFolderChars(s) {
  const str = String(s || '');
  if (!str || str.length > 255) return true;
  for (const ch of str) {
    if (isUnsafeCodePoint(ch.codePointAt(0))) return true;
  }
  return false;
}

function mainUsage() {
  return [
    'Usage: trailmark <command> [options]',
    '',
    'Commands:',
    '  install   Install or uninstall Trailmark for Claude Code, Codex and Antigravity',
    '  init      Set up Trailmark for a repository (interactive TTY or JBMEM_CLI_INIT=1)',
    '  doctor    Run read-only preflight, sandbox and repository checks',
    '',
    'Run `trailmark <command> --help` for command options.',
  ].join('\n');
}

function installUsage() {
  return [
    'Usage: trailmark install [options]',
    '',
    'Installs Trailmark from this release folder for each tool found on PATH',
    '(claude, codex, agy), or for the tools named below:',
    '  --claude              Install for Claude Code',
    '  --codex               Add the Codex marketplace',
    '  --antigravity         Install for Antigravity',
    '  --check               Run preflight checks only, change nothing',
    '  --uninstall           Uninstall from named or found tools (keeps memory folders)',
    '  --allow-old-node      Continue on a Node version below the security floor',
    '  --repoint             Repoint an existing trailmark-claude marketplace here',
    '  --preflight           Migration preflight check for Claude Code',
    '  --set-no-cwd-lookup   Windows only: set NoDefaultCurrentDirectoryInExePath=1 for your user',
    '  --watchdog            Windows only: also install trailmark-watchdog',
    '  -h, --help            Show this help',
  ].join('\n');
}

function initUsage() {
  return [
    'Usage: trailmark init [--repo=<dir>] [--public] [--force] [--allow-old-node]',
    '',
    'Sets up Trailmark in the target repository (default: current folder).',
    'Requires an interactive terminal where you type the repository folder name',
    'to confirm, or JBMEM_CLI_INIT=1 for non-interactive scripts outside an agent.',
    '',
    'Options:',
    '  --repo=<dir>        Repository folder to set up (default: current working folder)',
    '  --public            Mark the repository as public for memory-prune publish checks',
    '  --force             Required with JBMEM_CLI_INIT=1 when Claude Code has not opened the repo yet',
    '  --allow-old-node    Continue on a Node version below the security floor',
    '  -h, --help          Show this help',
  ].join('\n');
}

function doctorUsage() {
  return [
    'Usage: trailmark doctor [--repo=<dir>] [--claude] [--codex] [--antigravity] [--allow-old-node] [--repoint] [--json]',
    '',
    'Runs read-only checks from this release folder (changes nothing):',
    '  1. Release-folder and host checks (install.ps1 -Doctor / install.sh --doctor)',
    '  2. Node permission-model check (--sandbox-check)',
    '  3. Repository memory folder resolution and status (dir and status)',
    '',
    'Options:',
    '  --repo=<dir>        Repository folder to inspect (default: current working folder)',
    '  --claude            Scope installer preflight check to Claude Code',
    '  --codex             Scope installer preflight check to Codex',
    '  --antigravity       Scope installer preflight check to Antigravity',
    '  --allow-old-node    Treat an older Node version as a warning during the installer and sandbox checks',
    '  --repoint           Allow marketplace path differences during the installer preflight check',
    '  --json              Print one JSON report',
    '  -h, --help          Show this help',
  ].join('\n');
}

function parseInstallArgs(args, platform = process.platform) {
  const posixArgs = [];
  const winArgs = [];
  const seen = new Set();
  for (const a of args) {
    if (a === '-h' || a === '--help') return { help: true };
    if (INSTALL_COMMON_FLAGS.has(a)) {
      if (!seen.has(a)) {
        seen.add(a);
        posixArgs.push(a);
        winArgs.push(INSTALL_COMMON_FLAGS.get(a));
      }
      continue;
    }
    if (INSTALL_WIN_FLAGS.has(a)) {
      if (platform !== 'win32') {
        return { error: `trailmark install: ${a} is supported only on Windows.`, code: 2 };
      }
      if (!seen.has(a)) {
        seen.add(a);
        winArgs.push(INSTALL_WIN_FLAGS.get(a));
      }
      continue;
    }
    return { error: `trailmark install: unknown option: ${sanitizeTextOneLine(a, 120)} (see trailmark install --help)`, code: 2 };
  }
  if (seen.has('--uninstall') && (seen.has('--check') || seen.has('--preflight'))) {
    return { error: 'trailmark install: --uninstall cannot be combined with --check or --preflight.', code: 2 };
  }
  return { help: false, posixArgs, winArgs };
}

function parseInitArgs(args) {
  let repo = null;
  let publicRepo = false;
  let force = false;
  let allowOldNode = false;
  for (const a of args) {
    if (a === '-h' || a === '--help') return { help: true };
    if (a === '--public') { publicRepo = true; continue; }
    if (a === '--force') { force = true; continue; }
    if (a === '--allow-old-node') { allowOldNode = true; continue; }
    if (a === '--repo' || a === '--repo=') {
      return { error: 'trailmark init: --repo requires a folder path (--repo=<dir>).', code: 2 };
    }
    if (a.startsWith('--repo=')) {
      if (repo !== null) return { error: 'trailmark init: --repo was given more than once.', code: 2 };
      repo = a.slice('--repo='.length);
      continue;
    }
    return { error: `trailmark init: unknown option: ${sanitizeTextOneLine(a, 120)} (see trailmark init --help)`, code: 2 };
  }
  return { help: false, repo, publicRepo, force, allowOldNode };
}

function parseDoctorArgs(args) {
  let repo = null;
  let json = false;
  const posixCheckArgs = ['--doctor'];
  const winCheckArgs = ['-Doctor'];
  const seen = new Set();
  for (const a of args) {
    if (a === '-h' || a === '--help') return { help: true };
    if (a === '--json') { json = true; continue; }
    if (a === '--repo' || a === '--repo=') {
      return { error: 'trailmark doctor: --repo requires a folder path (--repo=<dir>).', code: 2 };
    }
    if (a.startsWith('--repo=')) {
      if (repo !== null) return { error: 'trailmark doctor: --repo was given more than once.', code: 2 };
      repo = a.slice('--repo='.length);
      continue;
    }
    if (DOCTOR_FORWARD_FLAGS.has(a)) {
      if (!seen.has(a)) {
        seen.add(a);
        posixCheckArgs.push(a);
        winCheckArgs.push(DOCTOR_FORWARD_FLAGS.get(a));
      }
      continue;
    }
    return { error: `trailmark doctor: unknown option: ${sanitizeTextOneLine(a, 120)} (see trailmark doctor --help)`, code: 2 };
  }
  return { help: false, repo, json, posixCheckArgs, winCheckArgs };
}

function parseCliArgs(argv, platform = process.platform) {
  if (!argv.length || argv[0] === '-h' || argv[0] === '--help') {
    return { cmd: 'help', helpText: mainUsage(), code: 0 };
  }
  const [cmd, ...rest] = argv;
  if (cmd === 'install') {
    const r = parseInstallArgs(rest, platform);
    if (r.error) return r;
    if (r.help) return { cmd: 'help', helpText: installUsage(), code: 0 };
    return { cmd: 'install', ...r };
  }
  if (cmd === 'init') {
    const r = parseInitArgs(rest);
    if (r.error) return r;
    if (r.help) return { cmd: 'help', helpText: initUsage(), code: 0 };
    return { cmd: 'init', ...r };
  }
  if (cmd === 'doctor') {
    const r = parseDoctorArgs(rest);
    if (r.error) return r;
    if (r.help) return { cmd: 'help', helpText: doctorUsage(), code: 0 };
    return { cmd: 'doctor', ...r };
  }
  return { error: `trailmark: unknown command: ${sanitizeTextOneLine(cmd, 120)} (expected install, init or doctor; see --help)`, code: 2 };
}

function isBlockingTty(fd) {
  try { return Boolean(tty.isatty(fd)); } catch { return false; }
}

function checkInitAllowed({
  env = process.env,
  scriptOptIn = SCRIPT_INIT_OPT_IN,
  isStdinTTY = isBlockingTty(0),
  isStdoutTTY = isBlockingTty(1),
  platform = process.platform,
} = {}) {
  for (const k of AGENT_ENV_VARS) {
    const v = getEnvValue(env, k, platform);
    if (typeof v === 'string' && v.trim() !== '') {
      return {
        ok: false,
        mode: 'blocked-agent',
        envVar: k,
        reason: `trailmark init: refused because agent session variable ${k} is set. Run trailmark init yourself in a terminal outside Claude Code, Codex and Antigravity. Nothing was written.`,
      };
    }
  }
  if (scriptOptIn) {
    return { ok: true, mode: 'script-opt-in' };
  }
  if (isStdinTTY && isStdoutTTY) {
    return { ok: true, mode: 'interactive-tty' };
  }
  return {
    ok: false,
    mode: 'not-opted-in',
    reason: 'trailmark init: requires an interactive terminal (TTY) where you type the repo folder name to confirm, or JBMEM_CLI_INIT=1 for non-interactive scripts outside an agent. Nothing was written.',
  };
}

function drainToNewline(fd, limit = 1024 * 1024) {
  const b = Buffer.alloc(1);
  let drained = 0;
  while (drained < limit) {
    try {
      const n = fs.readSync(fd, b, 0, 1, null);
      if (n === 0 || b[0] === 0x0a) break;
      drained += 1;
    } catch (e) {
      if (e && e.code === 'EINTR') continue;
      break;
    }
  }
}

function readLineBounded(fd = 0, maxBytes = 1024) {
  const buf = Buffer.alloc(1);
  const chunks = [];
  let total = 0;
  let pendingCr = false;
  let sawAny = false;
  let eagainTries = 0;
  const pushByte = (b) => {
    total += 1;
    if (total > maxBytes) return false;
    chunks.push(b);
    return true;
  };
  while (true) {
    let n = 0;
    try {
      n = fs.readSync(fd, buf, 0, 1, null);
      eagainTries = 0;
    } catch (e) {
      if (e && e.code === 'EINTR') continue;
      if (e && (e.code === 'EAGAIN' || e.code === 'EWOULDBLOCK') && eagainTries++ < 200) {
        Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 25);
        continue;
      }
      return { eof: !sawAny, line: '', overflow: false };
    }
    if (n === 0) {
      if (pendingCr && !pushByte(0x0d)) return { eof: false, line: '', overflow: true };
      break;
    }
    sawAny = true;
    if (buf[0] === 0x0a) break;
    if (pendingCr) {
      if (!pushByte(0x0d)) {
        drainToNewline(fd);
        return { eof: false, line: '', overflow: true };
      }
      pendingCr = false;
    }
    if (buf[0] === 0x0d) {
      pendingCr = true;
      continue;
    }
    if (!pushByte(buf[0])) {
      drainToNewline(fd);
      return { eof: false, line: '', overflow: true };
    }
  }
  const str = Buffer.from(chunks).toString('utf8');
  return { eof: !sawAny, line: str, overflow: false };
}

function verifyReleaseFolder() {
  if (!HERE_LOCAL_OK || isNetworkPath(HERE)) {
    process.stderr.write('trailmark: release folder path could not be verified as local.\n');
    return false;
  }
  for (const reqFile of [CC_LAUNCHER, HEALTH_PATH, GITBIN_PATH, STORE_PATH, path.join(HERE, 'install.sh'), path.join(HERE, 'install.ps1'), path.join(HERE, 'tools', 'install-check.js')]) {
    let st = null;
    if (walkLocalPathNoFollow(reqFile)) {
      try { st = fs.lstatSync(reqFile); } catch { st = null; }
    }
    if (!st || st.isSymbolicLink() || !st.isFile()) {
      process.stderr.write(`trailmark: release file missing (${sanitizeTextOneLine(reqFile, 240)}). Run trailmark from an intact release folder.\n`);
      return false;
    }
  }
  if (!walkLocalPathNoFollow(process.execPath)) {
    process.stderr.write('trailmark: Node executable path could not be verified as local.\n');
    return false;
  }
  let realExec = '';
  try { realExec = fs.realpathSync.native(process.execPath); } catch { realExec = ''; }
  if (!realExec || isNetworkPath(realExec)) {
    process.stderr.write('trailmark: Node executable path could not be verified as local.\n');
    return false;
  }
  const cwd = process.cwd();
  if (!isLocalPathSafe(cwd)) {
    process.stderr.write('trailmark: current working folder could not be verified as local.\n');
    return false;
  }
  if (insideOrSame(HERE, path.dirname(process.execPath), process.platform) || insideOrSame(HERE, path.dirname(realExec), process.platform)) {
    process.stderr.write('trailmark: the Node binary running trailmark is inside this release folder. Use the installed Node.\n');
    return false;
  }
  const { nodeInside } = require(HEALTH_PATH);
  const insideMsg = nodeInside(process.execPath, [cwd]) || (realExec !== process.execPath ? nodeInside(realExec, [cwd]) : null);
  if (insideMsg) {
    process.stderr.write(`trailmark: ${sanitizeTextOneLine(insideMsg)}\n`);
    return false;
  }
  return true;
}

function resolveTargetRepo(repoOpt, cmdName, stderr = process.stderr) {
  if (repoOpt !== null && repoOpt !== undefined && isNetworkPath(repoOpt)) {
    stderr.write(`trailmark ${cmdName}: network repository paths are refused.\n`);
    return '';
  }
  if (repoOpt !== null && repoOpt !== undefined && !isLocalPathSafe(repoOpt)) {
    stderr.write(`trailmark ${cmdName}: repository path could not be verified as local.\n`);
    return '';
  }
  const raw = repoOpt === null || repoOpt === undefined ? process.cwd() : path.resolve(process.cwd(), repoOpt);
  if (isNetworkPath(raw)) {
    stderr.write(`trailmark ${cmdName}: network repository paths are refused.\n`);
    return '';
  }
  if (!isLocalPathSafe(raw)) {
    stderr.write(`trailmark ${cmdName}: repository path could not be verified as local.\n`);
    return '';
  }
  let st;
  try { st = fs.statSync(raw); } catch {
    stderr.write(`trailmark ${cmdName}: folder does not exist: ${sanitizeTextOneLine(raw, 300)}\n`);
    return '';
  }
  if (!st.isDirectory()) {
    stderr.write(`trailmark ${cmdName}: not a folder: ${sanitizeTextOneLine(raw, 300)}\n`);
    return '';
  }
  if (!walkLocalPathNoFollow(process.execPath)) {
    stderr.write(`trailmark ${cmdName}: Node executable path could not be verified as local.\n`);
    return '';
  }
  let realExecRepo = '';
  try { realExecRepo = fs.realpathSync.native(process.execPath); } catch { realExecRepo = ''; }
  if (!realExecRepo || isNetworkPath(realExecRepo)) {
    stderr.write(`trailmark ${cmdName}: Node executable path could not be verified as local.\n`);
    return '';
  }
  const { nodeInside } = require(HEALTH_PATH);
  const insideRepo = nodeInside(process.execPath, [raw])
    || (realExecRepo !== process.execPath ? nodeInside(realExecRepo, [raw]) : null);
  if (insideRepo) {
    stderr.write(`trailmark ${cmdName}: ${sanitizeTextOneLine(insideRepo)}\n`);
    return '';
  }
  let rp;
  try {
    rp = fs.realpathSync.native(raw);
  } catch {
    stderr.write(`trailmark ${cmdName}: repository path could not be resolved.\n`);
    return '';
  }
  if (isNetworkPath(rp)) {
    stderr.write(`trailmark ${cmdName}: network repository paths are refused.\n`);
    return '';
  }
  return rp;
}

function spawnInstaller(winArgs, posixArgs, { pathInfo, stdio = 'inherit', extraCwd = '' }) {
  if (process.platform === 'win32') {
    const ps = resolveWindowsPowerShell({ entries: pathInfo.entries, platform: 'win32', env: process.env, releaseRoot: HERE, cwd: process.cwd(), extraCwd });
    if (!ps.exe) {
      const msg = 'trailmark: neither pwsh.exe nor Windows PowerShell was found on absolute PATH folders.\n';
      if (stdio === 'inherit') process.stderr.write(msg);
      return { code: 1, stdout: '', stderr: msg };
    }
    // Clear PSModulePath on both pwsh and Windows PowerShell 5.1 so module
    // auto-loading uses $PSHOME\Modules rather than inherited/UNC/relative paths.
    const env = buildChildEnv(process.env, { pathValue: pathInfo.pathValue, clearPsModulePath: true });
    const psArgs = ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', path.join(HERE, 'install.ps1'), ...winArgs];
    const r = runChild(ps.exe, psArgs, { cwd: HERE, env, stdio });
    return { code: exitCodeOf(r), stdout: r.stdout || '', stderr: r.stderr || '' };
  }
  const bashExe = resolvePosixBash({ entries: pathInfo.entries, platform: process.platform, releaseRoot: HERE, cwd: process.cwd(), extraCwd });
  if (!bashExe) {
    const msg = 'trailmark: bash was not found on absolute PATH folders.\n';
    if (stdio === 'inherit') process.stderr.write(msg);
    return { code: 1, stdout: '', stderr: msg };
  }
  const env = buildChildEnv(process.env, { pathValue: pathInfo.pathValue });
  const r = runChild(bashExe, [path.join(HERE, 'install.sh'), ...posixArgs], { cwd: HERE, env, stdio });
  return { code: exitCodeOf(r), stdout: r.stdout || '', stderr: r.stderr || '' };
}

function runInstall(parsed, pathInfo) {
  const res = spawnInstaller(parsed.winArgs, parsed.posixArgs, { pathInfo, stdio: 'inherit' });
  return res.code;
}

function runInit(parsed, pathInfo, io = {}) {
  const env = io.env || process.env;
  const stdout = io.stdout || process.stdout;
  const stderr = io.stderr || process.stderr;
  const readLine = io.readLine || (() => readLineBounded(0, 1024));
  const gate = checkInitAllowed({
    env,
    scriptOptIn: io.scriptOptIn !== undefined ? io.scriptOptIn : SCRIPT_INIT_OPT_IN,
    isStdinTTY: io.isStdinTTY !== undefined ? io.isStdinTTY : isBlockingTty(0),
    isStdoutTTY: io.isStdoutTTY !== undefined ? io.isStdoutTTY : isBlockingTty(1),
  });
  if (!gate.ok) {
    stderr.write(`${gate.reason}\n`);
    return 1;
  }
  const { nodeAdvice } = require(HEALTH_PATH);
  const advice = nodeAdvice(io.nodeVersion || process.version);
  if (advice) {
    if (!parsed.allowOldNode) {
      stderr.write(`trailmark init: ${advice} Or pass --allow-old-node.\n`);
      return 1;
    }
    stderr.write(`trailmark init: WARN: ${advice} (continuing: --allow-old-node)\n`);
  }
  const targetRepo = resolveTargetRepo(parsed.repo, 'init', stderr);
  if (!targetRepo) return 1;

  const repoPathInfo = sanitizePathEntries(pathInfo.pathValue, { platform: process.platform, releaseRoot: HERE, cwd: targetRepo });
  const childEnv = buildChildEnv(env, { pathValue: repoPathInfo.pathValue });
  const dirRun = runChild(process.execPath, [CC_LAUNCHER, 'dir', '--json'], { cwd: targetRepo, env: childEnv, stdio: 'pipe' });
  const dirCode = exitCodeOf(dirRun);
  if (dirCode !== 0) {
    const errText = cleanMultilineText(dirRun.stderr || dirRun.stdout || 'trailmark init: could not inspect repository memory folder.\n').trim();
    stderr.write(`${errText}\n`);
    return dirCode;
  }
  let dirInfo;
  try {
    dirInfo = JSON.parse(String(dirRun.stdout || '').trim());
  } catch {
    stderr.write('trailmark init: could not parse `dir --json` output.\n');
    return 1;
  }

  const effectiveRoot = typeof dirInfo.repoRoot === 'string' && dirInfo.repoRoot.trim() ? dirInfo.repoRoot : targetRepo;
  const folderName = path.basename(path.resolve(effectiveRoot));
  if (hasBadFolderChars(folderName)) {
    stderr.write('trailmark init: repository folder name is empty, over 255 characters, or contains control or bidi characters. Nothing was written.\n');
    return 1;
  }

  let useForce = parsed.force;
  const shownFolder = sanitizeTextOneLine(folderName, 260);
  if (gate.mode === 'interactive-tty') {
    const shownRoot = sanitizeTextOneLine(effectiveRoot, 400);
    const shownDir = sanitizeTextOneLine(dirInfo.dir, 400);
    const shownMethod = sanitizeTextOneLine(dirInfo.method, 80);
    const lines = [
      `Set up Trailmark for ${shownRoot}?`,
      `  Memory folder: ${shownDir} (resolved by: ${shownMethod})`,
      `  Public repo:   ${Boolean(parsed.publicRepo)}`,
      '  Repo files touched: none',
    ];
    if (dirInfo.method === 'formula-unverified' && !parsed.force) {
      lines.push('  Note: Claude Code has not opened this repo yet (formula-unverified); confirming uses this folder path.');
    }
    stdout.write(`${lines.join('\n')}\nType the repo folder name (${shownFolder}) to confirm: `);
    const ans = readLine();
    if (!ans || ans.overflow || ans.eof || ans.line !== folderName) {
      stderr.write(`trailmark init: confirmation did not match "${shownFolder}". Nothing was written.\n`);
      return 1;
    }
    if (dirInfo.method === 'formula-unverified') useForce = true;
  }

  const initArgs = [CC_LAUNCHER, 'init'];
  if (useForce) initArgs.push('--force');
  if (parsed.publicRepo) initArgs.push('--public');
  const initRun = runChild(process.execPath, initArgs, { cwd: targetRepo, env: childEnv, stdio: 'pipe' });
  if (io.childStdio !== 'pipe') {
    const cleanOut = cleanMultilineText(initRun.stdout || '').replace(/\n+$/, '');
    const cleanErr = cleanMultilineText(initRun.stderr || '').replace(/\n+$/, '');
    if (cleanOut) stdout.write(`${cleanOut}\n`);
    if (cleanErr) stderr.write(`${cleanErr}\n`);
  }
  return exitCodeOf(initRun);
}

function runDoctor(parsed, pathInfo, io = {}) {
  const stdout = io.stdout || process.stdout;
  const stderr = io.stderr || process.stderr;
  const targetRepo = resolveTargetRepo(parsed.repo, 'doctor', stderr);
  if (!targetRepo) return 1;

  const repoPathInfo = sanitizePathEntries(pathInfo.pathValue, { platform: process.platform, releaseRoot: HERE, cwd: targetRepo });
  const childEnv = buildChildEnv(process.env, { pathValue: repoPathInfo.pathValue });
  const inst = spawnInstaller(parsed.winCheckArgs, parsed.posixCheckArgs, { pathInfo: repoPathInfo, stdio: 'pipe', extraCwd: targetRepo });
  const sbRun = runChild(process.execPath, [CC_LAUNCHER, '--sandbox-check'], { cwd: targetRepo, env: childEnv, stdio: 'pipe' });
  const sbCode = exitCodeOf(sbRun);
  const sbOut = String(sbRun.stdout || '') + String(sbRun.stderr || '');
  const sbWarn = /^\s*WARN\b/m.test(sbOut);
  const sbOk = sbCode === 0 && /^SANDBOX OK\b/m.test(sbOut) && (!sbWarn || parsed.posixCheckArgs.includes('--allow-old-node'));

  const dirArgs = parsed.json ? [CC_LAUNCHER, 'dir', '--json'] : [CC_LAUNCHER, 'dir'];
  const dirRun = runChild(process.execPath, dirArgs, { cwd: targetRepo, env: childEnv, stdio: 'pipe' });
  const dirCode = exitCodeOf(dirRun);

  const stRun = runChild(process.execPath, [CC_LAUNCHER, 'status'], { cwd: targetRepo, env: childEnv, stdio: 'pipe' });
  const stCode = exitCodeOf(stRun);

  const allOk = inst.code === 0 && sbOk && dirCode === 0 && stCode === 0;

  if (parsed.json) {
    let dirParsed = null;
    try { dirParsed = sanitizeJsonValue(JSON.parse(String(dirRun.stdout || '').trim())); } catch { dirParsed = null; }
    const hostClis = resolveHostClis({ entries: repoPathInfo.entries, platform: process.platform, releaseRoot: HERE, cwd: process.cwd(), extraCwd: targetRepo });
    const report = {
      ok: allOk,
      node: { version: process.version, execPath: sanitizeTextOneLine(process.execPath, 500) },
      hostClis: Object.fromEntries(Object.entries(hostClis).map(([k, v]) => [k, sanitizeTextOneLine(v, 500)])),
      installCheck: { ok: inst.code === 0, exitCode: inst.code, output: cleanMultilineText(inst.stdout + inst.stderr).trim() },
      sandboxCheck: { ok: sbOk, exitCode: sbCode, output: cleanMultilineText(sbOut).trim() },
      repo: {
        dirOk: dirCode === 0,
        dir: dirParsed,
        statusOk: stCode === 0,
        status: cleanMultilineText((stRun.stdout || '') + (stRun.stderr || '')).trim(),
      },
    };
    stdout.write(`${JSON.stringify(report, null, 2)}\n`);
    return allOk ? 0 : 1;
  }

  const writeSection = (heading, rawText) => {
    stdout.write(`${heading}\n`);
    const cleaned = cleanMultilineText(rawText).replace(/\n+$/, '');
    if (cleaned) stdout.write(`${cleaned}\n`);
  };
  writeSection('=== Installer and host check', (inst.stdout || '') + (inst.stderr || ''));
  writeSection('\n=== Sandbox check', sbOut);
  writeSection('\n=== Repository memory folder (dir)', (dirRun.stdout || '') + (dirRun.stderr || ''));
  writeSection('\n=== Repository status', (stRun.stdout || '') + (stRun.stderr || ''));
  stdout.write(`\nDoctor summary: ${allOk ? 'OK' : 'FAILED'}\n`);
  return allOk ? 0 : 1;
}

function main(argv = process.argv.slice(2)) {
  const parsed = parseCliArgs(argv, process.platform);
  if (parsed.error) {
    process.stderr.write(`${parsed.error}\n`);
    return parsed.code || 2;
  }
  if (parsed.cmd === 'help') {
    process.stdout.write(`${parsed.helpText}\n`);
    return 0;
  }
  if (!verifyReleaseFolder()) return 1;

  const pathInfo = sanitizePathEntries(process.env.PATH, {
    platform: process.platform,
    releaseRoot: HERE,
    cwd: process.cwd(),
  });
  process.env.PATH = pathInfo.pathValue;

  if (parsed.cmd === 'install') return runInstall(parsed, pathInfo);
  if (parsed.cmd === 'init') return runInit(parsed, pathInfo);
  if (parsed.cmd === 'doctor') return runDoctor(parsed, pathInfo);
  return 2;
}

if (require.main === module) {
  const ignoreBrokenPipe = (err) => {
    if (err && (err.code === 'EPIPE' || err.code === 'EOF')) return;
    throw err;
  };
  process.stdout.on('error', ignoreBrokenPipe);
  process.stderr.on('error', ignoreBrokenPipe);
  process.exitCode = main();
}

module.exports = {
  AGENT_ENV_VARS,
  INSTALL_COMMON_FLAGS,
  INSTALL_WIN_FLAGS,
  DOCTOR_FORWARD_FLAGS,
  isNetworkPath,
  walkLocalPathNoFollow,
  cleanWinPathSegments,
  sameDir,
  insideOrSame,
  sanitizePathEntries,
  resolveExe,
  resolveWindowsPowerShell,
  resolvePosixBash,
  resolveHostClis,
  buildChildEnv,
  exitCodeOf,
  runChild,
  parseCliArgs,
  isBlockingTty,
  checkInitAllowed,
  readLineBounded,
  verifyReleaseFolder,
  resolveTargetRepo,
  runInit,
  runDoctor,
  hasBadFolderChars,
  sanitizeTextOneLine,
  cleanMultilineText,
};

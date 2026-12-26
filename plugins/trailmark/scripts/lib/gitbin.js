// Where git is, and how every trailmark git call runs it.
//
// On Windows, Node's child_process looks for a bare program name in the
// child's working folder before it searches PATH (libuv search_path). A repo
// with git.exe or git.com at its root would then run its own program every
// time a hook ran `git` there, set up or not. So git is looked up here, on
// absolute PATH entries only, and always run by its full path. A PATH entry
// that is relative, '.', or the working folder itself is skipped on every
// platform, since on Linux and macOS a '.' entry has the same effect.
//
// Every call also gets --no-optional-locks (and GIT_OPTIONAL_LOCKS=0), so
// `git status` never takes .git/index.lock to refresh the index. Another
// session's `git commit` would fail while it held that lock.
//
// The commit hook runs git in folders named in a command's text (cd x && git
// commit), so every call is also hardened against a hostile config in the
// repo it runs in. Settings given with -c override the repo's own, and the
// environment variables below override config entirely:
//   core.fsmonitor=false        no fsmonitor program or daemon
//   core.hooksPath=<null>       no hook programs
//   safe.bareRepository=explicit  a bare repo planted inside a folder isn't used
//   protocol.*.allow=never, GIT_ALLOW_PROTOCOL, GIT_NO_LAZY_FETCH
//                               no transport at all, so a partial clone's lazy
//                               fetch can't run the repo's ext:: command, its
//                               uploadpack or sshCommand, or a credential helper.
//                               A repo's own protocol.file.allow=always beats a
//                               plain -c protocol.allow=never; the variable
//                               doesn't (tested on git 2.43).
//   log.showSignature=false     no gpg.program on signed commits
//   status.submoduleSummary=false, --ignore-submodules=dirty on status
//                               no git started inside submodules
//   color.ui=false, --no-pager  plain output
// GIT_DIR, GIT_WORK_TREE and the like are dropped from the environment, so
// git looks at the folder it runs in and nothing else.
//
// Not covered here: `git status` (only in the PreCompact hook) runs a clean
// or process filter that the repo's attributes and config name, when a
// tracked file's timestamps changed. gitfacts.js switches those filters off
// call by call (filterOverrides), since turning attributes off for every
// call would break status in Git LFS repos.

'use strict';

const fs = require('fs');
const os = require('os');
const path = require('path');
const { execFileSync } = require('child_process');

const GIT_GLOBAL = [
  '--no-pager', '--no-optional-locks',
  '-c', 'core.fsmonitor=false',
  '-c', `core.hooksPath=${os.devNull}`,
  '-c', 'safe.bareRepository=explicit',
  '-c', 'protocol.allow=never',
  ...['file', 'ext', 'ssh', 'git', 'http', 'https'].flatMap(p => ['-c', `protocol.${p}.allow=never`]),
  '-c', 'log.showSignature=false',
  '-c', 'status.submoduleSummary=false',
  '-c', 'color.ui=false',
];

// Repo-location variables. Set in Claude Code's environment, they would point
// every call at one repo, whatever folder it runs in. GIT_CONFIG is dropped for
// another reason: it makes `git config` read one file in place of the configs
// every other git command goes by, so what the checks ask git and what
// `git status` then does would differ. (GIT_CONFIG_GLOBAL and the others of
// that family change what every command reads, and stay.) Git for Windows
// reads three variables more, GIT_REDIRECT_STDIN, GIT_REDIRECT_STDOUT and
// GIT_REDIRECT_STDERR: each names a file git reads its input from or writes
// its output to, in place of what the caller hands it. With one set, a check
// gets no answer, or an answer about other files, or git's warnings inside
// the answer (RS-A-redirect).
const DROP_ENV = /^GIT_(?:DIR|WORK_TREE|COMMON_DIR|INDEX_FILE|OBJECT_DIRECTORY|ALTERNATE_OBJECT_DIRECTORIES|NAMESPACE|PREFIX|CONFIG|REDIRECT_STDIN|REDIRECT_STDOUT|REDIRECT_STDERR)$/i;

function envValue(env, name) {
  if (Object.prototype.hasOwnProperty.call(env, name)) return env[name];
  const key = Object.keys(env).find(k => k.toUpperCase() === name);
  return key === undefined ? undefined : env[key];
}

function isExecutable(file) {
  try {
    if (!fs.statSync(file).isFile()) return false;
    if (process.platform !== 'win32') fs.accessSync(file, fs.constants.X_OK);
    return true;
  } catch {
    return false;
  }
}

function absoluteEntry(entry, platform) {
  if (platform === 'win32') return /^[a-zA-Z]:[\\/]/.test(entry) || /^\\\\[^\\]/.test(entry);
  return entry.startsWith('/');
}

// Windows drops the dots and spaces at the end of a name in a folder it runs
// a program in: `repo.`, `repo `, `repo. .`, `repo\...` and `base.\repo` all
// run it in `repo` (RS-D-findgitdot). Node opens such a name as written, so
// the real path of that spelling can't be read. Here each name loses its end
// of dots and spaces, and a name of nothing else goes, so the spelling counts
// as the folder it opens. Where Windows keeps what this drops (spaces before
// a separator, a name of dots in the middle), a PATH entry is only skipped,
// never picked. A loop, not a regex, keeps a long run linear.
function dropDotEnds(p) {
  const out = [];
  for (const name of p.split('\\')) {
    let e = name.length;
    while (e > 0 && (name[e - 1] === '.' || name[e - 1] === ' ')) e--;
    if (e === 0 && name !== '') continue;
    out.push(name.slice(0, e));
  }
  return out.join('\\');
}

function sameDir(a, b, platform) {
  const p = platform === 'win32' ? path.win32 : path.posix;
  const norm = x => {
    // The look-behind keeps a long run of separators linear: see pathKey.
    let r = p.resolve(x).replace(/(?<![\\/])[\\/]+$/, '');
    if (platform === 'win32') r = dropDotEnds(r.replace(/\//g, '\\').toLowerCase());
    return r;
  };
  return norm(a) === norm(b);
}

function realOrNull(p, real) {
  try { return real(p); } catch { return null; }
}

// Pure lookup, for tests: { env, cwd, platform, isExec, realpath } -> absolute path or ''.
// The working folder is skipped by name and, where both resolve, by real path,
// which also catches other spellings of it (8.3 names, \\?\, a junction). On
// Windows a name that ends in dots or spaces is matched as Windows opens it
// (dropDotEnds), by name and by the real path of that spelling: `j.` runs a
// program in `j`, which may be a junction to the repo, while Node reads `j.`
// as another folder or none. A PATH entry that is a subfolder of the repo
// (an activated .venv\Scripts, say) is not skipped: the user's own shell
// runs that git too.
function findGit({ env = process.env, cwd = process.cwd(), platform = process.platform, isExec = isExecutable, realpath = fs.realpathSync.native } = {}) {
  const p = platform === 'win32' ? path.win32 : path.posix;
  const raw = envValue(env, 'PATH') || '';
  const sep = platform === 'win32' ? ';' : ':';
  let names = ['git'];
  if (platform === 'win32') {
    const order = String(envValue(env, 'PATHEXT') || '.COM;.EXE').split(';')
      .map(x => x.trim().toLowerCase()).filter(x => x === '.exe' || x === '.com');
    names = (order.length ? [...new Set(order)] : ['.com', '.exe']).map(x => 'git' + x);
  }
  // The real paths of a folder as written and, on Windows, as Windows opens
  // it; a match on any of them skips the entry. The root stays as written,
  // so a UNC server `\\srv.` is not asked as `\\srv`. A `\\?\` path, which
  // Windows opens as written, and a `\\.\` device path are not asked again.
  const reals = x => {
    const out = [realOrNull(x, realpath)];
    if (platform === 'win32') {
      const full = p.resolve(x);
      const root = p.parse(full).root;
      const opened = root + dropDotEnds(full.slice(root.length));
      if (opened !== full && !/^\\\\[?.]\\/.test(full)) out.push(realOrNull(opened, realpath));
    }
    return out.filter(Boolean);
  };
  const realCwds = cwd ? reals(cwd) : [];
  for (let entry of raw.split(sep)) {
    entry = entry.trim();
    if (platform === 'win32') entry = entry.replace(/^"(.*)"$/, '$1');
    if (!entry || !absoluteEntry(entry, platform)) continue;
    if (cwd && sameDir(entry, cwd, platform)) continue;
    const found = names.map(n => p.join(entry, n)).find(f => isExec(f));
    if (!found) continue;
    // Only an entry that has a git in it is resolved, to keep the walk cheap.
    if (realCwds.length && reals(entry).some(re => realCwds.some(rc => sameDir(re, rc, platform)))) continue;
    return found;
  }
  return '';
}

const cache = new Map();

// Absolute path of git for runs in `cwd`, or '' when there is none on PATH.
function gitPath(cwd = process.cwd()) {
  const key = String(cwd);
  if (!cache.has(key)) {
    let found = '';
    try { found = findGit({ cwd }); } catch { found = ''; }
    cache.set(key, found);
  }
  return cache.get(key);
}

function gitEnv(base = process.env) {
  const env = {};
  for (const [k, v] of Object.entries(base)) if (!DROP_ENV.test(k)) env[k] = v;
  // Not a protocol name anything uses, so no transport is allowed.
  return { ...env, GIT_OPTIONAL_LOCKS: '0', GIT_NO_LAZY_FETCH: '1', GIT_ALLOW_PROTOCOL: 'jbmem-none', GIT_TERMINAL_PROMPT: '0' };
}

// A repo's own files can send git to a network share even when the folder
// git runs in is local: a .git file's gitdir, a worktree's commondir,
// include.path and includeIf paths, core.attributesFile and the other
// settings that name a file, and objects/info/alternates. git follows them
// whatever -c settings it gets, and on Windows reaching a share sends it your
// sign-in hash. So before git runs in a folder, the .git above it is checked,
// and a network path in any of those places (\\server, //server, or an NT
// path such as \??\UNC\server) keeps git out of that folder.
//
// The check fails closed: anything it can't be sure of keeps git out.
// - Every path is followed one part at a time from a local root. A link on
//   the way is read as text (never followed blind) and refused when it leads
//   to a network path; a .git that is itself a link, and links among the
//   gitdir's own entries (HEAD, refs, objects and the rest), are refused.
// - Config files are read by git itself (git config --file, includes off,
//   from this script's folder with discovery stopped above it), so quoting,
//   comments and subsections are taken the way git takes them. Includes are
//   followed ten deep, as git does, and at most 50 files are read; past
//   either limit git is kept out. A value starting with %(prefix) is refused:
//   git hands an absolute path after it on unchanged.
// - Alternates are followed six deep, as git 2.43 reads them, C-quoted lines
//   decoded; each alternate's own folders are walked for links, and so is an
//   LFS store next to a first-level one (git-lfs looks there).
// - Every .git from the folder up to the drive's root is checked, not only
//   the first: git passes over a .git that isn't a valid repo and keeps going.
// - A folder inside a .git is never used (git may take it for a submodule's
//   or worktree's own repo), whatever its Windows spelling (GIT~1, ".git.").
// - On Windows a drive-relative path (C:x) or a root-relative one (\x) in a
//   pointer is refused: git and this check would resolve it differently.
// Not covered: a link planted in place of a single loose object file, or
// in a Git LFS or git-annex store past its first 10,000 entries. A gitdir
// past its first 100,000 other entries keeps git out.
const NET_START = /^[\\/]{2}|^[\\/]\?\?[\\/]/;
const WIN = process.platform === 'win32';
// The network share the session itself works in (\\server\share), while one
// check runs: git may reach that share, since the user opened the repo there
// (\\wsl$\..., a company share), but no other. Long forms (\\?\UNC) aren't
// taken as a share of their own and stay refused.
let ALLOW_SHARE = '';
function shareRoot(p) {
  const m = /^[\\/]{2}(?![?.][\\/])([^\\/]+)[\\/]([^\\/]+)/.exec(String(p));
  return m ? ('//' + m[1] + '/' + m[2]).toLowerCase() : '';
}
function blocked(p) {
  if (!NET_START.test(p)) return false;
  return !(ALLOW_SHARE && shareRoot(p) === ALLOW_SHARE);
}
function withShare(cwd, fn) {
  const prev = ALLOW_SHARE;
  const prevSeen = LSTAT_SEEN;
  ALLOW_SHARE = NET_START.test(String(cwd || '')) ? shareRoot(cwd) : '';
  if (!LSTAT_SEEN) LSTAT_SEEN = new Map();
  try { return fn(); } finally { ALLOW_SHARE = prev; LSTAT_SEEN = prevSeen; }
}
// What localPath found for each part of a path, while one check runs (the
// outermost withShare call): every path it resolves starts with the same
// folders, so a superproject with 200 module gitdirs looked at each of them
// about 15 times. Dropped when that check returns, since a folder can be
// swapped for a link between two checks.
let LSTAT_SEEN = null;
// monoNow: the time in whole ms on Node's monotonic clock (performance.now
// counts from performance.timeOrigin, about when the process started), for
// the libraries' own deadlines. The system clock (Date.now) can be set back
// or forward while one runs, which moved such a deadline (RS-T-clocksteplibs,
// dev/release-state.md). Whole ms: execFileSync refuses a timeout that is not
// an integer.
const monoNow = () => Math.floor(performance.now());
// What is left of the caller's time for git, in ms, while fn runs: a function,
// or null where the caller has no limit (the launcher). The reading of config
// files looks at it (farConfig, configEntries): a file with a quote in it is
// read by git itself, a call each, and 50 files are allowed, so one check of
// a config that included 48 such files took 3.2 s with nothing looking at
// the time (RS-A-nestedone).
// floor: with less than this left, no further config file is read. 800 where
// the caller's own loops stop at 800 (the status check); the check before a
// git call hands in the 250 that call itself needs, so a caller with a second
// in all (the look into another session's folder) still gets its call.
let TIME_LEFT = null;
let TIME_FLOOR = 800;
function withTime(left, fn, floor = 800) {
  const prev = TIME_LEFT; const prevFloor = TIME_FLOOR;
  TIME_LEFT = typeof left === 'function' ? left : null;
  TIME_FLOOR = floor;
  try { return fn(); } finally { TIME_LEFT = prev; TIME_FLOOR = prevFloor; }
}
// What configEntries answers when git was stopped by a timeout cut to the
// caller's time: not an unreadable file, the time ran out.
const TIMED = Symbol('timed');
const MAX_LSTAT_SEEN = 20000;
function lstatPart(p) {
  if (!LSTAT_SEEN) return fs.lstatSync(p);
  let r = LSTAT_SEEN.get(p);
  if (r === undefined) {
    WALK_LEFT -= DISK_COST;
    try { r = fs.lstatSync(p); } catch (e) { r = e instanceof Error ? e : new Error('lstat'); }
    if (LSTAT_SEEN.size >= MAX_LSTAT_SEEN) LSTAT_SEEN.clear();
    LSTAT_SEEN.set(p, r);
  }
  if (r instanceof Error) throw r;
  return r;
}
const farCache = new Map();
// A value as git might read it: quotes dropped and escapes undone. Both the
// raw and the decoded spelling are checked, so neither can hide a share.
function netText(s) {
  const raw = String(s).replace(/"/g, '').trim();
  const dec = raw.replace(/\\\\/g, '\\').trim();
  if (/^%\(prefix\)/i.test(raw)) return true;
  return blocked(raw) || blocked(dec);
}
// A pointer git and this check may resolve differently on Windows.
function oddRelative(t) {
  if (!WIN) return false;
  return driveRelative(t) || dotEnd(String(t).replace(/"/g, '').trim());
}
// C:name (from that drive's current folder) and \name (from the current
// drive's root), on Windows.
function driveRelative(t) {
  if (!WIN) return false;
  const v = String(t).replace(/"/g, '').trim();
  return /^[A-Za-z]:(?![\\/])/.test(v) || /^[\\/](?![\\/])/.test(v);
}
// A path with a name that ends in a dot or a space ('.' and '..' apart), on
// Windows: Windows programs drop those from a name's end (git run in `k.`
// runs in `k`, and git-lfs given `k.` as lfs.storage writes into `k`), while
// Node opens the name as written and finds nothing. The check would look at
// another folder than git opens, so such a path is never taken as local
// (RS-A-trailingdot).
function dotEnd(p) {
  return WIN && /[. ](?:[\\/]|$)/.test(String(p)) && String(p).split(/[\\/]+/).some(x => x !== '.' && x !== '..' && /[. ]$/.test(x));
}
// Sections where the user picks the key's name and the value is words, never
// a file git opens: an alias's command line and a log format. A key such as
// alias.adddir ends like a path setting, and `add .`, `!ls -la ./src` and
// `worktree add ../wt` have a word that ends in a dot. Their values are
// checked as before RS-A-trailingdot, without the rule on such names.
const WORDS_KEY = /^(?:alias|pretty)\./i;
// A folder a link led to (real, a path localPath gave), as the disk names it.
// A link's target is kept as its maker wrote it, so one folder comes back
// under many texts: in any letter case, by a short name, or with a stream's
// name after it (a::$INDEX_ALLOCATION opens a). `key` is the one text the
// walks' sets of what was seen tell the folder by, and two folders never get
// the same one (RS-A-foldkeys). `at` is where the walk goes on: that text
// too, so that the names found below it match the ones found without a
// link, unless it starts at another root than real does: a drive made with
// subst, a mapped one or a volume named by its id must keep its own spelling.
function onDisk(real) {
  let c;
  try { c = fs.realpathSync.native(real); } catch { return { key: real, at: real }; }
  const sameRoot = path.parse(c).root.toLowerCase() === path.parse(real).root.toLowerCase();
  return { key: c, at: sameRoot ? c : real };
}
const UNSAFE = Symbol('unsafe');
// The longest path any system opens is 32,767 characters (Windows; Linux
// stops at 4,096 bytes and macOS at 1,024). A longer text is never a path
// git could open, and it is refused before it is walked: a config value can
// be megabytes long, where the walk took seconds (8 MB as core.worktree: 13 s)
// and a value of 130,000 parts overflowed the stack (RS-A-longpath,
// RS-A-spread).
const MAX_PATH_TEXT = 32767;
// The longest path a system takes is far shorter: 4,096 bytes on Linux and
// 1,024 on macOS (from its headers, not tried), and git 2.56.1 opened no
// repo past it when tried (on Linux
// `git rev-parse --git-dir` in a repo at 4,254 bytes failed to stat; on
// Windows a .git past about 260 characters was refused by each way tried,
// with core.longpaths on too). Node on Windows opens such a path, and what
// the checks do there takes longer the longer the path is: a join works
// through the whole text for each entry, and a look at the disk takes
// longer. Limits that count entries let seconds through: 30,000 files in a
// gitdir at a path of 16,100 characters took 4.3 s, an alternate at 30,000
// with as many 9.6 s, and a session folder 15,000 levels down 8.3 s. So no
// folder at a longer path is listed or walked: git is kept out, long-path
// (RS-A-pathcap). Counted in characters, which are never more than the
// bytes.
const MAX_GIT_PATH = 4096;
// A lookup that failed, and whether that says nothing is there. The checks
// name a file by its whole path; git reaches the same file by a short path
// from the folder it runs in, or through a link, and the system counts
// neither against its limit. So a failure says "not there" only when it
// holds whichever way the file is reached: ENOENT, ENOTDIR, and ENAMETOOLONG
// for a path the system takes at that length (one name in it is too long
// then, 255 bytes on Linux, and no folder holds such a name). Any other
// failure (a path too long as a whole, no access, a busy file) leaves what
// git would find there unknown, and git is kept out: unreadable-path
// (RS-A-linkgit, RS-A-relpath, RS-A-bytepath). Tried on Linux: git read
// status in a repo whose `.git` is a link to a gitdir at 4,096 bytes;
// `git for-each-ref` listed a ref through a link in a folder of .git at
// 4,217 bytes; and a folder of mode 0111 can't be listed while a name in it
// opens. On Windows a folder this user may not list (EPERM) had its files
// read by name.
// MAX_SYS_PATH: the longest path, in bytes, at which ENAMETOOLONG is taken
// to be about one name. Linux takes 4,095 (seen: 4,096 fails, a name of 256
// fails at any length). 1,022 elsewhere, two below the 1,024 of macOS's
// headers, which was not tried. On Windows Node answered ENOENT for every
// name too long that was tried and never ENAMETOOLONG, so there it always
// counts as not there.
const MAX_SYS_PATH = WIN ? Infinity : (process.platform === 'linux' || process.platform === 'android') ? 4095 : 1022;
function gone(e, p) {
  const code = e && e.code;
  return code === 'ENOENT' || code === 'ENOTDIR' || (code === 'ENAMETOOLONG' && Buffer.byteLength(String(p)) <= MAX_SYS_PATH);
}
// Outside Windows: the failure was "no access" and this user may not enter
// the folder d (no search right on it, or on one above it). Then no name in
// d opens for this user by any path, and git, which runs as the same user,
// opens nothing there either. A folder that can be entered and not listed
// (mode 0111) is not such a folder: its names open. On Windows every folder
// can be passed through, so this never holds there.
function shut(e, d) {
  if (WIN || !e || e.code !== 'EACCES') return false;
  try { fs.accessSync(d, fs.constants.X_OK); return false; } catch (e2) { return !!e2 && e2.code === 'EACCES'; }
}
// A look at the name p that failed, and whether that says git finds nothing
// there: the system says so (gone), or the folder that holds the name is
// shut. A tracked `.gitkeep` in a folder of mode 0000 answered
// unreadable-path without the second half, where `git status` reads its
// list and warns (found in review round 1).
function notThere(e, p) { return gone(e, p) || shut(e, path.dirname(String(p))); }
// A folder d whose listing failed, and whether that says git finds nothing
// in it: notThere, or d itself is shut. On Windows a listing that fails for
// any reason but "not there" is never taken as nothing.
function nothingIn(e, d) { return notThere(e, d) || shut(e, d); }
// Set by localPath when it stopped at a part it could not look at (and not
// because nothing is there). localPath still hands back the rest as text, as
// for a part that isn't there, so its callers outside these checks get what
// they got before; the checks that decide whether git runs ask through
// allSeen, which answers unreadable-path where fn found nothing else.
let UNSEEN = false;
function allSeen(fn) {
  const prev = UNSEEN;
  UNSEEN = false;
  try {
    const why = fn();
    return !why && UNSEEN ? 'unreadable-path' : why;
  } finally { UNSEEN = prev; }
}
// p with every link on the way read and replaced by its target, one part at
// a time from the root; null when a link leads to a network path or the
// links loop. Parts that don't exist are kept as they are.
// a + sep + b without normalizing (b absolute: b), so '..' is taken where it
// stands. On Windows paths are normalized as text first, as Windows does.
function rawJoin(a, b) {
  if (path.isAbsolute(b)) return WIN ? path.resolve(b) : b;
  if (WIN) return path.resolve(a, b);
  // Not Windows here: only / separates (a backslash is part of a name).
  return /\/$/.test(a) ? a + b : a + path.sep + b;
}
// The pointer text git uses, refused (null) when it starts or ends with
// whitespace or holds a line break: git keeps such characters, and this
// check would otherwise look at a different file than git opens.
// A NUL is refused too: git reads a pointer up to a NUL, so the check would
// look at a different path than git opens. So is U+FFFD, which is what Node
// makes of bytes that aren't valid UTF-8: git opens the raw bytes (Git for
// Windows maps them to other characters), a path this check can't name.
// The look-behind keeps the trim linear: a config value can decode to
// millions of line breaks, and without it each one starts a new scan.
// A text longer than MAX_PATH_TEXT is refused here, before it is joined to a
// folder: the join itself normalizes the whole text, and that took seconds
// on a megabyte of parts ending in b/../ pairs.
function exactPointer(t) {
  if (String(t).length > MAX_PATH_TEXT) return null;
  const v = String(t).replace(/(?<![\r\n])[\r\n]+$/, '');
  return /^\s|\s$|[\r\n\0\uFFFD]/.test(v) ? null : v;
}
// How much more localPath may walk while a config's path values are checked
// (limitedWalk); no limit otherwise. Below 0, nothing more is walked.
// One walk counts WALK_COST and its text's length, each part of it 2 and an
// eighth of the path up to it, and each look at the disk that isn't already
// known DISK_COST: a look at the disk takes many times what a part that is
// known does.
let WALK_LEFT = Infinity;
const WALK_COST = 64;
const DISK_COST = 256;
// Joining a value to one folder it is tried from (farPathValue), with a
// quarter of the value's length.
const TRY_COST = 16;
// words: p was built from a value that is words (WORDS_KEY), so a name that
// ends in a dot is let through; a link's target on the way is still refused.
function localPath(p, words = false) {
  if (String(p).length > MAX_PATH_TEXT) return null;
  // A NUL ends the path for git but makes Node throw, and U+FFFD stands for
  // bytes that aren't valid UTF-8 (see exactPointer): never taken as local.
  if (/[\0\uFFFD]/.test(String(p))) return null;
  if (!words && dotEnd(p)) return null;
  let cur = WIN ? path.resolve(String(p)) : String(p);
  if (!WIN && !cur.startsWith('/') && !NET_START.test(cur)) cur = rawJoin(process.cwd(), cur);
  if (blocked(cur)) return null;
  for (let hops = 0; hops < 40; hops++) {
    const root = path.parse(cur).root;
    // A backslash is a separator on Windows only; elsewhere it is part of a name.
    const parts = cur.slice(root.length).split(WIN ? /[\\/]+/ : /\/+/).filter(x => x && x !== '.');
    let at = root;
    let relinked = false;
    if ((WALK_LEFT -= WALK_COST + cur.length) < 0) return null;
    for (let i = 0; i < parts.length; i++) {
      if ((WALK_LEFT -= 2 + (at.length >> 3)) < 0) return null;
      // '..' after a link goes up from where the link led, as the kernel does.
      if (parts[i] === '..') { at = path.dirname(at); continue; }
      const next = path.join(at, parts[i]);
      let st;
      // A part that isn't there: the rest can't be looked through. A '..'
      // after it would climb back by text into folders never checked (the
      // kernel would stop at the missing part), so that is refused.
      // A part that is there but can't be looked at (see notThere) is noted.
      try { st = lstatPart(next); } catch (e) {
        if (!notThere(e, next)) UNSEEN = true;
        return parts.slice(i + 1).includes('..') ? null : path.resolve(at, ...parts.slice(i));
      }
      if (st.isSymbolicLink()) {
        let t;
        try { t = fs.readlinkSync(next); } catch { return null; }
        if (netText(t) || oddRelative(t) || t.includes('\uFFFD')) return null;
        const rest = parts.slice(i + 1).join(path.sep);
        cur = rawJoin(at, t);
        if (rest) cur = rawJoin(cur, rest);
        if (blocked(cur)) return null;
        relinked = true;
        break;
      }
      at = next;
    }
    if (!relinked) return at;
  }
  return null;
}
// null when the file is missing; UNSAFE when it is there but can't be read
// as a plain small file (a link, a folder, too big, no access), since git
// would still follow it.
function readSmall(file, max) {
  let st;
  try { st = fs.lstatSync(file); } catch (e) { return e && e.code === 'ENOENT' || e && e.code === 'ENOTDIR' ? null : UNSAFE; }
  if (!st.isFile() || st.size > max) return UNSAFE;
  try { return fs.readFileSync(file, 'utf8'); } catch { return UNSAFE; }
}
// A config file with no quotes or backslashes, read the way git does:
// [section] or [section.sub] headers, key = value, a key alone is true,
// comments from # or ; on. null when a line doesn't fit that shape, or
// holds anything but printable ASCII after its indent: git's own idea of
// whitespace (space, tab, CR, LF only, a tab inside a value read as a space)
// and a NUL that ends its value differ from JavaScript's, so git reads those.
function plainConfig(text) {
  if (/[^\t\r\n\x20-\x7E]/.test(text)) return null;
  const out = [];
  let sec = '';
  for (let line of text.split(/\r?\n/)) {
    if (/[\t\r]/.test(line.replace(/^[ \t]+/, ''))) return null;
    line = line.replace(/[#;].*$/, '').trim();
    if (!line) continue;
    let m = /^\[\s*([A-Za-z0-9.-]+)\s*\]$/.exec(line);
    if (m) { sec = m[1].toLowerCase(); continue; }
    m = /^([A-Za-z][A-Za-z0-9-]*)\s*(?:=\s*(.*))?$/.exec(line);
    if (!m || !sec) return null;
    out.push([`${sec}.${m[1].toLowerCase()}`, m[2] === undefined ? 'true' : m[2].trim()]);
  }
  return out;
}
// [key, value] pairs of one config file as git reads it, includes not
// followed; null when the file is missing, UNSAFE when git can't read it.
function configEntries(file) {
  const st = readSmall(file, 8 * 1024 * 1024);
  if (st === null || st === UNSAFE) return st;
  // No backslash, no quote, no '//', no %( and no include: no value in it
  // can name a network path or another file, so git isn't started for it.
  // (Quotes and backslashes are what git's value parser joins or decodes:
  // /""/server/share reads as //server/share.)
  // A key that names a file or folder (attributesFile, mailmap.file,
  // worktree, lfs.storage and the like) is read too: its value may be a
  // plain name that is a link.
  if (!/[\\"]|\/\/|%\(|include|(?:file|path|dir|storage|template|worktree)\s*=/i.test(st)) return [];
  // No backslash, quote, '//', %( or include, but a key that names a file
  // (a submodule's worktree = ../../sub, say): with nothing to decode, the
  // text is read here without starting git, as git reads such a file.
  if (!/[\\"]|\/\/|%\(|include/i.test(st)) { const e = plainConfig(st); if (e) return e; }
  const bin = gitPath(__dirname);
  if (!bin) return UNSAFE;
  // No longer than the caller has left, in whole ms (Node refuses another
  // number), and at least 1: 0 would be no timeout at all. The time can be
  // gone by now, though farConfig looked: reading a large file comes between.
  const left = TIME_LEFT ? TIME_LEFT() : Infinity;
  const timeout = Number.isFinite(left) ? Math.max(1, Math.min(3000, Math.floor(left))) : 3000;
  try {
    const out = execFileSync(bin, [...GIT_GLOBAL, 'config', '--file', file, '--no-includes', '--null', '--list'], {
      cwd: __dirname, env: { ...gitEnv(), GIT_CEILING_DIRECTORIES: path.dirname(__dirname) },
      encoding: 'utf8', timeout, maxBuffer: 8 * 1024 * 1024, stdio: ['ignore', 'pipe', 'ignore'], windowsHide: true,
    });
    return out.split('\0').filter(Boolean).map(r => {
      const i = r.indexOf('\n');
      return i < 0 ? [r, ''] : [r.slice(0, i), r.slice(i + 1)];
    });
  } catch (e) {
    // git stopped by a timeout shorter than its own 3 s: the caller's time
    // ran out, and the file may be fine.
    if (timeout < 3000 && e && e.code === 'ETIMEDOUT') return TIMED;
    return UNSAFE;
  }
}
const REMOTE_ADDRESS = /^remote\..+\.(?:url|pushurl)$|^url\..+\.(?:insteadof|pushinsteadof)$|^submodule\..+\.url$/i;
// Settings whose value names a file or folder git may open (core.attributesFile,
// core.excludesFile, core.worktree, mailmap.file, lfs.storage and the like),
// judged by the last part of the key's name.
const PATH_KEY = /(?:file|path|dir|storage|template|worktree)$/i;
// A file or folder named by a setting: absolute, ~/, or relative to any
// folder git might take it from (the worktree, the gitdir, the session's
// folder). '' when every reading of it is local, else the reason.
// ~<you>/... is your own home folder: the length of that prefix, or 0.
// The system is asked for your name once, and only for a value of that form:
// os.userInfo takes over 0.1 ms on Windows, and asking for each of 40,000
// values took 5 seconds that the work limit doesn't count.
let OWN_NAME;
function ownTilde(p) {
  const m = /^~([^\\/]+)[\\/]/.exec(p);
  if (!m) return 0;
  if (OWN_NAME === undefined) { try { OWN_NAME = os.userInfo().username || ''; } catch { OWN_NAME = ''; } }
  const me = OWN_NAME;
  return me && (WIN ? m[1].toLowerCase() === me.toLowerCase() : m[1] === me) ? m[0].length : 0;
}
// A base folder, links followed, that isn't there. False for anything else,
// a base that leads to a share included: that one is refused where it is
// read.
// Asked once for each folder while one config's values are checked
// (BASE_MISSING, set by limitedWalk): every value asks about the same few.
let BASE_MISSING = null;
function missingBase(b) {
  if (BASE_MISSING && BASE_MISSING.has(b)) return BASE_MISSING.get(b);
  const r = localPath(b);
  let gone = false;
  if (r) { try { fs.lstatSync(r); } catch (e) { gone = !!e && (e.code === 'ENOENT' || e.code === 'ENOTDIR'); } }
  if (BASE_MISSING) BASE_MISSING.set(b, gone);
  return gone;
}
function farPathValue(value, bases, key = '') {
  const v = exactPointer(value);
  if (v === null) return 'odd-config-path';
  if (!v) return '';
  // The null device, a common way to switch a file setting off.
  if (/^(?:\/dev\/null|nul)$/i.test(v)) return '';
  const words = WORDS_KEY.test(key);
  if (words ? driveRelative(v) : oddRelative(v)) return 'odd-config-path';
  let p = v;
  if (p === '~' || p.startsWith('~/') || p.startsWith('~\\')) p = path.join(os.homedir(), p.slice(2));
  else if (ownTilde(p)) p = path.join(os.homedir(), p.slice(ownTilde(p)));
  else if (p.startsWith('~')) return 'odd-config-path';
  // Both readings: links followed first (as git does), and '..' taken as
  // text first (as git-lfs does). From a base folder that isn't there (the
  // worktree of a removed submodule, say) the first reading reaches nothing,
  // since the kernel stops at the missing folder, so only the second is
  // checked. localPath would refuse it, as it refuses any '..' after a part
  // that isn't there.
  // Building the tries is work too, counted before it is done: with 16
  // worktrees a value is joined to 34 folders, and 90,000 values that climb
  // to the root (one cheap walk each) took 2.4 s uncounted.
  if ((WALK_LEFT -= (path.isAbsolute(p) ? 1 : bases.length) * (TRY_COST + (p.length >> 2))) < 0) return 'network-config';
  const tries = path.isAbsolute(p) ? [p, path.resolve(p)] : bases.filter(Boolean).flatMap(b => (missingBase(b) ? [path.resolve(b, p)] : [rawJoin(b, p), path.resolve(b, p)]));
  const stores = STORES || { seen: new Set(), dirs: 0, entries: 0 };
  // Each different text once: the two readings are often the same text.
  for (const t of new Set(tries)) {
    // Too long once joined to its base: no path, and no share either.
    if (t.length > MAX_PATH_TEXT) return 'odd-config-path';
    const real = localPath(t, words);
    if (!real) return 'network-config';
    // git-lfs keeps objects and temp files in lfs.storage: walked like a gitdir.
    if (/^lfs\.storage$/i.test(key)) {
      // By its exact text: lower-cased, 'k' and the Kelvin sign (U+212A)
      // are one key but two folders on Windows, and the second went unwalked.
      // A folder written in another case is walked again, within the limits.
      if (stores.seen.has(real)) continue;
      stores.seen.add(real);
      let isDir = false;
      try { isDir = fs.statSync(real).isDirectory(); } catch (e) { if (!notThere(e, real)) return 'unreadable-path'; }
      if (!isDir) continue;
      if (++stores.dirs > MAX_LFS_STORES || stores.entries >= MAX_STORE_ENTRIES) { WALK_LEFT = -1; return 'network-config'; }
      const why = linkedEntries(real, { lfsStore: true, tally: stores });
      if (why) return why;
    }
  }
  return '';
}
// The folders lfs.storage values led to while one config's values are checked
// (set by limitedWalk), by the path localPath found: a folder is looked at and
// walked once however many values lead to that path (200 spellings of a folder with
// 10,100 entries were 200 walks, 2.7 s). The work limit doesn't count a
// store's walk, so the stores have limits of their own: 64 different folders,
// and no further one once those before it held 20,000 entries between them
// (each is walked up to LFS_BUDGET, so just under 30,000 at most; three
// stores where every entry is a folder, as under objects/ab/cd, or holding
// links, took up to 2.5 s on Windows and 0.9 s on Linux, and 64 took 45 s on
// Windows).
// git-lfs uses one value, tried from a few folders. Past either, git is kept
// out like past the work limit (RS-A-storagewalk).
let STORES = null;
const MAX_LFS_STORES = 64;
const MAX_STORE_ENTRIES = 20000;
// How much walking the path values of one repo's config may cost. A config
// file can hold tens of thousands of them (20,000 lines of `file = a`: 4 s),
// every core.worktree value adds folders that each of the others is then
// tried from (1,000 lines of `worktree = w`: 80 s), and a long or deep
// worktree makes every try long (4 worktrees of 16,000 characters with 2,000
// values: 110 s). The count of values says little about that, and a real
// repo can have thousands (git can record submodule.<name>.gitdir for each
// submodule), so the limit is on the work: what localPath counts for each
// walk while the values are checked (see WALK_LEFT). 2,000 submodule gitdirs
// count 1 million, and 3 million when they are there on disk, the
// repo's path is 160 characters long and the session is three folders down
// in it (6 million was the most found for 2,000, with long names, a
// core.worktree and a session eight folders down). The slowest inputs found
// reach the limit in 1 to 2 s (Windows and Linux).
// Past it, git is kept out (RS-A-manyvalues).
const MAX_PATH_WORK = 8 * 1024 * 1024;
// core.worktree values add up to four folders each, and every value's tries
// are built from all of them before one is walked.
const MAX_WORKTREE_VALUES = 16;
// fn (the check of one config's path values) with that limit on localPath:
// its answer, or many-config-paths when the limit ran out on the way.
// What the disk showed is kept while it runs, also where the caller keeps
// none (.lfsconfig), so a folder is looked at once.
// repo: { left }, what is left of the limit for one repo whose check is more
// than one walk; each walk starts with it and leaves what it didn't use.
function limitedWalk(fn, repo = null) {
  const prev = [WALK_LEFT, LSTAT_SEEN, BASE_MISSING, STORES];
  WALK_LEFT = repo ? repo.left : MAX_PATH_WORK;
  if (!LSTAT_SEEN) LSTAT_SEEN = new Map();
  BASE_MISSING = new Map();
  STORES = { seen: new Set(), dirs: 0, entries: 0 };
  try {
    const why = fn();
    return WALK_LEFT < 0 ? 'many-config-paths' : why;
  } finally {
    if (repo) repo.left = WALK_LEFT;
    [WALK_LEFT, LSTAT_SEEN, BASE_MISSING, STORES] = prev;
  }
}
// The settings to check, each different value once (a core.worktree once for
// each folder its file is in, since it is taken from there; lfs.storage apart
// from other settings, since its folder is walked, and so are the values that
// are words, since they are checked by another rule: `add .` as an alias must
// not stand in for the same text as core.attributesFile).
function distinctPaths(pending) {
  const seen = new Set();
  const out = [];
  for (const e of pending) {
    const kind = /^core\.worktree$/i.test(e.key) ? `w${path.dirname(e.file)}` : /^lfs\.storage$/i.test(e.key) ? 'l' : WORDS_KEY.test(e.key) ? 'a' : 'p';
    const k = `${kind}\0${e.value}`;
    if (seen.has(k)) continue;
    seen.add(k);
    out.push(e);
  }
  return out;
}
const MAX_INCLUDE_DEPTH = 10;
const MAX_CONFIG_FILES = 50;
// st: { seen, files } shared by one whole check.
// file is the path as git builds it (a relative include is taken from the
// folder of that path, not of where a link led); it is read at its real path.
function farConfig(file, depth, st) {
  if (depth > MAX_INCLUDE_DEPTH) return 'deep-config';
  const real = localPath(file);
  if (!real) return 'network-config';
  // Each path as git builds it, not each real file: a file reached two ways
  // has relative includes that differ by the way. On Windows git takes '..'
  // as text first; elsewhere '..' goes up from where a link led, so the path
  // is kept as written (two spellings that collapse to the same text may be
  // different files).
  // The exact text, not lower case: JavaScript lower-cases more than Windows
  // folds ('k' and the Kelvin sign, U+212A, are two files there), and a file
  // taken for one already read would go unread (RS-A-foldkeys). A file named
  // in another case is read again, within MAX_CONFIG_FILES.
  const seenKey = WIN ? path.resolve(file) : file;
  if (st.seen.has(seenKey)) return '';
  st.seen.add(seenKey);
  if (++st.files > MAX_CONFIG_FILES) return 'many-config-files';
  // Before each file is read: with less of the caller's time left than the
  // floor it gave (withTime), the check stops. The caller takes the answer
  // as a git call that ran out of time (gitfacts.js).
  if (TIME_LEFT && TIME_LEFT() < TIME_FLOOR) return 'git-timeout';
  const entries = configEntries(real);
  if (entries === null) return '';
  if (entries === TIMED) return 'git-timeout';
  if (entries === UNSAFE) return 'unreadable-config';
  for (const [key, value] of entries) {
    // A remote's address is used only to fetch and push, and every transport
    // is off in the calls made here (GIT_ALLOW_PROTOCOL, protocol.*.allow,
    // GIT_NO_LAZY_FETCH), so a remote on a share doesn't keep git out.
    if (REMOTE_ADDRESS.test(key)) continue;
    if (netText(value)) return 'network-config';
    if (PATH_KEY.test(key) && !/^include\.path$|^includeif\..*\.path$/i.test(key)) {
      // Checked once every config file is read: a core.worktree anywhere
      // moves git, and relative values are then taken from there too.
      (st.pending = st.pending || []).push({ key, value, file });
      continue;
    }
    if (!/^include\.path$|^includeif\..*\.path$/i.test(key)) continue;
    let p = exactPointer(value);
    if (p === null || oddRelative(p)) return 'odd-config-path';
    if (p === '~' || p.startsWith('~/') || p.startsWith('~\\')) p = path.join(os.homedir(), p.slice(2));
    else if (ownTilde(p)) p = path.join(os.homedir(), p.slice(ownTilde(p)));
    else if (p.startsWith('~')) return 'odd-config-path';
    const inc = rawJoin(path.dirname(file), p);
    if (inc.length > MAX_PATH_TEXT) return 'odd-config-path';
    const why = farConfig(inc, depth + 1, st);
    if (why) return why;
  }
  return '';
}
// The entries of an alternates file, read as git reads them
// (parse_alt_odb_entry, unquote_c_style): one per line; a line starting with
// '#' is a comment; a line starting with '"' is C-quoted, its \ooo escapes
// raw bytes. null (keep git out) where git and this check could read
// different paths: quoting git would reject (it then takes the raw text),
// text after the closing quote (git reads it as another entry), or escapes
// that aren't valid UTF-8.
function altEntries(text) {
  const out = [];
  const map = { a: 7, b: 8, f: 12, n: 10, r: 13, t: 9, v: 11, '\\': 92, '"': 34 };
  let i = 0;
  while (i < text.length) {
    let nl = text.indexOf('\n', i);
    if (nl < 0) nl = text.length;
    const raw = text.slice(i, nl);
    if (raw[0] === '#' || raw === '') { i = nl + 1; continue; }
    if (raw[0] !== '"') { out.push({ raw, line: raw }); i = nl + 1; continue; }
    const bytes = [];
    let k = i + 1;
    let closed = false;
    while (k < text.length) {
      // One character at a time (a code point, not half of a pair).
      const ch = String.fromCodePoint(text.codePointAt(k));
      if (ch === '"') { closed = true; k++; break; }
      if (ch !== '\\') { bytes.push(...Buffer.from(ch, 'utf8')); k += ch.length; continue; }
      const e = text[k + 1];
      if (e !== undefined && Object.prototype.hasOwnProperty.call(map, e)) { bytes.push(map[e]); k += 2; continue; }
      if (/^[0-3][0-7][0-7]$/.test(text.slice(k + 1, k + 4))) { bytes.push(parseInt(text.slice(k + 1, k + 4), 8)); k += 4; continue; }
      return null;
    }
    if (!closed || k !== nl) return null;
    let line;
    // ignoreBOM: a BOM is part of the name for git, so it stays in (and a
    // leading one is then refused with the other leading whitespace).
    try { line = new TextDecoder('utf-8', { fatal: true, ignoreBOM: true }).decode(Buffer.from(bytes)); } catch { return null; }
    out.push({ raw, line });
    i = nl + 1;
  }
  return out;
}
// The alternates of one objects folder and theirs, as deep as git goes (git
// 2.43 reads the sixth one's too).
// stores: the LFS stores next to first-level alternates, kept while one repo
// is checked (farGit makes the set; the lfs.storage ones are kept for one
// config's values, see STORES) and under the same two limits:
// each is walked once however many lines lead to it (20 lines next to one
// store of 10,100 folders were 40 walks, 410,000 listings), and past 64
// folders, or once those before held 20,000 entries, git is kept out
// (RS-A-altstores).
// stores.alt counts the entries looked at in the alternates' own folders,
// all of one repo's together: an alternate is known by its exact text, so
// one folder named in 100 letter cases on Windows (or 100 folders) was
// walked 100 times, 17 s for 9,999 folders in it. Once the walks before
// held MAX_ALT_ENTRIES, git is kept out (RS-A-altcase). A real alternate
// holds its packs and up to 256 loose-object folders.
const MAX_ALT_ENTRIES = 100000;
function farAlternates(objects, depth, seen, tops = [], stores = { seen: new Set(), dirs: 0, entries: 0, alt: { entries: 0 } }) {
  if (depth > 6) return '';
  const real = localPath(objects);
  if (!real) return 'network-config';
  if (seen.has(real)) return '';
  seen.add(real);
  // An alternate's own folders (pack/, info/, its loose objects) are read
  // like the repo's: no link in them may lead to a share.
  if (depth > 0) {
    if (stores.alt.entries >= MAX_ALT_ENTRIES) return 'many-entries';
    const linked = linkedEntries(real, { objectsRoot: true, tally: stores.alt });
    if (linked) return linked;
  }
  const alt = readSmall(path.join(real, 'info', 'alternates'), 64 * 1024);
  if (alt === null) return '';
  if (alt === UNSAFE) return 'unreadable-config';
  // Reading the file is work too, counted by its length: 18,000 alternates
  // (one folder in 3,000 letter cases, named by 6 others), each with 62 KB
  // of comment lines, were read in 8.3 s while both limits stayed far from
  // their ends. About 125 files of the full 64 KB reach the limit; a real
  // alternates file is a line or two (RS-A-altread).
  if ((WALK_LEFT -= alt.length) < 0) return 'many-config-paths';
  // Windows can't name a file with a CR in it, so a CRLF file reads the same
  // there; elsewhere a CR stays part of the path, as git keeps it.
  const entries = altEntries(WIN ? alt.replace(/\r\n/g, '\n') : alt);
  if (!entries) return 'odd-config-path';
  for (const { raw, line } of entries) {
    if (/^\s|\s$|[\0\r\n\uFFFD]/.test(line) || /[\0\uFFFD]/.test(raw)) return 'odd-config-path';
    if (netText(raw) || netText(line)) return 'network-config';
    if (oddRelative(line)) return 'odd-config-path';
    // git-lfs looks for an LFS store next to each first-level alternate
    // (<alt>/../lfs, '..' taken as text, a relative line from the worktree).
    if (depth === 0) {
      const alt = rawJoin(real, line);
      const sib = [path.resolve(alt, '..', 'lfs'), path.join(path.dirname(localPath(alt) || alt), 'lfs')];
      if (!path.isAbsolute(line)) for (const t of tops) sib.push(path.resolve(t, line, '..', 'lfs'));
      for (const c of sib) {
        const r = localPath(c);
        if (!r) return 'network-config';
        // By the exact text, as for lfs.storage (see farPathValue).
        if (stores.seen.has(r)) continue;
        stores.seen.add(r);
        let isDir = false;
        try { isDir = fs.lstatSync(r).isDirectory(); } catch (e) { if (!notThere(e, r)) return 'unreadable-path'; }
        if (!isDir) continue;
        if (++stores.dirs > MAX_LFS_STORES || stores.entries >= MAX_STORE_ENTRIES) return 'many-config-paths';
        const linked = linkedEntries(r, { lfsStore: true, tally: stores });
        if (linked) return linked;
      }
    }
    const why = farAlternates(rawJoin(real, line), depth + 1, seen, [], stores);
    if (why) return why;
  }
  return '';
}
// A pointer read from a file (gitdir:, commondir), resolved locally; null
// when it is, or leads through a link to, a network path or is ambiguous.
function gitdirAt(base, t) {
  const v = exactPointer(t);
  if (v === null || !v || netText(v) || oddRelative(v)) return null;
  return localPath(rawJoin(base, v));
}
// No link in a gitdir that leads to a network path: git reads its logs,
// info, packs, the split index and more. A link to a local place is followed
// and what it leads to is walked too (tools such as git-new-workdir and
// Android's repo link a gitdir's entries). hooks/ is left out: hooks never
// run (core.hooksPath is set). Loose object files (objects/xx/...) aren't
// walked, as there can be very many; past 100,000 other entries git is kept
// out (many-entries), since a link could hide past them.
// '' when nothing in the gitdir is a link to a network path, else the reason.
// Folders deeper than MAX_GITDIR_DEPTH (far past nested submodules with deep
// branch names) aren't walked, so a gitdir that has one is refused rather
// than passed.
const MAX_GITDIR_DEPTH = 64;
// objectsRoot: gitdir is an objects folder itself (an alternate's), whose
// two-hex loose-object folders are skipped like the gitdir's own.
// lfsStore: gitdir is a git-lfs store (lfs.storage, or one next to an
// alternate): its objects/ab/cd folders are walked too. A gitdir's own lfs/
// is walked last, on a budget of its own (LFS_BUDGET), so a large LFS store
// can't use up the budget for git's own folders.
const LFS_BUDGET = 10000;
// A gitdir's own entries (loose objects and the LFS and annex stores aside):
// about 50,000 unpacked branches with their reflogs, walked in well under a
// second.
const GITDIR_BUDGET = 100000;
// A HEAD in d (a file or a link, as git accepts either).
function headAt(d) {
  try { const h = fs.lstatSync(path.join(d, 'HEAD')); return h.isFile() || h.isSymbolicLink(); } catch { return false; }
}
// Only plain files in d, as in a loose-object folder (no folder, link or
// anything else that could hide a gitdir); false when d can't be listed.
function onlyFiles(d) {
  try { return fs.readdirSync(d, { withFileTypes: true }).every(x => x.isFile()); } catch { return false; }
}
// A listing that failed: '' when the folder is gone (removed meanwhile, or
// not a folder), 'odd-path' when it is still there. On a file system that
// reports no entry types, Node lstat's each name it decoded, and a name that
// isn't valid UTF-8 then fails as ENOENT: the folder would be passed over
// unchecked though git can read it. A folder this user may not enter is passed over
// as before: git can't open a name in it either (nothingIn). One that can't
// be listed for another reason (it can be entered but not listed, its path
// is too long as a whole) is not: git may still open the names in it, so
// that is 'unreadable-path'.
function unlisted(d, e) {
  if (!nothingIn(e, d)) return 'unreadable-path';
  if (!notThere(e, d)) return '';
  try { return fs.lstatSync(d).isDirectory() ? 'odd-path' : ''; } catch (e2) { return notThere(e2, d) ? '' : 'unreadable-path'; }
}
// What following the links in one walk may cost, counted as localPath counts
// its work (see WALK_LEFT). The budgets above count entries, and an entry
// that is a link costs what its target's path does: 3,000 links to folders 40
// levels down in a gitdir took 9 s, and 9,999 to folders two levels down 5 s
// (Windows), where 100,000 plain entries take under one. About 3,500 links
// to nearby folders fit, in 1.5 s; tools that link a gitdir's entries
// (git-new-workdir, Android's repo) make a dozen. Past it git is kept out
// (many-entries), since a link not followed could lead anywhere
// (RS-A-manylinks). Inside a check of config values the smaller of this and
// what that check has left holds.
const MAX_LINK_WORK = 4 * 1024 * 1024;
// tally: its `entries` grows by the entries looked at (an lfs.storage walk).
function linkedEntries(gitdir, opts = {}) {
  const outer = WALK_LEFT;
  const start = WALK_LEFT = Math.min(outer, MAX_LINK_WORK);
  try { return linkedEntriesIn(gitdir, opts); } finally { WALK_LEFT = outer === Infinity ? Infinity : outer - (start - WALK_LEFT); }
}
function linkedEntriesIn(gitdir, { objectsRoot = false, lfsStore = false, tally = null } = {}) {
  // JBMEM_TEST_GITDIR_BUDGET can only lower it (the tests use 20,000).
  const low = Number(process.env.JBMEM_TEST_GITDIR_BUDGET);
  const main = { n: lfsStore ? LFS_BUDGET : (low > 0 && low < GITDIR_BUDGET ? low : GITDIR_BUDGET), lfs: lfsStore };
  const seen = new Set();
  let lfsLater = null;
  // top: the path (below gitdir) of the gitdir d is in, '' for gitdir itself,
  // or a submodule's under modules/, so a submodule's own refs aren't taken
  // for one.
  const walk = (d, rel, depth, budget, top = '') => {
    // No folder at a path longer than git opens is listed (MAX_GIT_PATH):
    // the gitdir itself, a folder in it, where a link led, an lfs.storage
    // folder or an alternate.
    if (d.length > MAX_GIT_PATH) return 'long-path';
    const below = top ? rel.slice(top.length + 1) : rel;
    let list;
    try { list = fs.readdirSync(d, { withFileTypes: true }); } catch (e) { return unlisted(d, e); }
    for (const x of list) {
      // Past the budget: the rest isn't looked at. In the gitdir's own
      // folders that keeps git out, since a link could hide past it; a big
      // LFS store (its own budget) is let through.
      if (--budget.n < 0) return budget.lfs ? '' : 'many-entries';
      // A name that isn't valid UTF-8 can't be looked up by the name Node
      // gives. A plain file (a branch or its reflog, say) is never followed,
      // so it is passed over; a folder or link with one keeps git out.
      if (x.name.includes('\uFFFD')) { if (x.isFile()) continue; return 'odd-path'; }
      if (!rel && !objectsRoot && x.name === 'hooks') continue;
      if (!rel && !objectsRoot && !lfsStore && x.name === 'lfs' && !lfsLater) { lfsLater = x; continue; }
      // A submodule gitdir's own LFS store, and git-annex's object store, can
      // be large too: each is walked on a budget of its own, but only right
      // at a gitdir's top (rel === top).
      if (!objectsRoot && !lfsStore && x.isDirectory() && rel === top && ((x.name === 'lfs' && rel) || x.name === 'annex')) {
        const why = walk(path.join(d, x.name), rel ? rel + '/' + x.name : x.name, depth + 1, { n: LFS_BUDGET, lfs: true }, top);
        if (why) return why;
        continue;
      }
      // A plain file is never followed, so it is passed over before its
      // path is built: the join works through the folder's whole path, and
      // 99,000 files in a gitdir at a path of 3,850 characters took 3.4 s
      // (RS-A-pathcap).
      if (!x.isDirectory() && !x.isSymbolicLink()) continue;
      let sub = path.join(d, x.name);
      let key = sub;
      let isDir = x.isDirectory();
      if (x.isSymbolicLink()) {
        const real = localPath(sub);
        if (!real) return WALK_LEFT < 0 ? 'many-entries' : 'linked-gitdir';
        try { isDir = fs.statSync(real).isDirectory(); } catch (e) { if (!notThere(e, real)) return 'unreadable-path'; isDir = false; }
        // Named as the disk has it, so `seen` below knows a folder that
        // many links name in many ways (240 such links: 605 listings and
        // 4.8 s where 5 listings do).
        sub = key = real;
        if (isDir) ({ key, at: sub } = onDisk(real));
      }
      if (!isDir) continue;
      // Loose-object folders of git's own object stores only (objects/ and a
      // submodule's modules/.../objects/): a branch may be named objects/ab
      // (refs/heads/objects/ab/...), and git-lfs keeps lfs/objects/ab/cd.
      // A folder under modules/ with no HEAD (left behind by a removed
      // submodule) isn't a gitdir git opens: its objects/ is skipped the same
      // way, so a large one can't use up the budget.
      // A submodule may also be named like vendor/objects/ab (or
      // vendor/objects/ab/child): its gitdir is then inside such a leftover's
      // objects/, so there a folder is passed over only when it has no HEAD
      // and holds plain files only, as loose objects do; else it is walked.
      // A real submodule gitdir's own two-hex folders are passed over
      // unlisted: looking into each (even for a HEAD only) took seconds on
      // Windows with 200 submodules of 256 folders each. git 2.56 won't
      // make a submodule vendor/objects/ab when vendor is one ("is inside
      // git dir"), and opens a gitdir there only through a submodule's .git
      // file, which farNested checks first (seen 2026-11-05).
      const own = lfsStore ? false : objectsRoot ? rel === '' : rel === (top ? top + '/objects' : 'objects');
      const leftover = !lfsStore && !objectsRoot && !own && /^modules\/.+\/objects$/.test(below);
      if ((own || leftover) && /^[0-9a-f]{2}$/i.test(x.name) && !(leftover && (headAt(sub) || !onlyFiles(sub)))) continue;
      if (depth >= MAX_GITDIR_DEPTH) return 'deep-gitdir';
      const childRel = rel ? rel + '/' + x.name : x.name;
      const childBelow = below ? below + '/' + x.name : x.name;
      // A folder under this gitdir's modules/ with a HEAD (a file or a link,
      // as git accepts either) is a submodule's gitdir: the top below it.
      let childTop = top;
      if (!objectsRoot && !lfsStore && /^modules\/./.test(childBelow)) {
        if (headAt(sub)) childTop = childRel;
      }
      // What was walked is remembered by its exact text (see farConfig's
      // seenKey), or by the disk's own name for a folder a link led to
      // (onDisk): two folders never share a key.
      // A folder is walked by the rules of the place it is found in, so it
      // is remembered together with that place's kind: seen as a gitdir's
      // objects/ (two-hex folders passed over) says nothing about the same
      // folder where a link leads to it from refs/, which is walked in full
      // (RS-A-seencontext). Each kind's walk depends on the folder alone,
      // and the kind of a folder in it on that folder's name and HEAD:
      // l  under an LFS or annex budget (let through when it runs out)
      // t  a submodule's gitdir (its lfs/ and annex/ on budgets of their own)
      // o  a gitdir's objects/ (two-hex folders passed over)
      // m  modules/ and what is under it (a folder with a HEAD there is a t;
      //    a leftover's two-hex folders are passed over only when they hold
      //    plain files alone, which hides nothing)
      // p  everything else: walked in full
      const kind = budget.lfs ? 'l' : objectsRoot ? 'p' : childTop === childRel ? 't'
        : childBelow === 'objects' ? 'o' : /^modules(?:\/|$)/.test(childBelow) ? 'm' : 'p';
      if (seen.has(kind + key)) continue;
      seen.add(kind + key);
      const why = walk(sub, childRel, depth + 1, budget, childTop);
      if (why) return why;
    }
    return '';
  };
  const first = main.n;
  const why = walk(gitdir, '', 0, main);
  if (tally) tally.entries += first - Math.max(main.n, 0);
  if (why || !lfsLater) return why;
  // The lfs/ folder (a link to a share there is refused like any other).
  let sub = path.join(gitdir, 'lfs');
  if (lfsLater.isSymbolicLink()) { const real = localPath(sub); if (!real) return WALK_LEFT < 0 ? 'many-entries' : 'linked-gitdir'; sub = real; }
  let isDir = false;
  try { isDir = fs.statSync(sub).isDirectory(); } catch (e) { if (!notThere(e, sub)) return 'unreadable-path'; }
  return isDir ? walk(sub, 'lfs', 1, { n: LFS_BUDGET, lfs: true }) : '';
}
// Is this a gitdir git would accept: HEAD there, objects and refs in it or
// in its commondir.
function validGitdir(gitdir, common) {
  const base = common || gitdir;
  let head = '';
  // readSmall: a FIFO or a huge file as HEAD would hang or stall the read.
  const t = readSmall(path.join(gitdir, 'HEAD'), 4096);
  if (t === null || t === UNSAFE) return false;
  head = t.slice(0, 200);
  if (!/^ref: refs\/|^[0-9a-f]{40}|^[0-9a-f]{64}/.test(head)) return false;
  // Resolved a part at a time first, so a link to a share is never stat-ed
  // through; and searchable, as git requires (access X_OK), so a decoy git
  // passes over isn't taken for the repo.
  const usable = (q) => {
    const r = localPath(q);
    if (!r) return false;
    try {
      if (!fs.statSync(r).isDirectory()) return false;
      if (!WIN) fs.accessSync(r, fs.constants.X_OK);
      return true;
    } catch { return false; }
  };
  return usable(path.join(base, 'objects')) && usable(path.join(base, 'refs'));
}
// '' when every worktrees/<id>/commondir and gitdir in wt leads to a local
// place, else the reason. Runs inside a limitedWalk: each name in the folder
// counts WORKTREE_COST and the folder's path by its length against the limit,
// and its pointers what they cost to join and walk; out of it, or with more
// than 10,000 names, git is kept out (about 2,000 worktrees made by git
// reach the limit).
// The worktrees folder, or an entry in it, may be a link: git reads through
// it, so it is resolved a part at a time first (a link to a share is never
// listed or read through), and the files are read where it leads. A relative
// commondir or gitdir there is checked from both the link and where it leads.
const MAX_WORKTREES = 10000;
const WORKTREE_COST = 12 * DISK_COST;
function realFolder(p) {
  let st;
  try { st = fs.lstatSync(p); } catch (e) { return notThere(e, p) ? { dir: '' } : { why: 'unreadable-path' }; }
  if (st.isDirectory()) return { dir: p };
  if (!st.isSymbolicLink()) return { dir: '' };
  const real = localPath(p);
  if (!real) return { why: 'linked-gitdir' };
  try { return { dir: fs.statSync(real).isDirectory() ? real : '' }; } catch (e) { return notThere(e, real) ? { dir: '' } : { why: 'unreadable-path' }; }
}
function otherWorktrees(wt) {
  const top = realFolder(wt);
  if (top.why) return top.why;
  if (!top.dir) return '';
  // Where the folder leads, at a path longer than git opens (MAX_GIT_PATH):
  // not listed. A link can lead there from a short path.
  if (top.dir.length > MAX_GIT_PATH) return 'long-path';
  let names;
  try { names = fs.readdirSync(top.dir); } catch (e) { return nothingIn(e, top.dir) ? '' : 'unreadable-path'; }
  if (names.length > MAX_WORKTREES) return 'many-worktrees';
  for (const n of names) {
    if (n.includes('\uFFFD')) return 'odd-path';
    // What an entry costs on disk before its pointers are walked: the entry
    // looked up, and two small files looked up and read. Each of those takes
    // longer the longer the path is (a plain file 0.03 ms at 50 characters
    // and 0.67 ms at 16,130, on Windows), so the length of the folder's
    // path counts too.
    if ((WALK_LEFT -= WORKTREE_COST + top.dir.length) < 0) return 'many-worktrees';
    const d = path.join(wt, n);
    const r = realFolder(path.join(top.dir, n));
    if (r.why) return r.why;
    if (!r.dir) continue;
    // The same for where an entry leads: its pointers are not read there.
    if (r.dir.length > MAX_GIT_PATH) return 'long-path';
    const bases = [...new Set([d, path.join(top.dir, n), r.dir])];
    // A pointer's text is worked on before it is walked (checked, then
    // joined to each folder it is tried from), and the walk counts only what
    // Windows leaves of it: 2,080 entries, each with two pointers of 4 KB of
    // "a/../" pairs, were let through after 3.1 s. So the text counts half
    // its length for each folder, before the first join. The join works
    // through the folder's path as well, so that counts the same way: with
    // the worktrees folder at a path of 16,130 characters, 900 such entries
    // were let through after 4.3 s.
    const far = (t) => {
      for (const b of bases) WALK_LEFT -= TRY_COST + ((t.length + b.length) >> 1);
      return bases.some(b => !gitdirAt(b, t));
    };
    const c = readSmall(path.join(r.dir, 'commondir'), 4096);
    if (c === UNSAFE) return 'unreadable-config';
    if (c !== null && c.replace(/[\r\n]+$/, '') && far(c)) return 'network-gitdir';
    // The worktree's own folder, as recorded in gitdir: git 2.56 looks it up
    // for rev-list --all (and git worktree list), relative paths included
    // (worktree.useRelativePaths), so one that leads to a network path, or
    // through a link to one, keeps git out too.
    const g = readSmall(path.join(r.dir, 'gitdir'), 4096);
    if (g === UNSAFE) return 'unreadable-config';
    if (g !== null && g.replace(/[\r\n]+$/, '') && far(g)) return 'network-gitdir';
  }
  return '';
}
// What git reads when it tries a folder as a bare repo before
// safe.bareRepository=explicit refuses it (is_git_directory, git 2.43): HEAD,
// which must look like a head (a link is opened through), then commondir and
// the objects and refs folders it names. Nothing else: config, alternates and
// links inside aren't read. '' or the reason.
// safe.bareRepository needs git 2.38: an older git uses a bare repo it finds,
// so there the whole folder is checked like a gitdir. Unknown counts as old.
let bareRefusedCache;
function bareRefused() {
  if (bareRefusedCache !== undefined) return bareRefusedCache;
  bareRefusedCache = false;
  const bin = gitPath(__dirname);
  if (!bin) return false;
  try {
    const v = /git version (\d+)\.(\d+)/.exec(execFileSync(bin, ['--version'], { cwd: __dirname, env: gitEnv(), encoding: 'utf8', timeout: 3000, stdio: ['ignore', 'pipe', 'ignore'], windowsHide: true }));
    bareRefusedCache = !!v && (+v[1] > 2 || (+v[1] === 2 && +v[2] >= 38));
  } catch { /* unknown: old */ }
  return bareRefusedCache;
}
// work: what is left of the limit on the way up (see farGit).
function farBareProbe(d, work = null) {
  const h = path.join(d, 'HEAD');
  let st;
  try { st = fs.lstatSync(h); } catch (e) { return notThere(e, h) ? '' : 'unreadable-path'; }
  let file = h;
  let valid = false;
  if (st.isSymbolicLink()) {
    let t = '';
    try { t = fs.readlinkSync(h); } catch { return 'unreadable-config'; }
    if (t.includes('\uFFFD')) return 'unreadable-config';
    file = localPath(h);
    if (!file) return 'network-gitdir';
    if (/^refs\//.test(t)) valid = true;
    else {
      try { st = fs.statSync(file); } catch (e) { return notThere(e, file) ? '' : 'unreadable-path'; }
    }
  }
  if (!valid) {
    if (!st.isFile()) return '';
    let text = '';
    let fd;
    try {
      fd = fs.openSync(file, fs.constants.O_RDONLY | (fs.constants.O_NONBLOCK || 0));
      const buf = Buffer.alloc(256);
      text = buf.subarray(0, fs.readSync(fd, buf, 0, 256, 0)).toString('latin1');
    } catch (e) { return notThere(e, file) ? '' : 'unreadable-path'; } finally { if (fd !== undefined) try { fs.closeSync(fd); } catch { /* closed */ } }
    if (!/^ref:\s*refs\/|^[0-9a-f]{40}/i.test(text)) return '';
  }
  let base = d;
  const common = readSmall(path.join(d, 'commondir'), 4096);
  if (common === UNSAFE) return 'unreadable-config';
  if (common !== null && common.replace(/[\r\n]+$/, '')) {
    base = gitdirAt(d, common);
    if (!base) return 'network-gitdir';
  }
  for (const s of ['objects', 'refs']) if (!localPath(path.join(base, s))) return 'network-gitdir';
  // An older git that takes such a folder as a repo (objects and refs there)
  // reads all of it, so then all of it is checked.
  if (!bareRefused()) {
    const usable = ['objects', 'refs'].every(s => { try { return fs.statSync(localPath(path.join(base, s))).isDirectory(); } catch { return false; } });
    return usable ? farGit(d, {}, { work }) : '';
  }
  return '';
}
// light: for a submodule gitdir in modules/ (its links were walked with the
// repo's gitdir); the rest of the checks are the same.
// locate: only find the gitdir and commondir (out), for localRepoRoot; '' or
// a reason found on the way there, and no config read, so no git call.
// work: { left }, what is left of a limit on the work that this check shares
// with others (the way up from the session's folder); without it the check
// has a limit of its own.
function farGit(gitEntry, out = {}, { light = false, locate = false, work = null } = {}) {
  let st;
  try { st = fs.lstatSync(gitEntry); } catch (e) { return notThere(e, gitEntry) ? '' : 'unreadable-path'; }
  let gitdir = gitEntry;
  if (st.isSymbolicLink()) {
    // On Windows git takes '..' in a relative pointer or include as text from
    // the .git it was given, while the check would start where the link led:
    // a .git that is a link or junction there keeps git out.
    if (WIN) return 'linked-gitdir';
    gitdir = localPath(gitEntry);
    if (!gitdir) return 'network-gitdir';
    // A link to a gitdir at a path the system won't take as a whole: git
    // opens it through the link (RS-A-linkgit).
    try { st = fs.statSync(gitdir); } catch (e) { return notThere(e, gitdir) ? '' : 'unreadable-path'; }
  }
  if (st.isFile()) {
    const t = readSmall(gitEntry, 4096);
    if (t === UNSAFE) return 'unreadable-config';
    // git: the file must start with "gitdir: "; the rest, less trailing line
    // breaks, is the path.
    if (t === null || !t.startsWith('gitdir: ')) return '';
    gitdir = gitdirAt(path.dirname(gitdir), t.slice(8));
    if (!gitdir) return 'network-gitdir';
  } else if (!st.isDirectory()) return '';
  // A gitdir, or the folder its commondir names, at a path longer than git
  // opens (MAX_GIT_PATH): nothing is read, listed or counted there. Where
  // the repo's root is only being found (locate) both are still handed back:
  // localRepoRoot decides from them what a repo past the cap means for the
  // root.
  if (!locate && gitdir.length > MAX_GIT_PATH) return 'long-path';
  const dirs = [gitdir];
  const common = readSmall(path.join(gitdir, 'commondir'), 4096);
  if (common === UNSAFE) return 'unreadable-config';
  if (common !== null && common.replace(/[\r\n]+$/, '')) {
    const c = gitdirAt(gitdir, common);
    if (!c) return 'network-gitdir';
    if (!locate && c.length > MAX_GIT_PATH) return 'long-path';
    dirs.push(c);
  }
  out.gitdir = gitdir;
  out.common = dirs[1] || '';
  if (locate) return '';
  // Each other worktree's commondir: git reads the refs there for --all (and
  // a later git version may for more), so one that leads to a network path
  // keeps git out like the repo's own.
  // One limit on the work for the repo, from here on: the worktrees start
  // with it, the values and the alternates below with what is left. Without
  // one, a .git whose worktrees folder held 400 entries, each with a gitdir
  // file naming a 900-character path, took 3.7 s and was let through, and
  // four such folders on the way up took 13.8 s (RS-A-worktreeslinks).
  if (!work) work = { left: MAX_PATH_WORK };
  if (!light) {
    for (const d of dirs) {
      const w = limitedWalk(() => otherWorktrees(path.join(d, 'worktrees')), work);
      if (w) return w === 'many-config-paths' ? 'many-worktrees' : w;
    }
  }
  // Folders a relative path in a setting may be taken from.
  const cst = { seen: new Set(), files: 0, bases: [path.dirname(gitEntry), gitdir, dirs[1] || '', CHECK_CWD], pending: [] };
  for (const d of dirs) {
    const linked = light ? '' : linkedEntries(d);
    if (linked) return linked;
    for (const f of ['config', 'config.worktree']) {
      const why = farConfig(path.join(d, f), 0, cst);
      if (why) return why;
    }
  }
  // core.worktree (relative to the gitdir whose config set it) is where git
  // runs; it becomes one more folder relative values are taken from.
  const bases = cst.bases.slice();
  const pending = distinctPaths(cst.pending);
  // One limit on the work for the repo: the alternates below start with what
  // the values left. With a limit each, two lfs.storage folders of 120 links
  // and two more next to alternates were let through after 1.7 s, twice
  // what one limit allows (RS-A-altmodules).
  const valueWhy = limitedWalk(() => {
    let trees = 0;
    for (const e of pending) {
      if (!/^core\.worktree$/i.test(e.key)) continue;
      const v = exactPointer(e.value);
      if (v === null || !v) continue;
      if (++trees > MAX_WORKTREE_VALUES) return 'many-config-paths';
      for (const w of path.isAbsolute(v) ? [v] : [rawJoin(gitdir, v), rawJoin(path.dirname(e.file), v)]) {
        if (w.length > MAX_PATH_TEXT) return 'odd-config-path';
        const real = localPath(w);
        if (!real) return 'network-config';
        bases.push(real, path.resolve(w));
      }
    }
    // Each folder once: the session's folder is often the worktree, and a
    // core.worktree is often the same text as its real path.
    const from = [...new Set(bases)];
    for (const e of pending) {
      const why = farPathValue(e.value, from, e.key);
      if (why) return why;
    }
    return '';
  }, work);
  if (valueWhy) return valueWhy;
  const altStores = { seen: new Set(), dirs: 0, entries: 0, alt: { entries: 0 } };
  // All of a repo's alternates, and the stores next to them, under one limit
  // on the work, the one its config's path values have and what they left of
  // it (limitedWalk with `work`): each
  // walk of links has a limit of its own (MAX_LINK_WORK), and there can be
  // many walks. 12 stores of links took 5.5 s, and one alternate of 1,000
  // links named in 100 letter cases 10.8 s (Windows). Past the limit git is
  // kept out, many-config-paths (RS-A-storelinks).
  return limitedWalk(() => {
    for (const d of dirs) {
      // git-lfs takes a relative alternates line from where it runs: the
      // worktree, a core.worktree included.
      const why = farAlternates(path.join(d, 'objects'), 0, new Set(), bases.filter(Boolean), altStores);
      if (why) return why;
    }
    return '';
  }, work);
}
// Submodule gitdirs kept in .git/modules (and the commondir's): git status
// may open one by the name in .gitmodules when the submodule's own .git can't
// be used, so before status each is checked like a gitdir (links in them
// were walked with the repo's own). '' or the reason; left() gives the time
// left in ms, and the check stops with 'git-timeout' when it runs short.
function farModules(top, left = () => Infinity) {
  // A relative setting may also be taken from the folder git runs in
  // (CHECK_CWD). git status runs in top, so that is the folder here, not the
  // one the last check in this process happened to look at.
  const prev = CHECK_CWD;
  CHECK_CWD = path.resolve(String(top || '.'));
  try { return allSeen(() => farModulesIn(top, left)); } finally { CHECK_CWD = prev; }
}
function farModulesIn(top, left) {
  return withShare(top, () => {
    const at = {};
    const g = path.join(top, '.git');
    let st;
    try { st = fs.lstatSync(g); } catch (e) { return notThere(e, g) ? '' : 'unreadable-path'; }
    // A .git file whose gitdir, or the folder its commondir names, is at a
    // path longer than git opens, or one that can't be looked at: that
    // answer is passed on. The gitdir is not handed back then, and the
    // modules in it would go unchecked.
    if (st.isDirectory()) { at.gitdir = g; } else {
      const w = farGit(g, at, { light: true });
      if (w === 'long-path' || w === 'unreadable-path') return w;
    }
    if (!at.gitdir) return '';
    const dirs = [at.gitdir];
    const common = readSmall(path.join(at.gitdir, 'commondir'), 4096);
    // There, and not a plain small file: the folder it names, and the
    // modules in it, would go unchecked (as in farGit).
    if (common === UNSAFE) return 'unreadable-config';
    if (typeof common === 'string' && common.replace(/[\r\n]+$/, '')) { const c2 = gitdirAt(at.gitdir, common); if (!c2) return 'network-gitdir'; dirs.push(c2); }
    for (const d of dirs) {
      const mods = moduleGitdirs(path.join(d, 'modules'));
      if (mods.why) return mods.why;
      for (const m of mods.list) {
        if (left() < 800) return 'git-timeout';
        const why = farGit(m, {}, { light: true });
        if (why) return why;
      }
    }
    return '';
  });
}
// Folders under modules/ that hold a HEAD (submodule gitdirs), at most 2000.
// A nested submodule's gitdir is found by farGit on its parent's.
// { list, why }: why is set when the walk can't be sure it found them all
// (too many, too deep, a link to a share), and the caller keeps git out.
const MAX_MODULE_GITDIRS = 2000;
function moduleGitdirs(root) {
  const out = [];
  const seen = new Set();
  let why = '';
  // modules/ itself may be a link: resolved first, never listed through one to a share.
  const top = realFolder(root);
  if (top.why) return { list: out, why: top.why };
  if (!top.dir) return { list: out, why };
  root = top.dir;
  // An entry of folder d, a link followed: { p, dir }, or null for a link
  // that leads to a share (why is set).
  const follow = (d, x) => {
    const p = path.join(d, x.name);
    if (!x.isSymbolicLink()) return { p, key: p, dir: x.isDirectory() };
    const real = localPath(p);
    if (!real) { why = 'linked-gitdir'; return null; }
    let dir;
    try { dir = fs.statSync(real).isDirectory(); } catch (e) { if (!notThere(e, real)) { why = 'unreadable-path'; return null; } dir = false; }
    if (!dir) return { p: real, key: real, dir };
    // Named as the disk has it, for `seen` (see linkedEntries).
    const { key, at } = onDisk(real);
    return { p: at, key, dir };
  };
  // A gitdir's objects/: a submodule named vendor/objects/x keeps its gitdir
  // there when vendor is one. git 2.56 won't make one by that name, and
  // opens it only through a submodule's .git file, which farNested checks;
  // an older git may open it by name. Every folder there is walked but the
  // two-hex ones, passed over unlisted as in linkedEntries (see there for
  // the cost).
  const objectsIn = (od, depth) => {
    if (od.length > MAX_GIT_PATH) { why = 'long-path'; return; }
    let list;
    try { list = fs.readdirSync(od, { withFileTypes: true }); } catch (e) { why = unlisted(od, e); return; }
    for (const x of list) {
      if (/^[0-9a-f]{2}$/i.test(x.name)) continue;
      if (x.name.includes('\uFFFD')) { if (x.isFile()) continue; why = 'odd-path'; return; }
      if (!x.isDirectory() && !x.isSymbolicLink()) continue;
      const f = follow(od, x);
      if (!f) return;
      if (f.dir) walk(f.p, depth + 1, f.key);
      if (why) return;
    }
  };
  const walk = (d, depth, key = d) => {
    if (why) return;
    // No folder at a path longer than git opens is listed here either
    // (MAX_GIT_PATH). The repo's own walk leaves a submodule gitdir's annex
    // folder once 10,000 entries are counted, and this one went on in it:
    // 30,000 empty folders at 15,000 characters there took 7.6 s.
    if (d.length > MAX_GIT_PATH) { why = 'long-path'; return; }
    if (out.length >= MAX_MODULE_GITDIRS) { why = 'many-submodules'; return; }
    if (depth > MAX_GITDIR_DEPTH) { why = 'deep-gitdir'; return; }
    // By its exact text (see farConfig's seenKey), or the disk's own name
    // for a folder a link led to. 'w': walked as a folder here. A folder
    // listed as a gitdir's objects ('o', its two-hex folders passed over)
    // is walked again when a link leads to it as a plain folder
    // (RS-A-seencontext).
    if (seen.has('w' + key)) return;
    seen.add('w' + key);
    let list;
    try { list = fs.readdirSync(d, { withFileTypes: true }); } catch (e) { why = unlisted(d, e); return; }
    // A folder with a HEAD (a file or a link, as git accepts either) is a
    // candidate gitdir; the walk goes on inside it too, since a submodule
    // named a/b keeps its gitdir in modules/a/b even when modules/a is one.
    const isGitdir = list.some(x => x.name === 'HEAD' && (x.isFile() || x.isSymbolicLink()));
    if (isGitdir) out.push(d);
    for (const x of list) {
      if (x.name.includes('\uFFFD')) { why = 'odd-path'; return; }
      // A gitdir's own refs (refs/remotes/origin holds a HEAD too), logs, lfs
      // and hooks hold no submodule gitdir; its objects/ may (objectsIn).
      if (isGitdir && /^(refs|lfs|logs|hooks)$/.test(x.name)) continue;
      // A plain file is passed over before its path is built, as in
      // linkedEntries: 99,000 files under modules/ at a path of 3,800
      // characters took 3.4 s here too (RS-A-pathcap).
      if (!x.isDirectory() && !x.isSymbolicLink()) continue;
      const f = follow(d, x);
      if (!f) return;
      if (f.dir && isGitdir && x.name === 'objects') {
        if (!seen.has('o' + f.key)) { seen.add('o' + f.key); objectsIn(f.p, depth + 1); }
      } else if (f.dir) walk(f.p, depth + 1, f.key);
      if (why) return;
    }
  };
  walk(root, 0);
  return { list: out, why };
}
// Is this path part .git, in any spelling Windows takes for it?
function isGitPart(c) {
  const n = String(c).replace(/:.*$/, '').replace(/[. ]+$/, '').toLowerCase();
  return n === '.git' || (WIN && /^git~\d+$/.test(n));
}
// '' when git may run in cwd, else the reason it may not. Every .git from
// cwd up to the root is checked: git passes over one that isn't a valid
// repo and goes on looking above it.
function farGitConfig(cwd) {
  return withShare(cwd, () => farGitConfigIn(cwd));
}
let CHECK_CWD = '';
function farGitConfigIn(cwd) {
  // Outside Windows, '..' after a link goes up from where the link led, while
  // path.resolve takes it as text: a folder where the two differ is refused,
  // since the check would look at a different folder than git runs in.
  if (!WIN && String(cwd || '').split('/').includes('..')) {
    const raw = String(cwd);
    const a = localPath(path.isAbsolute(raw) ? raw : rawJoin(process.cwd(), raw));
    const b = localPath(path.resolve(raw));
    if (a !== b) return 'odd-path';
  }
  const key = path.resolve(String(cwd || '.'));
  CHECK_CWD = key;
  if (farCache.has(key)) return farCache.get(key);
  // A part of a path that could not be looked at on the way keeps git out
  // where nothing else did (allSeen).
  const why = allSeen(() => gitConfigWhy(cwd, key));
  if (farCache.size > 64) farCache.clear();
  // An answer that only says the time ran out isn't kept: the next check
  // starts over.
  if (why !== 'git-timeout') farCache.set(key, why);
  return why;
}
function gitConfigWhy(cwd, key) {
  let why = '';
  const root = path.parse(key).root;
  if ((NET_START.test(String(cwd || '')) || NET_START.test(key)) && !ALLOW_SHARE) why = 'network-folder';
  else if (key.slice(root.length).split(/[\\/]+/).some(isGitPart)) why = 'inside-gitdir';
  // Windows runs git in `k` when the folder is given as `k.` (see dotEnd).
  else if (dotEnd(key)) why = 'odd-path';
  // A folder at a path longer than git opens (MAX_GIT_PATH): git can't run
  // there, and following the path and going up from it looks at the disk for
  // every part. Outside Windows the same for where its links lead, before
  // the way up: git works from that path there, and in a folder whose link
  // led to 4,097 bytes it failed to stat. No cap there on Windows: git went
  // by the path as given where the link led to 256 characters or more (in a
  // folder given at 237 characters whose link led to 4,097 it found the repo
  // above the folder and read status), and by where it leads up to 250, far
  // below the cap.
  else if (key.length > MAX_GIT_PATH) why = 'long-path';
  const real = why ? '' : localPath(key);
  if (!why && !real) why = 'network-folder';
  if (!why && !WIN && real.length > MAX_GIT_PATH) why = 'long-path';
  if (!why && real.slice(path.parse(real).root.length).split(/[\\/]+/).some(isGitPart)) why = 'inside-gitdir';
  // The folders above both the path as given and its real path: git may
  // search either (on Windows it may keep the path as given).
  // folder -> true where git would stop (a repo it accepts), false otherwise.
  // Where a link led, the real path is spelled as the disk has it (onDisk):
  // a link's target written in another case would have every folder above
  // it looked at twice.
  const seenDirs = new Map();
  for (const start of why ? [] : [real === key ? real : onDisk(real).at, key]) {
    let d = start;
    // One limit on the work for all that is checked on this way up: git
    // goes on past a .git it doesn't accept, and each one found used to be
    // checked with a limit of its own. Eight folders, one inside the other,
    // each with a .git that had only a config naming two lfs.storage folders
    // of 120 links, were let through after 10.5 s (RS-A-abovegit).
    const above = { left: MAX_PATH_WORK };
    for (let i = 0; !why; i++) {
      if (i > 512) { why = 'deep-folder'; break; }
      // By its exact text (see farConfig's seenKey).
      const k = d;
      if (seenDirs.has(k)) {
        if (seenDirs.get(k)) break;
      } else {
        seenDirs.set(k, false);
        const g = path.join(d, '.git');
        let found = false;
        // A .git that is there and can't be looked at: git may still open
        // what is in it by name (see notThere).
        try { fs.lstatSync(g); found = true; } catch (e) { if (!notThere(e, g)) { why = 'unreadable-path'; break; } }
        let accepted = false;
        if (found) {
          const at = {};
          why = farGit(g, at, { work: above });
          // git stops at the first repo it accepts; past one it doesn't, it
          // goes on looking, so the check does too.
          if (why) break;
          accepted = !!(at.gitdir && validGitdir(at.gitdir, at.common));
        }
        // git also tries each folder it passes as a gitdir of its own (a
        // bare repo) before safe.bareRepository refuses it, also when the
        // folder has a .git it didn't accept (an empty folder, a dead link):
        // a folder with a HEAD in it gets what git reads there checked
        // (farBareProbe).
        if (!accepted) {
          let head = false;
          const h = path.join(d, 'HEAD');
          try { fs.lstatSync(h); head = true; } catch (e) { if (!notThere(e, h)) { why = 'unreadable-path'; break; } }
          if (head) why = farBareProbe(d, above);
          if (why) break;
        }
        if (accepted) { seenDirs.set(k, true); break; }
      }
      const up = path.dirname(d);
      if (up === d) break;
      d = up;
    }
  }
  return why;
}
// For a submodule's or nested repo's folder (git status looks into them).
function farNested(dir, base) {
  return withShare(base || dir, () => allSeen(() => farNestedIn(dir)));
}
function farNestedIn(dir) {
  if (dotEnd(dir)) return 'odd-path';
  const real = localPath(dir);
  if (!real) return 'network-folder';
  return farGit(path.join(real, '.git'));
}

// The main checkout's root found without running git, the way git would:
// the first repo it accepts from cwd up; for a worktree, the folder holding
// the shared .git. '' when there is none. Used when git is kept out or timed
// out, so the memory folder is still the one every worktree shares. It reads
// only the .git entries and pointer files (farGit locate), never a config
// file, so it starts no git. It looks at each part of the folder's path and
// at up to 512 folders above it, with no look at the time: at most 4,096
// characters of the path as given, and outside Windows of where its links
// lead (RS-A-pathcap). That is no bound on its time: each .git file on the
// way up is followed part by part, with no limit on that work
// (RS-A-linkedcwd). Its root can differ from git's (on Windows git goes by
// the path as given where the links lead to 256 characters or more) and
// from the root where git is let run and fails, which is the session's
// folder: SECURITY.md has the cases.
function localRepoRoot(cwd) {
  return withShare(cwd, () => {
    // A folder past the cap (MAX_GIT_PATH) is its own root, found at once.
    // In such a folder git can't be started, and outside Windows it fails
    // in one whose links lead to such a path: the root was the folder itself
    // then, and still is. Nothing on the path is looked at (for a folder
    // 15,000 levels down that took 7.5 s, with no look at the time). Where
    // git was kept out of that folder for another reason before the cap (a
    // folder inside a .git, a config that includes a share), the root was
    // the repo above it, found by the search below, and is the folder now.
    const given = path.resolve(String(cwd || '.'));
    if (given.length > MAX_GIT_PATH) return '';
    let d = localPath(given);
    if (d && !WIN && d.length > MAX_GIT_PATH) return '';
    for (let i = 0; d && i < 512; i++) {
      const g = path.join(d, '.git');
      let found = false;
      try { fs.lstatSync(g); found = true; } catch { found = false; }
      if (found) {
        const at = {};
        farGit(g, at, { locate: true });
        // On Windows a repo git can't open is no root either. git stopped
        // with an error at a gitdir past the cap (a .git file naming one at
        // 4,097 characters) and at one whose objects folder was (a .git at
        // 4,096), and the root was the session's folder. (Where git was kept
        // out there for another reason before the cap, a config in that
        // gitdir that includes a share, the root was this folder and is the
        // session's now.) Outside Windows nothing at such a path could be
        // read before the cap either: git was kept out for that, the search
        // went on to the next repo up, and it still does.
        if (WIN && at.gitdir && (at.gitdir.length > MAX_GIT_PATH || path.join(at.common || at.gitdir, 'objects').length > MAX_GIT_PATH)) return '';
        if (at.gitdir && validGitdir(at.gitdir, at.common)) {
          if (at.common && path.basename(at.common) === '.git') return path.dirname(at.common);
          return d;
        }
      }
      const up = path.dirname(d);
      if (up === d) break;
      d = up;
    }
    return '';
  });
}

// A folder's path in the one form the system gives it (links followed, case
// and short names as on disk), for a compare; '' when it leads to a network
// path that isn't the session's own share.
function onlyPath(p) {
  const local = localPath(p);
  if (!local) return '';
  let real;
  try { real = fs.realpathSync.native(local); } catch { return local; }
  if (!WIN || !NET_START.test(real) || NET_START.test(local)) return real;
  // A mapped drive: the system answers \\server\share for U:. Kept in the
  // drive's own terms, so that two paths on it compare, and no path on the
  // share is looked at by its network name.
  const drive = path.parse(local).root;
  try {
    const on = fs.realpathSync.native(drive).replace(/[\\/]+$/, '') + '\\';
    if (real.toLowerCase().startsWith(on.toLowerCase())) return drive + real.slice(on.length);
  } catch { /* as walked */ }
  return local;
}
// Two such paths name one folder. Exact, or on Windows but for case when the
// system also says it is one folder: a Windows folder can be set to keep
// names apart by case.
function oneFolder(a, b) {
  if (!a || !b) return false;
  if (a === b) return true;
  if (!WIN || a.toLowerCase() !== b.toLowerCase()) return false;
  try {
    const x = fs.statSync(a, { bigint: true }), y = fs.statSync(b, { bigint: true });
    return x.ino !== 0n && x.ino === y.ino && x.dev === y.dev;
  } catch { return false; }
}
// Is this .git surely one that git passes over on its way up? Only what git
// is sure to refuse counts (nothing there, a folder without a HEAD, objects
// or refs, a HEAD that is no ref and no commit). Anything else may be the
// one git went by.
function passedOver(gitEntry) {
  const missing = (p) => { try { fs.lstatSync(p); return false; } catch (e) { return notThere(e, p); } };
  let st;
  try { st = fs.lstatSync(gitEntry); } catch (e) { return notThere(e, gitEntry); }
  if (!st.isDirectory()) return false;
  const head = path.join(gitEntry, 'HEAD');
  if (missing(head)) return true;
  const t = readSmall(head, 4096);
  if (typeof t === 'string' && !/^ref:|^[0-9a-f]{40}/i.test(t)) return true;
  if (!missing(path.join(gitEntry, 'commondir'))) return false;
  return ['objects', 'refs'].some((n) => {
    const p = path.join(gitEntry, n);
    if (missing(p)) return true;
    if (WIN) return false;
    try { if (fs.lstatSync(p).isSymbolicLink()) return false; fs.accessSync(p, fs.constants.X_OK); return false; } catch { return true; }
  });
}
// top holds a .git file. The entry by which the repo at root lists it as its
// worktree, or '': the file has to name an entry of root's own
// .git/worktrees, and that entry's gitdir file has to name this .git back.
// Both sides are needed: anyone can write the first, and only the repo's git
// folder holds the second.
function listsWorktree(root, top) {
  const read = (file) => { const t = readSmall(file, 4096); return typeof t === 'string' ? t : ''; };
  const t = read(path.join(top, '.git'));
  if (!t.startsWith('gitdir: ')) return '';
  const entry = onlyPath(gitdirAt(top, t.slice(8)) || '\0');
  const trees = onlyPath(path.join(root, '.git', 'worktrees'));
  if (!entry || !oneFolder(path.dirname(entry), trees)) return '';
  const back = gitdirAt(entry, read(path.join(entry, 'gitdir')));
  return back && path.basename(back) === '.git' && oneFolder(onlyPath(path.dirname(back)), top) ? entry : '';
}
// Is the worktree at top as `git worktree add` left it? add makes three files
// in this order: the entry's gitdir, the worktree's .git, the entry's
// commondir. After that only git worktree move and repair write gitdir, and
// repair does so for any folder whose .git names the entry; nothing writes
// commondir. So gitdir may not be newer than commondir, by any amount. A
// repair can still fall in the same tick of the file system's clock as the
// add, where the two times are equal (they mostly are after a plain add
// too). So .git has to have been made in between: repair writes into the
// .git that is there, which keeps the time it was made. (Its write time says
// nothing: repair sets it.) Where all three are one whole second, the clock
// is too coarse to tell (FAT, 2 s), and a time that can't be read is no
// answer: both count as rewritten.
// A clock that was ahead at the add and was set right later leaves commondir
// in the future, and a repair and a new .git fit in before it. So there is a
// limit on the gap (GAP_NS), and gitdir's own record has to agree: not changed
// before it was made, and written when it was made, not later.
// An unpacker can give a .git any creation time, also one between the two
// writes. Setting it is a change that the file system notes with its own clock
// (ctime), so .git may not have changed after it was made, but for the same
// limit. A chmod, a chown or a backup that marks the file changes it too:
// that worktree is confirmed once (lib/worktrees.js). What this can't tell: a
// program on this machine that sets the change time as well, which Windows
// lets a program do.
// GAP_NS: the longest gap measured was 18.5 ms on local disks (200 adds, at
// 94% CPU) and 50 ms on WSL's /mnt drives; ten times that. COARSE_NS: one tick
// of the coarsest clock (FAT), where both times are whole seconds.
const GAP_NS = 500000000n, COARSE_NS = 2000000000n;
function asAdded(entry, top) {
  try {
    const [gitdir, dotGit, commondir] = [path.join(entry, 'gitdir'), path.join(top, '.git'), path.join(entry, 'commondir')].map((f) => {
      const st = fs.lstatSync(f, { bigint: true });
      return st.isFile() ? st : null;
    });
    const first = gitdir.mtimeNs, made = dotGit.birthtimeNs, last = commondir.mtimeNs;
    const whole = first % 1000000000n === 0n && last % 1000000000n === 0n;
    const limit = whole ? COARSE_NS : GAP_NS;
    const born = gitdir.birthtimeNs;
    return first > 0n && first <= made && made <= last && last - first <= limit && !(whole && first === last)
      && born > 0n && gitdir.ctimeNs >= born && first - born <= limit
      && dotGit.ctimeNs >= made && dotGit.ctimeNs - made <= limit;
  } catch { return false; }
}
// The folder and the entry of the worktree at dir, when the repo at root lists
// it (for confirm-worktree); null when it doesn't.
function listedWorktree(root, dir) {
  return withShare(root, () => {
    const top = onlyPath(dir), entry = top ? listsWorktree(onlyPath(root), top) : '';
    return entry ? { top, entry } : null;
  });
}
// The root whose memory a session in cwd may use. claimed: the root that the
// folder's .git led to. A .git file, a commondir and a core.worktree can name
// any repo on the disk, and come with a copied or unpacked folder, so another
// repo's word is needed: claimed is kept when it is cwd or a folder above it
// with no other .git between, when cwd is inside its .git, or when it lists
// the folder as its worktree and one of these holds: the folder is inside the
// main checkout (where it would get this root with no .git at all), the entry
// is as git worktree add made it (asAdded), or the user confirmed it
// (confirmed, a function; lib/worktrees.js). Otherwise the root is the folder that holds the .git (cwd
// where none is found), which has a memory folder of its own. It starts no
// git, reads only .git entries and pointer files, and looks at a path only
// after localPath found it local. seen.refused gets what was refused.
function ownedRoot(cwd, claimed, seen = {}, confirmed = () => false) {
  const given = path.resolve(String(cwd || '.'));
  if (path.resolve(claimed) === given) return claimed;
  return withShare(given, () => {
    const root = onlyPath(claimed);
    const real = onlyPath(given);
    if (!root || !real) { seen.refused = { root: claimed, listed: false }; return given; }
    if (oneFolder(root, real)) return claimed;
    // The first folder from d up that is the root, or that holds a .git.
    const up = (d) => {
      for (let i = 0; i < 512; i++) {
        if (oneFolder(onlyPath(d), root)) return { root: true };
        const above = path.dirname(d);
        if (path.basename(d) === '.git' && oneFolder(onlyPath(above), root)) return { root: true };
        if (!passedOver(path.join(d, '.git'))) return { top: d };
        if (above === d) break;
        d = above;
      }
      return {};
    };
    const at = up(real);
    if (at.root) return claimed;
    const entry = at.top ? listsWorktree(root, at.top) : '';
    if (entry && (up(path.dirname(at.top)).root || asAdded(entry, at.top) || confirmed(entry, at.top))) return claimed;
    // By the path as given too: on Windows git goes by it where a link leads
    // to a long path (localRepoRoot).
    if (given !== real && up(given).root) return claimed;
    seen.refused = { root: claimed, listed: !!entry };
    return at.top || given;
  });
}

// A worktree's .lfsconfig, which git-lfs reads with includes on while it
// runs as a filter: '' when it is safe, else the reason. It may not be a
// link, and it may not include another file (git-lfs follows those).
function farLfsFile(file, top) {
  let st;
  try { st = fs.lstatSync(file); } catch (e) { return notThere(e, file) ? '' : 'lfs-config'; }
  if (!st.isFile()) return 'lfs-config';
  const entries = configEntries(file);
  if (entries === null) return '';
  if (entries === TIMED) return 'git-timeout';
  if (entries === UNSAFE) return 'lfs-config';
  return farLfsEntries(entries, top);
}
// The same rules for .lfsconfig's settings however they were read (from the
// worktree file, or from the index's or HEAD's copy with git config --blob).
function farLfsEntries(entries, top) {
  const named = [];
  for (const [key, value] of entries) {
    if (/^include\.|^includeif\./i.test(key)) return 'lfs-config';
    if (REMOTE_ADDRESS.test(key)) continue;
    if (netText(value)) return 'network-config';
    if (PATH_KEY.test(key)) named.push({ key, value, file: '' });
  }
  // Walked once the whole file is read, each different value once.
  return allSeen(() => limitedWalk(() => {
    for (const e of distinctPaths(named)) {
      const why = farPathValue(e.value, [top], e.key);
      if (why) return why;
    }
    return '';
  }));
}
// localPath with the share that `base` is on allowed (a session working on a
// share may name folders on it).
function localPathFrom(base, p) { return withShare(base, () => localPath(p)); }
module.exports = { withTime, monoNow, farGitConfig, farNested, farModules, farLfsFile, farLfsEntries, localPath, localPathFrom, dotEnd, localRepoRoot, ownedRoot, listedWorktree, shareRoot, findGit, gitPath, gitEnv, GIT_GLOBAL, MAX_GIT_PATH, MAX_SYS_PATH, notThere, nothingIn, allSeen };

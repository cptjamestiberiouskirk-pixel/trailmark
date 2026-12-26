// A folder's own .git must not pick another repo's memory: a .git file that
// names another repo's git folder, or a git folder whose config names another
// repo as its worktree, comes with a copied or unpacked folder. The memory
// of a repo that doesn't itself list the folder is not read or written
// (ownedRoot in lib/gitbin.js). The usual layouts keep the root they had.
// The same file in all three copies.
'use strict';

const { test, after } = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { execFileSync, spawnSync } = require('child_process');

const ROOT = path.join(__dirname, '..');
const JBM = path.join(ROOT, 'scripts', 'trailmark.js');
const { repoRoot } = require(path.join(ROOT, 'scripts', 'lib', 'paths.js'));
const WIN = process.platform === 'win32';
const MARK = 'OWNED-BY-VICTIM-4417';
const REFUSED = 'names a repo that has Trailmark memory, but that repo';
const SID = '11111111-2222-4333-8444-555555555555';

const made = [];
after(() => {
  if (process.env.JBMEM_TEST_KEEP === '1') return;
  for (const d of made) fs.rmSync(d, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 });
});

const slash = (p) => p.replace(/\\/g, '/');
const put = (file, text) => { fs.mkdirSync(path.dirname(file), { recursive: true }); fs.writeFileSync(file, text); };
const dirLink = (to, at) => fs.symlinkSync(to, at, WIN ? 'junction' : 'dir');
const sameReal = (got, want, what) => assert.strictEqual(fs.realpathSync.native(got), fs.realpathSync.native(want), what);

// A repo (victim) with one commit, a linked worktree (wt) and a handoff in
// its memory folder. Everything, the config folder included, is in one
// temp folder.
function box() {
  const base = fs.realpathSync.native(fs.mkdtempSync(path.join(os.tmpdir(), 'jbmem-own-')));
  made.push(base);
  const cfg = path.join(base, 'cfg');
  const env = { ...process.env, HOME: base, USERPROFILE: base, CLAUDE_CONFIG_DIR: cfg, GIT_CONFIG_NOSYSTEM: '1', GIT_CONFIG_GLOBAL: path.join(base, 'gitconfig') };
  for (const k of Object.keys(env)) {
    if (/^(?:JBMEM_|CLAUDE_CODE_|CLAUDE_PROJECT|GIT_(?:DIR|WORK_TREE|COMMON_DIR|INDEX_FILE)$)/i.test(k)) delete env[k];
  }
  put(env.GIT_CONFIG_GLOBAL, '[user]\n\tname = T\n\temail = t@example.invalid\n[init]\n\tdefaultBranch = main\n[protocol "file"]\n\tallow = always\n');
  const git = (cwd, ...args) => execFileSync('git', args, { cwd, env, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] });
  const repo = (dir) => {
    fs.mkdirSync(dir, { recursive: true });
    git(dir, 'init', '-q');
    git(dir, 'commit', '-q', '--allow-empty', '-m', 'first');
    return dir;
  };
  const victim = repo(path.join(base, 'victim'));
  const wt = path.join(base, 'wt');
  git(victim, 'worktree', 'add', '-q', wt);
  const memdir = path.join(cfg, 'projects', victim.replace(/[^a-zA-Z0-9]/g, '-'), 'memory');
  fs.mkdirSync(memdir, { recursive: true });
  // init is off in the Codex and Antigravity copies: the Claude copy sets up.
  const setUp = path.join(ROOT, '..', 'trailmark', 'scripts', 'trailmark.js');
  const run = (cwd, args, input) => spawnSync(process.execPath, [JBM, ...args], { cwd, env, input, encoding: 'utf8', timeout: 60000 });
  assert.strictEqual(spawnSync(process.execPath, [setUp, 'init', '--force'], { cwd: victim, env, encoding: 'utf8', timeout: 60000 }).status, 0);
  put(path.join(memdir, 'handoff.md'), `# H\n## Next steps\n1. ${MARK}\n`);
  // A folder beside the victim, with this text as its .git file.
  const evil = (name, pointer) => {
    const d = path.join(base, name);
    fs.mkdirSync(d);
    if (pointer) fs.writeFileSync(path.join(d, '.git'), `gitdir: ${pointer}\n`);
    return d;
  };
  // A git folder at dir, whose config names tree as its worktree.
  const gitdirFor = (dir, tree) => {
    git(base, 'init', '-q', '--bare', dir);
    git(base, '--git-dir=' + dir, 'config', 'core.bare', 'false');
    git(base, '--git-dir=' + dir, 'config', 'core.worktree', slash(tree));
    return dir;
  };
  return { base, cfg, env, git, repo, victim, wt, memdir, run, evil, gitdirFor };
}

// name -> bytes of every file under dir.
function filesIn(dir) {
  const all = {};
  for (const e of fs.readdirSync(dir, { withFileTypes: true, recursive: true })) {
    if (e.isFile()) { const f = path.join(e.parentPath || e.path, e.name); all[f] = fs.readFileSync(f, 'utf8'); }
  }
  return all;
}

const startIn = (b, dir) => b.run(dir, ['--hook', 'session-start'], JSON.stringify({ cwd: dir, workspacePaths: [dir], conversationId: SID, source: 'startup', session_id: SID, hook_event_name: 'SessionStart' }));
// The entry's two files with one time, a minute ago.
function aged(b, id) {
  const t = new Date(Date.now() - 60000);
  for (const f of ['gitdir', 'commondir']) fs.utimesSync(path.join(b.victim, '.git', 'worktrees', id, f), t, t);
}

function assertKeptOut(b, dir, what) {
  const before = filesIn(b.memdir);
  const start = startIn(b, dir);
  assert.ok(!(start.stdout + start.stderr).includes(MARK), `${what}: session start shows the handoff`);
  // The line that says so is also the proof that session start ran.
  assert.ok(start.stdout.includes(REFUSED), `${what}: session start doesn't say why: ${start.stdout}${start.stderr}`);
  const handoff = b.run(dir, ['handoff']);
  assert.ok(!(handoff.stdout + handoff.stderr).includes(MARK), `${what}: handoff shows it`);
  const note = b.run(dir, ['note', `--session=${SID}`], 'a note from the other folder\n');
  for (const [name, res] of Object.entries({ handoff, note, status: b.run(dir, ['status']) })) {
    assert.ok(res.stdout.includes(REFUSED), `${what}: ${name} doesn't say why: ${res.stdout}${res.stderr}`);
  }
  assert.deepStrictEqual(filesIn(b.memdir), before, `${what}: the memory folder was written`);
}

test('ownership: a .git file that names another repo\'s git folder gives no access to its memory', () => {
  const b = box();
  // The control: from the repo itself the handoff is shown and a note lands.
  assert.ok(b.run(b.victim, ['handoff']).stdout.includes(MARK), 'the control: handoff in the repo');
  assert.ok(startIn(b, b.victim).stdout.includes(MARK), 'the control: session start in the repo');
  const evil = b.evil('evil', '../victim/.git');
  sameReal(repoRoot(evil), evil, 'the root');
  assertKeptOut(b, evil, 'a .git file');
  const before = filesIn(b.memdir);
  b.run(b.victim, ['note', `--session=${SID}`], 'a note from the repo\n');
  assert.notDeepStrictEqual(filesIn(b.memdir), before, 'the control: a note in the repo');
});

test('ownership: a git folder whose core.worktree names another repo gives no access to its memory', () => {
  const b = box();
  const evil = b.evil('evil', 'store');
  b.gitdirFor(path.join(evil, 'store'), b.victim);
  sameReal(repoRoot(evil), evil, 'the root');
  assertKeptOut(b, evil, 'core.worktree');
});

test('ownership: other pointers to a repo that doesn\'t list the folder leave the folder its own root', () => {
  const b = box();
  const wtGit = path.join(b.victim, '.git', 'worktrees', 'wt');
  const own = (dir, what, want = dir) => sameReal(repoRoot(dir), want, what);

  own(b.evil('absolute', slash(path.join(b.victim, '.git'))), 'an absolute path');
  own(b.evil('entry', slash(wtGit)), 'another worktree\'s entry');
  const sub = path.join(b.evil('below', '../victim/.git'), 'a', 'b');
  fs.mkdirSync(sub, { recursive: true });
  own(sub, 'a folder below', path.join(b.base, 'below'));

  // A git folder in the folder itself, whose commondir names the repo and
  // whose gitdir file names the folder back.
  const forged = b.evil('forged', 'g');
  put(path.join(forged, 'g', 'HEAD'), 'ref: refs/heads/main\n');
  put(path.join(forged, 'g', 'commondir'), '../../victim/.git\n');
  put(path.join(forged, 'g', 'gitdir'), slash(path.join(forged, '.git')) + '\n');
  own(forged, 'a forged back-link');

  // The same as a plain .git folder.
  const plain = b.evil('plain', '');
  put(path.join(plain, '.git', 'HEAD'), 'ref: refs/heads/main\n');
  put(path.join(plain, '.git', 'commondir'), '../../victim/.git\n');
  own(plain, 'a .git folder with a commondir');

  // Through a link to the repo's git folder, and the .git itself a link.
  dirLink(path.join(b.victim, '.git'), path.join(b.base, 'lnk'));
  own(b.evil('vialink', '../lnk'), 'a pointer through a link');
  const linked = b.evil('linked', '');
  dirLink(path.join(b.victim, '.git'), path.join(linked, '.git'));
  own(linked, 'a .git that is a link');

  // git kept out of the folder (its config includes a file on a share), so
  // the root is found without git.
  const far = b.evil('far', 'g');
  put(path.join(far, 'g', 'HEAD'), 'ref: refs/heads/main\n');
  put(path.join(far, 'g', 'commondir'), '../../victim/.git\n');
  put(path.join(far, 'g', 'config'), '[include]\n\tpath = //evil.invalid/share/c\n');
  own(far, 'with git kept out');

  // A folder that isn't a repo, with a git folder below it that names it.
  const top = b.evil('top', '');
  const inner = b.evil(path.join('top', 'inner'), 'g');
  b.gitdirFor(path.join(inner, 'g'), top);
  own(inner, 'a worktree above the folder');

  if (WIN) {
    own(b.evil('upper', slash(path.join(b.victim, '.git')).toUpperCase()), 'the repo in capitals');
  }
});

test('ownership: a repo, its subfolders, worktrees, a submodule and a separate git folder keep their root', () => {
  const b = box();
  const { victim, wt, git, base } = b;
  const is = (dir, want, what) => sameReal(repoRoot(dir), want, what);
  const deep = (d) => { const s = path.join(d, 'a', 'b'); fs.mkdirSync(s, { recursive: true }); return s; };
  is(victim, victim, 'the repo');
  is(deep(victim), victim, 'a subfolder');
  is(path.join(victim, '.git', 'hooks'), victim, 'a folder in its .git');
  const hollow = path.join(victim, 'hollow');
  fs.mkdirSync(path.join(hollow, '.git'), { recursive: true });
  is(hollow, victim, 'a subfolder with an empty .git folder, which git passes over');
  is(wt, victim, 'a worktree');
  is(deep(wt), victim, 'a subfolder of a worktree');
  assert.ok(b.run(wt, ['handoff']).stdout.includes(MARK), 'a worktree shows the shared handoff');
  dirLink(wt, path.join(base, 'wtlink'));
  is(path.join(base, 'wtlink'), victim, 'a worktree through a link');
  const inside = path.join(victim, 'trees', 'in');
  git(victim, 'worktree', 'add', '-q', inside);
  is(inside, victim, 'a worktree inside the repo');

  const moved = path.join(base, 'moved');
  fs.renameSync(wt, moved);
  sameReal(repoRoot(moved), moved, 'a worktree moved by hand, before a repair');
  aged(b, 'wt');
  git(victim, 'worktree', 'repair', moved);
  sameReal(repoRoot(moved), moved, 'a worktree moved by hand, after a repair');

  const lib = b.repo(path.join(base, 'lib'));
  git(victim, 'submodule', '--quiet', 'add', slash(lib), 'mod');
  const mod = path.join(victim, 'mod');
  is(mod, mod, 'a submodule');
  is(deep(mod), mod, 'a subfolder of a submodule');

  const sep = path.join(base, 'sep');
  fs.mkdirSync(sep);
  git(sep, 'init', '-q', '--separate-git-dir=' + path.join(base, 'store'));
  is(sep, sep, 'a separate git folder');
  is(deep(sep), sep, 'a subfolder with a separate git folder');
});

test('ownership: git worktree repair gives no access, however soon after the add and whatever is run next', () => {
  const b = box();
  const { victim, wt, git } = b;
  // The control: the worktree as it was added.
  assert.ok(startIn(b, wt).stdout.includes(MARK), 'the control: session start in the worktree');
  const evil = b.evil('evil', slash(path.join(victim, '.git', 'worktrees', 'wt')));
  git(victim, 'worktree', 'remove', wt);
  git(victim, 'worktree', 'add', '-q', '--detach', wt);
  git(evil, 'worktree', 'repair');
  assertKeptOut(b, evil, 'repair in the folder, right after the add');
  const mcp = b.run(evil, ['--mcp']);
  assert.strictEqual(mcp.status, 1, '--mcp in the folder');
  assert.ok(mcp.stderr.includes('does not belong to the resolved git root'), mcp.stderr);

  // From the main checkout: neither repair nor a command of trailmark's.
  git(victim, 'worktree', 'repair', wt);
  git(victim, 'worktree', 'repair', evil);
  const before = filesIn(b.memdir);
  assert.notStrictEqual(b.run(victim, ['confirm-worktree', evil]).status, 0, 'a command that opens the memory');
  assert.deepStrictEqual(filesIn(b.memdir), before, 'it wrote');
  assertKeptOut(b, evil, 'repair in the main checkout');

  // As if the repair fell in the same tick of the clock as the add.
  aged(b, 'wt');
  assertKeptOut(b, evil, 'an entry whose times are equal');
});

test('ownership: a moved worktree uses the repo\'s memory again once it is removed and added with git', () => {
  const b = box();
  const { victim, wt, git } = b;
  const moved = path.join(b.base, 'moved');
  git(victim, 'worktree', 'move', wt, moved);
  assertKeptOut(b, moved, 'a moved worktree');
  git(victim, 'worktree', 'remove', moved);
  git(victim, 'worktree', 'add', '-q', moved, 'wt');
  sameReal(repoRoot(moved), victim, 'the worktree added again');
  assert.ok(startIn(b, moved).stdout.includes(MARK), 'session start in the worktree added again');
});

test('ownership: a folder with a memory of its own is told at session start that the other repo\'s isn\'t used', () => {
  const b = box();
  const OWN = 'OWNED-BY-VISITOR-2290';
  const evil = b.evil('evil', '../victim/.git');
  const setUp = path.join(ROOT, '..', 'trailmark', 'scripts', 'trailmark.js');
  const init = spawnSync(process.execPath, [setUp, 'init', '--force'], { cwd: evil, env: b.env, encoding: 'utf8', timeout: 60000 });
  assert.strictEqual(init.status, 0, init.stderr);
  const own = path.join(b.cfg, 'projects', evil.replace(/[^a-zA-Z0-9]/g, '-'), 'memory');
  put(path.join(own, 'handoff.md'), `# H\n## Next steps\n1. ${OWN}\n`);
  const line = b.run(evil, ['handoff']).stdout.split(/\r?\n/).find((l) => l.includes(REFUSED));
  assert.ok(line, 'handoff doesn\'t say why');
  assert.ok(!line.includes(b.base) && !line.includes(slash(b.base)) && !line.includes('victim'), `the line has text from the folder: ${line}`);
  const out = startIn(b, evil).stdout;
  assert.ok(out.includes(OWN), `its own handoff isn't shown: ${out}`);
  assert.ok(!out.includes(MARK), 'the other repo\'s handoff is shown');
  // In the hook's JSON a quote is written with a backslash.
  assert.ok(out.includes(JSON.stringify(line).slice(1, -1)), `the session isn't told: ${out}`);
  // Once for the session, once for the user.
  assert.strictEqual(out.split(REFUSED).length - 1, 2, out);
  // The repo itself gets no such line.
  assert.ok(!startIn(b, b.victim).stdout.includes(REFUSED), 'the line in the repo itself');
});

test('ownership: a worktree counts only when its files were made in the order git worktree add makes them', () => {
  const b = box();
  const entry = path.join(b.victim, '.git', 'worktrees', 'wt');
  const files = { [path.join(entry, 'gitdir')]: 0, [path.join(b.wt, '.git')]: 1, [path.join(entry, 'commondir')]: 2 };
  const real = fs.lstatSync;
  const T = 1700000000123456700n, S = 1700000000000000000n;
  // times: gitdir written, .git made, commondir written, and .git last changed
  // (when it was made, where not given); null: can't be read. gitdir: when
  // that file was made and last changed, where it isn't as on the disk.
  const rootWith = (times, gitdir) => {
    let asked = 0;
    fs.lstatSync = (p, o) => {
      const at = files[path.resolve(String(p))];
      const st = real(p, o);
      if (at === undefined || !o || !o.bigint) return st;
      asked++;
      if (times[at] === null) throw Object.assign(new Error('EACCES'), { code: 'EACCES' });
      Object.defineProperty(st, at === 1 ? 'birthtimeNs' : 'mtimeNs', { value: times[at] });
      if (at === 1) Object.defineProperty(st, 'ctimeNs', { value: times[3] === undefined ? times[1] : times[3] });
      if (at === 0 && gitdir) { Object.defineProperty(st, 'birthtimeNs', { value: gitdir[0] }); Object.defineProperty(st, 'ctimeNs', { value: gitdir[1] }); }
      return st;
    };
    try { const root = repoRoot(b.wt); assert.ok(asked > 0, 'the times weren\'t read'); return root; } finally { fs.lstatSync = real; }
  };
  const MS = 1000000n;
  for (const [what, times, counts, gitdir] of [
    ['one after the other', [T, T + 100n, T + 200n], true],
    ['one tick', [T, T, T], true],
    ['on a coarse clock, over two of its ticks', [S, S, S + 2000000000n], true],
    ['on a coarse clock, in one tick', [S, S, S], false],
    ['gitdir 100 ns after commondir', [T + 100n, T, T], false],
    ['.git made before gitdir was written, all else in one tick', [T, T - 100n, T], false],
    ['.git made after commondir', [T, T + 100n, T], false],
    ['no time for when .git was made', [T, 0n, T], false],
    ['no times', [0n, 0n, 0n], false],
    ['gitdir can\'t be read', [null, T, T], false],
    ['.git can\'t be read', [T, null, T], false],
    ['commondir can\'t be read', [T, T, null], false],
    // The limit on the time between the first and the last of them.
    ['commondir 500 ms after gitdir', [T, T, T + 500n * MS], true],
    ['commondir 100 ns past that', [T, T, T + 500n * MS + 100n], false],
    ['on a coarse clock, three seconds', [S, S, S + 3000n * MS], false],
    // .git changed after it was made, as setting its creation time does.
    ['.git changed 500 ms after it was made', [T, T, T, T + 500n * MS], true],
    ['.git changed 100 ns past that', [T, T, T, T + 500n * MS + 100n], false],
    ['.git changed a day later', [T, T, T, T + 86400000n * MS], false],
    ['.git changed before it was made', [T, T, T, T - 100n], false],
    ['no time for the last change of .git', [T, T, T, 0n], false],
    // A clock that was ahead by less than the limit: a repair after it was
    // set right leaves gitdir changed before it was made.
    ['gitdir made, written and changed at once', [T, T, T + 200n * MS], true, [T, T]],
    ['gitdir changed before it was made', [T, T, T + 200n * MS], false, [T + 100n * MS, T]],
    ['gitdir written 500 ms after it was made', [T, T, T], true, [T - 500n * MS, T]],
    ['gitdir written 100 ns past that', [T, T, T], false, [T - 500n * MS - 100n, T]],
    ['no time for when gitdir was made', [T, T, T], false, [0n, T]],
  ]) sameReal(rootWith(times, gitdir), counts ? b.victim : b.wt, what);
});

const entryOf = (b, id) => path.join(b.victim, '.git', 'worktrees', id);
const later = (file, ms) => { const t = new Date(Date.now() + ms); fs.utimesSync(file, t, t); };
const wait = (ms) => Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, ms);
const shows = (b, dir, what) => assert.ok(startIn(b, dir).stdout.includes(MARK) && b.run(dir, ['handoff']).stdout.includes(MARK), what);

test('ownership: a folder inside the main checkout uses its memory, with a worktree\'s .git and with none', () => {
  const b = box();
  const { victim, git, base } = b;
  const add = (dir) => { git(victim, 'worktree', 'add', '-q', '--detach', dir); later(path.join(entryOf(b, path.basename(dir)), 'gitdir'), 60000); return dir; };
  const plain = path.join(victim, 'plain');
  fs.mkdirSync(plain);
  shows(b, plain, 'a folder with no .git');
  shows(b, add(path.join(victim, 'trees', 'in')), 'a worktree inside, its entry rewritten');
  const out = add(path.join(base, 'out'));
  dirLink(out, path.join(victim, 'link'));
  assertKeptOut(b, path.join(victim, 'link'), 'a link inside, to a worktree outside');
  b.repo(path.join(victim, 'nested'));
  assertKeptOut(b, add(path.join(victim, 'nested', 'deep')), 'a worktree inside a nested repo');
});

test('ownership: a repair after the clock was set back gives no access', () => {
  const b = box();
  const { victim, git, base } = b;
  for (const [id, ms] of [['hour', 3600000], ['second', 1500]]) {
    const dir = path.join(base, id);
    git(victim, 'worktree', 'add', '-q', '--detach', dir);
    fs.rmSync(dir, { recursive: true });
    later(path.join(entryOf(b, id), 'commondir'), ms);
    const evil = b.evil('evil-' + id, slash(entryOf(b, id)));
    git(evil, 'worktree', 'repair');
    fs.rmSync(evil, { recursive: true });
    b.evil('evil-' + id, slash(entryOf(b, id)));
    assertKeptOut(b, evil, `a clock ahead by ${ms} ms`);
  }
});

test('ownership: a .git given the creation time of the add, where a deleted worktree was, gives no access', { skip: WIN ? false : 'the creation time can be set on Windows only' }, () => {
  const b = box();
  const at = fs.lstatSync(path.join(entryOf(b, 'wt'), 'commondir'), { bigint: true }).mtimeNs;
  fs.rmSync(b.wt, { recursive: true });
  wait(700);
  b.evil('wt', slash(entryOf(b, 'wt')));
  const file = path.join(b.wt, '.git');
  execFileSync('pwsh', ['-NoProfile', '-Command', '[IO.File]::SetCreationTimeUtc($env:OWN_FILE, [DateTime]::new([long]$env:OWN_TICKS, "Utc"))'],
    { env: { ...process.env, OWN_FILE: file, OWN_TICKS: String(at / 100n + 621355968000000000n) } });
  assert.strictEqual(fs.lstatSync(file, { bigint: true }).birthtimeNs, at / 100n * 100n, 'the creation time was not set');
  assertKeptOut(b, b.wt, 'a creation time from the add');
});

test('ownership: confirm-worktree lets in the one worktree a person confirms at a terminal', () => {
  const b = box();
  const { victim, wt, git, base } = b;
  const stub = path.join(base, 'terminal.js');
  put(stub, 'require(\'tty\').isatty = () => true;\n');
  const typed = (text, args, cwd = victim) => spawnSync(process.execPath, ['-r', stub, JBM, 'confirm-worktree', ...args], { cwd, env: b.env, input: text, encoding: 'utf8', timeout: 60000 });
  const moved = path.join(base, 'moved');
  git(victim, 'worktree', 'move', wt, moved);
  const evil = b.evil('evil', '../victim/.git');
  const before = filesIn(b.memdir);
  for (const [what, res] of Object.entries({
    'no terminal': b.run(victim, ['confirm-worktree', moved], 'yes\n'),
    'no typed': typed('no\n', [moved]),
    'nothing typed': typed('', [moved]),
    'run in the worktree': typed('yes\n', [moved], moved),
    'run in a subfolder': (fs.mkdirSync(path.join(victim, 'sub')), typed('yes\n', ['../../moved'], path.join(victim, 'sub'))),
    'a folder the repo doesn\'t list': typed('yes\n', [evil]),
    'no folder': typed('yes\n', []),
    'an unknown option': typed('yes\n', ['--yes']),
  })) assert.strictEqual(res.status, 1, `${what}: ${res.stdout}${res.stderr}`);
  assert.deepStrictEqual(filesIn(b.memdir), before, 'a refused confirm wrote');
  assertKeptOut(b, moved, 'before the confirm');

  const yes = typed('yes\n', [moved]);
  assert.strictEqual(yes.status, 0, yes.stdout + yes.stderr);
  assert.ok(yes.stdout.includes(slash(moved)), `the question doesn't name the folder: ${yes.stdout}`);
  shows(b, moved, 'after the confirm');
  assertKeptOut(b, evil, 'another folder, after the confirm');
  const list = b.run(victim, ['confirm-worktree', '--list']);
  assert.ok(list.status === 0 && list.stdout.includes(slash(moved)), list.stdout + list.stderr);

  // A record that isn't exactly what was confirmed opens nothing.
  const file = path.join(b.memdir, '.jbmem-state.json');
  const good = fs.readFileSync(file, 'utf8');
  const withRecord = (fn) => { const st = JSON.parse(good); fn(st, st.confirmedWorktrees[0]); fs.writeFileSync(file, JSON.stringify(st)); };
  for (const [what, fn] of Object.entries({
    'another entry': (st, rec) => { rec.entry += 'x'; },
    'another folder': (st, rec) => { rec.folder = evil; },
    'another disk': (st, rec) => { rec.dev += '1'; },
    'another file': (st, rec) => { rec.ino += '1'; },
    'another time': (st, rec) => { rec.made += '1'; },
    'a part missing': (st, rec) => { delete rec.made; },
    'a number for text': (st, rec) => { rec.ino = Number(rec.ino); },
    'one bad record beside the good one': (st) => { st.confirmedWorktrees.push(null); },
    'no list': (st, rec) => { st.confirmedWorktrees = rec; },
    'more than the limit': (st, rec) => { st.confirmedWorktrees = Array(101).fill(rec); },
  })) {
    withRecord(fn);
    const res = b.run(moved, ['handoff']);
    assert.ok(res.stdout.includes(REFUSED) && !res.stdout.includes(MARK), `${what}: ${res.stdout}${res.stderr}`);
  }
  assert.strictEqual(b.run(victim, ['confirm-worktree', '--list']).status, 1, 'records that can\'t be read are listed');
  assert.strictEqual(typed('yes\n', [moved]).status, 1, 'a confirm beside records that can\'t be read');
  fs.writeFileSync(file, good);
  shows(b, moved, 'the record as it was');

  // Replaced, and confirmed again; then removed from the list.
  const text = fs.readFileSync(path.join(moved, '.git'));
  put(path.join(moved, 'new'), text);
  fs.renameSync(path.join(moved, 'new'), path.join(moved, '.git'));
  assertKeptOut(b, moved, 'another .git at the confirmed path');
  assert.strictEqual(typed('yes\n', [moved]).status, 0, 'confirmed again');
  shows(b, moved, 'after the second confirm');
  assert.strictEqual(b.run(victim, ['confirm-worktree', '--remove=2']).status, 1, 'a record that isn\'t there');
  assert.strictEqual(b.run(victim, ['confirm-worktree', '--remove=1']).status, 0);
  assertKeptOut(b, moved, 'after the record was removed');
});

test('ownership: a worktree whose .git changed later needs one confirmation, and no line says to remove one', () => {
  const b = box();
  const { victim, wt } = b;
  shows(b, wt, 'as added');
  wait(700);
  const file = path.join(wt, '.git'), st = fs.statSync(file);
  fs.chmodSync(file, 0o444); fs.chmodSync(file, 0o644); fs.utimesSync(file, st.atime, st.mtime);
  assertKeptOut(b, wt, 'after a change');
  const told = b.run(wt, ['handoff']).stdout, hook = startIn(b, wt).stdout;
  assert.ok(told.includes('confirm-worktree'), told);
  assert.ok(!hook.includes('confirm-worktree'), `a hook names the command: ${hook}`);
  for (const t of [told, hook]) assert.ok(!/worktree remove|remove (?:it|the worktree)/i.test(t), t);
  const stub = path.join(b.base, 'terminal.js');
  put(stub, 'require(\'tty\').isatty = () => true;\n');
  assert.strictEqual(spawnSync(process.execPath, ['-r', stub, JBM, 'confirm-worktree', wt], { cwd: victim, env: b.env, input: 'yes\n', encoding: 'utf8', timeout: 60000 }).status, 0);
  shows(b, wt, 'after the confirm');
});

// A set-up repo at my-app, and repos whose paths give the same folder name.
function twins() {
  const b = box();
  const main = b.repo(path.join(b.base, 'my-app'));
  const mem = path.join(b.cfg, 'projects', main.replace(/[^a-zA-Z0-9]/g, '-'), 'memory');
  fs.mkdirSync(mem, { recursive: true });
  const setUp = (cwd) => spawnSync(process.execPath, [path.join(ROOT, '..', 'trailmark', 'scripts', 'trailmark.js'), 'init', '--force'], { cwd, env: b.env, encoding: 'utf8', timeout: 60000 });
  assert.strictEqual(setUp(main).status, 0);
  put(path.join(mem, 'handoff.md'), `# H\n## Next steps\n1. ${MARK}\n`);
  const state = path.join(mem, '.jbmem-state.json');
  const record = (root) => { const st = JSON.parse(fs.readFileSync(state, 'utf8')); if (root) st.repoRoot = root; else delete st.repoRoot; fs.writeFileSync(state, JSON.stringify(st)); };
  const shut = (dir, line, what) => {
    const before = filesIn(mem);
    for (const args of [['handoff'], ['note', `--session=${SID}`], ['status']]) {
      const res = b.run(dir, args, 'a note from the other repo\n');
      assert.ok(res.status === 1 && res.stderr.includes(line) && !res.stdout.includes(MARK), `${what}: ${args[0]}: ${res.status} ${res.stdout}${res.stderr}`);
    }
    for (const hook of ['session-start', 'precompact', 'milestone', 'commit-start', 'context-watch', 'pause-watch', 'queue-reminder']) {
      const res = b.run(dir, ['--hook', hook], JSON.stringify({ cwd: dir, workspacePaths: [dir], conversationId: SID, source: 'startup', session_id: SID, trigger: 'manual', tool_name: 'Bash', tool_input: { command: 'git commit -m x' }, tool_response: { stdout: '[main 1a2b3c4] x' } }));
      assert.ok(!(res.stdout + res.stderr).includes(MARK), `${what}: ${hook} shows the handoff`);
      if (hook === 'session-start') assert.ok(res.stdout.includes(line), `${what}: session start doesn't say why: ${res.stdout}${res.stderr}`);
    }
    assert.deepStrictEqual(filesIn(mem), before, `${what}: the memory folder was written`);
    assert.strictEqual(b.run(dir, ['dir']).status, 0, `${what}: dir`);
  };
  return { ...b, main, mem, state, record, shut, setUp };
}

test('ownership: a repo whose path gives another repo\'s folder name doesn\'t get its memory', () => {
  const b = twins();
  for (const name of ['my.app', path.join('my', 'app')]) b.shut(b.repo(path.join(b.base, name)), 'This memory folder is shared with another repo', name);
  shows(b, b.main, 'the repo itself');
  const dir = path.join(b.base, 'my.app');
  // init there has nothing to set up: it says whose folder it is, and writes nothing.
  const before = filesIn(b.mem), init = b.setUp(dir);
  assert.ok(init.status === 0 && init.stdout.includes('This memory folder is shared with another repo') && init.stdout.includes('init changed nothing'), `init: ${init.status} ${init.stdout}${init.stderr}`);
  assert.deepStrictEqual(filesIn(b.mem), before, 'init wrote in the other repo\'s memory');
  // This copy's own init: refused where init is off, which is the Codex and Antigravity copies without their variable.
  for (const on of ['', '1']) {
    const own = spawnSync(process.execPath, [path.join(ROOT, 'scripts', 'trailmark.js'), 'init', '--force'], { cwd: dir, env: { ...b.env, JBMEM_CODEX_INIT: on, JBMEM_ANTIGRAVITY_INIT: on }, encoding: 'utf8', timeout: 60000 });
    const open = on === '1' || path.basename(ROOT) === 'trailmark';
    assert.ok(own.status === (open ? 0 : 1) && (open ? own.stdout : own.stderr).includes('This memory folder is shared with another repo'), `own init, variable '${on}': ${own.status} ${own.stdout}${own.stderr}`);
    assert.strictEqual(own.stdout.includes('init changed nothing'), open, `own init, variable '${on}': ${own.stdout}`);
    assert.deepStrictEqual(filesIn(b.mem), before, 'this copy\'s init wrote in the other repo\'s memory');
  }
  // Shared by the user's own setting.
  b.env.CLAUDE_CODE_PROJECT_DIR_NAME = path.basename(path.dirname(b.mem));
  assert.ok(b.run(dir, ['handoff']).stdout.includes(MARK), 'a folder named in a setting');
});

test('ownership: a memory folder with no repo on record stays shut while another folder has its name', () => {
  const b = twins();
  const LINE = 'it doesn\'t say which repo it is for';
  const other = b.repo(path.join(b.base, 'my', 'app'));
  for (const root of ['', path.join(b.base, 'gone')]) {
    b.record(root);
    b.shut(other, LINE, `the other repo, record '${root}'`);
    b.shut(b.main, LINE, `the repo itself, record '${root}'`);
  }
  const dir = b.run(b.main, ['dir']);
  assert.ok(dir.stderr.includes(slash(other)), `dir doesn't name the other folder: ${dir.stderr}`);
  // A worktree of the repo itself is no other repo.
  fs.rmSync(path.join(b.base, 'my'), { recursive: true });
  b.git(b.main, 'worktree', 'add', '-q', '--detach', path.join(b.base, 'my.app'));
  b.record('');
  shows(b, b.main, 'with only a worktree of its own beside it');
  sameReal(JSON.parse(fs.readFileSync(b.state, 'utf8')).repoRoot, b.main, 'session start puts the repo on record');
  // A folder not set up yet can be, beside another with the same name.
  b.repo(path.join(b.base, 'n-1'));
  const init = b.setUp(b.repo(path.join(b.base, 'n.1')));
  assert.strictEqual(init.status, 0, init.stderr);
});

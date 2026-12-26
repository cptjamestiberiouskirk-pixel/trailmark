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
  assert.ok(out.includes(line), `the session isn't told: ${out}`);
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
  // times: gitdir written, .git made, commondir written; null: can't be read.
  const rootWith = (times) => {
    let asked = 0;
    fs.lstatSync = (p, o) => {
      const at = files[path.resolve(String(p))];
      const st = real(p, o);
      if (at === undefined || !o || !o.bigint) return st;
      asked++;
      if (times[at] === null) throw Object.assign(new Error('EACCES'), { code: 'EACCES' });
      Object.defineProperty(st, at === 1 ? 'birthtimeNs' : 'mtimeNs', { value: times[at] });
      return st;
    };
    try { const root = repoRoot(b.wt); assert.ok(asked > 0, 'the times weren\'t read'); return root; } finally { fs.lstatSync = real; }
  };
  for (const [what, times, counts] of [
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
  ]) sameReal(rootWith(times), counts ? b.victim : b.wt, what);
});

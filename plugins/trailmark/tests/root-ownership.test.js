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
// The entry as if its worktree was added a minute ago.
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

test('ownership: git worktree repair gives no access until the main checkout confirms the folder', () => {
  const b = box();
  const { victim, wt, git } = b;
  const entry = slash(path.join(victim, '.git', 'worktrees', 'wt'));

  // Never seen by a session, and rewritten: repair from the folder itself.
  aged(b, 'wt');
  const evil = b.evil('evil', entry);
  git(evil, 'worktree', 'repair');
  assertKeptOut(b, evil, 'repair in the folder');
  const mcp = b.run(evil, ['--mcp']);
  assert.strictEqual(mcp.status, 1, '--mcp in the folder');
  assert.ok(mcp.stderr.includes('does not belong to the resolved git root'), mcp.stderr);

  // Seen by a session at wt, then repaired from the main checkout, with
  // times that tell nothing.
  git(victim, 'worktree', 'repair', wt);
  aged(b, 'wt');
  assert.ok(startIn(b, wt).stdout.includes(MARK), 'the control: session start in the worktree');
  git(victim, 'worktree', 'repair', evil);
  aged(b, 'wt');
  assertKeptOut(b, evil, 'repair in the main checkout');

  // The confirm command: not from the folder, not for one that isn't listed.
  const before = filesIn(b.memdir);
  assert.strictEqual(b.run(evil, ['confirm-worktree', evil]).status, 1, 'from the folder itself');
  assert.strictEqual(b.run(victim, ['confirm-worktree', wt]).status, 1, 'for a folder that isn\'t listed');
  assert.strictEqual(b.run(victim, ['confirm-worktree', 'evil']).status, 1, 'for a relative path');
  assert.deepStrictEqual(filesIn(b.memdir), before, 'a refused confirm wrote');
  const ok = b.run(victim, ['confirm-worktree', evil]);
  assert.strictEqual(ok.status, 0, ok.stderr);
  assert.ok(/now read and write the memory of/.test(ok.stdout), ok.stdout);
  assert.ok(startIn(b, evil).stdout.includes(MARK), 'once confirmed');
});

// Run: dev/release-check.sh --only '^migration:'
// tools/migrate-from-jb-memory.js, run whole as its own process against a
// stand-in for the claude command, in a throwaway home and config folder.
// Every run here passes --claude-only and --no-install, so neither Codex nor
// the installer is started. Not covered here: the Codex steps, the installer
// run, --keep-project-scopes, and putting jb-memory back.
'use strict';

const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');
const { spawnSync } = require('child_process');
const { ROOT, WIN, realTemp } = require('./helpers.js');

const TOOL = path.join(ROOT, '..', '..', 'tools', 'migrate-from-jb-memory.js');

// The stand-in keeps its installs and marketplaces in state.json, writes each
// call and the folder it ran in to calls.jsonl, and does what its name in
// "fail" says for a call that starts with those words.
const STUB = `'use strict';
const fs = require('fs');
const path = require('path');
const at = n => path.join(__dirname, n);
const args = process.argv.slice(2);
const st = JSON.parse(fs.readFileSync(at('state.json'), 'utf8'));
fs.appendFileSync(at('calls.jsonl'), JSON.stringify({ args, cwd: process.cwd() }) + '\\n');
const line = args.join(' ');
if (st.fail && line.startsWith(st.fail)) { console.error('stand-in failure'); process.exit(1); }
const save = () => fs.writeFileSync(at('state.json'), JSON.stringify(st));
if (line === 'plugin list --json') console.log(JSON.stringify(st.plugins));
else if (line === 'plugin marketplace list --json') console.log(JSON.stringify(st.marketplaces));
else if (args[1] === 'uninstall') {
  st.plugins = st.plugins.filter(p => !(p.id === args[2] && p.scope === args[4]));
  save();
} else if (args[1] === 'marketplace' && args[2] === 'remove') {
  st.marketplaces = st.marketplaces.filter(m => m.name !== args[3]);
  save();
} else { console.error('stand-in: unexpected call ' + line); process.exit(9); }
`;

// A jb-memory install at user and at project scope, its marketplace, one old
// cache copy beside another plugin's, and one memory folder.
function oldInstall(change = {}) {
  const base = realTemp('jbmem-migrate-');
  const at = (...p) => path.join(base, ...p);
  const put = (f, text) => { fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, text); };
  const repo = at('repo');
  put(path.join(repo, 'a.txt'), 'a');
  put(at('old', '.claude-plugin', 'marketplace.json'), JSON.stringify({ name: 'jb-memory', plugins: [{ name: 'jb-memory' }] }));
  put(at('cfg', 'plugins', 'cache', 'jb-memory', 'jb-memory', '0.4.5', 'scripts', 'jbm.js'), '// old copy');
  put(at('cfg', 'plugins', 'cache', 'other-market', 'other', '1.0.0', 'x.js'), '// not ours');
  put(at('cfg', 'projects', 'E--repo', 'memory', '.jbmem.json'), '{}');
  put(at('cfg', 'projects', 'E--repo', 'memory', 'handoff.md'), '# Handoff\n');
  put(at('bin', 'stub.js'), STUB);
  put(at('bin', 'state.json'), JSON.stringify({
    // User scope first, so the order of the uninstalls is the tool's own.
    plugins: [
      { id: 'jb-memory@jb-memory', scope: 'user', enabled: true, version: '0.4.5' },
      { id: 'jb-memory@jb-memory', scope: 'project', projectPath: repo, enabled: true, version: '0.4.5' },
      { id: 'other@other-market', scope: 'user', enabled: true, version: '1.0.0' },
    ],
    marketplaces: [{ name: 'jb-memory', path: at('old') }, { name: 'other-market', path: at('other-market') }],
    ...change,
  }));
  if (WIN) put(at('bin', 'claude.cmd'), `@"${process.execPath}" "%~dp0stub.js" %*\r\n`);
  else {
    put(at('bin', 'claude'), `#!/bin/sh\nexec "${process.execPath}" "${at('bin', 'stub.js')}" "$@"\n`);
    fs.chmodSync(at('bin', 'claude'), 0o755);
  }
  fs.mkdirSync(at('home'));
  const env = {};
  for (const [k, v] of Object.entries(process.env)) {
    if (!/^(?:PATH|HOME|USERPROFILE|LOCALAPPDATA|CLAUDE.*|CODEX.*)$/i.test(k)) env[k] = v;
  }
  Object.assign(env, { PATH: at('bin'), HOME: at('home'), USERPROFILE: at('home'), LOCALAPPDATA: at('home', 'local'), CLAUDE_CONFIG_DIR: at('cfg') });
  const run = (args, extra = {}) => {
    const r = spawnSync(process.execPath, [TOOL, '--claude-only', '--no-install', '--backup-dir', at('backup'), ...args],
      // No timeout here: .github/test-limits.js gives such a call the test
      // limit, and the tool gives each program it starts 120 s (its run()).
      { cwd: base, env: { ...env, ...extra }, input: '', encoding: 'utf8' });
    return { code: r.status, text: r.stdout + r.stderr };
  };
  const calls = () => (fs.existsSync(at('bin', 'calls.jsonl')) ? fs.readFileSync(at('bin', 'calls.jsonl'), 'utf8').trim().split('\n').map(l => JSON.parse(l)) : []);
  // Every file outside bin/, with its text.
  const tree = () => {
    const out = {};
    const walk = (d) => {
      for (const e of fs.readdirSync(d, { withFileTypes: true })) {
        const f = path.join(d, e.name);
        if (f === at('bin')) continue;
        if (e.isDirectory()) { out[path.relative(base, f) + path.sep] = ''; walk(f); } else out[path.relative(base, f)] = fs.readFileSync(f, 'utf8');
      }
    };
    walk(base);
    return out;
  };
  return { at, repo, run, calls, tree };
}
const LISTS = new Set(['plugin list --json', 'plugin marketplace list --json']);
const changing = m => m.calls().map(c => c.args.join(' ')).filter(l => !LISTS.has(l));

test('migration: --dry-run names each step, exits 3, and changes nothing', () => {
  const m = oldInstall();
  const before = m.tree();
  const r = m.run(['--dry-run']);
  assert.strictEqual(r.code, 3, r.text);
  assert.match(r.text, /- uninstall jb-memory@jb-memory \(user\)/);
  assert.match(r.text, /- uninstall jb-memory@jb-memory \(project, /);
  assert.match(r.text, /- remove the Claude Code marketplace jb-memory /);
  assert.ok(r.text.includes(`- move ${m.at('cfg', 'plugins', 'cache', 'jb-memory', 'jb-memory')} to the backup folder`), r.text);
  assert.ok(m.calls().length >= 2, 'the stand-in was asked');
  assert.deepStrictEqual(changing(m), []);
  assert.deepStrictEqual(m.tree(), before);
});

test('migration: --yes removes jb-memory, moves its cache copy to the backup, and leaves memory and other plugins alone', () => {
  const m = oldInstall();
  const before = m.tree();
  const r = m.run(['--yes']);
  // 2: done, with something left for the user (the repo's settings to commit).
  assert.strictEqual(r.code, 2, r.text);
  assert.deepStrictEqual(changing(m), [
    'plugin uninstall jb-memory@jb-memory --scope project --json',
    'plugin uninstall jb-memory@jb-memory --scope user --json',
    'plugin marketplace remove jb-memory --json',
  ]);
  const project = m.calls().find(c => c.args.includes('project'));
  assert.strictEqual(fs.realpathSync.native(project.cwd), m.repo);
  const after = m.tree();
  const moved = Object.keys(after).filter(f => f.startsWith('backup') && f.endsWith('jbm.js'));
  assert.strictEqual(moved.length, 1, Object.keys(after).join('\n'));
  assert.strictEqual(after[moved[0]], '// old copy');
  assert.ok(after[path.join('backup', 'migrate.log')].includes('uninstalled jb-memory@jb-memory (user scope)'));
  // Outside the backup, only the old copy's folders are gone.
  const old = path.join('cfg', 'plugins', 'cache', 'jb-memory') + path.sep;
  const keep = o => Object.fromEntries(Object.entries(o).filter(([f]) => !f.startsWith('backup') && !f.startsWith(old)));
  assert.deepStrictEqual(keep(after), keep(before));
  assert.deepStrictEqual(Object.keys(after).filter(f => f.startsWith(old)), []);
  // Again: nothing left to do, and nothing done.
  const n = changing(m).length;
  const again = m.run(['--yes']);
  assert.strictEqual(again.code, 0, again.text);
  assert.match(again.text, /nothing to do here/);
  assert.strictEqual(changing(m).length, n);
});

test('migration: an uninstall that fails keeps the marketplace and the cache copy', () => {
  const m = oldInstall({ fail: 'plugin uninstall jb-memory@jb-memory --scope user' });
  const r = m.run(['--yes']);
  assert.strictEqual(r.code, 2, r.text);
  assert.match(r.text, /still installed: jb-memory@jb-memory \(user\)/);
  assert.deepStrictEqual(changing(m).filter(l => l.includes('marketplace')), []);
  assert.strictEqual(m.tree()[path.join('cfg', 'plugins', 'cache', 'jb-memory', 'jb-memory', '0.4.5', 'scripts', 'jbm.js')], '// old copy');
});

test('migration: stops with exit 1 and changes nothing when it can\'t list the plugins, wasn\'t told yes, or runs inside Claude Code', () => {
  for (const [name, change, args, env, says] of [
    ['no list', { fail: 'plugin list' }, ['--yes'], {}, /plugin list --json didn't give the list expected/],
    ['no yes', {}, [], {}, /nothing was changed: run it in a terminal to be asked, or pass --yes/],
    ['inside Claude Code', {}, ['--yes'], { CLAUDECODE: '1' }, /running inside a Claude Code session/],
  ]) {
    const m = oldInstall(change);
    const before = m.tree();
    const r = m.run(args, env);
    assert.strictEqual(r.code, 1, `${name}: ${r.text}`);
    assert.match(r.text, says, name);
    assert.deepStrictEqual(changing(m), [], name);
    assert.deepStrictEqual(m.tree(), before, name);
  }
});

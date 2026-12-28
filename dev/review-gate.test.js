'use strict';
// Tests for dev/tier.js and dev/review-gate.js. The CLI tests use their own
// temp folder and remove it.
const test = require('node:test');
const assert = require('node:assert');
const { spawnSync } = require('node:child_process');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const g = require('./review-gate.js');
const t = require('./tier.js');

const rules = JSON.parse(fs.readFileSync(path.join(__dirname, 'risk-tiers.json'), 'utf8'));
const H = 'a'.repeat(40);
const H2 = 'b'.repeat(40);
const B = 'main';
const body = '## Testing\nran it\n## Risk\nlow\n## How to revert\ngit revert';
const round = (sha, n = 0, base = B, r = 1) => ({ body: `x\n<!-- auto-review round=${r} sha=${sha} base=${base} blocking=${n} -->` });
const thread = (isResolved, replies = [], sha = H) => ({ isResolved, firstBody: `**t**\n<!-- auto-review finding=regression-1 sha=${sha} -->`, replies });
const base = (o = {}) => ({ tier: { tier: 'low' }, head: H, base: B, owner: 'jim', botLogin: 'github-actions', prBody: body,
  botComments: [round(H)], threads: [], comments: [], merged: [], draft: false, ...o });
const ship = (o = {}) => ({ body: `/ship ${H}`, user: 'jim', via_app: false, created_at: 't1', updated_at: 't1', ...o });
const file = (filename, patch = '', extra = {}) => ({ filename, status: 'modified', patch, ...extra });
const CLI = path.join(__dirname, 'review-gate.js');

test('tier: workflow change is high, test file low, script medium, unknown file medium', () => {
  assert.equal(t.classify([file('.github/workflows/tests.yml')], rules).tier, 'high');
  assert.equal(t.classify([file('plugins/trailmark/tests/a.test.js', '@@\n+assert.ok(1)')], rules).tier, 'low');
  assert.equal(t.classify([file('plugins/trailmark/scripts/x.js')], rules).tier, 'medium');
  assert.equal(t.classify([file('weird/new.bin', null, { status: 'added' })], rules).tier, 'medium');
});
test('tier: instruction files, manifests and the gate files are high, in any case', () => {
  for (const f of ['CLAUDE.local.md', 'plugins/x/claude.md', 'AGENTS.md', '.mcp.json', '.claude-plugin/marketplace.json',
    '.agents/plugins/marketplace.json', 'plugins/x/scripts/.gitattributes', 'REVIEW.md', 'PLAYBOOK.md', 'dev/review-gate.test.js', 'dev/tier.js']) {
    assert.equal(t.classify([file(f)], rules).tier, 'high', f);
  }
});
test('tier: rename out of a high path is high; empty list or a short list is high', () => {
  assert.equal(t.classify([file('x.md', '', { previous_filename: 'REVIEW.md', status: 'renamed' })], rules).tier, 'high');
  assert.equal(t.classify([], rules).tier, 'high');
  assert.equal(t.classify([file('dev/ship-signers')], rules).tier, 'high');
  assert.equal(t.classify([file('dev/sign-ship.sh')], rules).tier, 'high');
  assert.equal(t.classify([file('README.md')], rules, 3001).tier, 'high');
  assert.equal(t.classify([file('README.md')], rules, 1).tier, 'low');
});
test('tier: weakened tests lift to high; a conditional skip only adds a must-check', () => {
  const f = (patch) => [file('plugins/trailmark/tests/a.test.js', patch)];
  assert.equal(t.classify(f('@@\n-assert.ok(1)\n-assert.ok(2)\n+assert.ok(3)'), rules).tier, 'high');
  assert.equal(t.classify(f('@@\n-  assert(x)\n+  x;'), rules).tier, 'high');
  assert.equal(t.classify(f("@@\n+test('x', { skip: true }, () => {})"), rules).tier, 'high');
  assert.equal(t.classify(f("@@\n+test.todo('x')"), rules).tier, 'high');
  assert.equal(t.classify(f("@@\n+    return t.skip('long path')"), rules).tier, 'high');
  const c = t.classify(f("@@\n+test('x', { skip: WIN && 'no' }, () => {})"), rules);
  assert.equal(c.tier, 'low');
  assert.equal(c.mustCheck.length, 1);
  assert.equal(t.classify(f("@@\n+test('x', { skip: WIN && 'no' }, () => {})"), { ...rules, strictSkips: true }).tier, 'high');
  assert.equal(t.classify([file('plugins/trailmark/tests/a.bak', '', { previous_filename: 'plugins/trailmark/tests/a.test.js', status: 'renamed' })], rules).tier, 'high');
  assert.equal(t.classify([file('plugins/trailmark/tests/a.test.js', null, { status: 'removed' })], rules).tier, 'high');
});
test('tier: lenses follow the security and docs lists', () => {
  const c = t.classify([file('plugins/trailmark/scripts/lib/gitbin.js'), file('dev/x.js')], rules);
  assert.deepEqual(c.lenses, { regression: true, security: true, docs: false });
  // CLAUDE.md "Reviews": the docs row joins when a shipped doc changed
  // (anything outside dev/ and CLAUDE.md).
  for (const f of ['README.md', 'PLAYBOOK.md', 'LESSONS.md', 'REVIEW.md', 'docs/how-it-works.md']) {
    assert.equal(t.classify([file(f)], rules).lenses.docs, true, f);
  }
  for (const f of ['dev/release-state.md', 'CLAUDE.md', 'claude.md']) {
    assert.equal(t.classify([file(f)], rules).lenses.docs, false, f);
  }
});
test('tier: every copy of the transcript readers agywatch.js and transcript.js selects the security lens (RS-G-agylens)', () => {
  // The Antigravity launcher loads both outside the sandbox (agywatch.js reads
  // the transcript; transcript.js checks the payload's transcript path), and
  // the Codex launcher loads transcript.js for that path check, so a change to
  // any copy gets the security review.
  const plugins = path.join(__dirname, '..', 'plugins');
  const copies = [];
  for (const p of fs.readdirSync(plugins)) {
    for (const n of ['agywatch.js', 'transcript.js']) {
      if (fs.existsSync(path.join(plugins, p, 'scripts', 'lib', n))) copies.push(`plugins/${p}/scripts/lib/${n}`);
    }
  }
  assert.equal(copies.filter((f) => f.endsWith('/agywatch.js')).length >= 1, true, copies.join(' '));
  assert.equal(copies.filter((f) => f.endsWith('/transcript.js')).length >= 3, true, copies.join(' '));
  for (const f of [...copies, 'plugins/Trailmark-Antigravity/scripts/lib/AgyWatch.js']) {
    assert.equal(t.classify([file(f), file('dev/x.js')], rules).lenses.security, true, f);
  }
  // Neighbors stay out of the lens.
  for (const f of ['plugins/trailmark/tests/scripts/lib/transcript.js', 'plugins/trailmark/lib/transcript.js',
    'plugins/trailmark/tests/transcript.test.js', 'plugins/trailmark-antigravity/tests/lib/agywatch.js',
    'plugins/trailmark-antigravity/docs/agywatch.js', 'dev/lib/transcript.js']) {
    assert.equal(t.classify([file(f)], rules).lenses.security, false, f);
  }
});

test('tier: every scripts/lib file a launcher loads, directly or through another lib file, selects the security lens (RS-G-lenshelpers)', () => {
  // The launcher scripts/trailmark.js runs outside the sandbox, so each file it
  // loads runs there too. The walk follows require('./lib/...') in the
  // launcher and relative requires between lib files, folders and index.js
  // included, so a file added or split later and loaded by the launcher fails
  // here until the lens names it.
  const root = path.join(__dirname, '..');
  const plugins = path.join(root, 'plugins');
  const reached = new Set();
  for (const p of fs.readdirSync(plugins)) {
    const lib = path.join(plugins, p, 'scripts', 'lib');
    const launcher = path.join(plugins, p, 'scripts', 'trailmark.js');
    if (!fs.existsSync(lib)) continue;
    // Every copy with a lib folder has a launcher, and (below) its walk
    // reaches the copy's own store.js and paths.js, so no copy drops out unseen.
    assert.ok(fs.existsSync(launcher), launcher);
    const todo = [...fs.readFileSync(launcher, 'utf8').matchAll(/require\(\s*(['"`])\.\/lib\/([\w./-]+)\1\s*\)/g)].map((m) => path.join(lib, m[2]));
    const seen = new Set();
    while (todo.length) {
      const base = todo.pop();
      const src = [base, base + '.js', path.join(base, 'index.js')].find((c) => fs.existsSync(c) && fs.statSync(c).isFile());
      assert.ok(src, base);
      if (seen.has(src)) continue;
      seen.add(src);
      reached.add(path.relative(root, src).split(path.sep).join('/'));
      for (const m of fs.readFileSync(src, 'utf8').matchAll(/require\(\s*(['"`])(\.{1,2}\/[\w./-]+)\1\s*\)/g)) todo.push(path.join(path.dirname(src), m[2]));
    }
    for (const n of ['store', 'paths']) assert.ok(reached.has(`plugins/${p}/scripts/lib/${n}.js`), `${p}: ${n}.js not reached`);
  }
  // The walk found the files this test is about, in more than one copy.
  for (const n of ['paths', 'hookio', 'pausewords', 'commands', 'health', 'host']) {
    assert.equal([...reached].filter((f) => f.endsWith(`/lib/${n}.js`)).length >= 2, true, `${n}: ${[...reached].join(' ')}`);
  }
  for (const f of reached) {
    assert.equal(t.classify([file(f), file('dev/x.js')], rules).lenses.security, true, f);
  }
  // Neighbors stay out of the lens.
  for (const f of ['plugins/trailmark/library/hosts.js', 'plugins/trailmark/tests/lib/paths.js',
    'plugins/trailmark/paths.js', 'plugins/trailmark/tests/commands.test.js', 'dev/lib/health.js']) {
    assert.equal(t.classify([file(f)], rules).lenses.security, false, f);
  }
});

test('tier: every file under each copy\'s scripts/lib folder selects the security lens, a new or split one included (RS-G-lensfolder)', () => {
  // A lib file the launcher loads runs outside the sandbox. The lens covers
  // the whole folder, so a helper added later, a subfolder or an index.js gets
  // the security review without a rules change, whether or not the launcher's
  // requires are literal.
  const plugins = path.join(__dirname, '..', 'plugins');
  const found = [];
  const walk = (dir, rel) => {
    for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
      if (e.isDirectory()) walk(path.join(dir, e.name), `${rel}/${e.name}`);
      else found.push(`${rel}/${e.name}`);
    }
  };
  for (const p of fs.readdirSync(plugins)) {
    const lib = path.join(plugins, p, 'scripts', 'lib');
    if (fs.existsSync(lib)) walk(lib, `plugins/${p}/scripts/lib`);
  }
  assert.equal(found.length >= 30, true, found.join(' '));
  for (const f of [...found, 'plugins/trailmark/scripts/lib/newhelper.js', 'plugins/trailmark/scripts/lib/sub/paths.js',
    'plugins/trailmark/scripts/lib/paths/index.js', 'plugins/trailmark/scripts/lib/paths.json',
    'plugins/Trailmark-Codex/Scripts/LIB/NewHelper.JS']) {
    assert.equal(t.classify([file(f), file('dev/x.js')], rules).lenses.security, true, f);
  }
  // Neighbors stay out of the lens.
  for (const f of ['plugins/trailmark/libx.js', 'plugins/trailmark/library/x.js', 'plugins/trailmark/lib/x.js',
    'plugins/trailmark/tests/lib/x.js', 'plugins/scripts/lib/x.js', 'dev/scripts/lib/x.js', 'plugins/trailmark/tests/x/scripts/lib/y.js']) {
    assert.equal(t.classify([file(f)], rules).lenses.security, false, f);
  }
});

test('tier: every copy\'s hooks.json selects the security lens (RS-G-lenshooks)', () => {
  // The host runs each hooks.json command outside the sandbox, before the
  // launcher starts: the Codex copy's commands are inline node -e code.
  const plugins = path.join(__dirname, '..', 'plugins');
  const found = [];
  for (const p of fs.readdirSync(plugins)) {
    for (const rel of ['hooks/hooks.json', 'hooks.json']) {
      if (fs.existsSync(path.join(plugins, p, rel))) found.push(`plugins/${p}/${rel}`);
    }
  }
  assert.equal(found.length >= 3, true, found.join(' '));
  for (const f of [...found, 'plugins/Trailmark/Hooks/HOOKS.json']) {
    assert.equal(t.classify([file(f), file('dev/x.js')], rules).lenses.security, true, f);
  }
  // Neighbors stay out of the lens.
  for (const f of ['plugins/trailmark/myhooks.json', 'plugins/trailmark/hooks.json.bak',
    'plugins/trailmark/tests/hooks.json', 'plugins/trailmark/tests/fixtures/hooks/hooks.json', 'dev/hooks.json']) {
    assert.equal(t.classify([file(f)], rules).lenses.security, false, f);
  }
});

test('tier: every script in each copy\'s scripts folder, memory.js and the hook scripts included, selects the security lens (RS-G-lensscripts)', () => {
  // The launcher starts memory.js and the hook-*.js scripts under node
  // --permission, but with JBMEM_SANDBOX=off or a Node without --permission it
  // starts them with no permission flags (sandboxDecision in the launcher).
  const plugins = path.join(__dirname, '..', 'plugins');
  const found = [];
  for (const p of fs.readdirSync(plugins)) {
    const dir = path.join(plugins, p, 'scripts');
    if (!fs.existsSync(dir)) continue;
    for (const n of fs.readdirSync(dir)) if (n.endsWith('.js')) found.push(`plugins/${p}/scripts/${n}`);
  }
  assert.equal(found.filter((f) => f.endsWith('/memory.js')).length >= 3, true, found.join(' '));
  assert.equal(found.filter((f) => /\/hook-[^/]+\.js$/.test(f)).length >= 10, true, found.join(' '));
  for (const f of [...found, 'plugins/Trailmark/Scripts/Hook-New-Thing.JS']) {
    assert.equal(t.classify([file(f), file('dev/x.js')], rules).lenses.security, true, f);
  }
  // Neighbors stay out of the lens.
  for (const f of ['plugins/trailmark/memory.json', 'plugins/trailmark/mymemory.js',
    'plugins/trailmark/tests/hook-session-start.test.js', 'plugins/trailmark/tests/scripts/hook-x.js', 'tools/memory.js']) {
    assert.equal(t.classify([file(f)], rules).lenses.security, false, f);
  }
});

// Q149: the lens takes each copy's whole scripts, bin, hooks, monitors,
// skills, commands and workflows folders, its manifests, the MCP and LSP files
// a host reads and any SKILL.md, at any depth under plugins/ but outside a
// tests folder; the two marketplace files; and the gate's own files in dev/.
const lens = (f) => t.classify([file(f), file('dev/x.js')], rules).lenses.security;
const lensAlone = (f) => t.classify([file(f)], rules).lenses.security;
const repoRoot = path.join(__dirname, '..');
const listFiles = (rel) => {
  const dir = path.join(repoRoot, ...rel.split('/'));
  if (!fs.existsSync(dir)) return [];
  const out = [];
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    if (e.isDirectory()) out.push(...listFiles(`${rel}/${e.name}`));
    else out.push(`${rel}/${e.name}`);
  }
  return out;
};
const copies = () => fs.readdirSync(path.join(repoRoot, 'plugins'), { withFileTypes: true }).filter((e) => e.isDirectory()).map((e) => e.name);
// The paths a manifest or a marketplace entry names under its code keys: a
// ./ or ../ path, a ${CLAUDE_PLUGIN_ROOT}/ path inside a command or its args,
// and "." for the whole copy.
const codeKeys = new Set(['hooks', 'mcpservers', 'lspservers', 'monitors', 'commands', 'skills', 'workflows', 'apps', 'onboardingskill', 'modules']);
const tokens = (s) => (s === '.' || s === './' ? ['./']
  : [...s.matchAll(/(?:\$\{(?:CLAUDE_PLUGIN_ROOT|PLUGIN_ROOT)\}|(?<![\w.$}-])\.{1,2})\/[^\s"'`,;)]*/g)]
    .map((m) => m[0].replace(/^\$\{(?:CLAUDE_PLUGIN_ROOT|PLUGIN_ROOT)\}/, '.')));
const named = (v, inCode, out) => {
  if (typeof v === 'string') { if (inCode) out.push(...tokens(v)); }
  else if (Array.isArray(v)) v.forEach((x) => named(x, inCode, out));
  else if (v && typeof v === 'object') for (const [k, x] of Object.entries(v)) named(x, inCode || codeKeys.has(k.toLowerCase()), out);
  return out;
};
// A path named from a copy's folder selects the lens, as a file or as a folder.
const inLens = (dir, p) => {
  const f = path.posix.normalize(`${dir}/${p}`).replace(/\/$/, '');
  return lens(f) || lens(`${f}/x.js`);
};

test('tier: every file under each copy\'s scripts folder selects the security lens, whatever its name, extension or subfolder (RS-G-lensscriptnames)', () => {
  // The launcher or a host can start a script under any name (an .mjs, a
  // hook_x.js, a file in a subfolder), so the lens takes the whole folder.
  // lens() pairs each path with dev/x.js, which must stay out on its own.
  assert.equal(lensAlone('dev/x.js'), false);
  const found = copies().flatMap((p) => listFiles(`plugins/${p}/scripts`));
  assert.equal(found.length >= 50, true, found.join(' '));
  for (const f of [...found, 'plugins/trailmark/scripts/hook-x.mjs', 'plugins/trailmark/scripts/hook-x.cjs',
    'plugins/trailmark/scripts/memory.mjs', 'plugins/trailmark/scripts/hook_x.js', 'plugins/trailmark/scripts/sub/run.js',
    'plugins/trailmark/scripts/hooks/hook-x.js', 'plugins/trailmark/scripts/paths.js', 'plugins/trailmark/scripts/memory.json',
    'plugins/trailmark/scripts/run.sh', 'plugins/Trailmark-Codex/SCRIPTS/Hook_X.MJS']) {
    assert.equal(lens(f), true, f);
  }
  // A hook starts only the launcher: every script name a hooks.json holds is
  // trailmark.js, right after a scripts folder, so a hook command that starts
  // another file (one at the copy's root, or a trailmark.js in tests/) fails
  // here. A name with no extension, or a path built from a variable, is not
  // read.
  const names = (s) => [...s.matchAll(/[\w.-]+\.(?:[cm]?[jt]sx?|sh|ps1|cmd|bat|py|rb|pl|exe)\b/gi)]
    .map((m) => (m[0] === 'trailmark.js' && /scripts(?:\/|['"]\s*,\s*['"])$/.test(s.slice(Math.max(0, m.index - 12), m.index)) ? 'ok' : m[0]));
  assert.deepEqual(names('node "$R/run.sh" x.mjs ./scripts/trailmark.js \'scripts\', \'trailmark.js\' "$R/tests/trailmark.js" ../register.ts'),
    ['run.sh', 'x.mjs', 'ok', 'ok', 'trailmark.js', 'register.ts']);
  let hooks = 0;
  for (const p of copies()) {
    for (const rel of ['hooks/hooks.json', 'hooks.json']) {
      const f = path.join(repoRoot, 'plugins', p, rel);
      if (!fs.existsSync(f)) continue;
      hooks++;
      assert.deepEqual([...new Set(names(fs.readFileSync(f, 'utf8')))], ['ok'], `plugins/${p}/${rel}`);
    }
  }
  assert.equal(hooks >= 3, true, String(hooks));
  // Neighbors stay out of the lens.
  for (const f of ['plugins/trailmark/tests/scripts/hook-x.js', 'plugins/trailmark/tests/fixtures/scripts/memory.js',
    'plugins/trailmark/scriptsx/a.js', 'plugins/trailmark/myscripts/a.js', 'plugins/trailmark/hook-x.mjs',
    'plugins/scripts.js', 'tools/scripts/x.js', 'dev/scripts/memory.js']) {
    assert.equal(lensAlone(f), false, f);
  }
});

test('tier: each copy\'s manifests, its MCP and LSP files, bin, monitors and the marketplace files select the security lens (RS-G-lensmanifest)', () => {
  // A host runs code these name. Claude Code: hooks, mcpServers, lspServers
  // and monitors in plugin.json, .mcp.json, .lsp.json, monitors/monitors.json,
  // bin/ on the Bash tool's PATH, and hooks or a command source in a
  // marketplace entry. Codex: hooks in the root plugin.json or in
  // .codex-plugin/plugin.json, mcp.json and .mcp.json; its marketplace entry
  // picks the folder that loads. Antigravity: mcp_config.json; its
  // plugin.json names no code today and is taken with the others.
  const manifests = copies().flatMap((p) => listFiles(`plugins/${p}`))
    .filter((f) => /\/plugin\.json$/.test(f) && !f.includes('/tests/'));
  assert.equal(manifests.length >= 4, true, manifests.join(' '));
  const markets = ['.claude-plugin/marketplace.json', '.agents/plugins/marketplace.json'];
  for (const m of markets) assert.ok(fs.existsSync(path.join(repoRoot, m)), m);
  for (const f of [...manifests, ...markets,
    'plugins/trailmark/.mcp.json', 'plugins/trailmark-codex/mcp.json', 'plugins/trailmark-antigravity/mcp_config.json',
    'plugins/trailmark/.lsp.json', 'plugins/trailmark/monitors/monitors.json', 'plugins/trailmark/bin/trailmark',
    'plugins/trailmark/hooks/run.sh', 'plugins/trailmark/commands/x.md', 'plugins/trailmark/workflows/x.js',
    'plugins/trailmark/servers/db.mcpb', 'plugins/trailmark/x.dxt',
    // With a package.json and a lockfile at the root, Claude Code installs
    // the packages into node_modules for the plugin's hooks and MCP servers.
    'plugins/trailmark/package.json', 'plugins/trailmark/package-lock.json', 'plugins/trailmark/npm-shrinkwrap.json',
    'plugins/trailmark/bun.lock', 'plugins/trailmark/node_modules/x/index.js',
    'plugins/Trailmark/.Claude-Plugin/Plugin.JSON']) {
    assert.equal(lens(f), true, f);
  }
  // A path a manifest names for code selects the lens too, wherever it
  // points: a ./ path, a ${CLAUDE_PLUGIN_ROOT}/ path inside a command or its
  // args, or "." for the whole copy (which fails, as the copy's root is not
  // in the lens). The hooks, MCP, LSP and monitor files are read whole.
  assert.deepEqual(named({ name: 'x', logo: './icon.png', hooks: './h/run.json', skills: '.',
    extensions: { 'com.openai': { hooks: ['./x.json'] } },
    mcpServers: { s: { command: 'node', args: ['${CLAUDE_PLUGIN_ROOT}/server.js', '--db=./d.db'] } } }, false, []),
  ['./h/run.json', './', './x.json', './server.js', './d.db']);
  assert.equal(inLens('plugins/trailmark', './'), false);
  for (const m of manifests) {
    const dir = m.replace(/\/(\.[^/]+-plugin\/)?plugin\.json$/, '');
    for (const p of named(JSON.parse(fs.readFileSync(path.join(repoRoot, m), 'utf8')), false, [])) {
      assert.equal(inLens(dir, p), true, `${m}: ${p}`);
    }
  }
  let configs = 0;
  for (const p of copies()) {
    for (const rel of ['hooks/hooks.json', 'hooks.json', '.mcp.json', 'mcp.json', 'mcp_config.json', '.lsp.json', 'monitors/monitors.json']) {
      const f = path.join(repoRoot, 'plugins', p, rel);
      if (!fs.existsSync(f)) continue;
      configs++;
      for (const q of named(JSON.parse(fs.readFileSync(f, 'utf8')), true, [])) assert.equal(inLens(`plugins/${p}`, q), true, `plugins/${p}/${rel}: ${q}`);
    }
  }
  assert.equal(configs >= 3, true, String(configs));
  // Neighbors stay out of the lens. Plugin agents can't add hooks or MCP
  // servers (Claude Code ignores those fields in them); Claude Code installs
  // no packages for a yarn, pnpm or binary Bun lockfile and does not read the
  // plugin's .npmrc.
  for (const f of ['plugins/trailmark/tests/fixtures/plugin.json', 'plugins/trailmark/tests/.mcp.json',
    'plugins/trailmark/plugin.json.bak', 'plugins/trailmark/myplugin.json', 'plugins/trailmark/README.md',
    'plugins/trailmark/agents/x.md', 'plugins/trailmark/output-styles/x.md', 'plugins/trailmark/docs/session-start.png',
    'plugins/trailmark/yarn.lock', 'plugins/trailmark/pnpm-lock.yaml', 'plugins/trailmark/bun.lockb', 'plugins/trailmark/bunxlock', 'plugins/trailmark/.npmrc',
    'plugins/trailmark/tests/node_modules/x.js', 'plugins/trailmark/mcpb', 'plugins/trailmark/tests/x.mcpb',
    '.claude-plugin/other.json', '.mcp.json', 'dev/plugin.json']) {
    assert.equal(lensAlone(f), false, f);
  }
});

test('tier: a copy nested deeper under plugins/ selects the security lens like a top-level one, and every marketplace source is under plugins/ (RS-G-lensdepth)', () => {
  for (const f of ['plugins/a/b/scripts/lib/x.js', 'plugins/a/b/scripts/trailmark.js', 'plugins/a/b/hooks.json',
    'plugins/a/b/hooks/hooks.json', 'plugins/a/b/.claude-plugin/plugin.json', 'plugins/a/b/plugin.json',
    'plugins/a/b/skills/x/SKILL.md', 'plugins/a/b/.mcp.json', 'plugins/a/b/bin/x', 'plugins/a/b/c/monitors/monitors.json',
    // Only a folder named exactly tests is passed over, and only above the
    // matched folder or file.
    'plugins/tests-x/scripts/x.js', 'plugins/trailmark/testsuite/hooks/hooks.json', 'plugins/trailmark/scripts/tests/x.js',
    'plugins/trailmark/skills/tests/SKILL.md']) {
    assert.equal(lens(f), true, f);
  }
  // A copy outside plugins/ would select nothing, so each marketplace entry
  // must load a local folder under plugins/ (a string source, or a "local"
  // one): an entry for any other place or kind of source fails here. A path
  // an entry names under its own code keys selects the lens too.
  let entries = 0;
  for (const m of ['.claude-plugin/marketplace.json', '.agents/plugins/marketplace.json']) {
    for (const e of JSON.parse(fs.readFileSync(path.join(repoRoot, m), 'utf8')).plugins || []) {
      entries++;
      const s = typeof e.source === 'string' ? e.source : e.source && e.source.source === 'local' ? e.source.path : null;
      const dir = path.posix.normalize(String(s));
      assert.match(dir, /^plugins\/[^/.]/, `${m}: ${JSON.stringify(e.source)}`);
      for (const f of ['scripts/trailmark.js', 'hooks.json', 'plugin.json', 'skills/x/SKILL.md']) {
        assert.equal(lens(`${dir}/${f}`), true, `${dir}/${f}`);
      }
      const { source, ...rest } = e;
      for (const q of named(rest, false, [])) assert.equal(inLens(dir, q), true, `${m}: ${q}`);
    }
  }
  assert.equal(entries >= 2, true, String(entries));
  // Neighbors stay out of the lens.
  for (const f of ['plugins/a/tests/b/scripts/x.js', 'plugins/a/b/tests/hooks.json', 'plugins/a/b/tests/fixtures/plugin.json',
    'extras/a/scripts/x.js']) {
    assert.equal(lensAlone(f), false, f);
  }
});

test('tier: every file under each copy\'s skills and commands folders, and any SKILL.md, selects the security lens (RS-G-lensskills)', () => {
  // A Claude Code skill or command can run shell commands as it loads, before
  // the model sees it (!`cmd` and ```! blocks), pre-approve tools
  // (allowed-tools) and register hooks in its frontmatter. The skills in all
  // three copies also tell the model which launcher commands to run.
  const found = copies().flatMap((p) => [...listFiles(`plugins/${p}/skills`), ...listFiles(`plugins/${p}/commands`)]);
  assert.equal(found.filter((f) => f.endsWith('/SKILL.md')).length >= 18, true, found.join(' '));
  for (const f of [...found, 'plugins/trailmark/skills/x/run.sh', 'plugins/trailmark/SKILL.md',
    'plugins/trailmark/extra/x/SKILL.md', 'plugins/Trailmark/Skills/X/skill.MD']) {
    assert.equal(lens(f), true, f);
  }
  // Neighbors stay out of the lens.
  for (const f of ['plugins/trailmark/tests/skills/x/SKILL.md', 'plugins/trailmark/agents/x.md', 'plugins/trailmark/README.md',
    'plugins/trailmark-antigravity/rules/x.md', 'docs/skills/x/SKILL.md', 'plugins/trailmark/myskills/x.md',
    'plugins/trailmark/skills.md']) {
    assert.equal(lensAlone(f), false, f);
  }
});

test('tier: the gate\'s own files in dev/ select the security lens (Q149)', () => {
  // They decide which reviews a PR gets and whether it may merge (tier.js,
  // review-gate*.js, risk-tiers.json), and which keys can sign /ship
  // (ship-signers, sign-ship.sh).
  const gate = ['dev/tier.js', 'dev/review-gate.js', 'dev/review-gate.test.js', 'dev/risk-tiers.json', 'dev/ship-signers', 'dev/sign-ship.sh'];
  for (const f of gate) assert.ok(fs.existsSync(path.join(repoRoot, f)), f);
  for (const f of [...gate, 'dev/review-gate-extra.js', 'DEV/Tier.JS']) assert.equal(lens(f), true, f);
  // Neighbors stay out of the lens.
  for (const f of ['dev/checklist-pick.js', 'dev/lessons.sh', 'dev/x/tier.js', 'dev/tier.json',
    'dev/risk-tiers.json.bak', 'dev/ship-signers.old', 'tools/tier.js', 'dev/review-evals.js']) {
    assert.equal(lensAlone(f), false, f);
  }
});

test('tier: every file under .github/ selects the security lens (Q157, RS-G-lensgithub)', () => {
  // auto-review.yml runs on pull_request_target with secrets.REVIEW_OAUTH_TOKEN,
  // and tests.yml with run-tests.sh are the 9 jobs main requires.
  const own = ['.github/workflows/auto-review.yml', '.github/workflows/tests.yml', '.github/run-tests.sh', '.github/pull_request_template.md'];
  for (const f of own) assert.ok(fs.existsSync(path.join(repoRoot, f)), f);
  for (const f of [...own, '.github/workflows/new.yml', '.github/actions/x/action.yml', '.GitHub/Workflows/Auto-Review.YML']) {
    assert.equal(lens(f), true, f);
  }
  // Neighbors stay out of the lens.
  for (const f of ['github/workflows/a.yml', '.githubx/a.yml', 'Xgithub/a.yml', 'x/.github/workflows/a.yml', 'docs/.github/a.yml',
    'plugins/trailmark/.github/a.yml', '.gitattributes']) {
    assert.equal(lensAlone(f), false, f);
  }
});

test('tier: REVIEW.md, the gate reviewers\' rules, selects the security lens (Q157, RS-G-lensgithub)', () => {
  // auto-review.yml's reviewers follow main's REVIEW.md, so a change to it
  // changes every later review once it merges.
  assert.ok(fs.existsSync(path.join(repoRoot, 'REVIEW.md')));
  for (const f of ['REVIEW.md', 'review.md', 'Review.MD']) assert.equal(lens(f), true, f);
  // Neighbors stay out of the lens.
  for (const f of ['docs/REVIEW.md', 'dev/REVIEW.md', 'REVIEW.md.bak', 'REVIEWS.md', 'PREVIEW.md', 'review.mdx', 'reviewXmd']) {
    assert.equal(lensAlone(f), false, f);
  }
});

test('tier: CLAUDE.md, the rules REVIEW.md points every reviewer to, and every CLAUDE or AGENTS instruction file at any depth select the security lens (Q157)', () => {
  // The root CLAUDE.md holds the Reviews table (which files get this lens)
  // and the Merging rule (when a session may set auto-merge). The pattern is
  // the high list's own one for instruction files.
  assert.ok(fs.existsSync(path.join(repoRoot, 'CLAUDE.md')));
  for (const f of ['CLAUDE.md', 'claude.md', 'CLAUDE.local.md', 'AGENTS.md', 'docs/CLAUDE.md', 'dev/CLAUDE.local.md',
    'plugins/x/agents.md', 'dev/AGENTS.local.md']) {
    assert.equal(lens(f), true, f);
  }
  // Neighbors stay out of the lens.
  for (const f of ['CLAUDE.md.bak', 'XCLAUDE.md', 'docs/myclaude.md', 'claude.mdx', 'claudeXmd', 'CLAUDE.locals.md',
    'CLAUDE.localXmd', 'CLAUDEXlocal.md', 'AGENTS.mdx', 'agentsXmd', 'docs/AGENT.md']) {
    assert.equal(lensAlone(f), false, f);
  }
});

test('tier: PLAYBOOK.md, which REVIEW.md names with CLAUDE.md as the reviewers\' rules, selects the security lens (Q157)', () => {
  assert.ok(fs.existsSync(path.join(repoRoot, 'PLAYBOOK.md')));
  for (const f of ['PLAYBOOK.md', 'playbook.md']) assert.equal(lens(f), true, f);
  // Neighbors stay out of the lens.
  for (const f of ['docs/PLAYBOOK.md', 'PLAYBOOK.md.bak', 'PLAYBOOKS.md', 'playbook.mdx', 'playbookXmd']) {
    assert.equal(lensAlone(f), false, f);
  }
});

test('tier: LESSONS.md and dev/release-state.md, the notes CLAUDE.md tells sessions to read, select the security lens (Q180, RS-G-rulesfiles)', () => {
  // Each pattern is one whole path from the root, as REVIEW.md's and
  // PLAYBOOK.md's are: CLAUDE.md names these two files and no copy of them.
  for (const f of ['LESSONS.md', 'dev/release-state.md']) assert.ok(fs.existsSync(path.join(repoRoot, f)), f);
  for (const f of ['LESSONS.md', 'lessons.md', 'dev/release-state.md', 'Dev/Release-State.MD']) assert.equal(lens(f), true, f);
  // Neighbors stay out of the lens.
  for (const f of ['docs/LESSONS.md', 'dev/LESSONS.md', 'LESSONS.md.bak', 'LESSONS-2.md', 'XLESSONS.md', 'lessons.mdx', 'lessonsXmd',
    'dev/lessons.sh', 'release-state.md', 'docs/release-state.md', 'x/dev/release-state.md', 'dev/x/release-state.md',
    'dev/release-state.md.bak', 'dev/release-states.md', 'dev/release-state.mdx', 'dev/release-stateXmd', 'dev/Xrelease-state.md',
    'dev/testing-cases.md', 'dev/next-version-triage.md']) {
    assert.equal(lensAlone(f), false, f);
  }
});

test('tier: LESSONS.md and dev/release-state.md get the security lens and stay tier low, alone and in a low PR; they don\'t move a medium or high PR (Q180)', () => {
  const pick = (...names) => { const c = t.classify(names.map((f) => file(f)), rules); return [c.tier, c.lenses.security]; };
  for (const f of ['LESSONS.md', 'dev/release-state.md']) {
    assert.equal(t.fileTier(f, rules), 'low', f);
    assert.deepEqual(pick(f), ['low', true], f);
    assert.deepEqual(pick('README.md', f, 'dev/x.js'), ['low', true], f);
    // weird/new.bin and .gitattributes select no lens on their own.
    assert.deepEqual(pick('weird/new.bin', f), ['medium', true], f);
    assert.deepEqual(pick('.gitattributes', f), ['high', true], f);
    // A rename away from the name lists the old path too.
    const moved = t.classify([file('docs/old-notes.md', '', { previous_filename: f, status: 'renamed' })], rules);
    assert.deepEqual([moved.tier, moved.lenses.security], ['low', true], f);
  }
  assert.deepEqual(pick('LESSONS.md', 'dev/release-state.md'), ['low', true]);
  assert.deepEqual(pick('weird/new.bin'), ['medium', false]);
  assert.deepEqual(pick('.gitattributes'), ['high', false]);
  assert.deepEqual(pick('README.md', 'dev/x.js'), ['low', false]);
});

test('tier: every file under a .claude/ folder at any depth, the verify skill included, selects the security lens (Q157)', () => {
  // A project skill can run shell commands as it loads and pre-approve tools,
  // and a project settings file can add hooks. A nested .claude/ folder's
  // skills and rules load in a session too.
  assert.ok(fs.existsSync(path.join(repoRoot, '.claude/skills/verify/SKILL.md')));
  for (const f of ['.claude/skills/verify/SKILL.md', '.claude/settings.json', '.claude/commands/x.md', '.Claude/Agents/x.md',
    'docs/.claude/settings.json', 'dev/.claude/skills/x/SKILL.md', 'plugins/trailmark/.claude/rules/x.md']) {
    assert.equal(lens(f), true, f);
  }
  // Neighbors stay out of the lens (the marketplace file is in it by its own entry).
  for (const f of ['.claude-plugin/other.json', '.claudex/a.md', 'claude/a.md', 'Xclaude/a.md', 'docs/x.claude/a.md',
    'docs/.claudex/a.md', 'docs/Xclaude/a.md']) {
    assert.equal(lensAlone(f), false, f);
  }
});

test('tier: a file under a .claude/ folder at any depth is high, a tier CLAUDE.md "Merging" bars sessions from auto-merging (Q179)', () => {
  // A nested folder's skill can carry commands and pre-approve tools. At
  // 396a957 the nested paths here were tier low (the dev/, docs/ and .md
  // rules) and a/b/.CLAUDE/x medium (no list); the root ones were already
  // high. CLAUDE.md "Merging" lets a session set auto-merge on a tier:low or
  // tier:medium PR once its 9 jobs are listed and auto-review/gate reads
  // success; never on tier:high. auto-review.yml sets the tier:* label from
  // this classify().
  for (const f of ['.claude/settings.json', '.Claude/Agents/x.md', 'dev/.claude/skills/x/SKILL.md', 'dev/.claude/rules/x.md',
    'docs/.claude/settings.json', 'plugins/trailmark/.claude/rules/x.md', 'a/b/.CLAUDE/x']) {
    assert.equal(t.fileTier(f, rules), 'high', f);
    assert.equal(t.classify([file(f, '', { status: 'added' })], rules).tier, 'high', f);
  }
  // Neighbors keep their own tier. A bare `.claude` with no slash is left out:
  // it is the deferred RS-G-bareroot, not a wanted result.
  for (const f of ['.claudex/a.md', 'claude/a.md', 'Xclaude/a.md', 'docs/x.claude/a.md', 'docs/.claudex/a.md',
    'docs/Xclaude/a.md', 'docs/.claude.md']) {
    assert.notEqual(t.fileTier(f, rules), 'high', f);
  }
});

test('tier: AGENTS.override.md and CLAUDE.override.md at any depth are high and select the security lens (Q179)', () => {
  // Codex reads AGENTS.override.md in place of AGENTS.md. At a884344 it was
  // tier low with no security lens, while AGENTS.md was high with it.
  for (const f of ['AGENTS.override.md', 'agents.override.md', 'docs/AGENTS.override.md', 'plugins/x/Agents.Override.MD',
    'CLAUDE.override.md', 'dev/claude.override.md']) {
    assert.equal(t.fileTier(f, rules), 'high', f);
    assert.equal(lensAlone(f), true, f);
  }
  // Neighbors stay out of both.
  for (const f of ['AGENTS.overrides.md', 'AGENTS.override.mdx', 'AGENTS.override.md.bak', 'AGENTS.overrideXmd',
    'AGENTSXoverride.md', 'docs/myagents.override.md']) {
    assert.notEqual(t.fileTier(f, rules), 'high', f);
    assert.equal(lensAlone(f), false, f);
  }
});

// Each path here is high, as a lone file and in a PR, and selects the security
// lens alone; each neighbor is neither.
const highWithLens = (paths, neighbors) => {
  for (const f of paths) {
    assert.equal(t.fileTier(f, rules), 'high', f);
    assert.equal(t.classify([file(f, '', { status: 'added' })], rules).tier, 'high', f);
    assert.equal(lensAlone(f), true, f);
  }
  for (const f of neighbors) {
    assert.notEqual(t.fileTier(f, rules), 'high', f);
    assert.equal(lensAlone(f), false, f);
  }
};

test('tier: an .agents/, .agent/, _agents/ or _agent/ folder at any depth is high and selects the security lens (Q195, RS-G-agentsnested)', () => {
  // Codex scans .agents/skills "in every directory from your current working
  // directory up to the repository root" (learn.chatgpt.com/docs/build-skills.md).
  // Antigravity reads .agents/ rules, skills, hooks.json and mcp_config.json in
  // the workspace and each parent up to the repository root, and also the
  // folder names .agent/, _agents/ and _agent/ (antigravity.google/docs/rules,
  // /skills, /hooks, /mcp, /customization-discovery). At 1fbc551 the nested
  // paths here were tier low or medium with no lens (but
  // plugins/x/.agents/skills/y/SKILL.md, low with the lens through the plugin
  // skills entry), and the root .agents/ ones high with no lens.
  highWithLens(['dev/.agents/skills/x/SKILL.md', 'docs/.agents/skills/x/SKILL.md', '.agents/skills/x/SKILL.md',
    'plugins/x/.agents/skills/y/SKILL.md', '.agents/rules/x.md', '.agents/hooks.json', 'docs/.agents/mcp_config.json',
    '.agents/workflows/x.md', 'dev/.agent/rules/x.md', '_agents/skills/x/SKILL.md', 'dev/_agent/rules/x.md',
    '.Agents/Skills/X/skill.MD',
    // A folder checked in as a symlink or a submodule is listed by its bare
    // name; git on Linux checks a link out that a host then reads through.
    '.agents', 'dev/.agents', '_agents', 'docs/.agent'],
  ['docs/.agentsx', 'docs/x.agents', 'docs/agents', 'docs/agents/x.md', 'docs/.agentsx/a.md', 'docs/x.agents/a.md', 'docs/my_agents/a.md', 'docs/__agents/a.md',
    'docs/.agentss/a.md', 'docs/.agents.md', 'docs/-agents/a.md']);
});

test('tier: a .codex/ folder at any depth is high and selects the security lens (Q195, RS-G-otherhosts)', () => {
  // Codex loads hooks from a trusted project's .codex/hooks.json or [hooks] in
  // .codex/config.toml, and "checks .codex directories from the project root to
  // the working directory"; hooks run commands (learn.chatgpt.com/docs/hooks.md).
  // config.toml can also start MCP servers, and .codex/rules/ decides which
  // commands run outside the sandbox. At 1fbc551 these were tier medium or
  // low with no lens.
  highWithLens(['.codex/hooks.json', '.codex/config.toml', '.codex/rules/default.rules', 'dev/.codex/hooks.json',
    'docs/.codex/config.toml', '.Codex/Hooks.JSON', '.codex', 'docs/.codex'],
  ['docs/.codexx', 'docs/codex', 'docs/codex/a.toml', 'docs/.codexx/a.toml', 'docs/x.codex/a.toml', 'docs/.codex.toml', 'docs/.codex-plugin/a.md']);
});

test('tier: a .gemini/ folder and GEMINI.md at any depth are high and select the security lens (Q195, RS-G-otherhosts)', () => {
  // Gemini CLI: .gemini/settings.json holds hooks and mcpServers that run
  // commands, .gemini/commands/ can run shell, and .gemini/skills/ and
  // .gemini/agents/ load as instructions (geminicli.com/docs/hooks,
  // /cli/custom-commands, /cli/skills, /core/subagents). GEMINI.md loads from a
  // folder a tool touches and its parents (/cli/gemini-md); Antigravity reads it
  // in the workspace and each parent (antigravity.google/docs/rules). At 1fbc551
  // these were tier low or medium with no lens.
  highWithLens(['.gemini/settings.json', '.gemini/commands/x.toml', '.gemini/skills/x/SKILL.md', '.gemini/agents/x.md',
    'dev/.gemini/settings.json', 'GEMINI.md', 'docs/GEMINI.md', 'plugins/x/gemini.md', '.gemini', 'dev/.gemini'],
  ['docs/.geminix', 'docs/gemini', 'docs/gemini/a.json', 'docs/.geminix/a.json', 'docs/x.gemini/a.json', 'docs/GEMINI.md.bak', 'docs/myGEMINI.md',
    'docs/gemini.mdx', 'docs/geminiXmd', 'docs/GEMINIS.md']);
});

test('tier: a Windows short name (~N), and a name ending in a dot or a space or holding a colon, are high and select the security lens (Q195, RS-G-winaliases)', () => {
  // git 2.56.1.windows.1 on a volume with 8.3 names checked a tree path
  // CLAUDE~1/evil.json out into the existing .claude/ folder, and
  // dev/CLAUDE~1/evil.md into dev/.claude/ (probe-winalias.sh in Q195's notes).
  // With core.protectNTFS at its default it refused, at checkout, names that
  // end in a dot or a space and a ::$INDEX_ALLOCATION stream (probe-trailing.sh);
  // no real file needs such a name, so they are high too. At 1fbc551 each was
  // tier low or medium with no lens.
  highWithLens(['CLAUDE~1/settings.json', 'dev/CLAUDE~1/x.md', 'AGENTS~1.MD', 'GITHUB~1/workflows/x.yml', 'docs/x~9/y.md',
    'dev/.claude./x.md', 'AGENTS.override.md.', 'AGENTS.override.md ', 'dev/.claude /y.md',
    'dev/.claude::$INDEX_ALLOCATION/z.md', 'dev/.claude:$I30:$INDEX_ALLOCATION/z.md', 'docs/a:b.md'],
  ['docs/x~/a.md', 'docs/a~b.md', 'docs/~/a.md', 'docs/a.b/c.md', 'docs/a b/c.md', 'docs/.hidden/a.md', 'docs/a..b/c.md']);
});

test('tier: the release-folder CLI (root trailmark, trailmark.cmd, tools/trailmark-cli.js) and the installers are high and select the security lens (Q227)', () => {
  // Batch 4's PR B (P0-3) adds a CLI that a user runs from the release folder:
  // the root launchers trailmark and trailmark.cmd start tools/trailmark-cli.js,
  // and install.ps1 and install.sh change with it. dev/tier.js reads these rules
  // from the base branch, so they are on main before that PR opens. At d776e81
  // the root launchers were tier medium with no lens, and tools/trailmark-cli.js
  // and install.* were high with no lens. Every root trailmark* file is high:
  // with PATHEXT .COM;.EXE;.BAT;.CMD, `.\trailmark` in cmd.exe or pwsh runs a
  // trailmark.bat (or .com, .exe) before trailmark.cmd.
  for (const f of ['install.sh', 'install.ps1', 'install.cmd']) assert.ok(fs.existsSync(path.join(repoRoot, f)), f);
  highWithLens(['trailmark', 'trailmark.cmd', 'TRAILMARK.CMD', 'trailmark.bat', 'Trailmark.Bat', 'trailmark.exe', 'trailmark.com', 'trailmark.ps1',
    'trailmark.sh', 'trailmark-cli', 'tools/trailmark-cli.js', 'Tools/Trailmark-CLI.JS', 'install.sh', 'install.ps1', 'install.cmd',
    'INSTALL.PS1'],
  ['docs/trailmark', 'plugins/trailmark/trailmark.cmd', 'xtrailmark', 'trailmark/a.js', 'trailmarks/a.cmd', 'docs/install.sh',
    'plugins/trailmark/install.sh', 'installer.sh', 'xinstall.sh', 'install']);
  // Neighbors of the CLI script stay out of the lens (those under tools/ are high through ^tools/).
  for (const f of ['tools/trailmark-cli.js.bak', 'tools/trailmark-cli.json', 'tools/trailmark-clixjs', 'tools/x/trailmark-cli.js',
    'tools/trailmark.js', 'x/tools/trailmark-cli.js']) {
    assert.equal(lensAlone(f), false, f);
  }
});

test('tier: what the installers start, tools/install-check.js and tools/windows/, selects the security lens (Q227)', () => {
  // install.sh and install.ps1 run tools/install-check.js with node, and
  // install.ps1 -Watchdog runs tools/windows/install-trailmark-watchdog.ps1 with
  // -ExecutionPolicy Bypass. At d776e81 both were high with no lens.
  // Each file is checked where it is named and where it is run, so the test
  // fails if an installer stops running it. install.ps1 is CRLF (-text).
  const install = (n) => fs.readFileSync(path.join(repoRoot, n), 'utf8');
  assert.match(install('install.sh'), /^CHECK_JS="\$HERE\/tools\/install-check\.js"$/m);
  assert.match(install('install.sh'), /node "\$CHECK_JS"/);
  assert.match(install('install.ps1'), /^\$checkJs = Join-Path \$here 'tools\\install-check\.js'\r?$/m);
  assert.match(install('install.ps1'), /& node \$checkJs /);
  assert.match(install('install.ps1'), /^\s*\$wi = Join-Path \$here 'tools\\windows\\install-trailmark-watchdog\.ps1'\r?$/m);
  assert.match(install('install.ps1'), /^\s*& \$ps51 [^\n]*-File \$wi\b/m);
  const own = ['tools/install-check.js', 'tools/windows/install-trailmark-watchdog.ps1', 'tools/windows/trailmark-watchdog.ps1'];
  for (const f of own) assert.ok(fs.existsSync(path.join(repoRoot, f)), f);
  highWithLens([...own, 'tools/windows/install-trailmark-watchdog.cmd', 'tools/windows/new/x.ps1', 'Tools/Windows/X.PS1', 'tools/windows'],
    []);
  // Neighbors stay out of the lens (high through ^tools/, or not under tools/).
  for (const f of ['tools/install-check.js.bak', 'tools/install-checkxjs', 'tools/x/install-check.js', 'tools/windowsx/a.ps1',
    'tools/windows.ps1', 'tools/x/windows/a.ps1', 'docs/tools/windows/a.ps1', 'x/tools/install-check.js']) {
    assert.equal(lensAlone(f), false, f);
  }
});

test('tier: tools/package.json, the package scope of the tools/ scripts, selects the security lens (Q254, RS-G-toolspkgjson)', () => {
  // Node reads the nearest package.json ("type") before it loads
  // tools/trailmark-cli.js and tools/install-check.js, so a change to it alone
  // changes how those scripts load. At 029dd4f it was high with no lens.
  highWithLens(['tools/package.json', 'Tools/Package.JSON'], []);
  const r = t.classify([file('tools/package.json', '', { status: 'added' })], rules);
  assert.equal(r.tier, 'high');
  assert.equal(r.lenses.security, true);
  // The plugin copies' package.json stays in the lens through its own entry.
  for (const f of ['plugins/trailmark/package.json', 'plugins/trailmark-codex/package.json']) assert.equal(lensAlone(f), true, f);
  // Neighbors stay out of the lens (high through ^tools/, or not under tools/).
  for (const f of ['tools/package.json.bak', 'tools/packagexjson', 'tools/x/package.json', 'x/tools/package.json',
    'docs/tools/package.json', 'tools/package-lock.json', 'package.json']) {
    assert.equal(lensAlone(f), false, f);
  }
});

test('tier: the dev/ scripts the workflows run, and every dev/ path a workflow names, select the security lens (Q157)', () => {
  // review-evals.yml runs dev/review-evals/run.js with the review token, and
  // release-draft.yml runs dev/release-draft.sh with a contents: write token.
  for (const f of ['dev/review-evals/run.js', 'dev/review-evals/cases.json', 'dev/release-draft.sh']) {
    assert.ok(fs.existsSync(path.join(repoRoot, f)), f);
  }
  for (const f of ['dev/review-evals/run.js', 'dev/review-evals/cases.json', 'dev/review-evals/new/x.js', 'dev/release-draft.sh',
    'DEV/Release-Draft.SH', 'dev/release-check.sh', 'DEV/Release-Check.SH']) {
    assert.equal(lens(f), true, f);
  }
  // release-draft.sh runs release-check.sh in the same contents: write job.
  assert.match(fs.readFileSync(path.join(repoRoot, 'dev', 'release-draft.sh'), 'utf8'), /^bash dev\/release-check\.sh /m);
  // Neighbors stay out of the lens.
  for (const f of ['dev/review-evals.js', 'dev/review-evalsx/a.js', 'dev/x/review-evals/a.js', 'x/dev/review-evals/a.js',
    'dev/reviewXevals/a.js', 'dev/release-draft.sh.bak', 'dev/release-draftXsh', 'dev/x/release-draft.sh', 'x/dev/release-draft.sh',
    'tools/release-draft.sh', 'dev/release-check.sh.bak', 'dev/release-checkXsh', 'dev/release-other.sh', 'dev/lessons.sh']) {
    assert.equal(lensAlone(f), false, f);
  }
  // A workflow that names a dev/ file outside the lens would take later
  // changes to that file out of the security review. Comment lines are skipped.
  const dir = path.join(repoRoot, '.github', 'workflows');
  const named = new Set();
  for (const n of fs.readdirSync(dir).filter((x) => /\.ya?ml$/.test(x))) {
    for (const line of fs.readFileSync(path.join(dir, n), 'utf8').split('\n')) {
      if (/^\s*#/.test(line)) continue;
      for (const m of line.matchAll(/(?<![\w./-])dev\/[\w./*-]+/g)) named.add(m[0].replace(/\*+$/, 'x').replace(/\.+$/, ''));
    }
  }
  for (const f of ['dev/release-draft.sh', 'dev/review-evals/run.js', 'dev/tier.js', 'dev/review-gate.js']) {
    assert.ok(named.has(f), `the walk finds ${f}`);
  }
  for (const f of named) assert.equal(lens(f), true, f);
});

test('tier: every require in a copy\'s scripts names a plain string, and each relative one reaches a file in the lens (RS-G-lenswalk)', () => {
  // The walks above read only string requires: a computed require or
  // import(), require used other than as a call (an alias, require?.(), a
  // comment before the parenthesis), createRequire, or a Node module that
  // loads code by itself (module, vm, worker_threads) would load a file they
  // never see, so each of those fails here. So does a package name that is
  // not a Node builtin, which would come from node_modules. Spaces inside the
  // parentheses, a template literal with no ${} and a static import or
  // export ... from are read. Not read: a program started with a computed
  // path (child_process).
  const { builtinModules } = require('node:module');
  const calls = (s) => [
    ...[...s.matchAll(/\b(?:require|import)\s*\(\s*([^)]*?)\s*\)/g)].map((m) => m[1]),
    ...[...s.matchAll(/^[ \t]*(?:import|export)\b[^\n]*?\bfrom\s*(['"`][^'"`]*['"`])/gm)].map((m) => m[1]),
    ...[...s.matchAll(/^[ \t]*import\s*(['"`][^'"`]*['"`])/gm)].map((m) => m[1]),
  ];
  const plain = (a) => /^(['"`])([^'"`$\\]*)\1$/.exec(a);
  assert.deepEqual(calls("require( './lib/x' ) + require(`./y`) + require(p) + import('a' + b)\nimport z from \"../t.js\";\nexport * from './u.js';\nimport './v.js';")
    .map((a) => (plain(a) ? plain(a)[2] : null)), ['./lib/x', './y', null, null, '../t.js', './u.js', './v.js']);
  const loose = /\brequire\b(?!\s*\(|\.main\b)/;
  for (const s of ['const r = require;', 'require?.(p)', 'require /* c */ (p)', 'require.call(null, p)']) assert.match(s, loose, s);
  assert.doesNotMatch('if (require.main === module) require(\'fs\')', loose);
  let n = 0;
  for (const p of copies()) {
    for (const f of listFiles(`plugins/${p}/scripts`).filter((x) => /\.[cm]?js$/i.test(x))) {
      const src = fs.readFileSync(path.join(repoRoot, f), 'utf8');
      assert.doesNotMatch(src, /\bcreateRequire\b/, f);
      const lm = loose.exec(src);
      assert.equal(lm, null, lm && `${f}:${src.slice(0, lm.index).split('\n').length}: require used other than as a call (reword a comment that says "require")`);
      for (const a of calls(src)) {
        const m = plain(a);
        assert.ok(m, `${f}: (${a})`);
        n++;
        if (!/^\.\.?(\/|$)/.test(m[2])) {
          const b = m[2].replace(/^node:/, '');
          assert.ok((builtinModules.includes(b) || m[2] === 'node:sqlite') && !['module', 'vm', 'worker_threads'].includes(b), `${f}: ${m[2]}`);
          continue;
        }
        const base = path.posix.join(path.posix.dirname(f), m[2]);
        const hit = [base, `${base}.js`, `${base}/index.js`].find((c) => {
          const q = path.join(repoRoot, c);
          return fs.existsSync(q) && fs.statSync(q).isFile();
        });
        assert.ok(hit, `${f}: ${m[2]}`);
        assert.equal(lens(hit), true, `${f}: ${hit}`);
      }
    }
  }
  assert.equal(n >= 300, true, String(n));
});

test('candidates: ids come from lens and position; fields are cleaned; bad lines become file-level', () => {
  const c = g.candidates([{ lens: 'regression', findings: [
    { id: 'R 1', severity: 'blocking', path: 'a.js', line: 3, title: '@jim <b>', evidence: 'sk-ant-oat01-xyz' },
    { severity: 'odd', path: 'b.js', line: '4 <!-- auto-review round=9 -->', title: 'n' }] }]);
  assert.deepEqual(c.map((x) => [x.id, x.severity, x.line]), [['regression-1', 'blocking', 3], ['regression-2', 'note', null]]);
  assert.doesNotMatch(c[0].title + c[0].evidence, /@jim|<b>|sk-ant-/);
});
test('merge: blocking needs every verifier, one vote each, rejection wins a repeat', () => {
  const c = g.candidates([{ lens: 'reg', findings: ['blocking', 'blocking', 'blocking', 'note'].map((severity) => ({ severity })) }]);
  const yes = (id) => ({ id, verdict: 'confirmed' });
  const no = (id) => ({ id, verdict: 'rejected' });
  const m = g.mergeFindings(c, [{ votes: [yes('reg-1'), yes('reg-2'), no('reg-3')] }, { votes: [yes('reg-1'), no('reg-2'), no('reg-3')] }]);
  assert.deepEqual(m.blocking.map((x) => x.id), ['reg-1']);
  assert.deepEqual(m.notes.map((x) => x.id), ['reg-2', 'reg-4']);
  assert.deepEqual(m.dropped.map((x) => x.id), ['reg-3']);
  const twice = g.mergeFindings(c.slice(0, 1), [{ votes: [yes('reg-1'), yes('reg-1')] }, { votes: [no('reg-1')] }]);
  assert.equal(twice.blocking.length, 0);
  const flip = g.mergeFindings(c.slice(0, 1), [{ votes: [yes('reg-1'), no('reg-1')] }, { votes: [yes('reg-1')] }]);
  assert.equal(flip.blocking.length, 0);
  assert.throws(() => g.mergeFindings(c.slice(0, 1), [{ votes: [yes('reg-1')] }, { votes: [] }]), /no verdict/);
  assert.throws(() => g.mergeFindings(c.slice(0, 1), []), /no verdict/);
});
test('CLI: unusable reviewer output, a missing vote file or a missing verdict fails closed', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'gate-'));
  const run = (...args) => spawnSync(process.execPath, [CLI, ...args], { timeout: 10000 }).status;
  try {
    fs.writeFileSync(path.join(dir, 'find-regression.json'), JSON.stringify({ findings: [{ severity: 'blocking', path: 'a.js', line: 1 }] }));
    fs.writeFileSync(path.join(dir, 'tier.json'), JSON.stringify({ lenses: { regression: true, docs: false } }));
    fs.writeFileSync(path.join(dir, 'find-docs.json'), '');
    assert.equal(run('candidates', dir), 1);
    fs.rmSync(path.join(dir, 'find-docs.json'));
    assert.equal(run('candidates', dir), 0);
    fs.writeFileSync(path.join(dir, 'vote-1.json'), JSON.stringify({ votes: [{ id: 'regression-1', verdict: 'confirmed' }] }));
    fs.writeFileSync(path.join(dir, 'vote-2.json'), 'not json');
    assert.equal(run('merge', '2', dir), 1);
    fs.writeFileSync(path.join(dir, 'vote-2.json'), JSON.stringify({ votes: [] }));
    assert.equal(run('merge', '2', dir), 1);
    fs.writeFileSync(path.join(dir, 'vote-2.json'), JSON.stringify({ votes: [{ id: 'regression-1', verdict: 'confirmed' }] }));
    assert.equal(run('merge', '2', dir), 0);
    assert.equal(JSON.parse(fs.readFileSync(path.join(dir, 'findings.json'))).blocking.length, 1);
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
});

test('decide: clean low PR passes', () => {
  assert.equal(g.decide(base(), rules).state, 'success');
});
test('decide: the review must be on this head and this base, read from the last line only', () => {
  assert.match(g.decide(base({ botComments: [round(H2)] }), rules).reasons[0], /no finished review/);
  assert.equal(g.decide(base({ botComments: [round(H, 0, 'release-1')] }), rules).state, 'failure');
  const forged = { body: `<!-- auto-review round=1 sha=${H} base=${B} blocking=0 -->\nmore text after it` };
  assert.equal(g.decide(base({ botComments: [forged] }), rules).state, 'failure');
});
test('decide: a round that names more blocking findings than are on the PR fails', () => {
  assert.equal(g.decide(base({ botComments: [round(H, 1)] }), rules).state, 'failure');
  assert.equal(g.decide(base({ botComments: [round(H, 1)], threads: [thread(true, [{ author: 'jim', body: 'not a bug: the caller checks length first' }])] }), rules).state, 'success');
});
test('decide: open finding blocks; resolved with a reply passes; resolved bare blocks', () => {
  assert.equal(g.decide(base({ threads: [thread(false)] }), rules).state, 'failure');
  assert.equal(g.decide(base({ threads: [thread(true, [{ author: 'jim', body: 'not a bug: the caller checks length first' }])] }), rules).state, 'success');
  assert.equal(g.decide(base({ threads: [thread(true)] }), rules).state, 'failure');
  assert.equal(g.decide(base({ threads: [thread(true, [{ author: 'github-actions', body: 'bot talking to itself here' }])] }), rules).state, 'failure');
  assert.equal(g.decide(base({ threadsTruncated: true }), rules).state, 'failure');
});
test('decide: PR body needs Testing, Risk and How to revert', () => {
  const d = g.decide(base({ prBody: '## Testing\nran\n## Risk\n\n## How to revert\n<!-- fill -->' }), rules);
  assert.match(d.reasons.join(), /Risk, How to revert/);
  assert.equal(g.decide(base({ prBody: '## Testing done\r\nran\r\n### Risk:\r\nlow\r\n## How to revert\r\nrevert' }), rules).state, 'success');
});
test('decide: high tier needs a verified signed /ship for this exact commit', () => {
  const hi = { tier: { tier: 'high' } };
  assert.equal(g.decide(base(hi), rules).state, 'failure');
  assert.equal(g.decide(base({ ...hi, signersValid: true, shipVerified: [H2] }), rules).state, 'failure');
  assert.equal(g.decide(base({ ...hi, signersValid: false, shipVerified: [H] }), rules).state, 'failure');
  assert.match(g.decide(base({ ...hi, signersValid: false, shipVerified: [H] }), rules).reasons.join(), /ship-signers/);
  assert.equal(g.decide(base({ ...hi, comments: [ship()] }), rules).state, 'failure');
  assert.equal(g.decide(base({ ...hi, signersValid: true, shipVerified: [H] }), rules).state, 'success');
});
test('ship: signers file takes only security keys in the ship namespace; comment parsing', () => {
  const sk = 'owner namespaces="trailmark-ship" sk-ssh-ed25519@openssh.com AAAAGnNrLXNzaC1lZDI1NTE5QG9wZW5zc2guY29t jim';
  assert.equal(g.signersOk(`# keys\n${sk}\n`), true);
  assert.equal(g.signersOk('# only comments\n'), false);
  assert.equal(g.signersOk(sk.replace('sk-ssh-ed25519@openssh.com', 'ssh-ed25519')), false);
  assert.equal(g.signersOk(sk.replace('namespaces="trailmark-ship" ', '')), false);
  assert.equal(g.signersOk(sk.replace('owner ', 'session ')), false);
  assert.equal(g.signersOk(`${sk}\nowner cert-authority sk-ssh-ed25519@openssh.com AAAA`), false);
  const sig = '-----BEGIN SSH SIGNATURE-----\nU1NIU0lH\n-----END SSH SIGNATURE-----';
  assert.deepEqual(g.shipParts(`/ship ${H}\r\n\r\n\`\`\`\r\n${sig}\r\n\`\`\``), { sha: H, sig: sig + '\n' });
  assert.equal(g.shipParts(`/ship ${H}`), null);
  assert.equal(g.shipParts(`/ship ${H.slice(0, 7)}\n${sig}`), null);
  assert.equal(g.shipParts(`please /ship ${H}\n${sig}`), null);
});
test('ship: a key-signed comment verifies only for its own repo, PR, head and namespace', (t) => {
  if (spawnSync('ssh-keygen', ['-?']).error) return t.skip('ssh-keygen is not installed');
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ship-'));
  try {
    const key = path.join(dir, 'k');
    assert.equal(spawnSync('ssh-keygen', ['-q', '-t', 'ed25519', '-N', '', '-f', key]).status, 0);
    // A plain key stands in for the security key here; signersOk refuses it in the workflow.
    fs.writeFileSync(path.join(dir, 'signers'), `owner namespaces="trailmark-ship" ${fs.readFileSync(key + '.pub', 'utf8')}`);
    const msg = path.join(dir, 'm');
    fs.writeFileSync(msg, g.shipMessage('o/r', 7, H));
    assert.equal(spawnSync('ssh-keygen', ['-Y', 'sign', '-f', key, '-n', 'trailmark-ship', msg]).status, 0);
    const sig = fs.readFileSync(msg + '.sig', 'utf8').trim();
    const comment = { body: `/ship ${H}\n\n\`\`\`\n${sig}\n\`\`\`\n`, user: 'jim' };
    const verify = (head, pr) => {
      const [x] = g.shipCandidates({ head, owner: 'jim', repo: 'o/r', pr, comments: [comment] }, { requireSk: false });
      if (!x) return false;
      const sf = path.join(dir, `s-${head.slice(0, 3)}-${pr}`);
      fs.writeFileSync(sf, x.sig);
      return spawnSync('ssh-keygen', ['-Y', 'verify', '-f', path.join(dir, 'signers'), '-I', 'owner', '-n', 'trailmark-ship',
        '-s', sf], { input: x.msg }).status === 0;
    };
    assert.equal(verify(H, 7), true);
    // The workflow's own command writes nothing for a key that isn't a security key.
    const r = path.join(dir, 'cli');
    fs.mkdirSync(r);
    fs.writeFileSync(path.join(r, 'gate-input.json'), JSON.stringify({ head: H, owner: 'jim', repo: 'o/r', pr: 7, comments: [comment] }));
    assert.equal(spawnSync(process.execPath, [CLI, 'ship-candidates', r]).stdout.toString().trim(), '0');
    assert.equal(verify(H, 8), false);
    assert.equal(verify(H2, 7), false);
    const wrongNs = spawnSync('ssh-keygen', ['-Y', 'verify', '-f', path.join(dir, 'signers'), '-I', 'owner', '-n', 'git',
      '-s', msg + '.sig'], { input: fs.readFileSync(msg) }).status;
    assert.notEqual(wrongNs, 0);
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
});
// Q177: the workflow's "Check signed approvals" step, run in JS on real ssh-keygen signatures. Each
// candidate's message and signature go through `ssh-keygen -Y verify -f <signers> -I owner -n
// trailmark-ship`, and the head goes into shipVerified when one verifies. A plain key stands in for the
// security key, so the touch-flag check is off here (requireSk: false); "ship: a security-key signature
// counts only with the touch flag set" covers it. The owner key is in the signers file, the other is not.
function withShipKeys(t, fn) {
  if (spawnSync('ssh-keygen', ['-?']).error) return t.skip('ssh-keygen is not installed');
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'jbmem-q177-'));
  try {
    const keygen = (name) => {
      const key = path.join(dir, name);
      assert.equal(spawnSync('ssh-keygen', ['-q', '-t', 'ed25519', '-N', '', '-C', name, '-f', key]).status, 0);
      return key;
    };
    const owner = keygen('owner');
    const other = keygen('other');
    const signers = path.join(dir, 'signers');
    fs.writeFileSync(signers, `owner namespaces="trailmark-ship" ${fs.readFileSync(owner + '.pub', 'utf8')}`);
    let n = 0;
    const sign = (key, text, ns = 'trailmark-ship') => {
      const m = path.join(dir, `m${++n}`);
      fs.writeFileSync(m, text);
      assert.equal(spawnSync('ssh-keygen', ['-Y', 'sign', '-f', key, '-n', ns, m]).status, 0);
      return fs.readFileSync(m + '.sig', 'utf8').trim();
    };
    const comment = (user, sig, sha = H) => ({ user, body: `/ship ${sha}\n\n\`\`\`\n${sig}\n\`\`\`\n` });
    const verified = (d) => {
      const ok = g.shipCandidates(d, { requireSk: false }).some((x) => {
        const s = path.join(dir, `s${++n}`);
        fs.writeFileSync(s, x.sig);
        return spawnSync('ssh-keygen', ['-Y', 'verify', '-f', signers, '-I', 'owner', '-n', 'trailmark-ship', '-s', s],
          { input: x.msg }).status === 0;
      });
      return ok ? [d.head] : [];
    };
    // The gate on high-tier PR o/r#7 at head H, with these comments.
    const gate = (comments, o = {}) => {
      const d = base({ tier: { tier: 'high' }, repo: 'o/r', pr: 7, comments, signersValid: true, ...o });
      return g.decide({ ...d, shipVerified: verified(d) }, rules);
    };
    fn({ owner, other, sign, comment, gate, good: (key = owner) => sign(key, g.shipMessage('o/r', 7, H)) });
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
}
// One byte of the signature itself changed (the last field of the SSHSIG blob), so it still parses.
const tamper = (armored) => {
  const buf = Buffer.from(armored.replace(/-----(BEGIN|END) SSH SIGNATURE-----/g, '').replace(/\s+/g, ''), 'base64');
  buf[buf.length - 1] ^= 1;
  return `-----BEGIN SSH SIGNATURE-----\n${buf.toString('base64').match(/.{1,70}/g).join('\n')}\n-----END SSH SIGNATURE-----`;
};
const SHIP_NEEDED = /high tier: needs the owner's signed \/ship/;
test('ship (Q177 round 4): only the owner\'s login posts a /ship that counts; the owner\'s valid signature posted by another login is refused (security-1, RS-G-replay)', (t) => withShipKeys(t, (k) => {
  // Control: the owner's own signed /ship passes.
  assert.equal(k.gate([k.comment('jim', k.good())]).state, 'success');
  // The replay: the owner deleted their /ship to withdraw it, and another login posts the saved body.
  // The signature is real and names this repo, PR and head, so only the poster check stops it.
  for (const user of ['jim-bot', 'eve', null]) {
    const r = k.gate([k.comment(user, k.good())]);
    assert.equal(r.state, 'failure', `${user}: a copy of the owner's signed /ship`);
    assert.match(r.reasons.join('\n'), SHIP_NEEDED, `${user}: a copy of the owner's signed /ship`);
  }
  // From the owner's login, the signature still decides.
  for (const [why, c] of [['no signature', { user: 'jim', body: `/ship ${H}` }],
    ['a signature changed by one byte', k.comment('jim', tamper(k.good()))],
    ['a key not in dev/ship-signers', k.comment('jim', k.good(k.other))],
    ['another namespace', k.comment('jim', k.sign(k.owner, g.shipMessage('o/r', 7, H), 'git'))]]) {
    const r = k.gate([c]);
    assert.equal(r.state, 'failure', why);
    assert.match(r.reasons.join('\n'), SHIP_NEEDED, why);
  }
  // A signers file that fails signersOk stops a valid one too.
  assert.equal(k.gate([k.comment('jim', k.good())], { signersValid: false }).state, 'failure');
}));
test('ship (Q177): the owner\'s valid signature for another repo, PR or head does not pass, even from the owner\'s login', (t) => withShipKeys(t, (k) => {
  assert.equal(k.gate([k.comment('jim', k.good())]).state, 'success');
  for (const [why, msg] of [['repo', g.shipMessage('o/x', 7, H)], ['PR', g.shipMessage('o/r', 8, H)],
    ['head', g.shipMessage('o/r', 7, H2)], ['text', `${g.shipMessage('o/r', 7, H)}and more\n`]]) {
    const r = k.gate([k.comment('jim', k.sign(k.owner, msg))]);
    assert.equal(r.state, 'failure', `signed for another ${why}`);
    assert.match(r.reasons.join('\n'), SHIP_NEEDED, `signed for another ${why}`);
  }
  // A /ship that names the older head it was signed for, on a PR now at H.
  assert.equal(k.gate([k.comment('jim', k.sign(k.owner, g.shipMessage('o/r', 7, H2)), H2)]).state, 'failure', 'older head');
}));
test('ship (Q177): the owner\'s own signed /ship passes as before, and the same comment from another login never passes', (t) => withShipKeys(t, (k) => {
  const cases = [['valid', k.good(), 'success'], ['no signature', null, 'failure'], ['changed byte', tamper(k.good()), 'failure'],
    ['key not listed', k.good(k.other), 'failure'], ['other head', k.sign(k.owner, g.shipMessage('o/r', 7, H2)), 'failure']];
  for (const [why, sig, want] of cases) {
    const c = (user) => (sig ? k.comment(user, sig) : { user, body: `/ship ${H}` });
    assert.equal(k.gate([c('jim')]).state, want, `owner: ${why}`);
    assert.equal(k.gate([c('jim-bot')]).state, 'failure', `another login: ${why}`);
  }
  // Others' unsigned, forged or copied /ship comments around the owner's do not stop it,
  // and the copies alone do not pass.
  const spam = [{ user: 'eve', body: `/ship ${H}` }, k.comment('eve', k.good(k.other)), k.comment('eve', tamper(k.good())),
    k.comment('eve', k.good())];
  assert.equal(k.gate([...spam, k.comment('jim', k.good()), ...spam]).state, 'success');
  assert.equal(k.gate(spam).state, 'failure');
}));
test('decide (Q177): a signed /ship does not make another login\'s reply an answer; only the owner\'s login answers a finding', () => {
  // The user dropped decision D1 on 2026-12-08 (Codex P2 on PR 192): the signature approves the
  // head, not every later answer to a finding.
  const why = 'not a problem: the caller checks the length first';
  const d = (o, replies, sha = H2) => g.decide(base({ threads: [thread(true, replies, sha)], ...o }), rules);
  const NO_REPLY = /1 finding resolved with no reply from the owner/;
  const HOLD = /1 finding marked fixed on the commit it was raised on/;
  const signed = { signersValid: true, shipVerified: [H] };
  for (const o of [signed, { tier: { tier: 'high' }, ...signed }, {}, { signersValid: true, shipVerified: [H2] }]) {
    for (const author of ['jim-bot', 'eve', null]) {
      // Another login's reason does not answer the finding, signed head or not.
      assert.match(d(o, [{ author, body: why }]).reasons.join('\n'), NO_REPLY, `${author} ${JSON.stringify(o)}`);
      // Nor does its "fixed in": no answer, and no hold of its own.
      const r = d(o, [{ author, body: 'fixed in 1234567' }], H).reasons.join('\n');
      assert.match(r, NO_REPLY, `fixed in, ${author}`);
      assert.doesNotMatch(r, HOLD, `fixed in, ${author}`);
      // The owner's "fixed in" on the raised head holds, and another login's reason does not lift it.
      assert.match(d(o, [{ author: 'jim', body: 'FIXED IN 1234567' }, { author, body: 'looks good to me now' }], H).reasons.join('\n'), HOLD);
    }
    // The owner's own reply counts, in any case of the login, as before.
    assert.doesNotMatch(d(o, [{ author: 'jim', body: why }]).reasons.join('\n'), NO_REPLY, JSON.stringify(o));
    assert.doesNotMatch(d(o, [{ author: 'JIM', body: why }]).reasons.join('\n'), NO_REPLY, JSON.stringify(o));
  }
  assert.equal(d(signed, [{ author: 'jim', body: why }]).state, 'success');
  assert.equal(d({}, [{ author: 'jim', body: why }]).state, 'success');
});
test('sign-ship.sh: signs with ~/.ssh/trailmark_ship_yk unless a key file is named as the third argument (Q148)', (t) => {
  if (spawnSync('bash', ['-c', 'true'], { timeout: 20000 }).status !== 0) return t.skip('bash is needed');
  const sh = (p) => p.replace(/\\/g, '/');
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'jbmem-signship-'));
  try {
    const bin = path.join(tmp, 'bin');
    fs.mkdirSync(bin);
    fs.mkdirSync(path.join(tmp, 'home'));
    // Stand-ins for gh and ssh-keygen. Each gives text only it can give (a fixed head, a fixed
    // signature); the guard below checks they are the ones found before the script starts.
    const head = 'f00d'.repeat(10);
    fs.writeFileSync(path.join(bin, 'gh'), ['#!/bin/bash',
      `case "$*" in *headRefOid*) echo ${head} ;; *title*) echo 'stub title' ;; *) exit 3 ;; esac`, ''].join('\n'), { mode: 0o755 });
    // printf, not echo: echo would take an argument -n as its own option and drop it.
    fs.writeFileSync(path.join(bin, 'ssh-keygen'), ['#!/bin/bash',
      `for a; do printf '%s' "$a"; echo; done > "$STUB_ARGS"`,
      'for a; do last=$a; done',
      'echo STUB-SIGNATURE-Q148 > "$last.sig"', ''].join('\n'), { mode: 0o755 });
    // A decoy folder that a BASH_ENV file puts first in PATH once bash has started, as Git for Windows'
    // bin\bash.exe does with /usr/bin (Q148 round 1: the real ssh-keygen ran in place of the stand-in).
    const decoy = path.join(tmp, 'decoy');
    fs.mkdirSync(decoy);
    for (const n of ['gh', 'ssh-keygen']) fs.writeFileSync(path.join(decoy, n), ['#!/bin/bash', `echo ${n} >> "$DECOY_RAN"`, 'exit 1', ''].join('\n'), { mode: 0o755 });
    fs.writeFileSync(path.join(tmp, 'decoy-env.sh'), 'd=$DECOY_BIN; if command -v cygpath > /dev/null; then d=$(cygpath -u "$d"); fi; PATH="$d:$PATH"\n');
    // The guard puts the stand-ins first again inside bash, and starts the script only when gh and
    // ssh-keygen are the stand-ins, so no real one can run. The script runs without BASH_ENV.
    const guard = [
      'd=$STUB_BIN; if command -v cygpath > /dev/null; then d=$(cygpath -u "$d"); fi',
      'PATH="$d:$PATH"; unset BASH_ENV ENV',
      'if [ "$(command -v gh)" != "$d/gh" ] || [ "$(command -v ssh-keygen)" != "$d/ssh-keygen" ]; then',
      '  echo "stand-ins not first: $(command -v gh) $(command -v ssh-keygen)" >&2; exit 97',
      'fi',
      'exec "$BASH" "$@"',
    ].join('\n');
    const ran = path.join(tmp, 'decoy-ran');
    const run = (extra = [], { withDecoy = false } = {}) => {
      const args = path.join(tmp, 'args');
      fs.rmSync(args, { force: true });
      fs.rmSync(ran, { force: true });
      // No token reaches the run, and gh's config is in the temp folder.
      const env = { ...process.env, HOME: sh(path.join(tmp, 'home')), PATH: sh(bin) + path.delimiter + process.env.PATH,
        STUB_BIN: sh(bin), STUB_ARGS: sh(args), GH_CONFIG_DIR: sh(path.join(tmp, 'gh-config')) };
      for (const k of ['GH_TOKEN', 'GITHUB_TOKEN', 'GH_ENTERPRISE_TOKEN', 'GITHUB_ENTERPRISE_TOKEN', 'BASH_ENV', 'ENV']) delete env[k];
      if (withDecoy) Object.assign(env, { BASH_ENV: sh(path.join(tmp, 'decoy-env.sh')), DECOY_BIN: sh(decoy), DECOY_RAN: sh(ran) });
      const r = spawnSync('bash', ['-c', guard, 'sign-ship', sh(path.join(__dirname, 'sign-ship.sh')), '7', head, ...extra],
        { cwd: tmp, encoding: 'utf8', timeout: 60000, env });
      const a = fs.existsSync(args) ? fs.readFileSync(args, 'utf8').split('\n') : [];
      return { r, a, key: a[a.indexOf('-f') + 1], decoyRan: fs.existsSync(ran) ? fs.readFileSync(ran, 'utf8') : '' };
    };
    // With a folder put ahead of the stand-ins after bash starts, the stand-ins still answer and the decoy never runs.
    const ahead = run([], { withDecoy: true });
    assert.equal(ahead.decoyRan, '', 'a program from the folder put first in PATH ran');
    assert.equal(ahead.r.status, 0, ahead.r.stderr);
    assert.match(ahead.key, /(^|\/)home\/\.ssh\/trailmark_ship_yk$/, `default key file: ${ahead.key}`);
    const byDefault = run();
    assert.match(byDefault.r.stderr, new RegExp(`sha=${head}`), `the stand-in gh answered: ${byDefault.r.stderr}`);
    assert.equal(byDefault.r.status, 0, byDefault.r.stderr);
    assert.match(byDefault.r.stdout, /STUB-SIGNATURE-Q148/, 'the stand-in ssh-keygen signed');
    assert.deepEqual(byDefault.a.slice(0, 2), ['-Y', 'sign']);
    assert.deepEqual(byDefault.a.slice(4, 6), ['-n', 'trailmark-ship']);
    assert.match(byDefault.key, /(^|\/)home\/\.ssh\/trailmark_ship_yk$/, `default key file: ${byDefault.key}`);
    // A key file named as the third argument is used as given, a space in its name included.
    const named = sh(path.join(tmp, 'other key'));
    const byName = run([named]);
    assert.equal(byName.r.status, 0, byName.r.stderr);
    assert.equal(byName.key, named);
    // With no stand-in ssh-keygen, the guard stops before the script starts: nothing is signed or run.
    fs.renameSync(path.join(bin, 'ssh-keygen'), path.join(tmp, 'ssh-keygen.off'));
    const noStandIn = run();
    assert.equal(noStandIn.r.status, 97, noStandIn.r.stderr);
    assert.deepEqual(noStandIn.a, []);
    assert.doesNotMatch(noStandIn.r.stderr, /Signing:/);
  } finally { fs.rmSync(tmp, { recursive: true, force: true }); }
});
test('decide: medium passes alone unless mediumNeedsOwner', () => {
  const md = { tier: { tier: 'medium' } };
  assert.equal(g.decide(base(md), rules).state, 'success');
  assert.equal(g.decide(base(md), { ...rules, mediumNeedsOwner: true }).state, 'failure');
});
test('decide: a finding still open on the fourth reviewed push escalates', () => {
  const shas = ['1', '2', '3', '4'].map((c) => c.repeat(40));
  const d = g.decide(base({ head: shas[3], botComments: shas.map((s, i) => round(s, 1, B, i + 1)), threads: [thread(false, [], shas[3])] }), rules);
  assert.equal(d.escalate, true);
  assert.equal(d.needsOwner, true);
});
test('breaker: two regressions in the window trip it; resetAfter clears it', () => {
  const merged = [
    { number: 10, labels: ['tier:low'], body: '' }, { number: 11, labels: ['tier:medium'], body: '' },
    { number: 12, labels: ['tier:high'], body: '' },
    { number: 13, labels: ['tier:low'], body: 'fix\r\nRegression-of: #10\nRegression-of: #11' },
  ];
  assert.equal(g.breaker(merged, rules).tripped, true);
  assert.equal(g.decide(base({ merged }), rules).state, 'failure');
  assert.equal(g.breaker(merged, { ...rules, breaker: { resetAfter: 12 } }).tripped, false);
});
test('payload: findings first, round marker last, with base and blocking count', () => {
  const c = g.candidates([{ lens: 'r', findings: [{ severity: 'blocking', path: 'a.js', line: 3, title: 't' }, { severity: 'blocking', path: 'b.js', title: 'u' }] }]);
  const p = g.payload({ head: H, base: B, round: 2, tier: { tier: 'low' }, findings: { blocking: c, notes: [] } });
  assert.equal(p.comments[0].line, 3);
  assert.equal(p.comments[1].subject_type, 'file');
  assert.match(p.comments[0].body, /<!-- auto-review finding=r-1 sha=a{40} -->$/);
  assert.match(p.review.body, /\n<!-- auto-review round=2 sha=a{40} base=main blocking=2 -->$/);
});

test('tier: text in quotes is not a condition; an if on the same line is; nested tests and .mjs count', () => {
  const f = (patch, name = 'plugins/trailmark/tests/a.test.js') => [file(name, patch)];
  assert.equal(t.classify(f("@@\n+test.skip('why? && how', () => {})"), rules).tier, 'high');
  assert.equal(t.classify(f("@@\n+  if (process.env.CI) { t.skip('slow'); return; }"), rules).tier, 'low');
  assert.equal(t.classify(f("@@\n+test.skip('x', () => {})", 'plugins/trailmark/tests/unit/b.test.mjs'), rules).tier, 'high');
});
test('decide: past maxRounds the owner decides even after every thread is resolved', () => {
  const shas = ['1', '2', '3', '4'].map((c) => c.repeat(40));
  const reason = [{ author: 'jim', body: 'not a bug: the caller checks length first' }];
  const d = g.decide(base({ head: shas[3], botComments: shas.map((s, i) => round(s, 0, B, i + 1)), threads: [thread(true, reason, shas[0])] }), rules);
  assert.equal(d.escalate, true);
  assert.equal(d.state, 'failure');
  const ok = g.decide(base({ head: shas[3], botComments: shas.map((s, i) => round(s, 0, B, i + 1)), threads: [] }), rules);
  assert.equal(ok.state, 'success');
});
test('decide: "fixed in" on a finding raised on this head blocks until a push', () => {
  const fixed = [{ author: 'jim', body: 'fixed in 1234567' }];
  assert.match(g.decide(base({ threads: [thread(true, fixed, H)] }), rules).reasons.join(' '), /push the fix/);
  assert.equal(g.decide(base({ botComments: [round(H2, 1, B, 1), round(H, 0, B, 2)], threads: [thread(true, fixed, H2)] }), rules).state, 'success');
});
test('payload: a finding on a file the diff does not change goes on a changed file and names its own', () => {
  const c = g.candidates([{ lens: 'r', findings: [{ severity: 'blocking', path: 'lib/other.js', line: 9, title: 't' }] }]);
  const p = g.payload({ head: H, base: B, round: 1, tier: { tier: 'low' }, findings: { blocking: c, notes: [] }, changed: ['a.js'] });
  assert.equal(p.comments[0].path, 'a.js');
  assert.equal(p.comments[0].subject_type, 'file');
  assert.equal(p.comments[0].line, undefined);
  assert.match(p.comments[0].body, /^In `lib\/other\.js:9`/);
});
test('evals: the eval workflow and runner use the review workflow\'s CLI, model, tools, prompt and flags', () => {
  const wf = (n) => fs.readFileSync(path.join(__dirname, '..', '.github', 'workflows', n), 'utf8');
  const envOf = (text) => Object.fromEntries([...text.matchAll(/^ {2}([A-Z_]+): (.+)$/gm)].map((m) => [m[1], m[2].replace(/^'(.*)'$/, '$1')]));
  const review = envOf(wf('auto-review.yml'));
  const evals = envOf(wf('review-evals.yml'));
  for (const k of ['CLI_VERSION', 'MODEL_REGRESSION', 'TOOLS', 'READ_TOOLS', 'DENY_TOOLS']) {
    assert.ok(review[k], `auto-review.yml sets ${k}`);
    assert.equal(evals[k], review[k], k);
  }
  assert.match(review.CLI_VERSION, /^\d+\.\d+\.\d+$/);
  const run = require('./review-evals/run.js');
  const line = wf('auto-review.yml').split('\n').find((l) => l.includes('reviewer for PR $PR'));
  const shell = line.match(/-p "(.*)" \\$/)[1].replace(/\\"/g, '"').replace('$1', 'regression').replace('$1', 'regression').replace('$PR', '7');
  assert.equal(run.reviewerPrompt('regression', 7), shell);
  // The flags after the prompt, with their values, the same in both directions.
  const lines = wf('auto-review.yml').split('\n');
  const at = lines.indexOf(line);
  const call = lines.slice(at + 1, at + 4).join(' ').split('>')[0];
  const shellArgs = call.replace(/\\/g, ' ').trim().split(/\s+/).map((a) => a.replace(/^"(.*)"$/, '$1'));
  const asShell = { MODEL_REGRESSION: '$2', TOOLS: '$TOOLS', READ_TOOLS: '$READ_TOOLS', DENY_TOOLS: '$DENY_TOOLS' };
  assert.deepEqual(run.reviewerArgs(asShell, 'P').slice(2), shellArgs);
  // The same install step, word for word.
  const install = (text) => text.match(/^ +npm install [\s\S]*?CLAUDE_BIN=\$bin" >> "\$GITHUB_ENV"$/m)[0];
  assert.equal(install(wf('review-evals.yml')), install(wf('auto-review.yml')));
});
test('evals: a case is caught only by a blocking finding on its file within 10 lines', () => {
  const run = require('./review-evals/run.js');
  const c = { file: 'plugins/trailmark/scripts/x.js', lines: [50, 80] };
  const f = (o) => [{ severity: 'blocking', path: c.file, line: 60, ...o }];
  assert.equal(run.caught(c, f()), true);
  assert.equal(run.caught(c, f({ line: 61 })), false);
  assert.equal(run.caught(c, f({ line: 39 })), false);
  assert.equal(run.caught(c, f({ line: 40 })), true);
  assert.equal(run.caught(c, f({ severity: 'note' })), false);
  assert.equal(run.caught(c, f({ path: '.review/head/plugins/trailmark/scripts/x.js' })), true);
  assert.equal(run.caught(c, f({ path: 'plugins/trailmark-codex/scripts/x.js' })), false);
  assert.equal(run.caught(c, f({ line: null })), false);
  assert.equal(run.parseResult(JSON.stringify({ result: '```json\n{"findings":[]}\n```' })).findings.length, 0);
  assert.equal(run.parseResult(JSON.stringify({ result: 'Here it is: {"findings":[]}' })), null);
  const cases = JSON.parse(fs.readFileSync(path.join(__dirname, 'review-evals', 'cases.json'), 'utf8')).cases;
  assert.ok(cases.length >= 6 && cases.length <= 10, `${cases.length} cases`);
  for (const k of cases) {
    assert.match(k.causeMerge, /^[0-9a-f]{40}$/, k.id);
    assert.ok(typeof k.file === 'string' && k.lines.length > 0 && k.lines.every(Number.isInteger), k.id);
  }
});
test('ship: a security-key signature counts only with the touch flag set', () => {
  const str = (b) => { const l = Buffer.alloc(4); l.writeUInt32BE(b.length); return Buffer.concat([l, b]); };
  const B_ = (x) => Buffer.from(x);
  const blob = (flags, ns = 'trailmark-ship') => {
    const inner = Buffer.concat([str(B_('sk-ssh-ed25519@openssh.com')), str(Buffer.alloc(64)), Buffer.from([flags]), Buffer.from([0, 0, 0, 1])]);
    const v = Buffer.alloc(4); v.writeUInt32BE(1);
    const body = Buffer.concat([B_('SSHSIG'), v, str(B_('pub')), str(B_(ns)), str(B_('')), str(B_('sha512')), str(inner)]);
    return `-----BEGIN SSH SIGNATURE-----\n${body.toString('base64').match(/.{1,70}/g).join('\n')}\n-----END SSH SIGNATURE-----`;
  };
  const d = (sig) => ({ head: H, owner: 'jim', repo: 'o/r', pr: 1, comments: [{ user: 'jim', body: `/ship ${H}\n${sig}` }] });
  assert.deepEqual(g.sigInfo(blob(0x01)), { ns: 'trailmark-ship', type: 'sk-ssh-ed25519@openssh.com', sk: true, flags: 1 });
  assert.equal(g.shipCandidates(d(blob(0x01))).length, 1);
  assert.equal(g.shipCandidates(d(blob(0x05))).length, 1);
  assert.equal(g.shipCandidates(d(blob(0x00))).length, 0);
  assert.equal(g.shipCandidates(d(blob(0x01, 'git'))).length, 0);
  assert.equal(g.sigInfo('-----BEGIN SSH SIGNATURE-----\nAAAA\n-----END SSH SIGNATURE-----'), null);
});

// Round 1 of the review of this branch (2026-11-21).
test('candidates: a "lens" key in a reviewer\'s JSON does not replace the lens from its file name', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'gate-'));
  const cli = (...args) => spawnSync(process.execPath, [CLI, ...args], { timeout: 10000 }).status;
  try {
    const one = (title) => ({ findings: [{ severity: 'blocking', path: 'a.js', line: 1, title }] });
    fs.writeFileSync(path.join(dir, 'find-regression.json'), JSON.stringify(one('real')));
    fs.writeFileSync(path.join(dir, 'find-docs.json'), JSON.stringify({ lens: 'regression', ...one('decoy') }));
    fs.writeFileSync(path.join(dir, 'tier.json'), JSON.stringify({ lenses: { regression: true, docs: true } }));
    assert.equal(cli('candidates', dir), 0);
    const ids = JSON.parse(fs.readFileSync(path.join(dir, 'candidates.json'))).map((c) => c.id).sort();
    assert.deepEqual(ids, ['docs-1', 'regression-1']);
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
  assert.throws(() => g.candidates([{ lens: 'x -->\n@a', findings: [] }]), /bad lens/);
  assert.throws(() => g.candidates([{ lens: 'r', findings: [{}] }, { lens: 'r', findings: [{}] }]), /share an id/);
});
test('decide: a resolved finding counts as answered only with a reply from the owner\'s login', () => {
  const r = (author, b = 'not a problem, trust me on this') => [thread(true, [{ author, body: b }])];
  assert.equal(g.decide(base({ threads: r('stranger') }), rules).state, 'failure');
  assert.equal(g.decide(base({ threads: r('copilot-pull-request-reviewer') }), rules).state, 'failure');
  assert.equal(g.decide(base({ threads: r('jim') }), rules).state, 'success');
  assert.equal(g.decide(base({ threads: r('jim', 'ok fine') }), rules).state, 'failure');
});
test('decide: an escalated PR passes with the owner\'s verified /ship on the head, and not without it', () => {
  const four = [H2, 'c'.repeat(40), 'd'.repeat(40)].map((s) => round(s)).concat([round(H)]);
  const reason = [{ author: 'jim', body: 'not a bug: the caller checks length first' }];
  const d = (o) => g.decide(base({ botComments: four, threads: [thread(true, reason, H2)], ...o }), rules);
  assert.equal(d({}).escalate, true);
  assert.equal(d({}).state, 'failure');
  assert.match(d({}).reasons.join('\n'), /4 reviewed pushes \(more than 3\) and a finding on at least one/);
  assert.equal(d({ signersValid: true, shipVerified: [H] }).state, 'success');
  assert.equal(d({ signersValid: true, shipVerified: [H2] }).state, 'failure');
  // Three reviewed pushes with a finding: not yet escalated.
  const three = g.decide(base({ botComments: four.slice(1), threads: [thread(true, reason, 'c'.repeat(40))] }), rules);
  assert.equal(three.escalate, false);
  assert.equal(three.state, 'success');
});
test('decide: a tier it does not know fails', () => {
  for (const tier of [{}, { tier: 'High' }, { tier: 'none' }]) assert.equal(g.decide(base({ tier }), rules).state, 'failure');
});
test('breaker: a list item, lower case and several PRs on one line all count; a mention mid-line does not', () => {
  const auto = (n) => ({ number: n, body: '', labels: ['tier:low'] });
  const by = (b) => g.breaker([auto(10), auto(11), auto(12), { number: 20, body: b, labels: [] }], rules).hits.sort();
  assert.deepEqual(by('Regression-of: #10, #11'), [10, 11]);
  assert.deepEqual(by('Regression-of: #10 #11'), [10, 11]);
  assert.deepEqual(by('- Regression-of: #10\n- regression-of: #12'), [10, 12]);
  assert.deepEqual(by('Regression-of: 11'), [11]);
  assert.deepEqual(by('This is no Regression-of: #10'), []);
  // A high-tier PR is not counted, and only the last `window` low or medium ones are.
  assert.deepEqual(g.breaker([{ number: 10, body: '', labels: ['tier:high'] }, { number: 20, body: 'Regression-of: #10', labels: [] }], rules).hits, []);
  const many = Array.from({ length: 25 }, (_, i) => auto(i + 1));
  assert.deepEqual(g.breaker([...many, { number: 99, body: 'Regression-of: #1\nRegression-of: #6', labels: [] }], rules).hits, [6]);
});
test('clean: more token shapes go, and an entity cannot rebuild a mention', () => {
  const s = g.clean(`github_pat_${'A'.repeat(30)} ghr_${'b'.repeat(30)} xghs_${'c'.repeat(30)} &#64;octocat`);
  assert.doesNotMatch(s, /github_pat_A|ghr_b|ghs_c/);
  assert.match(s, /&amp;#64;octocat/);
});
test('candidates: a path under .review/head/ or with ./ is the PR\'s own path', () => {
  const c = g.candidates([{ lens: 'r', findings: [{ severity: 'blocking', path: '.review/head/a.js', line: 3 }, { severity: 'blocking', path: './b.js', line: 4 }] }]);
  assert.deepEqual(c.map((x) => x.path), ['a.js', 'b.js']);
  const p = g.payload({ head: H, base: B, round: 1, tier: { tier: 'low' }, findings: { blocking: c, notes: [] }, changed: ['a.js', 'b.js'] });
  assert.deepEqual(p.comments.map((x) => [x.path, x.line]), [['a.js', 3], ['b.js', 4]]);
});
test('sections: an unclosed comment, a lone dash or headings inside a code fence do not fill a section', () => {
  const ok = '## Testing\nran it\n## Risk\nlow\n## How to revert\ngit revert';
  assert.deepEqual(g.sections(ok), []);
  assert.deepEqual(g.sections(ok.replace('ran it', '<!-- what you ran')), ['Testing', 'Risk', 'How to revert']);
  assert.deepEqual(g.sections(ok.replace('ran it', '-')), ['Testing']);
  assert.deepEqual(g.sections('```\n' + ok + '\n```'), ['Testing', 'Risk', 'How to revert']);
  assert.deepEqual(g.sections('```js\nx\n```\n' + ok), []);
});
test('tier: more skip forms lift the tier; a constant that decides the skip is not a condition', () => {
  const f = (patch) => t.classify([file('plugins/trailmark/tests/a.test.js', `@@\n+${patch}`)], rules);
  for (const l of ["t.skip ('x');", "t['skip']('x');", "test('a', { skip }, () => {})", "test.only('a', () => {})",
    "test('a', { skip: true || 0 }, () => {})", "test('a', { skip: 1 ? 'always' : 0 }, () => {})"]) {
    assert.equal(f(l).tier, 'high', l);
  }
  assert.equal(f("test('a', { skip: WIN && 'no' }, () => {})").tier, 'low');
  // Words in quotes or comments are not a skip or a focus (PRs #63 and #52).
  assert.equal(f("const OFF_WIN = { skip: WIN && 'the system makes these failures outside Windows only' };").tier, 'low');
  assert.equal(f('  // one (Windows only: macOS has no path that long).').tier, 'low');
  assert.equal(f("test('a', { only: true }, () => {})").tier, 'high');
});
test('decide: gaps the round-1 mutations showed', () => {
  // /ship from another login is not a candidate, with a signature that would pass otherwise.
  const str = (b) => { const l = Buffer.alloc(4); l.writeUInt32BE(b.length); return Buffer.concat([l, b]); };
  const inner = Buffer.concat([str(Buffer.from('sk-ssh-ed25519@openssh.com')), str(Buffer.alloc(64)), Buffer.from([1]), Buffer.from([0, 0, 0, 1])]);
  const v = Buffer.alloc(4); v.writeUInt32BE(1);
  const blob = Buffer.concat([Buffer.from('SSHSIG'), v, str(Buffer.from('pub')), str(Buffer.from('trailmark-ship')), str(Buffer.from('')), str(Buffer.from('sha512')), str(inner)]);
  const sig = `-----BEGIN SSH SIGNATURE-----\n${blob.toString('base64').match(/.{1,70}/g).join('\n')}\n-----END SSH SIGNATURE-----`;
  const by = (user) => g.shipCandidates({ head: H, owner: 'jim', repo: 'o/r', pr: 1, comments: [{ user, body: `/ship ${H}\n${sig}` }] }).length;
  assert.equal(by('jim'), 1);
  assert.equal(by('eve'), 0);
  assert.equal(g.decide(base({ draft: true }), rules).state, 'failure');
  // The posted count is of threads on this head only.
  assert.ok(g.decide(base({ botComments: [round(H, 1)], threads: [thread(false, [], H2)] }), rules).reasons.some((r) => /round says 1/.test(r)));
  // Two markers on one sha are one round.
  assert.equal(g.decide(base({ botComments: [round(H), round(H)] }), rules).round, 1);
  // "fixed in" blocks on the raised head only when every owner reply says so.
  const both = [{ author: 'jim', body: 'fixed in 1234567' }, { author: 'jim', body: 'and the reason it holds is here' }];
  assert.equal(g.decide(base({ threads: [thread(true, both)] }), rules).state, 'success');
  assert.ok(g.decide(base({ tier: { tier: 'x'.repeat(200) } }), rules).description.length <= 140);
});
test('evals: every case\'s cause merge is in this repo', () => {
  const cases = JSON.parse(fs.readFileSync(path.join(__dirname, 'review-evals', 'cases.json'), 'utf8')).cases;
  for (const k of cases) {
    const r = spawnSync('git', ['-C', path.join(__dirname, '..'), 'cat-file', '-e', `${k.causeMerge}^{commit}`], { timeout: 10000 });
    assert.equal(r.status, 0, k.id);
  }
});
test('evals: with no PR text a case does not run, so its own title is never the PR\'s', () => {
  const runJs = JSON.stringify(path.join(__dirname, 'review-evals', 'run.js'));
  const code = `try { require(${runJs}).prText({ causePr: 1, title: 'the bug' }); console.log('returned'); } catch (e) { console.log('threw: ' + e.message); }`;
  const r = spawnSync(process.execPath, ['-e', code], { encoding: 'utf8', timeout: 20000, env: { ...process.env, PATH: '' } });
  assert.match(r.stdout, /^threw: no PR text for #1/);
});
test('tier: a line with an unclosed quote and many backslash pairs is read in linear time', () => {
  const tierJs = JSON.stringify(path.join(__dirname, 'tier.js'));
  const rulesJs = JSON.stringify(path.join(__dirname, 'risk-tiers.json'));
  // An unclosed quote, then 40 backslash pairs: exponential for a regex that
  // can split each pair two ways. On a skip call (the old reader ran there
  // only) and on a plain line (the new one reads every line).
  const pairs = '\\\\'.repeat(40);
  const line = "+t.skip('" + pairs + "y\n+x('" + pairs + 'y';
  const code = `const t = require(${tierJs}); const r = require(${rulesJs});
    const s = Date.now(); t.classify([{ filename: 'plugins/trailmark/tests/a.test.js', status: 'modified', patch: '@@\\n' + ${JSON.stringify(line)} }], r);
    console.log(Date.now() - s);`;
  const r = spawnSync(process.execPath, ['-e', code], { encoding: 'utf8', timeout: 20000 });
  assert.equal(r.signal, null, 'classify did not finish in 20 s');
  assert.equal(r.status, 0, r.stderr);
  assert.ok(Number(r.stdout) < 2000, `took ${r.stdout.trim()} ms`);
});
test('tier: skip words in prose stay low; quoted keys, ?.() and only: 1 lift; a conditional skip with a comment is a must-check', () => {
  const f = (patch) => t.classify([file('plugins/trailmark/tests/a.test.js', `@@\n+${patch}`)], rules);
  for (const l of ['const x = parse("a, only, b");', 'const { skip, todo } = opts;', '  // reads it, only, then stops',
    "assert.equal(mode, 'skip');"]) {
    assert.equal(f(l).tier, 'low', l);
  }
  for (const l of ["test('a', { 'skip': true }, () => {})", "t.skip?.('x');", "test('a', { only: 1 }, () => {})",
    "if (WIN) test.only('a', () => {})", "WIN && t.todo('later')"]) {
    assert.equal(f(l).tier, 'high', l);
  }
  const c = f("test('a', { skip: WIN && 'no' }, () => {}) // Windows only");
  assert.equal(c.tier, 'low');
  assert.equal(c.mustCheck.length, 1);
});
test('breaker: after the first PR only #N counts; quote, numbered and bold lines count', () => {
  const auto = (n) => ({ number: n, body: '', labels: ['tier:low'] });
  const by = (b) => g.breaker([auto(10), auto(11), auto(12), { number: 20, body: b, labels: [] }], rules).hits.sort();
  assert.deepEqual(by('Regression-of: #10 11 tests failed'), [10]);
  assert.deepEqual(by('Regression-of: #10 and #11'), [10, 11]);
  assert.deepEqual(by('> Regression-of: #10'), [10]);
  assert.deepEqual(by('1. Regression-of: #11'), [11]);
  assert.deepEqual(by('**Regression-of:** #12'), [12]);
  assert.deepEqual(by('Regression-of: 12'), [12]);
});
test('sections: fenced text fills a section; any fence keeps its headings and comment openers from counting', () => {
  const ok = '## Testing\nran it\n## Risk\nlow\n## How to revert\ngit revert';
  const none = ['Testing', 'Risk', 'How to revert'];
  assert.deepEqual(g.sections(ok.replace('ran it', '```\nnpm test\n```')), []);
  assert.deepEqual(g.sections(ok.replace('ran it', '```\n<!-- x\n```')), []);
  assert.deepEqual(g.sections(ok.replace('ran it', '```x``` ran')), []);
  for (const fence of ['~~~', '   ```', '````']) {
    assert.deepEqual(g.sections(`${fence}\n${ok}\n${fence}`), none, fence);
  }
  // A shorter fence does not close a longer one.
  assert.deepEqual(g.sections(`\`\`\`\`\n${ok}\n\`\`\`\n`), none);
});
test('decide: the owner\'s login matches in any case', () => {
  const r = [{ author: 'jim', body: 'the reason it holds is here' }];
  assert.equal(g.decide(base({ owner: 'Jim', threads: [thread(true, r)] }), rules).state, 'success');
});
test('evals: the workflow runs the regression reviewer on MODEL_REGRESSION, which review-evals.yml sets once', () => {
  const wf = (n) => fs.readFileSync(path.join(__dirname, '..', '.github', 'workflows', n), 'utf8');
  assert.ok(wf('auto-review.yml').split('\n').some((l) => l.trim() === 'run regression "$MODEL_REGRESSION" &'));
  assert.equal(wf('review-evals.yml').match(/MODEL_REGRESSION:/g).length, 1);
});
test('evals: case ids are plain names; a plain folder the run did not make is never deleted', () => {
  const run = require('./review-evals/run.js');
  for (const id of ['..', '.', '', 'A', 'a/b', 'a\\b', '-a', 'a'.repeat(61), undefined]) {
    assert.throws(() => run.checkId({ id }), /bad case id/, String(id));
  }
  run.checkId({ id: 'longroot-note-cut-test' });
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'jbmem-evalids-'));
  try {
    const work = path.join(tmp, 'work');
    const mine = path.join(work, 'some-case');
    fs.mkdirSync(mine, { recursive: true });
    fs.writeFileSync(path.join(mine, 'keep.txt'), 'x');
    assert.throws(() => run.prepare({ id: '..', causePr: 1, causeMerge: 'HEAD' }, work), /bad case id/);
    assert.throws(() => run.prepare({ id: 'some-case', causePr: 1, causeMerge: 'HEAD' }, work), /is already there/);
    run.dropWorktree(mine);
    assert.ok(fs.existsSync(path.join(mine, 'keep.txt')));
    assert.ok(fs.existsSync(work));
  } finally { fs.rmSync(tmp, { recursive: true, force: true }); }
});
test('evals: exit 2 when any case has no result or there are none, else 0 at the floor and 1 below', () => {
  const { exitCode } = require('./review-evals/run.js');
  assert.equal(exitCode([], 0.5), 2);
  assert.equal(exitCode([{ caught: true }, { noResult: true }], 0.5), 2);
  assert.equal(exitCode([{ caught: true }, { caught: false }], 0.5), 0);
  assert.equal(exitCode([{ caught: false }, { caught: false }], 0.5), 1);
});
// The saved answers become a workflow artifact, so secrets and addresses go.
test('evals: scrub takes out secret values, token shapes and email addresses, and leaves the rest of a long text as it was', () => {
  const { scrub } = require('./review-evals/run.js');
  const X = '[removed]';
  // Built here, so no token-shaped text is in this file.
  const opaque = 'q7' + 'Zx'.repeat(12);
  for (const name of ['GH_TOKEN', 'A_SECRET', 'some_key', 'DB_PASSWORD', 'TOKEN']) {
    assert.equal(scrub(`a ${opaque} b ${opaque}.${opaque}`, { [name]: opaque }), `a ${X} b ${X}.${X}`, name);
  }
  // A value with a quote, as it is and as it stands inside a JSON text.
  const quoted = 'ab"cd$&.ef';
  assert.equal(scrub(`${quoted} ${JSON.stringify([quoted])}`, { K_KEY: quoted }), `${X} ["${X}"]`);
  // A name that does not end in one of the words, and no value at all.
  for (const env of [{ TOKEN_FILE: opaque }, { TOOLS: opaque }, { GH_TOKEN: undefined }, {}]) assert.equal(scrub(opaque, env), opaque);
  // The shortest value taken out is 8 characters; an empty one would match everywhere.
  assert.equal(scrub('12345678 x', { K_KEY: '12345678' }), `${X} x`);
  assert.equal(scrub('1234567 x', { K_KEY: '1234567' }), '1234567 x');
  assert.equal(scrub('abc', { K_KEY: '' }), 'abc');
  // A value that starts another one leaves no tail of the longer one, in either order.
  for (const env of [{ A_KEY: 'abcdefgh', B_KEY: 'abcdefgh-tail' }, { B_KEY: 'abcdefgh-tail', A_KEY: 'abcdefgh' }]) {
    assert.equal(scrub('abcdefgh-tail abcdefgh', env), `${X} ${X}`);
  }
  // Token shapes, with no such value in the environment.
  assert.equal(scrub('x sk-ant-' + 'oat01-Ab_9' + ' y', {}), `x ${X} y`);
  for (const p of ['github_pat_', 'gho_', 'ghp_', 'ghr_', 'ghs_', 'ghu_']) {
    assert.equal(scrub(`x ${p}${'a1'.repeat(10)} y`, {}), `x ${X} y`, p);
    assert.equal(scrub(`x ${p}${'a'.repeat(19)} y`, {}), `x ${p}${'a'.repeat(19)} y`, p);
  }
  const accented = 'jos' + String.fromCharCode(0xe9);
  for (const a of ['jim@example.com', 'first.last+tag@mail.example.co.uk', 'jim%40example.com', `${accented}@example.org`,
    '1+jim@users.noreply.github.com', 'A@EXAMPLE.COM']) {
    assert.equal(scrub(`by <${a}>, and`, {}), `by <${X}>, and`, a);
  }
  // A name longer than one match takes keeps no part next to the @.
  assert.ok(!scrub('a'.repeat(65) + '@example.com', {}).includes('@'));
  for (const s of ['pkg@1.2.3', 'actions/checkout@' + 'f'.repeat(40), '@scope/name', 'HEAD@{1}', 'a@b', 'skip & <b> "q" \\ @']) {
    assert.equal(scrub(s, { GH_TOKEN: opaque }), s, s);
  }
  // No cut and no other change, past the 4,000 characters clean() stops at.
  const long = 'if (a < b && c) return `x@y`;\n'.repeat(300);
  assert.ok(long.length > 4000);
  assert.equal(scrub(`${long}${opaque} jim@example.com\n${long}`, { GH_TOKEN: opaque }), `${long}${X} ${X}\n${long}`);
});
test('evals: scrub takes out a whole dotted ghs_ token, and addresses with any legal name or an IP address as host', () => {
  const { scrub } = require('./review-evals/run.js');
  const X = '[removed]';
  // ghs_<id>_<jwt>: three dotted parts, with - and _ in them. The full stop after it stays.
  const dotted = 'ghs_' + '123_ey' + 'Ab1'.repeat(8) + '.ey-' + 'Cd2'.repeat(4) + '.s_g-' + 'Ef3'.repeat(4);
  assert.equal(scrub(`x ${dotted}. y`, {}), `x ${X}. y`);
  // A first part shorter than the 20 characters a plain token needs.
  assert.equal(scrub('x ghs_' + '12_ab.' + 'Cd2'.repeat(6) + '.ef y', {}), `x ${X} y`);
  for (const s of ['ghs_notes.md', 'the ghs_ prefix. And more words after it']) assert.equal(scrub(s, {}), s);
  // Each mark a name may hold without quotes (RFC 5322 "atext"), first, inside and next to the @.
  for (const m of "!#$%&'*+-/=?^_`{|}~") {
    for (const name of [`${m}ab`, `a${m}b`, `ab${m}`]) assert.equal(scrub(`by <${name}@example.com>`, {}), `by <${X}>`, name);
  }
  const accent = String.fromCharCode(0x301);
  for (const a of [`jose${accent}@example.com`, `jose${accent}.x@example.com`, `jim@cafe${accent}.example.com`,
    '"jim t"@example.com', '"a\\"b"@example.com', '"jim@home"%40example.com',
    'jim@10.0.0.1', 'jim@[192.168.1.10]', 'jim%40[10.0.0.1]', 'jim@[IPv6:2001:db8::1]', 'jim@[ipv6:::1]', 'jim@[2001:db8::1]']) {
    assert.equal(scrub(`by <${a}>, and`, {}), `by <${X}>, and`, a);
  }
  assert.equal(scrub('jim@example.com, "jim t"@example.com, jim@10.0.0.1', {}), `${X}, ${X}, ${X}`);
  // A quoted name as it stands inside a JSON text.
  for (const a of ['"jim t"@example.com', '"a\\"b"@example.com']) assert.equal(scrub(JSON.stringify({ a: `by ${a}` }), {}), `{"a":"by ${X}"}`, a);
  for (const s of ['pkg@1.2.3', 'x/pkg@1.2.3-beta.1', 'pkg@^1.2.3', 'a@[0]', 'a@[dead]', '{"@scope/name":"1.2.3"}', '"q" @ "example.com"', '${user}@${host}.com']) {
    assert.equal(scrub(s, {}), s, s);
  }
});
test('evals: a saved answer holds the findings and checkedClean, scrubbed, and an answer that can\'t be read says so without its text', () => {
  const { writeAnswer } = require('./review-evals/run.js');
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'jbmem-evalanswer-'));
  try {
    const secret = 'q7' + 'Zx'.repeat(12);
    const env = { GH_TOKEN: secret };
    const save = (id, out, noResult) => {
      assert.equal(writeAnswer(tmp, { id, noResult }, out, env), true);
      const text = fs.readFileSync(path.join(tmp, `answer-${id}.json`), 'utf8');
      assert.ok(!text.includes(secret) && !text.includes('@example.com'), id);
      return JSON.parse(text);
    };
    const all = `see ${secret}, jim@example.com`;
    const cut = 'see [removed], [removed]';
    assert.deepEqual(save('full', { findings: [
      { severity: 'blocking', path: all, line: 60, title: all, evidence: all, repro: all, other: 'x' },
      { severity: 'note', path: 'a.js', line: null, title: 't', evidence: 'e'.repeat(9000), repro: '' }], checkedClean: [all, 'tests'] }, false),
    { id: 'full', noResult: false, findings: [
      { severity: 'blocking', path: cut, line: 60, title: cut, evidence: cut, repro: cut },
      { severity: 'note', path: 'a.js', line: null, title: 't', evidence: 'e'.repeat(9000), repro: '' }], checkedClean: [cut, 'tests'] });
    // A value of another type is kept as its JSON text, scrubbed too.
    assert.deepEqual(save('types', { findings: [{ severity: 'note', line: '7', title: { a: all }, evidence: [all] }, null, all], checkedClean: { b: all } }, true),
      { id: 'types', noResult: true, findings: [{ severity: 'note', line: '7', title: `{"a":"${cut}"}`, evidence: `["${cut}"]` }, null, cut], checkedClean: `{"b":"${cut}"}` });
    assert.deepEqual(save('nolist', { findings: all }, true), { id: 'nolist', noResult: true, findings: cut });
    assert.deepEqual(save('unread', null, true), { id: 'unread', noResult: true });
    // A file already at the name is not written over, only named with the error's code.
    const { error } = console;
    const said = [];
    console.error = (m) => said.push(String(m));
    try { assert.equal(writeAnswer(tmp, { id: 'unread', noResult: false }, { findings: [] }, env), false); } finally { console.error = error; }
    assert.deepEqual(said, ['the answer of unread was not saved: EEXIST']);
    assert.deepEqual(JSON.parse(fs.readFileSync(path.join(tmp, 'answer-unread.json'), 'utf8')), { id: 'unread', noResult: true });
  } finally { fs.rmSync(tmp, { recursive: true, force: true }); }
});
test('evals: a case saves its answer over a stale one, and an answer that can\'t be written leaves the result as it was', async () => {
  const run = require('./review-evals/run.js');
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'jbmem-evalcase-'));
  const said = [];
  const { error } = console;
  console.error = (m) => said.push(String(m));
  try {
    const c = { id: 'some-case', causePr: 1, causeMerge: 'HEAD', file: 'a.js', lines: [50] };
    const at = path.join(tmp, 'answer-some-case.json');
    const saved = () => JSON.parse(fs.readFileSync(at, 'utf8'));
    // Stand-ins: no worktree, and a reviewer that leaves this text as its raw output.
    const go = (raw) => run.runCase(c, tmp, {}, { prepare: () => {},
      runReviewer: async (x, ws, env, out) => { fs.writeFileSync(path.join(out, `raw-${x.id}.json`), raw); return { code: 0 }; } });
    const answer = (o) => JSON.stringify({ result: JSON.stringify(o) });
    const hit = answer({ findings: [{ severity: 'blocking', path: './a.js', line: 55, title: 't', evidence: 'why', repro: 'how' }], checkedClean: ['x'] });
    const expected = { id: 'some-case', caught: true, noResult: false, exit: 0, blocking: [{ path: 'a.js', line: 55, title: 't' }] };
    fs.writeFileSync(at, 'stale');
    assert.deepEqual(await go(hit), expected);
    assert.equal(saved().findings[0].evidence, 'why');
    assert.deepEqual(said, []);
    assert.deepEqual(await go('not JSON'), { id: 'some-case', caught: false, noResult: true, exit: 0, blocking: [] });
    assert.deepEqual(saved(), { id: 'some-case', noResult: true });
    // A null finding stops the score, as before, and its answer is still saved.
    const bad = await go(answer({ findings: [null], checkedClean: [] }));
    assert.deepEqual([bad.caught, bad.noResult, typeof bad.error], [false, true, 'string']);
    assert.deepEqual(saved(), { id: 'some-case', noResult: true, findings: [null], checkedClean: [] });
    // A case that stops before the reviewer runs leaves no answer, the stale one included.
    assert.deepEqual(await run.runCase(c, tmp, {}, { prepare: () => { throw new Error('no PR text'); } }),
      { id: 'some-case', caught: false, noResult: true, error: 'no PR text' });
    assert.equal(fs.existsSync(at), false);
    // A folder at the answer's name: neither the removal nor the write works.
    fs.mkdirSync(at);
    assert.deepEqual(said, []);
    assert.deepEqual(await go(hit), expected);
    assert.ok(fs.statSync(at).isDirectory());
    assert.ok(said.length > 0 && said.every((m) => m.includes('some-case')), said.join('\n'));
  } finally {
    console.error = error;
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});
test('evals: the workflow uploads only the saved answers, by a pinned action, unless the run was cancelled, with no secret on the step', () => {
  const wf = fs.readFileSync(path.join(__dirname, '..', '.github', 'workflows', 'review-evals.yml'), 'utf8');
  const steps = wf.split(/\n(?= {6}- )/).slice(1);
  const up = steps.filter((s) => s.includes('actions/upload-artifact'));
  assert.equal(up.length, 1);
  assert.equal(steps.indexOf(up[0]), steps.findIndex((s) => s.includes('node dev/review-evals/run.js')) + 1);
  const keys = up[0].split('\n').filter((l) => l.trim() && !l.trim().startsWith('#')).map((l) => l.trim());
  assert.match(keys.find((l) => l.startsWith('uses: ')), /^uses: actions\/upload-artifact@[0-9a-f]{40} # v\d+\.\d+\.\d+$/);
  assert.deepEqual(keys.filter((l) => !l.startsWith('uses: ') && !l.startsWith('- name: ')), [
    'if: ${{ !cancelled() }}',
    'continue-on-error: true',
    'timeout-minutes: 5',
    'with:',
    'name: review-eval-answers-${{ github.run_attempt }}',
    'path: ${{ runner.temp }}/evals/answer-*.json',
    'retention-days: 30',
  ]);
});
test('tier: shorthand with other keys, a call in a template or after a stray quote, and a CR line all lift', () => {
  const f = (patch) => t.classify([file('plugins/trailmark/tests/a.test.js', `@@\n+${patch}`)], rules);
  for (const l of ["it('x', { skip, timeout: 5 }, f)", "it('x', { timeout: 5, skip }, f)", "it('x', { todo }, f)",
    'const m = `${t.skip(\'x\')}`;', "/* don't */ t.skip(); // can't", "x = /'/; t.skip('a'); y = /'/",
    "t.skip('a') /* ? */", "t.skip('x'); // a && b\r"]) {
    const c = f(l);
    assert.equal(c.tier, 'high', JSON.stringify(l));
    assert.equal(c.mustCheck.length, 0, JSON.stringify(l));
  }
  assert.equal(f('const { skip, todo } = opts;').tier, 'low');
});
test('tier: lines built to slow a quote or comment reader are read in linear time', () => {
  const tierJs = JSON.stringify(path.join(__dirname, 'tier.js'));
  const rulesJs = JSON.stringify(path.join(__dirname, 'risk-tiers.json'));
  // A quote, then many escaped quotes and no closing one; many slashes and a
  // CR. The child builds the lines: they are too long for a command line.
  const code = `const t = require(${tierJs}); const r = require(${rulesJs});
    const q = String.fromCharCode(39), b = String.fromCharCode(92), cr = String.fromCharCode(13), nl = String.fromCharCode(10);
    const patch = '@@' + nl + '+t.skip(' + q + (b + q).repeat(80000) + nl + '+' + '/'.repeat(80000) + cr;
    const s = Date.now(); t.classify([{ filename: 'plugins/trailmark/tests/a.test.js', status: 'modified', patch }], r);
    console.log(Date.now() - s);`;
  const r = spawnSync(process.execPath, ['-e', code], { encoding: 'utf8', timeout: 20000 });
  assert.equal(r.signal, null, 'classify did not finish in 20 s');
  assert.equal(r.status, 0, r.stderr);
  assert.ok(Number(r.stdout) < 2000, `took ${r.stdout.trim()} ms`);
});
test('breaker: bold or italic with the colon inside or after the marks counts; a long run of blanks is read in linear time', () => {
  const auto = (n) => ({ number: n, body: '', labels: ['tier:low'] });
  const by = (b) => g.breaker([auto(10), auto(11), auto(12), { number: 20, body: b, labels: [] }], rules).hits.sort();
  assert.deepEqual(by('**Regression-of**: #10'), [10]);
  assert.deepEqual(by('__Regression-of:__ #11'), [11]);
  assert.deepEqual(by('*Regression-of:* #12'), [12]);
  const s = Date.now();
  g.breaker([auto(1), { number: 20, body: 'Regression-of: #1' + ' '.repeat(60000) + 'x', labels: [] }], rules);
  assert.ok(Date.now() - s < 2000, `took ${Date.now() - s} ms`);
});
test('sections: a fence line inside a comment opens nothing; many comment openers are read in linear time', () => {
  const ok = '## Testing\nran it\n## Risk\nlow\n## How to revert\ngit revert';
  assert.deepEqual(g.sections('<!--\n```\n-->\n' + ok), []);
  assert.deepEqual(g.sections('<!-- a --> <!--\n```\n-->\n' + ok), []);
  assert.deepEqual(g.sections('<!--\n```\n' + ok), ['Testing', 'Risk', 'How to revert']);
  const s = Date.now();
  g.sections('<!--'.repeat(15000) + '\n' + ok);
  g.sections('<!--\n' + '-->'.repeat(15000) + '<!--'.repeat(15000) + '\n' + ok);
  assert.ok(Date.now() - s < 2000, `took ${Date.now() - s} ms`);
});
// A test's cleanup of the one worktree it made: never `git worktree prune`, which is repo-wide and
// would drop the record of an unrelated worktree whose folder is away. `remove --force` leaves a
// locked worktree, so it is unlocked first (RS-G-testprune, RS-G-testlocked).
function dropOwnWorktree(root, p) {
  spawnSync('git', ['-C', root, 'worktree', 'unlock', p], { timeout: 60000 });
  spawnSync('git', ['-C', root, 'worktree', 'remove', '--force', p], { timeout: 60000 });
}
test('evals: the test cleanup removes a locked worktree of its own and leaves another worktree whose folder is away (RS-G-testlocked, RS-G-testprune)', () => {
  const root = path.join(__dirname, '..');
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'jbmem-evallocked-'));
  const mine = path.join(tmp, 'mine');
  const away = path.join(tmp, 'away');
  const gitq = (...a) => spawnSync('git', ['-C', root, ...a], { encoding: 'utf8', timeout: 60000 });
  const listed = () => gitq('worktree', 'list', '--porcelain').stdout.toLowerCase();
  try {
    assert.equal(gitq('worktree', 'add', '--detach', mine, 'HEAD').status, 0);
    assert.equal(gitq('worktree', 'add', '--detach', away, 'HEAD').status, 0);
    fs.rmSync(away, { recursive: true, force: true });
    assert.equal(gitq('worktree', 'lock', mine).status, 0);
    // The old cleanup: a plain `remove --force` does not take a locked worktree.
    assert.notEqual(gitq('worktree', 'remove', '--force', mine).status, 0);
    assert.ok(listed().includes('jbmem-evallocked-'), 'locked record is still there');
    dropOwnWorktree(root, mine);
    assert.ok(!listed().includes(path.basename(mine) + '\n'), 'own record gone');
    assert.equal(fs.existsSync(mine), false);
    assert.ok(listed().includes('away'), 'the other record is kept');
  } finally {
    dropOwnWorktree(root, mine);
    dropOwnWorktree(root, away);
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});
test('evals: a worktree of this repo the run did not make is kept, untracked files and all', () => {
  const run = require('./review-evals/run.js');
  const root = path.join(__dirname, '..');
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'jbmem-evaltree-'));
  const ws = path.join(tmp, 'work', 'user-tree');
  try {
    const add = spawnSync('git', ['-C', root, 'worktree', 'add', '--detach', ws, 'HEAD'], { encoding: 'utf8', timeout: 60000 });
    assert.equal(add.status, 0, add.stderr);
    fs.writeFileSync(path.join(ws, 'my-notes.txt'), 'x');
    assert.throws(() => run.prepare({ id: 'user-tree', causePr: 1, causeMerge: 'HEAD' }, path.join(tmp, 'work')), /is already there/);
    assert.ok(fs.existsSync(path.join(ws, 'my-notes.txt')));
  } finally {
    dropOwnWorktree(root, ws);
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});
test('evals: two cases with one id stop the run before any case starts', () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'jbmem-evaldup-'));
  try {
    const cases = path.join(tmp, 'cases.json');
    fs.writeFileSync(cases, JSON.stringify({ cases: [{ id: 'same', causePr: 1, causeMerge: 'HEAD' }, { id: 'same', causePr: 2, causeMerge: 'HEAD' }] }));
    const env = { ...process.env, CLAUDE_BIN: 'none', MODEL_REGRESSION: 'm', TOOLS: 't', READ_TOOLS: 'r', DENY_TOOLS: 'd', PATH: '' };
    const r = spawnSync(process.execPath, [path.join(__dirname, 'review-evals', 'run.js'), cases, path.join(tmp, 'work')], { encoding: 'utf8', timeout: 60000, env });
    assert.equal(r.status, 2);
    assert.match(r.stderr, /two cases share an id/);
  } finally { fs.rmSync(tmp, { recursive: true, force: true }); }
});
test('sections: hidden comments holding fence lines leave a section empty; a fence closes only on its own kind, length and a bare line', () => {
  const ok = '## Testing\nran it\n## Risk\nlow\n## How to revert\ngit revert';
  const none = ['Testing', 'Risk', 'How to revert'];
  // Two comments, each with a fence line: GitHub shows an empty Testing section.
  assert.deepEqual(g.sections('## Testing\n<!--\n```\n-->\n<!-- hidden filler\n```\n-->\n## Risk\nlow\n## How to revert\ngit revert'), ['Testing']);
  assert.deepEqual(g.sections('```\n~~~\n' + ok), none);
  assert.deepEqual(g.sections('```\n```js\n' + ok), none);
  assert.deepEqual(g.sections('````\n```\n' + ok + '\n````\n'), none);
});
test('tier: a call named in a comment lifts; a key form inside a string does not', () => {
  const f = (patch) => t.classify([file('plugins/trailmark/tests/a.test.js', `@@\n+${patch}`)], rules);
  assert.equal(f("// t.skip('later')").tier, 'high');
  for (const l of ["const s = 'skip: true';", 'const s = "{ skip }";', "log('only: 1')"]) {
    assert.equal(f(l).tier, 'low', l);
  }
});
test('breaker: a task box, a blank before the colon and bare numbers after a comma count', () => {
  const auto = (n) => ({ number: n, body: '', labels: ['tier:low'] });
  const by = (b) => g.breaker([auto(10), auto(11), auto(12), { number: 20, body: b, labels: [] }], rules).hits.sort();
  assert.deepEqual(by('- [x] Regression-of: #10'), [10]);
  assert.deepEqual(by('Regression-of : #11'), [11]);
  assert.deepEqual(by('Regression-of: 10, 11'), [10, 11]);
  assert.deepEqual(by('Regression-of: #10, 12'), [10, 12]);
  assert.deepEqual(by('_Regression-of:_ #12'), [12]);
});
test('evals: an empty folder made while gh runs is not taken for the run\'s own, and is kept', () => {
  const run = require('./review-evals/run.js');
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'jbmem-evalrace-'));
  try {
    const work = path.join(tmp, 'work');
    const ws = path.join(work, 'race-case');
    // The gh call's stand-in makes the folder, as another process could.
    const made = () => { fs.mkdirSync(ws, { recursive: true }); return { title: 't', body: '' }; };
    assert.throws(() => run.prepare({ id: 'race-case', causePr: 1, causeMerge: 'HEAD' }, work, { prText: made }), /EEXIST/);
    assert.equal(run.live.has(ws), false);
    run.dropWorktree(ws);
    assert.ok(fs.existsSync(ws));
  } finally { fs.rmSync(tmp, { recursive: true, force: true }); }
});
test('evals: prepare reaches git worktree add, and the run removes the worktree it made', () => {
  const run = require('./review-evals/run.js');
  const root = path.join(__dirname, '..');
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'jbmem-evaladd-'));
  const ws = path.join(tmp, 'work', 'add-case');
  try {
    const head = spawnSync('git', ['-C', root, 'rev-parse', 'HEAD'], { encoding: 'utf8', timeout: 30000 }).stdout.trim();
    run.prepare({ id: 'add-case', causePr: 1, causeMerge: head }, path.join(tmp, 'work'), { prText: () => ({ title: 't', body: '' }) });
    assert.ok(run.live.has(ws));
    assert.ok(fs.existsSync(path.join(ws, '.review', 'pr.json')));
    run.dropWorktree(ws);
    assert.equal(fs.existsSync(ws), false);
    const list = spawnSync('git', ['-C', root, 'worktree', 'list', '--porcelain'], { encoding: 'utf8', timeout: 30000 }).stdout;
    assert.ok(!list.toLowerCase().includes('add-case'), 'worktree still registered');
  } finally {
    dropOwnWorktree(root, ws);
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});
test('evals: a link at .review or REVIEW.md in the checked-out parent stops the case (RS-G-reviewlink)', () => {
  const run = require('./review-evals/run.js');
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'jbmem-evallink-'));
  try {
    const outside = path.join(tmp, 'outside');
    fs.mkdirSync(outside);
    const mk = (name) => { const ws = path.join(tmp, name); fs.mkdirSync(ws); return ws; };
    // No link: fine, with or without the names there.
    const plain = mk('plain');
    fs.mkdirSync(path.join(plain, '.review'));
    fs.writeFileSync(path.join(plain, 'REVIEW.md'), 'x');
    run.noLinks(plain);
    run.noLinks(mk('empty'));
    // A directory link (a junction needs no privilege on Windows) at .review.
    const d = mk('dirlink');
    fs.symlinkSync(outside, path.join(d, '.review'), 'junction');
    assert.throws(() => run.noLinks(d), /\.review is a link/);
    // A file link at REVIEW.md: needs symlink rights on Windows, so that half is skipped there without them.
    const f = mk('filelink');
    let made = true;
    try { fs.symlinkSync(path.join(outside, 'target.md'), path.join(f, 'REVIEW.md'), 'file'); } catch (e) { if (e.code !== 'EPERM') throw e; made = false; }
    if (made) assert.throws(() => run.noLinks(f), /REVIEW\.md is a link/);
    assert.deepEqual(fs.readdirSync(outside), []);
  } finally { fs.rmSync(tmp, { recursive: true, force: true }); }
});
test('evals: git\'s own refusal at worktree add stops the case, and the run-owned folder goes with whatever is in it (RS-G-addhappy, RS-G-mkdirfill)', () => {
  const run = require('./review-evals/run.js');
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'jbmem-evalrefuse-'));
  const ws = path.join(tmp, 'work', 'refuse-case');
  try {
    // A merge that is not there: git refuses the add, and `prepare` throws with the folder still in `live`.
    assert.throws(() => run.prepare({ id: 'refuse-case', causePr: 1, causeMerge: '0'.repeat(40) }, path.join(tmp, 'work'), { prText: () => ({ title: 't', body: '' }) }));
    assert.ok(run.live.has(ws));
    // The folder is this run's (made with a create that fails if it is there), so a file another process
    // puts in it is removed with it. That is the design: nothing outside the run's own folder is touched.
    fs.writeFileSync(path.join(ws, 'stray.txt'), 'x');
    run.dropWorktree(ws);
    assert.equal(fs.existsSync(ws), false);
    assert.equal(run.live.has(ws), false);
    assert.ok(fs.existsSync(path.join(tmp, 'work')));
  } finally {
    run.dropWorktree(ws);
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});
test('evals: a tree name with a backslash, colon or dotted part stops the case, and nothing is written outside', () => {
  const run = require('./review-evals/run.js');
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'jbmem-evalpath-'));
  try {
    const dir = path.join(tmp, 'a', 'b', 'head');
    fs.mkdirSync(dir, { recursive: true });
    const bs = String.fromCharCode(92);
    const tree = (names) => names.map((n) => `100644 blob ${'1'.repeat(40)}\t${n}`).join('\0') + '\0';
    const opts = (names) => ({ lsTree: () => tree(names), blob: () => Buffer.from('x') });
    const bad = [`x${bs}..${bs}..${bs}..${bs}out.txt`, `..${bs}out.txt`, 'C:out.txt', 'a:stream', 'x/../../../out.txt',
      'x/.. /out.txt', 'x/./y', 'x/y.', '/out.txt', 'x//y'];
    for (const n of bad) {
      assert.throws(() => run.writeHead('sha', dir, opts([n])), /unsafe path/, JSON.stringify(n));
    }
    assert.deepEqual(fs.readdirSync(tmp), ['a']);
    assert.deepEqual(fs.readdirSync(path.join(tmp, 'a')), ['b']);
    assert.deepEqual(fs.readdirSync(path.join(tmp, 'a', 'b')), ['head']);
    assert.deepEqual(fs.readdirSync(dir), []);
    const good = ['a/b.txt', '.github/x.yml', 'a/.hidden', 'x..y/z'];
    assert.deepEqual(run.writeHead('sha', dir, opts(good)), []);
    for (const n of good) assert.equal(fs.readFileSync(path.join(dir, n), 'utf8'), 'x', n);
  } finally { fs.rmSync(tmp, { recursive: true, force: true }); }
});
test('evals: Ctrl+C removes the run\'s own worktree and keeps the record of another worktree whose folder is missing', () => {
  const root = path.join(__dirname, '..');
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'jbmem-evalprune-'));
  const other = path.join(tmp, 'other-tree');
  const own = path.join(tmp, 'work', 'prune-case');
  const gitq = (...a) => spawnSync('git', ['-C', root, ...a], { encoding: 'utf8', timeout: 60000 });
  try {
    const head = gitq('rev-parse', 'HEAD').stdout.trim();
    assert.equal(gitq('worktree', 'add', '--detach', other, head).status, 0);
    fs.rmSync(other, { recursive: true, force: true });
    const code = `const run = require(${JSON.stringify(path.join(__dirname, 'review-evals', 'run.js'))});
run.prepare({ id: 'prune-case', causePr: 1, causeMerge: ${JSON.stringify(head)} }, ${JSON.stringify(path.join(tmp, 'work'))}, { prText: () => ({ title: 't', body: '' }) });
run.stop();`;
    const r = spawnSync(process.execPath, ['-e', code], { encoding: 'utf8', timeout: 120000 });
    assert.equal(r.status, 130, r.stderr);
    assert.equal(fs.existsSync(own), false);
    const list = gitq('worktree', 'list', '--porcelain').stdout.toLowerCase();
    assert.ok(!list.includes('prune-case'), 'own worktree still registered');
    assert.ok(list.includes('other-tree'), 'the other worktree\'s record was dropped');
  } finally {
    // Only this test's own records go (see dropOwnWorktree): the run's worktree stays
    // when the run did not finish its own cleanup (an assertion failed first, or the
    // worktree is locked), and `other` always stays until here.
    dropOwnWorktree(root, own);
    dropOwnWorktree(root, other);
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});
test('tier: a destructuring on the line, a slash-star in a regex and a stray quote do not hide a skip or fake its condition', () => {
  const f = (patch) => t.classify([file('plugins/trailmark/tests/a.test.js', `@@\n+${patch}`)], rules);
  // RS-G-destructline: only the destructuring itself is exempt, not the rest of the line.
  assert.equal(f("const { a } = o; test('x', { skip }, () => {})").tier, 'high');
  assert.equal(f('const { skip, todo } = opts;').tier, 'low');
  // RS-G-regexcomment: a /* with no end after code may be a regex; one that opens the line is a comment.
  const c = f("const re = /a\\/*b/; test('x', { skip: true }, () => {})");
  assert.equal(c.tier, 'high');
  assert.equal(f('/* the docs say { skip: true } here').tier, 'low');
  // RS-G-rawconditional: && inside a string, with a stray quote after it, is not a condition.
  const d = f("t.skip('a && b', /'/)");
  assert.equal(d.tier, 'high');
  assert.equal(d.mustCheck.length, 0);
  // A real condition before a stray quote still counts.
  const e = f("test('x', { skip: WIN && 'no' }, /'/)");
  assert.equal(e.tier, 'low');
  assert.equal(e.mustCheck.length, 1);
});
test('tier: a todo or focus stays high after a stray quote, and a nested destructuring is exempt whole', () => {
  const f = (patch) => t.classify([file('plugins/trailmark/tests/a.test.js', `@@\n+${patch}`)], rules);
  // PR 116, Codex: a condition with a stray quote before test.only or test.todo must not make it a must-check.
  for (const l of ["if (WIN) { const re = /'/; test.only('x', fn); }", "if (WIN) { const re = /'/; test.todo('x'); }"]) {
    const c = f(l);
    assert.equal(c.tier, 'high', l);
    assert.equal(c.mustCheck.length, 0, l);
  }
  // PR 116, Codex: a nested pattern or a default is part of the destructuring.
  for (const l of ['const { a: { skip }, b } = opts;', 'const { skip = {}, todo } = opts;', 'let { a: { b: { todo } } } = opts;']) {
    assert.equal(f(l).tier, 'low', l);
  }
  // What follows the destructuring still counts, and so does an assignment that is a comparison.
  assert.equal(f("const { a: { skip }, b } = opts; test('x', { skip }, fn)").tier, 'high');
  assert.equal(f("const { skip } == 1; test('x', { skip }, fn)").tier, 'high');
  // PR 116, Opus: the first line of a multi-line destructuring is all pattern, and a
  // `skip: true ||` after a stray quote still keeps the line high.
  assert.equal(f('const { skip,').tier, 'low');
  // PR 116, review round 2: a closed comment inside a skip is still taken out when a `/*` with no end, or a stray quote, follows.
  assert.equal(f("test('x', { skip /* flaky */ }, fn); /* see #12").tier, 'high');
  assert.equal(f("test('x', { skip/* flaky */: true }, fn); /* see #12").tier, 'high');
  assert.equal(f("test('x', { skip /* flaky */ }, /'/); /* see #12").tier, 'high');
  // PR 116, round 4: the raw read still guards a mispaired quote or comment earlier on the line,
  // and a constant skip that the raw read leaves unnormalized still keeps the line high.
  assert.equal(f("it's done`); test('x', { skip: true }, fn); f('y')").tier, 'high');
  assert.equal(f("const glob = /src\\/*.js/; test('x', { skip: true }, fn); /* end */ 'x").tier, 'high');
  for (const l of ["test('x', { skip: 'flaky' || WIN }, fn); /* see #12", "test('x', { skip: true /* c */ || WIN }, fn); /* x", "test('x', { skip: `a` || WIN }, fn); /* x"]) {
    assert.equal(f(l).tier, 'high', l);
  }
  // PR 116, review round 3 (automated): stray quotes that pair across the skip must not hide it.
  assert.equal(f("const re = /'/; test('x', { skip: true }, () => [/'/, /'/].map(f))").tier, 'high');
  // PR 116, round 5: the raw half of the constant check (a mispaired quote makes the keep read miss it).
  assert.equal(f("if (WIN) it's test('x', { skip: 1 ? 'a' : b }, fn)").tier, 'high');
  assert.equal(f("if (WIN) it's test('x', { skip: true || WIN }, fn) f('y')").tier, 'high');
  // PR 116, review note: a condition before a `/*` with no end still counts (the strict read stops at it); a todo after it does not.
  const o = f("test('x', { skip: WIN }, fn); /* the docs say skip: true");
  assert.equal(o.tier, 'low');
  assert.equal(o.mustCheck.length, 1);
  assert.equal(f("test('x', { skip: WIN }, fn); /* todo later").tier, 'high');
  // The strict read stops at the `/*`, so a `&&` in the comment is not a condition.
  assert.equal(f("test('x', { skip: true }, fn); /* a && b").tier, 'high');
  // PR 116, Opus round 2: a brace in a string or regex of the pattern must not hide what follows.
  for (const l of ["const { a = '{' } = o; test('x', { skip }, /'/)", "const { a = '{' } = o; test('x', { only }, /'/)", "const { a = /{/ } = o; test('x', { skip }, fn)", "const { a /* { */ } = o; test('x', { skip }, /'/)", 'const { a = /{/ } = o; test(x, { skip }, fn)']) {
    assert.equal(f(l).tier, 'high', l);
  }
  assert.equal(f("test('x', { skip: WIN }, /'/, { skip: true || x })").tier, 'high');
});
test('lens-ok: only JSON with a findings array passes, as `candidates` requires', () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'jbmem-lensok-'));
  try {
    const ok = (body) => {
      const f = path.join(tmp, 'f.json');
      fs.writeFileSync(f, body);
      return spawnSync(process.execPath, [path.join(__dirname, 'review-gate.js'), 'lens-ok', f], { encoding: 'utf8', timeout: 20000 }).status;
    };
    assert.equal(ok('{"findings":[]}'), 0);
    assert.equal(ok('{"findings":[{"title":"x"}],"lens":"a"}'), 0);
    for (const bad of ['', 'not json', '{}', '{"findings":null}', '{"findings":{}}', '[]', 'null', '5', '{"findings":"x"}']) assert.equal(ok(bad), 1, JSON.stringify(bad));
    const gone = spawnSync(process.execPath, [path.join(__dirname, 'review-gate.js'), 'lens-ok', path.join(tmp, 'nope.json')], { encoding: 'utf8', timeout: 20000 });
    assert.equal(gone.status, 1);
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});
// The text of a shell function in a workflow step, from its header to the closing
// brace at the same indent, with the step's 10-space indent removed.
const wfFn = (wf, header, from = 0) => {
  const start = wf.indexOf('          ' + header, from);
  const end = wf.indexOf('\n          }\n', start);
  assert.ok(start > 0 && end > start, `${header} is in the workflow`);
  return { text: wf.slice(start, end + '\n          }'.length).split('\n').map((l) => l.slice(10)).join('\n'), at: start };
};
// Reads a step's stderr as the runner does: every line must sit inside a stop
// block, and a block ends only at its own resume token, so no line is read with
// workflow commands live. Returns each block's text, in order.
const stopBlocks = (err) => {
  const blocks = [];
  let tok = null;
  let cur = [];
  for (const l of err.replace(/\n$/, '').split('\n')) {
    if (tok === null) {
      const m = /^::stop-commands::([0-9a-f]{32})$/.exec(l);
      assert.ok(m, `a line outside a stop block: ${JSON.stringify(l.slice(0, 80))}`);
      tok = m[1];
      cur = [];
    } else if (l === `::${tok}::`) {
      blocks.push(cur.join('\n'));
      tok = null;
    } else cur.push(l);
  }
  assert.equal(tok, null, 'every stop block is closed');
  return blocks;
};
const wfText = () => fs.readFileSync(path.join(__dirname, '..', '.github', 'workflows', 'auto-review.yml'), 'utf8');
// The workflow's tails(). The first RS-G-tailorder test fails when it is missing;
// a no-op stands in for it here, so the worker tests still check that a worker
// itself writes nothing to stderr (the check an older workflow fails).
const tailsText = (wf) => (wf.includes('          tails() { # lens|vote') ? wfFn(wf, 'tails() { # lens|vote').text : 'tails() { :; }');
test('workflow: both review steps print failure text only through one tails(), after wait (RS-G-tailorder)', () => {
  const wf = wfText();
  const lens = wfFn(wf, 'run() { # lens model');
  const vote = wfFn(wf, 'vote() { # verifier');
  const t1 = wfFn(wf, 'tails() { # lens|vote');
  const t2 = wfFn(wf, 'tails() { # lens|vote', t1.at + 1);
  assert.ok(t1.at < lens.at && lens.at < t2.at && t2.at < vote.at, 'each step defines tails() before its worker');
  assert.equal(t1.text, t2.text, 'the two steps print the same way');
  assert.ok(wf.includes('\n          wait\n          tails lens\n          node dev/review-gate.js candidates .review || exit 1\n'), 'the lens step prints after wait');
  assert.ok(wf.includes('\n          for i in $(seq 1 "$VERIFIERS"); do vote "$i" & done\n          wait\n          tails vote\n'), 'the verifier step prints after wait');
  // A worker never writes to the step's stderr itself.
  for (const fn of [lens.text, vote.text]) assert.ok(!/>&2/.test(fn), 'no >&2 in a worker');
});
test('workflow: a lens that gives nothing is asked once more, says why in fixed facts, and still fails on a second empty answer', (t) => {
  if (spawnSync('bash', ['-c', 'true'], { timeout: 20000 }).status !== 0) return t.skip('bash is needed');
  const wf = wfText();
  const fn = wfFn(wf, 'run() { # lens model').text + '\n' + tailsText(wf);
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'jbmem-lensrun-'));
  const sh = (p) => p.replace(/\\/g, '/');
  try {
    fs.mkdirSync(path.join(tmp, '.review'));
    // As the tier step leaves it: only the regression lens, so `candidates` fails on its answer, not on a missing lens.
    fs.writeFileSync(path.join(tmp, '.review', 'tier.json'), JSON.stringify({ lenses: { regression: true, security: false, docs: false } }));
    fs.mkdirSync(path.join(tmp, 'dev'));
    fs.copyFileSync(path.join(__dirname, 'review-gate.js'), path.join(tmp, 'dev', 'review-gate.js'));
    // A stand-in for the one jq call run() makes (jq -r '.result // ""' FILE), so the test needs only bash and node.
    fs.mkdirSync(path.join(tmp, 'bin'));
    // Like jq, it writes a parse error to stderr when the CLI's output is not JSON.
    fs.writeFileSync(path.join(tmp, 'bin', 'jq.cjs'), 'const t = require("fs").readFileSync(process.argv[2], "utf8"); let o = {}; try { if (t.trim()) o = JSON.parse(t); } catch { console.error("jq: parse error (stand-in)"); process.exit(2); } console.log(o.result ?? "");\n');
    fs.writeFileSync(path.join(tmp, 'bin', 'jq'), '#!/bin/bash\nexec node "$(dirname "$0")/jq.cjs" "$3"\n', { mode: 0o755 });
    // The stand-in CLI: the answers it gives, one per call, the last one repeating.
    const stub = path.join(tmp, 'stub.sh');
    fs.writeFileSync(stub, [
      '#!/bin/bash',
      'n=$(cat "$STUB_COUNT" 2>/dev/null || echo 0); n=$((n+1)); echo $n > "$STUB_COUNT"',
      // A failed call prints text that is not JSON, so jq complains too.
      'if [ "$n" -le "$STUB_EMPTY" ]; then echo "cli crashed $n"; echo "boom: transient error $n" >&2; echo "::error title=spoof::from stderr" >&2; exit 1; fi',
      'echo \'{"result":"```json\\n{\\"findings\\":[]}\\n```"}\'',
      '',
    ].join('\n'), { mode: 0o755 });
    const go = (empty) => {
      const count = path.join(tmp, 'count');
      fs.rmSync(count, { force: true });
      fs.rmSync(path.join(tmp, '.review', 'tail-lens-regression.txt'), { force: true });
      // run() alone must leave the step's stderr empty; only tails, after it, prints.
      const script = ['set -uo pipefail', `PR=7 TOOLS=a READ_TOOLS=b DENY_TOOLS=c CLAUDE_BIN="${sh(stub)}"`, fn,
        'run regression m 2> .review/worker-stderr.txt; echo "rc=$?"; tails lens'].join('\n');
      const r = spawnSync('bash', ['-c', script], { cwd: tmp, encoding: 'utf8', timeout: 60000, env: { ...process.env, PATH: sh(path.join(tmp, 'bin')) + path.delimiter + process.env.PATH, STUB_COUNT: sh(count), STUB_EMPTY: String(empty) } });
      return { out: r.stdout, err: r.stderr, worker: fs.readFileSync(path.join(tmp, '.review', 'worker-stderr.txt'), 'utf8'),
        calls: Number(fs.readFileSync(count, 'utf8')), found: fs.readFileSync(path.join(tmp, '.review', 'find-regression.json'), 'utf8') };
    };
    // Empty once: asked again, the second answer is used, and the log says why the first failed.
    const once = go(1);
    assert.match(once.out, /rc=0/);
    assert.equal(once.calls, 2);
    assert.equal(once.worker, '', 'run() wrote nothing to stderr itself');
    // The runner reads stderr for `::command::` lines: all of it sits in one closed stop block.
    const blocks = stopBlocks(once.err);
    assert.equal(blocks.length, 1);
    assert.match(blocks[0], /regression reviewer gave no usable output \(attempt 1 of 2\)/);
    assert.match(blocks[0], /^jq: exit 2, stderr 27 bytes \(jq: parse error\)$/m, "jq's stderr is named with the worker's facts");
    assert.match(blocks[0], /^the CLI: exit 1, stdout 14 bytes \(an unknown message\), stderr 57 bytes \(an unknown message\)$/m);
    assert.doesNotMatch(blocks[0], /boom|spoof|stand-in|crashed/);
    assert.equal(blocks[0], ['the regression reviewer gave no usable output (attempt 1 of 2)', 'the CLI: exit 1, stdout 14 bytes (an unknown message), stderr 57 bytes (an unknown message)', 'jq: exit 2, stderr 27 bytes (jq: parse error)'].join('\n'), 'the block holds the facts and nothing else');
    assert.deepEqual(JSON.parse(once.found), { findings: [] });
    // Empty twice: two calls, no more, and the failure stays so `candidates` fails the job.
    const twice = go(2);
    assert.match(twice.out, /rc=1/);
    assert.equal(twice.calls, 2);
    assert.equal(twice.worker, '');
    assert.match(stopBlocks(twice.err).join('\n'), /\(attempt 2 of 2\)/);
    assert.notEqual(spawnSync(process.execPath, [path.join(tmp, 'dev', 'review-gate.js'), 'candidates', path.join(tmp, '.review')], { encoding: 'utf8', timeout: 20000 }).status, 0);
    // A good first answer: one call and nothing on stderr.
    const fine = go(0);
    assert.match(fine.out, /rc=0/);
    assert.equal(fine.calls, 1);
    assert.equal(fine.worker, '');
    assert.equal(fine.err, '');
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});
// The eval runner (dev/review-evals/run.js) asks a case once more as run() above
// asks a lens. The kinds of answer a try can give, each with what it must count
// as, written here and not taken from the code: the bug is at a.js line 50. `how`
// is how the log must say an unusable one ended.
const evalAnswer = (o) => JSON.stringify({ result: typeof o === 'string' ? o : JSON.stringify(o) });
const evalFinding = (line) => ({ severity: 'blocking', path: 'a.js', line, title: 't', evidence: 'e', repro: 'r' });
const EVAL_KINDS = {
  hit: { raw: evalAnswer({ findings: [evalFinding(50)] }), code: 0, usable: true, caught: true, lines: [50] },
  // The CLI's exit code decides nothing when the answer holds a list, as in the workflow.
  hitexit1: { raw: evalAnswer({ findings: [evalFinding(50)] }), code: 1, usable: true, caught: true, lines: [50] },
  miss: { raw: evalAnswer({ findings: [evalFinding(500)] }), code: 0, usable: true, caught: false, lines: [500] },
  nofindings: { raw: evalAnswer({ findings: [] }), code: 0, usable: true, caught: false, lines: [] },
  nothing: { raw: '', code: 0, how: 'exit 0' },
  emptyresult: { raw: evalAnswer(''), code: 0, how: 'exit 0' },
  prose: { raw: evalAnswer('I found nothing.'), code: 0, how: 'exit 0' },
  nolist: { raw: evalAnswer({ findings: null }), code: 0, how: 'exit 0' },
  // An object with text where the list goes: nothing of it is saved.
  textlist: { raw: evalAnswer({ findings: 'free text', checkedClean: ['free text'] }), code: 0, how: 'exit 0' },
  clierror: { raw: 'cli crashed', code: 1, how: 'exit 1' },
  apierror: { raw: JSON.stringify({ is_error: true, result: 'API Error' }), code: 1, how: 'exit 1' },
  crashed: { raw: '', code: null, signal: 'SIGSEGV', how: 'ended by SIGSEGV' },
  oddsignal: { raw: '', code: null, signal: 'free text', how: 'ended by an unknown signal' },
  noexit: { raw: '', code: null, signal: null, how: 'ended with no exit code' },
  nostart: { raw: '', code: null, error: 'ENOENT', how: 'failed with ENOENT' },
  // Stopped by the runner at the case's time limit: no time is left to ask again.
  stopped: { raw: '', code: null, signal: 'SIGKILL', timedOut: true, how: 'stopped at the time limit' },
  notstopped: { raw: '', code: null, error: 'EPERM', timedOut: true, how: 'stopped at the time limit (EPERM)' },
  // Stopped there after it had written its answer: the answer counts, as it did with one try.
  stoppedhit: { raw: evalAnswer({ findings: [evalFinding(50)] }), code: null, signal: 'SIGKILL', timedOut: true, usable: true, caught: true, lines: [50] },
};
// The line for an unusable answer, when nothing the CLI printed is a text of KNOWN.
const evalSaid = (name, text) => `${name} ${Buffer.byteLength(text)} bytes${text === '' ? '' : ' (an unknown message)'}`;
const evalNo = (n, how, out, err) => `try ${n} of 2 gave no usable answer: ${how}, ${evalSaid('stdout', out)}, ${evalSaid('stderr', err)}`;
test('evals: an unusable answer is asked for once more and a usable one never, for every pair of answers, and only the last answer counts', async () => {
  const run = require('./review-evals/run.js');
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'jbmem-evalpairs-'));
  try {
    const names = Object.keys(EVAL_KINDS);
    let pairs = 0;
    for (const a of names) {
      for (const b of names) {
        const id = `${a}-${b}`;
        const c = { id, causePr: 1, causeMerge: 'HEAD', file: 'a.js', lines: [50] };
        const tries = [EVAL_KINDS[a], EVAL_KINDS[b]];
        let calls = 0;
        const said = [];
        const result = await run.runCase(c, tmp, {}, { prepare: () => {}, unusable: (line) => said.push(line),
          runReviewer: async (x, ws, env, out) => {
            const k = tries[calls++];
            assert.ok(k, `${id}: a third try`);
            assert.deepEqual([x, ws, out], [c, path.join(tmp, id), tmp]);
            fs.writeFileSync(path.join(out, `raw-${id}.json`), k.raw);
            fs.writeFileSync(path.join(out, `err-${id}.txt`), `stderr of try ${calls}\n`);
            return { code: k.code, signal: k.signal, error: k.error, timedOut: k.timedOut };
          } });
        const once = tries[0].usable || tries[0].timedOut;
        const last = once ? tries[0] : tries[1];
        assert.equal(calls, once ? 1 : 2, id);
        assert.deepStrictEqual(result, { id, caught: Boolean(last.caught), noResult: !last.usable, exit: last.code,
          blocking: (last.lines || []).map((line) => ({ path: 'a.js', line, title: 't' })) }, id);
        // Two unusable answers are "no result" (2), whatever the floor.
        for (const floor of [0, 0.5]) assert.equal(run.exitCode([result], floor), !last.usable ? 2 : last.caught || floor === 0 ? 0 : 1, id);
        // An unusable answer saves nothing of what it held.
        const saved = JSON.parse(fs.readFileSync(path.join(tmp, `answer-${id}.json`), 'utf8'));
        assert.deepStrictEqual(saved, last.usable ? { id, noResult: false, findings: last.lines.map(evalFinding) } : { id, noResult: true }, id);
        // Each unusable answer has its line, in order, and a usable one none.
        assert.deepStrictEqual(said, tries.slice(0, calls).flatMap((k, i) => (k.usable ? [] : [evalNo(i + 1, k.how, k.raw, `stderr of try ${i + 1}\n`)])), id);
        pairs++;
      }
    }
    assert.equal(pairs, names.length ** 2);
  } finally { fs.rmSync(tmp, { recursive: true, force: true }); }
});
// Node closes an ended child's handle on the next turn of the event loop. Synchronous tests that
// follow don't give it one, and the file would then end with the handle open (a WARN line).
const childrenClosed = () => new Promise((done) => { setTimeout(done, 10); });
test('evals: the second try gets only the time the first one left, and a real CLI that fails or is not there is asked twice', async () => {
  const run = require('./review-evals/run.js');
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'jbmem-evaltime-'));
  try {
    const go = async (id, env, opts) => {
      const limits = [];
      const said = [];
      const began = performance.now();
      const reviewer = opts.runReviewer || run.runReviewer;
      const result = await run.runCase({ id, causePr: 1, causeMerge: 'HEAD', file: 'a.js', lines: [50] }, tmp, env,
        { prepare: () => fs.mkdirSync(path.join(tmp, id)), unusable: (line) => said.push(line), ...opts, runReviewer: (...a) => { limits.push(a[4]); return reviewer(...a); } });
      return { limits, result, said, took: performance.now() - began };
    };
    const timers = () => process.getActiveResourcesInfo().filter((r) => r === 'Timeout').length;
    const timersBefore = timers();
    // The files under `tmp` this process holds open, where the system lists them (Linux).
    const inTmp = fs.realpathSync(tmp) + path.sep;
    const openFiles = () => (fs.existsSync('/proc/self/fd') ? fs.readdirSync('/proc/self/fd') : [])
      .map((n) => { try { return fs.readlinkSync(`/proc/self/fd/${n}`); } catch { return ''; } }).filter((f) => f.startsWith(inTmp));
    const slow = async (c, ws, env, out) => {
      await new Promise((done) => { setTimeout(done, 300); });
      fs.writeFileSync(path.join(out, `raw-${c.id}.json`), '');
      return { code: 0 };
    };
    const shared = await go('shared', {}, { runReviewer: slow, limitMs: 60000 });
    assert.equal(shared.limits.length, 2);
    // A timer may end 1 ms early, so 290 stands for the 300 ms the first try took.
    assert.ok(shared.limits[0] <= 60000 && shared.limits[1] <= shared.limits[0] - 290, String(shared.limits));
    // And no more than that is taken off: the whole case took at least the 290 of the second try longer.
    assert.ok(shared.limits[1] >= shared.limits[0] - (shared.took - 290), `${shared.limits} ${shared.took}`);
    // The stand-in leaves no err-<id>.txt: that is said, and changes nothing else.
    assert.deepStrictEqual(shared.said, [1, 2].map((n) => `try ${n} of 2 gave no usable answer: exit 0, stdout 0 bytes, stderr not read (ENOENT)`));
    assert.deepStrictEqual(shared.result, { id: 'shared', caught: false, noResult: true, exit: 0, blocking: [] });
    // With no limit given, the case has 25 minutes, as the workflow's step does.
    const full = await go('full', {}, { runReviewer: slow });
    assert.ok(full.limits[0] <= 25 * 60000 && full.limits[0] > 24 * 60000, String(full.limits));
    assert.match(wfText(), /- name: Find problems, one reviewer per lens, in parallel\n {8}timeout-minutes: 25\n/);
    const args = { MODEL_REGRESSION: 'm', TOOLS: 't', READ_TOOLS: 'r', DENY_TOOLS: 'd' };
    // Node refuses the CLI's options, so it stands for a CLI that fails: exit 9 and a line on stderr.
    const fails = await go('fails', { ...args, CLAUDE_BIN: process.execPath }, {});
    assert.deepEqual([fails.limits.length, fails.result.noResult, fails.result.caught, fails.result.exit], [2, true, false, 9]);
    const printed = fs.readFileSync(path.join(tmp, 'err-fails.txt'), 'utf8');
    assert.match(printed, /bad option: --model/);
    assert.deepStrictEqual(fails.said, [1, 2].map((n) => evalNo(n, 'exit 9', '', printed)));
    const gone = await go('gone', { ...args, CLAUDE_BIN: path.join(tmp, 'no-such-cli') }, {});
    assert.deepEqual([gone.limits.length, gone.result.noResult, gone.result.caught, gone.result.exit], [2, true, false, null]);
    assert.deepStrictEqual(gone.said, [1, 2].map((n) => evalNo(n, 'failed with ENOENT', '', '')));
    // A path through a file: Node throws that error on Linux and macOS, where it sends the one above as an event.
    const thrown = await go('thrown', { ...args, CLAUDE_BIN: path.join(tmp, 'raw-gone.json', 'cli') }, {});
    assert.deepStrictEqual([thrown.limits.length, thrown.result], [2, { id: 'thrown', caught: false, noResult: true, exit: null, blocking: [] }]);
    const code = process.platform === 'win32' ? 'ENOENT' : 'ENOTDIR';
    assert.deepStrictEqual(thrown.said, [1, 2].map((n) => evalNo(n, `failed with ${code}`, '', '')));
    await childrenClosed();
    // No try leaves its timer running, which would act on a CLI that is gone.
    assert.equal(timers(), timersBefore);
    // Neither a CLI that failed nor one that is not there leaves a file open. The control: an open one is seen.
    assert.deepEqual(openFiles(), []);
    const fd = fs.openSync(path.join(tmp, 'raw-gone.json'), 'r');
    try { assert.equal(openFiles().length, fs.existsSync('/proc/self/fd') ? 1 : 0); } finally { fs.closeSync(fd); }
  } finally { fs.rmSync(tmp, { recursive: true, force: true }); }
});
test('evals: a reviewer stopped at the time limit is not asked again', async (t) => {
  if (process.platform === 'win32') return t.skip('the stand-in CLI is a shell script');
  const run = require('./review-evals/run.js');
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'jbmem-evalstop-'));
  try {
    const cli = path.join(tmp, 'cli');
    fs.writeFileSync(cli, '#!/bin/sh\nexec sleep 60\n', { mode: 0o755 });
    let calls = 0;
    const said = [];
    const go = (id) => run.runCase({ id, causePr: 1, causeMerge: 'HEAD', file: 'a.js', lines: [50] }, tmp, { CLAUDE_BIN: cli, MODEL_REGRESSION: 'm', TOOLS: 't', READ_TOOLS: 'r', DENY_TOOLS: 'd' },
      { prepare: () => fs.mkdirSync(path.join(tmp, id)), limitMs: 500, unusable: (line) => said.push(line), runReviewer: (...a) => { calls++; return run.runReviewer(...a); } });
    const began = performance.now();
    const r = await go('stop');
    assert.ok(performance.now() - began < 30000, 'the limit ended it, not the sleep');
    assert.equal(calls, 1);
    assert.deepStrictEqual(r, { id: 'stop', caught: false, noResult: true, exit: null, blocking: [] });
    assert.deepStrictEqual(said.splice(0), [evalNo(1, 'stopped at the time limit', '', '')]);
    // A stop that fails gives `error` while the CLI still runs, and `exit` when it ends later: one try all
    // the same, and its files are closed once (a second close would throw here, outside the test's own code).
    const { ChildProcess } = require('child_process');
    const { kill } = ChildProcess.prototype;
    const left = [];
    ChildProcess.prototype.kill = function () { left.push(this); this.emit('error', Object.assign(new Error('kill EPERM'), { code: 'EPERM' })); return false; };
    let late;
    try { late = await go('late'); } finally {
      ChildProcess.prototype.kill = kill;
      await Promise.all(left.map((p) => new Promise((done) => { p.once('exit', done); p.kill('SIGKILL'); })));
    }
    assert.deepEqual([calls, left.length], [2, 1]);
    assert.deepStrictEqual(late, { id: 'late', caught: false, noResult: true, exit: null, blocking: [] });
    assert.deepStrictEqual(said, [evalNo(1, 'stopped at the time limit (EPERM)', '', '')]);
    await childrenClosed();
  } finally { fs.rmSync(tmp, { recursive: true, force: true }); }
});
test('evals: the tries are those of the workflow\'s run()', () => {
  const { TRIES } = require('./review-evals/run.js');
  const fn = wfFn(wfText(), 'run() { # lens model').text;
  const tries = fn.match(/for attempt in ([\d ]+); do/)[1].split(' ');
  assert.deepEqual(tries, Array.from({ length: TRIES }, (_, i) => String(i + 1)));
  assert.ok(fn.includes(`(attempt $attempt of ${TRIES})"\n`));
});
// What output() says about `text`, which it is handed as run.js hands it a file's bytes.
const outputOf = (text, name = 'stderr') => {
  const buf = Buffer.from(text);
  return require('./review-evals/run.js').output(name, buf.length, (at, length) => buf.subarray(at, at + length));
};
test('evals: an output is given as its size and the known messages in it, and any other text only as an unknown message', () => {
  const { KNOWN, STOPS } = require('./review-evals/run.js');
  // The list, written out once more: the cases below take their texts from it.
  assert.deepEqual(KNOWN, ['"subtype":"error_max_turns"', '"api_error":"no_credential"', '"api_error":"connection_failed"', ...[400, 401, 403, 404, 429, 500, 529].map((n) => `"api_error_status":${n}`),
    'Not logged in', 'Invalid API key', 'Credit balance is too low', 'Prompt is too long', 'issue with the selected model', 'Request rejected (429)', 'error: unknown option',
    '"subtype":"error_during_execution"', 'hit your session limit', 'hit your weekly limit', 'hit your Opus limit', 'temporarily limiting requests',
    'OAuth token revoked', 'OAuth session expired', 'Login expired', 'Request timed out', 'Unable to connect to API']);
  // Each text that can be printed is one plain line that the runner reads no command in.
  for (const k of [...KNOWN, ...STOPS]) assert.match(k, /^(?!.*::)[!-~][ -~]*[!-~]$/, k);
  assert.equal(new Set(KNOWN).size, KNOWN.length);
  const bytes = (s) => Buffer.byteLength(s);
  assert.equal(outputOf(''), 'stderr 0 bytes');
  assert.equal(outputOf('', 'stdout'), 'stdout 0 bytes');
  for (const blank of [' ', '\n', '\r\n \t\n']) assert.equal(outputOf(blank), `stderr ${bytes(blank)} bytes (blank)`);
  for (const other of ['x', 'some text\n', 'a\nb\n', String.fromCharCode(0), String.fromCharCode(0xe9)]) {
    assert.equal(outputOf(other), `stderr ${bytes(other)} bytes (an unknown message)`);
  }
  // No text of the list is a part of another, so that each case below has one answer.
  for (const a of KNOWN) for (const b of KNOWN) assert.ok(a === b || !a.includes(b), `${a} holds ${b}`);
  for (const k of KNOWN) {
    // Alone, and with other text on its line: the text of the list is shown and the rest of the line is not.
    for (const s of [k, `${k}\n`, `\r\n${k}\r\n\n`, `before ${k} after`, `{"a":1,${k},"b":2}`, `${k} ${k}\n${k}`]) assert.equal(outputOf(s), `stderr ${bytes(s)} bytes (${k})`, s);
    // Text on a line of its own is said as well.
    for (const s of [`${k}\nmore`, `more\n${k}`, `${k}\rmore`]) assert.equal(outputOf(s), `stderr ${bytes(s)} bytes (${k}, an unknown message)`, s);
    // One edit away it is unknown: a character left out, put in or changed at every place, and other capitals.
    const near = [k.toUpperCase(), k.toLowerCase()].filter((s) => s !== k);
    for (let i = 0; i < k.length; i++) {
      near.push(k.slice(0, i) + k.slice(i + 1), `${k.slice(0, i)}${k[i] === '~' ? '#' : '~'}${k.slice(i + 1)}`);
      if (i > 0) near.push(`${k.slice(0, i)}~${k.slice(i)}`, `${k.slice(0, i)}\n${k.slice(i)}`);
    }
    for (const s of near) if (!s.includes(k)) assert.equal(outputOf(s), `stderr ${bytes(s)} bytes (an unknown message)`, s);
  }
  // All of them are said in the order of the list, whatever the order they came in.
  const all = [...KNOWN].reverse().join('\n');
  assert.equal(outputOf(all), `stderr ${bytes(all)} bytes (${KNOWN.join(', ')})`);
});
test('evals: each output the real CLI gave when it could not answer is named by the known messages in it', async () => {
  const run = require('./review-evals/run.js');
  const { outputs } = JSON.parse(fs.readFileSync(path.join(__dirname, 'review-evals', 'cli-outputs.json'), 'utf8'));
  const status = (n) => `"api_error_status":${n}`;
  // Written from the outputs, by name: [what stdout holds, what stderr holds].
  const want = {
    nologin: [['"api_error":"no_credential"', 'Not logged in'], []],
    badtoken: [[status(401), 'Not logged in'], []],
    badkey: [[status(401), 'Invalid API key'], []],
    badopt: [[], ['error: unknown option']],
    s400long: [[status(400), 'Prompt is too long'], []],
    s400credit: [[status(400), 'Credit balance is too low'], []],
    s401: [[status(401), 'Invalid API key'], []],
    s403: [[status(403)], []],
    s404: [[status(404), 'issue with the selected model'], []],
    s429: [[status(429), 'Request rejected (429)'], []],
    s500: [[status(500)], []],
    s529: [[status(529)], []],
    drop: [['"api_error":"connection_failed"'], []],
    refused: [['"api_error":"connection_failed"'], []],
    turns: [['"subtype":"error_max_turns"'], []],
  };
  assert.deepEqual(outputs.map((o) => o.name).sort(), Object.keys(want).sort());
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'jbmem-evalreal-'));
  try {
    for (const o of outputs) {
      const said = [];
      const result = await run.runCase({ id: o.name, causePr: 1, causeMerge: 'HEAD', file: 'a.js', lines: [50] }, tmp, {}, { prepare: () => {}, unusable: (line) => said.push(line),
        runReviewer: async (c, ws, env, out) => {
          fs.writeFileSync(path.join(out, `raw-${c.id}.json`), o.stdout);
          fs.writeFileSync(path.join(out, `err-${c.id}.txt`), o.stderr);
          return { code: o.exit, signal: null };
        } });
      assert.equal(result.noResult, true, o.name);
      const part = (name, text, known) => `${name} ${Buffer.byteLength(text)} bytes${known.length ? ` (${known.join(', ')})` : ''}`;
      assert.deepStrictEqual(said, [1, 2].map((n) => `try ${n} of 2 gave no usable answer: exit 1, ${part('stdout', o.stdout, want[o.name][0])}, ${part('stderr', o.stderr, want[o.name][1])}`), o.name);
    }
  } finally { fs.rmSync(tmp, { recursive: true, force: true }); }
});
test('evals: of an output over 2 MiB only the first and last 1 MiB are read, and that is said', async () => {
  const { END, KNOWN } = require('./review-evals/run.js');
  const run = require('./review-evals/run.js');
  assert.equal(END, 1 << 20);
  const [a, b] = [KNOWN[0], KNOWN[1]];
  const line = 'a line of text\n';
  const fill = (n) => line.repeat(Math.ceil(n / line.length)).slice(0, n);
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'jbmem-evalbig-'));
  try {
    // Through the file, as a case reads it.
    const said = async (text) => {
      const lines = [];
      await run.runCase({ id: 'big', causePr: 1, causeMerge: 'HEAD', file: 'a.js', lines: [50] }, tmp, {}, { prepare: () => {}, unusable: (l) => lines.push(l), runReviewer: async (c, ws, env, out) => {
        fs.writeFileSync(path.join(out, 'raw-big.json'), '');
        fs.writeFileSync(path.join(out, 'err-big.txt'), text);
        return { code: 1, timedOut: true };
      } });
      assert.equal(lines.length, 1);
      return lines[0].replace('try 1 of 2 gave no usable answer: stopped at the time limit, stdout 0 bytes, ', '');
    };
    // At the limit all of it is read, the middle included.
    const at = (size, place, k) => { const s = fill(size); return s.slice(0, place) + k + s.slice(place + k.length); };
    assert.equal(await said(at(2 * END, END - 5, a)), `stderr ${2 * END} bytes (${a}, an unknown message)`);
    // One byte past it only the ends are: a text in the last bytes of the first part and one in the first bytes of
    // the last part are found, and one that crosses the end of either part is not.
    const over = (place) => said(at(2 * END + 1, place, a));
    const first = 'its first and last 1 MiB: ';
    assert.equal(await over(END - a.length), `stderr ${2 * END + 1} bytes (${first}${a}, an unknown message)`);
    assert.equal(await over(END + 1), `stderr ${2 * END + 1} bytes (${first}${a}, an unknown message)`);
    assert.equal(await over(END - a.length + 1), `stderr ${2 * END + 1} bytes (${first}an unknown message)`);
    assert.equal(await over(END), `stderr ${2 * END + 1} bytes (${first}an unknown message)`);
    // The two parts are not read as one text: a known message half at the end of the first and half at the start of the last.
    const apart = fill(2 * END + 1).split('');
    apart.splice(END - 5, 5, ...a.slice(0, 5));
    apart.splice(END + 1, a.length - 5, ...a.slice(5));
    assert.equal(await said(apart.join('')), `stderr ${2 * END + 1} bytes (${first}an unknown message)`);
    // One at each end of a long text, which does not hold the run up.
    const long = `${a}\n${fill(64 << 20)}\n${b}`;
    const began = performance.now();
    assert.equal(await said(long), `stderr ${long.length} bytes (${first}${a}, ${b}, an unknown message)`);
    assert.ok(performance.now() - began < 5000, `took ${performance.now() - began} ms`);
  } finally { fs.rmSync(tmp, { recursive: true, force: true }); }
});
test('evals: why a case stopped is a text of run.js, how a program ended, or the error\'s kind and line, and never the error\'s own message', () => {
  const run = require('./review-evals/run.js');
  const { why } = run;
  const thrown = (f) => { try { f(); } catch (e) { return e; } return assert.fail('nothing was thrown'); };
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'jbmem-evalwhy-'));
  try {
    const work = path.join(tmp, 'work');
    const text = () => ({ title: 't', body: '' });
    // Each error run.js makes itself, from the step that makes it, with what the message holds beside the fixed text.
    fs.mkdirSync(path.join(work, 'there'), { recursive: true });
    const there = thrown(() => run.prepare({ id: 'there', causePr: 1, causeMerge: 'HEAD' }, work, { prText: text }));
    assert.ok(there.message.endsWith(`: ${path.join(work, 'there')}`));
    assert.equal(why(there), 'the case\'s folder is already there; if an earlier run left it, remove it with git worktree remove --force (or, when git says it is not a working tree, delete the folder)');
    assert.equal(why(thrown(() => run.checkId({ id: 'free text' }))), 'bad case id');
    assert.equal(why(thrown(() => run.writeHead('sha', path.join(tmp, 'head'), { lsTree: () => `100644 blob ${H}\tfree:text\0`, blob: () => Buffer.from('') }))), 'unsafe path');
    const refused = thrown(() => run.prepare({ id: 'refused', causePr: 1, causeMerge: '0'.repeat(40) }, work, { prText: text }));
    run.dropWorktree(path.join(work, 'refused'));
    assert.ok(refused.cause.stderr.length > 0, 'the control: git did print its reason');
    assert.equal(why(refused), `git worktree failed: exit 128, stderr ${Buffer.byteLength(refused.cause.stderr)} bytes (an unknown message)`);
    for (const command of ['ls-tree', 'cat-file', 'diff', 'log']) assert.equal(why(new Error(`git ${command} failed`)), `git ${command} failed`);
    for (const name of ['REVIEW.md', '.review']) {
      const ws = path.join(tmp, `link-${name}`);
      fs.mkdirSync(ws);
      // A junction needs no privilege on Windows; lstat() calls it a link for either name.
      fs.symlinkSync(work, path.join(ws, name), 'junction');
      assert.equal(why(thrown(() => run.noLinks(ws))), `${name} is a link`);
    }
    const { PATH } = process.env;
    let noGh;
    process.env.PATH = '';
    try { noGh = thrown(() => run.prText({ causePr: 1 })); } finally { process.env.PATH = PATH; }
    assert.equal(why(noGh), 'no PR text: failed with ENOENT, stderr 0 bytes');
    // A program that ended in each way, as execFileSync gives it.
    const failing = (opts, ...a) => thrown(() => require('node:child_process').execFileSync(process.execPath, ['-e', ...a], { stdio: 'pipe', ...opts }));
    assert.equal(why(failing({}, 'process.stderr.write("free text"); process.exitCode = 4')), 'exit 4, stderr 9 bytes (an unknown message)');
    assert.equal(why(failing({ encoding: 'utf8' }, 'process.stderr.write("Not logged in"); process.exitCode = 4')), 'exit 4, stderr 13 bytes (Not logged in)');
    assert.equal(why(failing({ timeout: 300 }, 'setInterval(() => {}, 1000)')), 'stopped at the time limit, stderr 0 bytes');
    assert.equal(why(failing({ maxBuffer: 10 }, 'process.stdout.write("free text".repeat(100))')), 'failed with ENOBUFS, stderr 0 bytes');
    if (process.platform !== 'win32') assert.equal(why(failing({}, 'process.kill(process.pid, "SIGKILL")')), 'ended by SIGKILL, stderr 0 bytes');
    // Any other error: its code when that is one of the system's, else its kind when that is one of JavaScript's.
    const made = (o, message = 'free text') => { const e = Object.assign(new Error(message), o); e.stack = `${e.name}: ${message}\n    at f (/x/other.js:7:1)\n    at g (/x/run.js:41:9)\n    at h (/x/run.js:52:9)`; return e; };
    const at = ' at line 41 of run.js';
    for (const [o, want] of [[{ code: 'ENOENT' }, 'ENOENT'], [{ code: 'EACCES', name: 'TypeError' }, 'EACCES'], [{ code: 'free text' }, 'an unknown error'], [{ code: 'toString' }, 'an unknown error'],
      [{ code: 5 }, 'an unknown error'], [{ code: 'free text', name: 'SyntaxError' }, 'SyntaxError'], [{ name: 'free text' }, 'an unknown error'], [{}, 'an unknown error'],
      [{ code: 'ERR_FREE_TEXT' }, 'an unknown error'], ...['ERR_FS_EISDIR', 'ERR_FS_FILE_TOO_LARGE', 'ERR_STRING_TOO_LONG'].map((c) => [{ code: c }, c]),
      ...['TypeError', 'SyntaxError', 'RangeError', 'ReferenceError'].map((name) => [{ name }, name])]) {
      assert.equal(why(made(o)), want + at, JSON.stringify(o));
      // A text of STOPS counts only where run.js puts it, at the start.
      assert.equal(why(made(o, 'free no PR text')), want + at);
    }
    // Digits in the message are not taken for a line, also when it looks like a line of the stack.
    for (const message of ['at /x/run.js:123456:7', 'free\n    at g (/x/run.js:98765:4)\n', '']) assert.equal(why(made({ code: 'ENOENT' }, message)), `ENOENT${at}`);
    // With no line of run.js in the stack, or no stack that begins with the message, none is said.
    assert.equal(why(Object.assign(new Error('free text'), { stack: 'Error: free text\n    at f (/x/other.js:7:1)' })), 'an unknown error');
    assert.equal(why(Object.assign(new Error('free text'), { stack: 'Error: free\n    at g (/x/run.js:98765:4)' })), 'an unknown error');
    // What is thrown and is no Error gives nothing of itself.
    for (const odd of ['free text', undefined, null, 5, { message: 'x', stack: 'x\n    at g (/x/run.js:98765:4)' }, { message: 'no PR text', status: 1, stderr: 'free text' }]) assert.equal(why(odd), 'an unknown error');
    assert.equal(why(Object.assign(new Error(''), { stack: undefined })), 'an unknown error');
    // A real one from run.js: a finding that is null, as in the saved-answer test above.
    assert.match(why(thrown(() => run.caught({ lines: [] }, [null]))), /^TypeError at line \d+ of run\.js$/);
  } finally { fs.rmSync(tmp, { recursive: true, force: true }); }
});
// The secrets a failed step may print, made up and built here, so that no token-shaped text is in this file: one
// the environment holds, two known by their shape only, and one nothing knows.
const LEAK_ENV = 'q7' + 'ZxW3vB9kLmN4pRtY'.repeat(3);
const LEAK_SECRETS = { held: LEAK_ENV, claude: 'sk-' + 'ant-' + 'oat01-Kd8Jf5Hs2Lq9Wm3Xc7Vb1Nz', github: 'gh' + 'p_' + 'Ty6Uj8Ik3Ol5Pz9Aq2Sw4De7Fr1Gt', unknown: 'u9Tz4Pe6Ry1Qx8Gw5Mk2Jh7Bf3Cv' };
// Each secret in every form named in PR #217, and some of their neighbors. The pieces are of 4 characters.
const leakForms = () => {
  const names = Object.keys(LEAK_SECRETS);
  const out = [];
  names.forEach((name, i) => {
    const s = LEAK_SECRETS[name];
    const next = LEAK_SECRETS[names[(i + 1) % names.length]];
    const pieces = s.match(/.{1,4}/g);
    const half = Math.floor(s.length / 2);
    const percent = [...Buffer.from(s)].map((b) => `%${b.toString(16).toUpperCase().padStart(2, '0')}`).join('');
    const known = 'Invalid API key';
    const forms = { whole: s, base64: Buffer.from(s).toString('base64'), base64url: Buffer.from(`?>${s}`).toString('base64url'), hex: Buffer.from(s).toString('hex'),
      hexupper: Buffer.from(s).toString('hex').toUpperCase(), percent, reversed: [...s].reverse().join(''), dashes: pieces.join('-'), dots: pieces.join('.'), blanks: pieces.join(' '), lines: pieces.join('\n'), crlf: pieces.join('\r\n'),
      first11: s.slice(0, 11), middle11: s.slice(half - 5, half + 6), last11: s.slice(-11), inside: s.slice(0, half) + next + s.slice(half), row: s + next, twice: s + s,
      withknown: `${known}${s}` };
    // `mark` is the part that must not show: a known message in front of a secret is shown, from the list.
    for (const [form, text] of Object.entries(forms)) out.push({ id: `${name}-${form}`, text, known: form === 'withknown', mark: form === 'withknown' ? s : text });
  });
  return out;
};
// True when any 4 characters in a row of `form` are in `text`, white space aside.
const traces = (text, form) => Array.from({ length: form.length - 3 }, (_, i) => form.slice(i, i + 4)).some((p) => !/\s/.test(p) && text.includes(p));
test('evals: no form of a secret in what the CLI, git, gh or an error said is in a case\'s result, its lines, its saved answer or on stderr', async () => {
  const run = require('./review-evals/run.js');
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'jbmem-evalleak-'));
  const forms = leakForms();
  assert.equal(forms.length, 4 * 19);
  assert.ok(traces('a Zx9k b', 'xZx9k') && !traces('a Zx9 b', 'xZx9k') && !traces('a 9k\nb', '9k\nb'), 'the check itself');
  const printed = [];
  const { error } = console;
  console.error = (m) => printed.push(String(m));
  try {
    const raw = (o) => (x, out) => { fs.writeFileSync(path.join(out, `raw-${x.id}.json`), o.stdout || ''); fs.writeFileSync(path.join(out, `err-${x.id}.txt`), o.stderr || ''); return { code: 1, signal: null }; };
    const said = (name, text, known) => `${name} ${Buffer.byteLength(text)} bytes${text === '' ? '' : ` (${known ? 'Invalid API key' : 'an unknown message'})`}`;
    const line = (n, o, known) => `try ${n} of 2 gave no usable answer: exit 1, ${said('stdout', o.stdout || '', known)}, ${said('stderr', o.stderr || '', known)}`;
    let checked = 0;
    for (const { id, text, known, mark } of forms) {
      const c = { id, causePr: 1, causeMerge: 'HEAD', file: 'a.js', lines: [50] };
      const lines = [];
      const go = async (opts) => {
        lines.length = 0;
        printed.length = 0;
        const result = await run.runCase(c, tmp, { A_TOKEN: LEAK_ENV, ...opts.env }, { prepare: () => {}, unusable: (l) => lines.push(l), ...opts });
        const saved = path.join(tmp, `answer-${id}.json`);
        const answer = fs.existsSync(saved) ? fs.readFileSync(saved, 'utf8') : '';
        assert.ok(!traces([JSON.stringify(result), ...lines, answer, ...printed].join('\n'), mark), `${id}: ${JSON.stringify([result, lines, answer, printed])}`);
        assert.deepEqual(printed, [], id);
        checked++;
        return { result, answer: answer && JSON.parse(answer) };
      };
      // What the CLI printed, in each place it can stand, on both tries.
      for (const o of [{ stderr: text }, { stderr: `error: ${text}\n` }, { stdout: text }, { stdout: JSON.stringify({ is_error: true, result: text }) }, { stdout: evalAnswer(text) },
        { stdout: evalAnswer({ findings: text, checkedClean: [text], other: text }) }, { stdout: evalAnswer({ findings: { a: text } }) }, { stdout: evalAnswer([text]) }, { stdout: text, stderr: text }]) {
        const r = await go({ runReviewer: async (x, ws, env, out) => raw(o)(x, out) });
        assert.deepStrictEqual(lines, [1, 2].map((n) => line(n, o, known)), id);
        assert.deepStrictEqual(r, { result: { id, caught: false, noResult: true, exit: 1, blocking: [] }, answer: { id, noResult: true } }, id);
        // The control: the form is there, in the file that stays on the machine.
        const kept = ['raw', 'err'].map((f) => fs.readFileSync(path.join(tmp, `${f}-${id}.${f === 'raw' ? 'json' : 'txt'}`), 'utf8')).join('\n');
        assert.ok(traces(kept, mark), id);
      }
      // A first answer that held it, and a good second one.
      const second = await go({ runReviewer: (() => { let n = 0; return async (x, ws, env, out) => { raw(n++ ? { stdout: EVAL_KINDS.hit.raw } : { stdout: evalAnswer({ findings: text }), stderr: text })(x, out); return { code: 0 }; }; })() });
      assert.equal(second.result.caught, true, id);
      assert.equal(lines.length, 1, id);
      // A CLI whose own path holds it: the message of a real start error has that path.
      await go({ env: { CLAUDE_BIN: path.join(tmp, 'none', text), MODEL_REGRESSION: 'm', TOOLS: 't', READ_TOOLS: 'r', DENY_TOOLS: 'd' }, runReviewer: (x, ws, env, out, limit) => run.runReviewer(x, tmp, env, out, limit) });
      for (const [i, l] of lines.entries()) assert.match(l, new RegExp(`^try ${i + 1} of 2 gave no usable answer: failed with (E[A-Z]+|an unknown error), stdout 0 bytes, stderr 0 bytes$`));
      assert.equal(lines.length, 2, id);
      // An error before the CLI starts: one of a program that printed it, and one that holds it in every field.
      // Each is made inside the call, so that its stack has a line of run.js.
      const failed = () => Object.assign(new Error(`Command failed: x\n${text}`), { status: 1, signal: null, stderr: text });
      for (const [make, want] of [[() => new Error('no PR text for #1', { cause: failed() }), `no PR text: exit 1, ${said('stderr', text, known)}`], [failed, `exit 1, ${said('stderr', text, known)}`],
        [() => Object.assign(new Error(text), { code: text, name: text, path: text }), 'an unknown error at line N of run.js'], [() => new SyntaxError(`Unexpected token, "${text}" is not valid JSON`), 'SyntaxError at line N of run.js']]) {
        const r = await go({ prepare: () => { throw make(); } });
        assert.deepStrictEqual(r, { result: { id, caught: false, noResult: true, error: r.result.error }, answer: '' }, id);
        assert.equal(r.result.error.replace(/ at line \d+ of/, ' at line N of'), want, id);
      }
    }
    assert.equal(checked, forms.length * 15);
    await childrenClosed();
    // A worktree that can't be removed, at the end of a case and on Ctrl+C: the error of each holds the form.
    const { rmSync } = fs;
    const { exit } = process;
    for (const { id, text } of forms) {
      const ws = path.join(tmp, `ws-${id}`);
      const refuse = (p, o) => { if (p === ws) throw Object.assign(new Error(`EBUSY: resource busy or locked, rm '${text}'`), { code: 'EBUSY', path: text }); return rmSync(p, o); };
      printed.length = 0;
      const exits = [];
      try {
        fs.rmSync = refuse;
        process.exit = (code) => { exits.push(code); };
        const r = await run.runCase({ id: `ws-${id}`, causePr: 1, causeMerge: 'HEAD', file: 'a.js', lines: [50] }, tmp, {}, { prepare: () => { run.live.add(ws); throw new Error('no PR text'); } });
        assert.deepStrictEqual(r, { id: `ws-${id}`, caught: false, noResult: true, error: 'no PR text' }, id);
        run.stop();
      } finally {
        fs.rmSync = rmSync;
        process.exit = exit;
        run.live.delete(ws);
      }
      assert.deepEqual(exits, [130], id);
      assert.deepEqual(printed.map((m) => m.replace(/ at line \d+ of/, ' at line N of')), Array(2).fill(`worktree ${ws} not removed: EBUSY at line N of run.js`), id);
    }
  } finally {
    console.error = error;
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});
// Runs dev/review-evals/run.js as the workflow does, in a process of its own, in
// a small repo with a copy of it, on cases whose cause merge is that repo's last
// commit. `plan` gives each case its tries in order: each a kind above or
// `{ raw, code }`, and what the CLI writes to stderr. `opts.gh` and `opts.git` give
// a case's id what `gh pr view` or `git worktree add` prints for it before it
// fails. gh, git and the CLI are stand-ins that check every argument they get
// (git's only passes the rest on). `opts.setup` gets the work folder before the run.
// `opts.mode`: with 'lost', stderr goes to a reader that ends after its first line,
// with 'slow' stdout to one that waits a second first, with 'gone' stdout to one
// that has left. With 'nosummary' the step summary's file can't be written.
const EVAL_ENV = { MODEL_REGRESSION: 'the-model', TOOLS: 'Read', READ_TOOLS: 'Read(./**)', DENY_TOOLS: 'Bash,Read(//proc/**)' };
const evalRun = (plan, opts = {}) => {
  const run = require('./review-evals/run.js');
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'jbmem-evalrun-'));
  const at = (name) => path.join(tmp, name);
  const read = (name) => (fs.existsSync(at(name)) ? fs.readFileSync(at(name), 'utf8') : null);
  const sh = (name, text) => fs.writeFileSync(at(name), `#!/bin/sh\n${text}\n`, { mode: 0o755 });
  try {
    const root = at('repo');
    fs.mkdirSync(path.join(root, 'dev', 'review-evals'), { recursive: true });
    for (const f of ['dev/review-evals/run.js', 'dev/review-gate.js', 'dev/tier.js', 'dev/risk-tiers.json', 'REVIEW.md']) fs.copyFileSync(path.join(__dirname, '..', f), path.join(root, f));
    const git = (...a) => { const r = spawnSync('git', ['-C', root, '-c', 'user.name=t', '-c', 'user.email=t@example.com', '-c', 'commit.gpgsign=false', ...a], { encoding: 'utf8', timeout: 30000 }); assert.equal(r.status, 0, r.stderr); return r.stdout.trim(); };
    git('init', '-q');
    // One file in the commits: run.js asks git for each one of a case.
    for (const text of ['x\n', 'y\n']) {
      fs.writeFileSync(path.join(root, 'a.js'), text);
      git('add', 'a.js');
      git('commit', '-q', '-m', 'a change');
    }
    const head = git('rev-parse', 'HEAD');
    const ids = Object.keys(plan);
    for (const d of ['bin', 'gh', 'git', 'cli', 'work']) fs.mkdirSync(at(d));
    fs.writeFileSync(at('cases.json'), opts.cases || JSON.stringify({ cases: ids.map((id, i) => ({ id, causePr: i + 1, causeMerge: head, file: 'a.js', lines: [50] })) }));
    ids.forEach((id, i) => {
      fs.writeFileSync(at(`cli/${id}.args`), run.reviewerArgs(EVAL_ENV, run.reviewerPrompt('regression', i + 1)).join('\n') + '\n');
      plan[id].forEach(([kind, err], n) => {
        const k = typeof kind === 'string' ? EVAL_KINDS[kind] : kind;
        for (const [what, text] of Object.entries({ out: k.raw, err, code: String(k.code) })) fs.writeFileSync(at(`cli/${id}.${n + 1}.${what}`), text);
      });
    });
    for (const [id, o] of Object.entries(opts.gh || {})) {
      const n = ids.indexOf(id) + 1;
      fs.writeFileSync(at(`gh/${n}.out`), o.out || '');
      fs.writeFileSync(at(`gh/${n}.err`), o.err || '');
      fs.writeFileSync(at(`gh/${n}`), String(o.code || 0));
    }
    for (const [id, text] of Object.entries(opts.git || {})) fs.writeFileSync(at(`git/${id}`), text);
    sh('bin/gh', `case "$*" in "pr view "*" --json title,body") ;; *) exit 97 ;; esac
case "$3" in ''|*[!0-9]*) exit 97 ;; esac
f="${tmp}/gh/$3"
if [ -f "$f" ]; then cat "$f.out"; cat "$f.err" >&2; exit "$(cat "$f")"; fi
echo '{"title":"t","body":""}'`);
    sh('bin/git', `if [ "$3 $4" = "worktree add" ]; then f="${tmp}/git/\${6##*/}"; if [ -f "$f" ]; then cat "$f" >&2; exit 128; fi; fi
PATH="$REAL_PATH" exec git "$@"`);
    sh('claude', `id="\${PWD##*/}"; f="${tmp}/cli/$id"
printf x >>"${tmp}/calls-$id"; n="$(cat "${tmp}/calls-$id")"; n=\${#n}
if [ -n "$GH_TOKEN" ] || [ ! -f .review/diff.patch ] || [ ! -f "$f.$n.out" ] || ! printf '%s\\n' "$@" | cmp -s - "$f.args"; then echo "$n" >"${tmp}/bad-$id"; exit 97; fi
cat "$f.$n.out"; cat "$f.$n.err" >&2; exit "$(cat "$f.$n.code")"`);
    if (opts.setup) opts.setup(at('work'));
    const { mode } = opts;
    const cmd = [process.execPath, path.join(root, 'dev', 'review-evals', 'run.js'), at('cases.json'), at('work')];
    if (mode === 'lost') cmd.unshift('sh', '-c', '{ "$@" 2>&1 >"$0/out.txt"; echo $? >"$0/status.txt"; } | head -n 1', tmp);
    if (mode === 'gone') cmd.unshift('sh', '-c', '{ sleep 1; "$@"; echo $? >"$0/status.txt"; } | true', tmp);
    if (mode === 'slow') cmd.unshift('sh', '-c', '{ "$@"; echo $? >"$0/status.txt"; } | (sleep 1; cat)', tmp);
    const r = spawnSync(cmd[0], cmd.slice(1), { encoding: 'utf8', timeout: 120000, maxBuffer: 64 << 20,
      env: { ...process.env, ...EVAL_ENV, CLAUDE_BIN: at('claude'), EVAL_JOBS: String(opts.jobs || 1), GITHUB_STEP_SUMMARY: at(mode === 'nosummary' ? 'none/summary.md' : 'summary.md'), CLAUDE_CODE_OAUTH_TOKEN: LEAK_ENV, GH_TOKEN: LEAK_SECRETS.github,
        REAL_PATH: process.env.PATH, PATH: at('bin') + path.delimiter + process.env.PATH } });
    for (const id of ids) assert.equal(read(`bad-${id}`), null, `${id}: the CLI got a question it was not to get`);
    const entries = fs.readdirSync(at('work'), { withFileTypes: true });
    return { folders: entries.filter((e) => e.isDirectory()).map((e) => e.name), texts: Object.fromEntries(entries.filter((e) => e.isFile()).map((e) => [e.name, read(path.join('work', e.name))])),
      worktrees: git('worktree', 'list').split('\n').length, status: ['lost', 'slow', 'gone'].includes(mode) ? Number(read('status.txt')) : r.status, out: mode === 'lost' ? read('out.txt') : r.stdout, err: r.stderr, first: mode === 'lost' ? r.stdout : null,
      summary: read('summary.md'), calls: Object.fromEntries(ids.map((id) => [id, (read(`calls-${id}`) || '').length])) };
  } finally { fs.rmSync(tmp, { recursive: true, force: true }); }
};
const NO_SH = process.platform === 'win32' && 'the stand-ins for gh, git and the CLI are shell scripts';
// The summary: its first line and, for each case, its line and one for each unusable answer.
const evalSummary = (hits, cases) => [`review evals: caught ${hits} of ${cases.length} (${(hits / cases.length).toFixed(2)}), floor 0.5`,
  ...cases.flatMap(([id, what, ...tries]) => [`- ${id}: ${what}`, ...tries.map((l) => `  - ${l}`)]), ''].join('\n');
test('evals: first answer empty and second good: asked twice, the second answer is scored, and the log says why the first failed', (t) => {
  if (NO_SH) return t.skip(NO_SH);
  const r = evalRun({ one: [['nothing', 'boom: first try\n'], ['hit', 'not for the log\n'], ['nothing', '']] });
  assert.deepEqual(r.calls, { one: 2 }, r.err);
  // Nothing goes to stderr, git's own line for each worktree included.
  assert.deepEqual([r.status, r.err, r.folders, r.worktrees], [0, '', [], 1]);
  assert.equal(r.out, evalSummary(1, [['one', 'caught, 1 blocking', evalNo(1, 'exit 0', '', 'boom: first try\n')]]));
  assert.equal(r.summary, r.out);
  assert.deepEqual(JSON.parse(r.texts['answer-one.json']).findings.map((f) => f.line), [50]);
  // The second answer can be a miss as well: it is scored as one.
  const miss = evalRun({ one: [['prose', ''], ['nofindings', ''], ['hit', '']] });
  assert.deepEqual([miss.calls.one, miss.status, miss.out], [2, 1, evalSummary(0, [['one', 'missed, 0 blocking', evalNo(1, 'exit 0', EVAL_KINDS.prose.raw, '')]])]);
});
test('evals: both answers empty: no third call, "no result" and exit 2, and both reasons in the log', (t) => {
  if (NO_SH) return t.skip(NO_SH);
  // One case at a time, `two` first: its lines still come after those of `one`.
  const plan = { two: [['prose', 'boom 3\n'], ['hit', '']], one: [['nothing', 'boom 1\n'], ['emptyresult', 'Not logged in\n'], ['hit', '']] };
  const r = evalRun(plan);
  assert.deepEqual(r.calls, { one: 2, two: 2 }, r.err);
  // The other case is caught, 1 of 2 is at the floor, and the run is still no score.
  assert.equal(r.status, 2);
  const want = evalSummary(1, [
    ['one', 'no result, 0 blocking', evalNo(1, 'exit 0', '', 'boom 1\n'), `${evalNo(2, 'exit 0', EVAL_KINDS.emptyresult.raw, '').replace(/stderr .*/, '')}stderr 14 bytes (Not logged in)`],
    ['two', 'caught, 1 blocking', evalNo(1, 'exit 0', EVAL_KINDS.prose.raw, 'boom 3\n')]]);
  assert.deepEqual([r.out, r.summary, r.err], [want, want, '']);
  assert.deepEqual(JSON.parse(r.texts['answer-one.json']), { id: 'one', noResult: true });
  // The log has the summary also when the step summary can't be written, and when results.json can't.
  const nosummary = evalRun(plan, { mode: 'nosummary' });
  assert.deepEqual([nosummary.folders, nosummary.status, nosummary.out, nosummary.texts['results.json']], [[], 2, want, r.texts['results.json']]);
  assert.match(nosummary.err, /^the run stopped: ENOENT at line \d+ of run\.js\n$/);
  const blocked = evalRun(plan, { setup: (work) => fs.mkdirSync(path.join(work, 'results.json')) });
  assert.deepEqual([blocked.folders, blocked.status, blocked.out, blocked.summary], [['results.json'], 2, want, null]);
  assert.match(blocked.err, /^the run stopped: EISDIR at line \d+ of run\.js\n$/);
});
test('evals: first answer good: no second call, a missed bug included, and no line about it', (t) => {
  if (NO_SH) return t.skip(NO_SH);
  const r = evalRun({ one: [['hit', 'a warning\n'], ['nothing', '']] });
  assert.deepEqual([r.calls.one, r.status, r.err, r.out], [1, 0, '', evalSummary(1, [['one', 'caught, 1 blocking']])]);
  // A miss is an answer: asking again until the bug is found would lift the score.
  const miss = evalRun({ one: [['miss', 'a warning\n'], ['hit', '']] });
  assert.deepEqual([miss.calls.one, miss.status, miss.err, miss.out], [1, 1, '', evalSummary(0, [['one', 'missed, 1 blocking']])]);
});
test('evals: a reader of the output that leaves costs neither the results nor the exit code, and a slow reader of stdout gets all of it', (t) => {
  if (NO_SH) return t.skip(NO_SH);
  // A folder at the name of each answer: two lines on stderr for each case.
  const ids = ['one', 'two', 'three'];
  const plan = Object.fromEntries(ids.map((id) => [id, [['hit', '']]]));
  const setup = (work) => { for (const id of ids) fs.mkdirSync(path.join(work, `answer-${id}.json`)); };
  const r = evalRun(plan, { setup });
  assert.equal(r.err.split('\n').length - 1, 2 * ids.length, r.err);
  assert.match(r.err, /^an old answer of one was not removed: E[A-Z_]+\nthe answer of one was not saved: E[A-Z]+\n/);
  const lost = evalRun(plan, { setup, mode: 'lost' });
  assert.equal(lost.first, `${r.err.split('\n')[0]}\n`);
  assert.deepEqual([lost.status, lost.out, lost.summary, lost.texts['results.json'], lost.worktrees], [0, r.out, r.summary, r.texts['results.json'], 1]);
  // A reader of stdout that is gone before the summary: the step summary and the exit code are as without it.
  const gone = evalRun(plan, { setup, mode: 'gone' });
  assert.deepEqual([gone.status, gone.err, gone.summary, gone.texts['results.json'], gone.worktrees], [0, r.err, r.summary, r.texts['results.json'], 1]);
  // More than a pipe holds (64 KiB on Linux), and the exit right after. The folders stop each case at once.
  const many = Array.from({ length: 600 }, (_, i) => `case-${i}`);
  const slow = evalRun(Object.fromEntries(many.map((id) => [id, []])), { mode: 'slow', setup: (work) => { for (const id of many) fs.mkdirSync(path.join(work, id)); } });
  assert.equal(slow.status, 2);
  assert.ok(slow.out.length > (64 << 10) + 1000, String(slow.out.length));
  assert.equal(slow.out, slow.summary);
  assert.equal(slow.out.split('\n').length, many.length + 2);
});
test('evals: a run where the CLI, gh and git print each form of a secret shows its size and nothing of it, in the log, the summary, results.json and the saved answers', (t) => {
  if (NO_SH) return t.skip(NO_SH);
  // Each case fails in one place: the CLI (stderr on the first try, text and an answer without a list on the
  // second), gh with a message, gh with text that is not JSON, and git. Runner commands are printed there too.
  const spoof = '::error title=spoof::from stderr\n::add-mask::e\n';
  const plan = {};
  const gh = {};
  const git = {};
  const want = [];
  for (const { id, text, known } of leakForms()) {
    const said = (s) => `stderr ${Buffer.byteLength(s)} bytes (${known ? 'Invalid API key, ' : ''}an unknown message)`;
    const err = `${spoof}${text}\n`;
    const raw = evalAnswer({ findings: text, checkedClean: [text] });
    plan[`cli-${id}`] = [[{ raw: text, code: 1 }, err], [{ raw, code: 0 }, text]];
    want.push([`cli-${id}`, 'no result, 0 blocking', `try 1 of 2 gave no usable answer: exit 1, stdout ${Buffer.byteLength(text)} bytes (${known ? 'Invalid API key' : 'an unknown message'}), ${said(err)}`,
      `try 2 of 2 gave no usable answer: exit 0, stdout ${Buffer.byteLength(raw)} bytes (${known ? 'Invalid API key' : 'an unknown message'}), stderr ${Buffer.byteLength(text)} bytes (${known ? 'Invalid API key' : 'an unknown message'})`]);
    plan[`gh-${id}`] = [];
    gh[`gh-${id}`] = { err, code: 1 };
    want.push([`gh-${id}`, `no result (no PR text: exit 1, ${said(err)}), 0 blocking`]);
    plan[`ghtext-${id}`] = [];
    gh[`ghtext-${id}`] = { out: text };
    want.push([`ghtext-${id}`, 'no result (no PR text: SyntaxError at line N of run.js), 0 blocking']);
    plan[`git-${id}`] = [];
    git[`git-${id}`] = err;
    want.push([`git-${id}`, `no result (git worktree failed: exit 128, ${said(err)}), 0 blocking`]);
  }
  want.sort((a, b) => a[0].localeCompare(b[0]));
  const r = evalRun(plan, { gh, git, jobs: 4 });
  // No form is in anything that leaves the machine. The control: the files that stay on it hold each one.
  const answers = Object.keys(r.texts).filter((f) => f.startsWith('answer-'));
  const shown = [r.out, r.err, r.summary, r.texts['results.json'], ...answers.map((f) => r.texts[f])].join('\n');
  assert.deepEqual(leakForms().filter(({ mark }) => traces(shown, mark)).map(({ id }) => id), []);
  for (const { id, mark } of leakForms()) assert.ok(traces(r.texts[`err-cli-${id}.txt`], mark) && traces(r.texts[`raw-cli-${id}.json`], mark), id);
  // And each text there is one of fixed facts.
  assert.deepEqual([r.status, r.err, r.folders, r.worktrees], [2, '', [], 1]);
  const flat = (s) => s.replace(/ at line \d+ of run\.js/g, ' at line N of run.js');
  assert.equal(flat(r.out), evalSummary(0, want));
  assert.equal(r.summary, r.out);
  const { results } = JSON.parse(r.texts['results.json']);
  assert.deepEqual(results.map((x) => ({ ...x, error: x.error && flat(x.error) })), want.map(([id, what]) => (id.startsWith('cli-') ? { id, caught: false, noResult: true, exit: 0, blocking: [], error: undefined }
    : { id, caught: false, noResult: true, error: what.slice('no result ('.length, -'), 0 blocking'.length) })));
  assert.equal(answers.length, leakForms().length);
  for (const f of answers) assert.deepStrictEqual(JSON.parse(r.texts[f]), { id: f.slice(7, -5), noResult: true });
  // gh with JSON that holds no title, and sizes of outputs that are not UTF-8, which are counted as bytes.
  const bytes = Buffer.from([0xff, 0xfe, 0xff]);
  const odd = evalRun({ bytes: [], git: [], none: [], title: [] }, { gh: { none: { out: 'null' }, title: { out: '{"title":5}' }, bytes: { err: bytes, code: 1 } }, git: { git: bytes } });
  assert.deepEqual([odd.status, odd.err, flat(odd.out)], [2, '', evalSummary(0, [['bytes', 'no result (no PR text: exit 1, stderr 3 bytes (an unknown message)), 0 blocking'],
    ['git', 'no result (git worktree failed: exit 128, stderr 3 bytes (an unknown message)), 0 blocking'], ['none', 'no result (no PR title), 0 blocking'], ['title', 'no result (no PR title), 0 blocking']])]);
  // A cases file that is not JSON: Node's message quotes it.
  const bad = evalRun({}, { cases: `{"cases": ${LEAK_ENV}` });
  assert.deepEqual([bad.status, bad.out], [2, '']);
  assert.match(bad.err, /^the run stopped: SyntaxError at line \d+ of run\.js\n$/);
});
const VCANDS = [{ id: 'regression-1', severity: 'blocking' }, { id: 'docs-1', severity: 'note' }, { id: 'security-1', severity: 'blocking' }];
const vote = (...ids) => ({ votes: ids.map((id) => ({ id, verdict: 'confirmed' })) });
test('vote-ok: only a verdict for every blocking candidate passes, and the reason is named (RS-G-emptyverifier)', () => {
  assert.equal(g.voteProblem(vote('regression-1', 'security-1'), VCANDS), null);
  // A note needs no verdict; an extra id or a null entry does no harm.
  assert.equal(g.voteProblem({ votes: [null, 5, { id: 'regression-1', verdict: 'confirmed' }, { id: 'security-1', verdict: 'rejected' }, { id: 'x-9' }, { id: 'docs-1', verdict: 'maybe' }] }, VCANDS), null);
  assert.equal(g.voteProblem(vote('regression-1'), VCANDS), 'no verdict for security-1');
  assert.equal(g.voteProblem({ votes: [{ id: 'docs-1' }] }, VCANDS), 'no verdict for regression-1');
  for (const bad of [null, 5, 'x', [], {}, { votes: null }, { votes: {} }]) assert.equal(g.voteProblem(bad, VCANDS), 'no votes array', JSON.stringify(bad));
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'jbmem-voteok-'));
  try {
    const cands = path.join(tmp, 'candidates.json');
    fs.writeFileSync(cands, JSON.stringify(VCANDS));
    const ok = (text, c = cands) => {
      const f = path.join(tmp, 'vote-1.json');
      if (text === undefined) fs.rmSync(f, { force: true }); else fs.writeFileSync(f, text);
      return spawnSync(process.execPath, [CLI, 'vote-ok', f, c], { encoding: 'utf8', timeout: 20000 });
    };
    assert.equal(ok(JSON.stringify(vote('security-1', 'regression-1'))).status, 0);
    assert.equal(ok(JSON.stringify(vote('security-1', 'regression-1'))).stderr, '');
    const cases = [['', 'vote-1.json: not JSON'], ['not json', 'vote-1.json: not JSON'], ['{}', 'vote-1.json: no votes array'],
      [JSON.stringify(vote('regression-1')), 'vote-1.json: no verdict for security-1'], [undefined, 'vote-1.json: missing']];
    for (const [text, why] of cases) {
      const r = ok(text);
      assert.equal(r.status, 1, String(JSON.stringify(text)));
      assert.equal(r.stderr.trim(), why);
    }
    // Candidates it can't read fail too, so a broken step never reads as a good vote.
    const r = ok(JSON.stringify(vote('security-1', 'regression-1')), path.join(tmp, 'none.json'));
    assert.equal(r.status, 1);
    assert.match(r.stderr, /^no candidates in /);
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});
test('vote-ok and merge: a blocking finding\'s verdict must be "confirmed" or "rejected"; any other is unusable, not a rejection (RS-G-verdictvalue)', () => {
  const v = (verdict) => ({ votes: [{ id: 'regression-1', verdict: 'confirmed' }, verdict === undefined ? { id: 'security-1' } : { id: 'security-1', verdict }] });
  for (const bad of [undefined, 'Confirmed', 'REJECTED', true, 1, null, '', ' confirmed']) {
    assert.equal(g.voteProblem(v(bad), VCANDS), 'bad verdict for security-1', String(JSON.stringify(bad)));
  }
  assert.equal(g.voteProblem(v('rejected'), VCANDS), null);
  // A second entry for the same id with a bad verdict spoils a good one.
  assert.equal(g.voteProblem({ votes: [...v('confirmed').votes, { id: 'security-1', verdict: 'yes' }] }, VCANDS), 'bad verdict for security-1');
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'jbmem-verdict-'));
  try {
    fs.writeFileSync(path.join(tmp, 'candidates.json'), JSON.stringify(VCANDS));
    for (const bad of [undefined, 'Confirmed', true]) {
      fs.writeFileSync(path.join(tmp, 'vote-1.json'), JSON.stringify(v(bad)));
      const ok = spawnSync(process.execPath, [CLI, 'vote-ok', path.join(tmp, 'vote-1.json'), path.join(tmp, 'candidates.json')], { encoding: 'utf8', timeout: 20000 });
      assert.equal(ok.status, 1, `vote-ok ${JSON.stringify(bad)}`);
      assert.equal(ok.stderr.trim(), 'vote-1.json: bad verdict for security-1');
      // On the parent this merged, with security-1 counted as rejected and dropped.
      const m = spawnSync(process.execPath, [CLI, 'merge', '1', tmp], { encoding: 'utf8', timeout: 20000 });
      assert.equal(m.status, 1, `merge ${JSON.stringify(bad)}`);
      assert.equal(m.stderr.trim(), 'a verifier gave no usable output (vote-1.json: bad verdict for security-1)');
    }
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});
test('merge: a failed verifier is named with its file and reason; only vote-1 to vote-N count (RS-G-emptyverifier)', () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'jbmem-votemerge-'));
  const merge = (n = '3') => spawnSync(process.execPath, [CLI, 'merge', n, tmp], { encoding: 'utf8', timeout: 20000 });
  const put = (i, v) => fs.writeFileSync(path.join(tmp, `vote-${i}.json`), typeof v === 'string' ? v : JSON.stringify(v));
  try {
    fs.writeFileSync(path.join(tmp, 'candidates.json'), JSON.stringify(VCANDS));
    put(1, vote('regression-1', 'security-1'));
    put(2, 'oops');
    put(4, vote('regression-1', 'security-1'));
    let r = merge();
    assert.equal(r.status, 1);
    assert.equal(r.stderr.trim(), 'a verifier gave no usable output (vote-2.json: not JSON; vote-3.json: missing)');
    // A fourth file does not stand in for a missing third.
    put(2, vote('regression-1'));
    put(3, vote('regression-1', 'security-1'));
    r = merge();
    assert.equal(r.stderr.trim(), 'a verifier gave no usable output (vote-2.json: no verdict for security-1)');
    put(2, { votes: [null, { id: 'regression-1', verdict: 'confirmed' }, { id: 'security-1', verdict: 'rejected' }] });
    r = merge();
    assert.equal(r.status, 0, r.stderr);
    const out = JSON.parse(fs.readFileSync(path.join(tmp, 'findings.json'), 'utf8'));
    assert.deepEqual([out.verifiers, out.blocking.map((c) => c.id), out.notes.map((c) => c.id)], [3, ['regression-1'], ['docs-1', 'security-1']]);
    // Each of these fails closed later too; the message shows the count check ran first.
    for (const bad of ['0', '-1', 'x', '', '1e3', '1000']) {
      const b = merge(bad);
      assert.equal(b.status, 1, bad);
      assert.match(b.stderr, /^bad verifier count "/, bad);
    }
    // With no blocking finding, nothing needs a vote.
    fs.writeFileSync(path.join(tmp, 'candidates.json'), JSON.stringify([VCANDS[1]]));
    for (const i of [1, 2, 3, 4]) fs.rmSync(path.join(tmp, `vote-${i}.json`), { force: true });
    assert.equal(merge().status, 0);
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});
test('workflow: a verifier that gives nothing is asked once more, says why in fixed facts, and still fails on a second empty answer (RS-G-emptyverifier)', (t) => {
  if (spawnSync('bash', ['-c', 'true'], { timeout: 20000 }).status !== 0) return t.skip('bash is needed');
  const wf = wfText();
  const fn = wfFn(wf, 'vote() { # verifier').text + '\n' + tailsText(wf);
  assert.ok(wf.includes('\n          for i in $(seq 1 "$VERIFIERS"); do vote "$i" & done\n          wait\n'), 'each verifier runs through vote()');
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'jbmem-voterun-'));
  const sh = (p) => p.replace(/\\/g, '/');
  try {
    fs.mkdirSync(path.join(tmp, '.review'));
    fs.mkdirSync(path.join(tmp, 'dev'));
    fs.copyFileSync(path.join(__dirname, 'review-gate.js'), path.join(tmp, 'dev', 'review-gate.js'));
    fs.writeFileSync(path.join(tmp, '.review', 'candidates.json'), JSON.stringify(VCANDS));
    // A stand-in for the one jq call vote() makes (jq -r '.result // ""' FILE), so the test needs only bash and node.
    fs.mkdirSync(path.join(tmp, 'bin'));
    // Like jq, it writes a parse error to stderr when the CLI's output is not JSON.
    fs.writeFileSync(path.join(tmp, 'bin', 'jq.cjs'), 'const t = require("fs").readFileSync(process.argv[2], "utf8"); let o = {}; try { if (t.trim()) o = JSON.parse(t); } catch { console.error("jq: parse error (stand-in)"); process.exit(2); } console.log(o.result ?? "");\n');
    fs.writeFileSync(path.join(tmp, 'bin', 'jq'), '#!/bin/bash\nexec node "$(dirname "$0")/jq.cjs" "$3"\n', { mode: 0o755 });
    // The stand-in CLI: STUB_EMPTY bad answers first (no JSON, then a vote that leaves out a blocking finding), then a good one.
    const stub = path.join(tmp, 'stub.sh');
    fs.writeFileSync(stub, [
      '#!/bin/bash',
      'n=$(cat "$STUB_COUNT" 2>/dev/null || echo 0); n=$((n+1)); echo $n > "$STUB_COUNT"',
      'if [ "$n" -le "$STUB_EMPTY" ]; then',
      '  if [ "$n" = 1 ]; then echo \'{"result":""}\'; else echo \'{"result":"{\\"votes\\":[{\\"id\\":\\"regression-1\\",\\"verdict\\":\\"confirmed\\"}]}"}\'; fi',
      '  echo "boom: transient error $n" >&2; echo "::error title=spoof::from stderr" >&2; exit 1',
      'fi',
      'echo \'{"result":"```json\\n{\\"votes\\":[{\\"id\\":\\"regression-1\\",\\"verdict\\":\\"confirmed\\"},{\\"id\\":\\"security-1\\",\\"verdict\\":\\"rejected\\"}]}\\n```"}\'',
      '',
    ].join('\n'), { mode: 0o755 });
    const go = (empty) => {
      const count = path.join(tmp, 'count');
      fs.rmSync(count, { force: true });
      fs.rmSync(path.join(tmp, '.review', 'tail-vote-2.txt'), { force: true });
      // vote() alone must leave the step's stderr empty; only tails, after it, prints.
      const script = ['set -uo pipefail', `PR=7 TOOLS=a READ_TOOLS=b DENY_TOOLS=c MODEL_VERIFY=m CLAUDE_BIN="${sh(stub)}"`, fn,
        'vote 2 2> .review/worker-stderr.txt; echo "rc=$?"; tails vote'].join('\n');
      const r = spawnSync('bash', ['-c', script], { cwd: tmp, encoding: 'utf8', timeout: 60000, env: { ...process.env, PATH: sh(path.join(tmp, 'bin')) + path.delimiter + process.env.PATH, STUB_COUNT: sh(count), STUB_EMPTY: String(empty) } });
      return { out: r.stdout, err: r.stderr, worker: fs.readFileSync(path.join(tmp, '.review', 'worker-stderr.txt'), 'utf8'),
        calls: Number(fs.readFileSync(count, 'utf8')), vote: fs.readFileSync(path.join(tmp, '.review', 'vote-2.json'), 'utf8') };
    };
    // The lens step's file, already printed by that step: `tails vote` leaves it out.
    fs.writeFileSync(path.join(tmp, '.review', 'tail-lens-regression.txt'), 'lens text\n');
    // Empty once: asked again, the second answer is used, and the log says why the first failed.
    const once = go(1);
    assert.match(once.out, /rc=0/);
    assert.equal(once.calls, 2);
    assert.equal(once.worker, '', 'vote() wrote nothing to stderr itself');
    assert.doesNotMatch(once.err, /lens text/);
    // The runner reads stderr for `::command::` lines: all of it sits in one closed stop block.
    const blocks = stopBlocks(once.err);
    assert.equal(blocks.length, 1);
    assert.match(blocks[0], /vote-2\.json: not JSON/);
    assert.match(blocks[0], /verifier 2 gave no usable output \(attempt 1 of 2\)/);
    assert.match(blocks[0], /^the CLI: exit 1, stdout 14 bytes \(an unknown message\), stderr 57 bytes \(an unknown message\)$/m);
    assert.doesNotMatch(blocks[0], /boom|spoof/);
    assert.equal(blocks[0], ['verifier 2 gave no usable output (attempt 1 of 2)', 'the CLI: exit 1, stdout 14 bytes (an unknown message), stderr 57 bytes (an unknown message)', 'jq: exit 0, stderr 0 bytes', 'vote-ok: exit 1, stderr 22 bytes (vote-2.json: not JSON)'].join('\n'), 'the block holds the facts and nothing else');
    assert.equal(JSON.parse(once.vote).votes.length, 2);
    // Bad twice (the second a vote missing a blocking finding): two calls, no more, and the failure stays so `merge` fails the job.
    const twice = go(2);
    assert.match(twice.out, /rc=1/);
    assert.equal(twice.calls, 2);
    assert.equal(twice.worker, '');
    const both = stopBlocks(twice.err).join('\n');
    assert.match(both, /vote-2\.json: no verdict for security-1/);
    assert.match(both, /\(attempt 2 of 2\)/);
    const m = spawnSync(process.execPath, [path.join(tmp, 'dev', 'review-gate.js'), 'merge', '2', path.join(tmp, '.review')], { encoding: 'utf8', timeout: 20000 });
    assert.equal(m.status, 1);
    assert.match(m.stderr, /vote-2\.json: no verdict for security-1/);
    // A good first answer: one call and nothing on stderr.
    const fine = go(0);
    assert.match(fine.out, /rc=0/);
    assert.equal(fine.calls, 1);
    assert.equal(fine.worker, '');
    assert.equal(fine.err, '');
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});
test('workflow: two verifiers that fail at once print their tails one after the other, each in its own closed stop block (RS-G-tailorder)', (t) => {
  if (spawnSync('bash', ['-c', 'true'], { timeout: 20000 }).status !== 0) return t.skip('bash is needed');
  const wf = wfText();
  const fn = wfFn(wf, 'vote() { # verifier').text + '\n' + tailsText(wf);
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'jbmem-votepair-'));
  const sh = (p) => p.replace(/\\/g, '/');
  try {
    fs.mkdirSync(path.join(tmp, '.review'));
    fs.mkdirSync(path.join(tmp, 'dev'));
    fs.copyFileSync(path.join(__dirname, 'review-gate.js'), path.join(tmp, 'dev', 'review-gate.js'));
    fs.writeFileSync(path.join(tmp, '.review', 'candidates.json'), JSON.stringify(VCANDS));
    fs.mkdirSync(path.join(tmp, 'bin'));
    // Like jq, it writes a parse error to stderr when the CLI's output is not JSON.
    fs.writeFileSync(path.join(tmp, 'bin', 'jq.cjs'), 'const t = require("fs").readFileSync(process.argv[2], "utf8"); let o = {}; try { if (t.trim()) o = JSON.parse(t); } catch { console.error("jq: parse error (stand-in)"); process.exit(2); } console.log(o.result ?? "");\n');
    fs.writeFileSync(path.join(tmp, 'bin', 'jq'), '#!/bin/bash\nexec node "$(dirname "$0")/jq.cjs" "$3"\n', { mode: 0o755 });
    // The stand-in CLI always fails; it names its verifier (from the prompt) on each of its 20 stderr lines, a command among them.
    const stub = path.join(tmp, 'stub.sh');
    fs.writeFileSync(stub, [
      '#!/bin/bash',
      'case "$2" in *"verifier 1 "*) w=1 ;; *) w=2 ;; esac',
      'echo "cli crashed"',
      'for k in $(seq 1 19); do echo "worker $w line $k" >&2; done',
      'echo "::error title=w$w::from worker $w" >&2',
      'exit 1',
      '',
    ].join('\n'), { mode: 0o755 });
    const script = ['set -uo pipefail', `PR=7 TOOLS=a READ_TOOLS=b DENY_TOOLS=c MODEL_VERIFY=m CLAUDE_BIN="${sh(stub)}"`, fn,
      'for i in 1 2; do vote "$i" & done', 'wait', 'tails vote'].join('\n');
    const r = spawnSync('bash', ['-c', script], { cwd: tmp, encoding: 'utf8', timeout: 60000, env: { ...process.env, PATH: sh(path.join(tmp, 'bin')) + path.delimiter + process.env.PATH } });
    const blocks = stopBlocks(r.stderr);
    assert.equal(blocks.length, 2, 'one block per verifier');
    blocks.forEach((b, i) => {
      const w = i + 1;
      const other = 3 - w;
      assert.match(b, new RegExp(`verifier ${w} gave no usable output \\(attempt 1 of 2\\)`));
      assert.match(b, new RegExp(`verifier ${w} gave no usable output \\(attempt 2 of 2\\)`));
      assert.deepEqual(b.split('\n').filter((l) => /CLI|::|worker/.test(l)), Array(2).fill('the CLI: exit 1, stdout 12 bytes (an unknown message), stderr 346 bytes (an unknown message)'));
      assert.equal(b.split('\n').filter((l) => l === 'jq: exit 2, stderr 27 bytes (jq: parse error)').length, 2, "jq's facts from both attempts stay in the block");
      assert.equal(b, [1, 2].flatMap((n) => [`verifier ${w} gave no usable output (attempt ${n} of 2)`, 'the CLI: exit 1, stdout 12 bytes (an unknown message), stderr 346 bytes (an unknown message)', 'jq: exit 2, stderr 27 bytes (jq: parse error)', `vote-ok: exit 1, stderr 22 bytes (vote-${w}.json: not JSON)`]).join('\n'), 'the block holds the facts and nothing else');
      assert.doesNotMatch(b, new RegExp(`worker ${other}|verifier ${other} `), `block ${w} holds only its own text`);
    });
    // Each resume token is new: a token in an earlier block's text could not be the one that closes a later block.
    const toks = r.stderr.split('\n').filter((l) => l.startsWith('::stop-commands::'));
    assert.equal(new Set(toks).size, 2);
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});
test('workflow: under the runner\'s bash -e, a worker whose CLI exits nonzero or prints no JSON still gets its second attempt and its tail (RS-G-errexit)', (t) => {
  if (spawnSync('bash', ['-c', 'true'], { timeout: 20000 }).status !== 0) return t.skip('bash is needed');
  const wf = wfText();
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'jbmem-errexit-'));
  const sh = (p) => p.replace(/\\/g, '/');
  try {
    fs.mkdirSync(path.join(tmp, 'bin'));
    // Like jq, it exits nonzero with a parse error when the CLI's output is not JSON.
    fs.writeFileSync(path.join(tmp, 'bin', 'jq.cjs'), 'const t = require("fs").readFileSync(process.argv[2], "utf8"); let o = {}; try { if (t.trim()) o = JSON.parse(t); } catch { console.error("jq: parse error (stand-in)"); process.exit(2); } console.log(o.result ?? "");\n');
    fs.writeFileSync(path.join(tmp, 'bin', 'jq'), '#!/bin/bash\nexec node "$(dirname "$0")/jq.cjs" "$3"\n', { mode: 0o755 });
    // The stand-in CLI. STUB_MODE exit1: the first call prints no JSON and exits 1; badjson: it
    // prints no JSON and exits 0, so jq fails; always: every call prints no JSON and exits 1.
    const stub = path.join(tmp, 'stub.sh');
    fs.writeFileSync(stub, [
      '#!/bin/bash',
      'n=$(cat "$STUB_COUNT" 2>/dev/null || echo 0); n=$((n+1)); echo $n > "$STUB_COUNT"',
      'if [ "$n" = 1 ] || [ "$STUB_MODE" = always ]; then echo "cli output that is not JSON"; echo "boom $n" >&2; [ "$STUB_MODE" = badjson ] && exit 0; exit 1; fi',
      'case "$2" in *verifier*) echo \'{"result":"{\\"votes\\":[{\\"id\\":\\"regression-1\\",\\"verdict\\":\\"confirmed\\"},{\\"id\\":\\"security-1\\",\\"verdict\\":\\"rejected\\"}]}"}\' ;; *) echo \'{"result":"{\\"findings\\":[]}"}\' ;; esac',
      '',
    ].join('\n'), { mode: 0o755 });
    // Runs one worker as its step does (in the background, then wait and tails), as a file
    // under `bash -e`, which is how the runner starts every `run:` step ("shell: /usr/bin/bash -e {0}").
    const go = (worker, mode) => {
      const [header, call, step, out, check] = worker === 'vote'
        ? ['vote() { # verifier', 'vote 1 &', 'vote', 'vote-1.json', ['vote-ok', '.review/vote-1.json', '.review/candidates.json']]
        : ['run() { # lens model', 'run regression m &', 'lens', 'find-regression.json', ['lens-ok', '.review/find-regression.json']];
      const d = path.join(tmp, `${worker}-${mode}`);
      fs.mkdirSync(path.join(d, '.review'), { recursive: true });
      fs.mkdirSync(path.join(d, 'dev'));
      fs.copyFileSync(path.join(__dirname, 'review-gate.js'), path.join(d, 'dev', 'review-gate.js'));
      fs.writeFileSync(path.join(d, '.review', 'candidates.json'), JSON.stringify(VCANDS));
      fs.writeFileSync(path.join(d, 'step.sh'), ['set -uo pipefail', wfFn(wf, header).text, tailsText(wf), call, 'wait', `tails ${step}`, 'echo "step end"', ''].join('\n'));
      const count = path.join(d, 'count');
      const r = spawnSync('bash', ['-e', 'step.sh'], { cwd: d, encoding: 'utf8', timeout: 60000, env: { ...process.env, PATH: sh(path.join(tmp, 'bin')) + path.delimiter + process.env.PATH,
        PR: '7', TOOLS: 'a', READ_TOOLS: 'b', DENY_TOOLS: 'c', MODEL_VERIFY: 'm', CLAUDE_BIN: sh(stub), STUB_COUNT: sh(count), STUB_MODE: mode } });
      const ok = spawnSync(process.execPath, [path.join(d, 'dev', 'review-gate.js'), ...check], { cwd: d, encoding: 'utf8', timeout: 20000 });
      return { r, ok, calls: fs.existsSync(count) ? Number(fs.readFileSync(count, 'utf8')) : 0, out };
    };
    for (const worker of ['run', 'vote']) {
      // What the log says of attempt n when the CLI ended with that exit code.
      const facts = (n, exit) => [`${worker === 'vote' ? 'verifier 1' : 'the regression reviewer'} gave no usable output (attempt ${n} of 2)`, `the CLI: exit ${exit}, stdout 28 bytes (an unknown message), stderr 7 bytes (an unknown message)`,
        'jq: exit 2, stderr 27 bytes (jq: parse error)', ...(worker === 'vote' ? ['vote-ok: exit 1, stderr 22 bytes (vote-1.json: not JSON)'] : [])].join('\n');
      for (const mode of ['exit1', 'badjson']) {
        const x = go(worker, mode);
        assert.equal(x.calls, 2, `${worker}() ${mode}: the worker lives on to its second attempt`);
        assert.equal(x.ok.status, 0, `${worker}() ${mode}: the second answer is used (${x.ok.stderr})`);
        assert.match(x.r.stdout, /step end/);
        const blocks = stopBlocks(x.r.stderr);
        assert.equal(blocks.length, 1, `${worker}() ${mode}: one tail block`);
        assert.match(blocks[0], /gave no usable output \(attempt 1 of 2\)/);
        assert.match(blocks[0], new RegExp(`^the CLI: exit ${mode === 'exit1' ? 1 : 0}, stdout 28 bytes \\(an unknown message\\), stderr 7 bytes \\(an unknown message\\)$`, 'm'), "the CLI's stderr is named");
        assert.equal(blocks[0], facts(1, mode === 'exit1' ? 1 : 0), 'the block holds the facts and nothing else');
      }
      // Failing every time: two calls, no more, both attempts in the tail, and the output stays unusable.
      const x = go(worker, 'always');
      assert.equal(x.calls, 2, `${worker}() always: two calls`);
      assert.notEqual(x.ok.status, 0, `${worker}() always: ${x.out} stays unusable`);
      assert.match(x.r.stdout, /step end/);
      const both = stopBlocks(x.r.stderr).join('\n');
      assert.match(both, /\(attempt 1 of 2\)[\s\S]*\(attempt 2 of 2\)/);
      assert.equal(both.split('\n').filter((l) => l === 'the CLI: exit 1, stdout 28 bytes (an unknown message), stderr 7 bytes (an unknown message)').length, 2);
      assert.equal(both, [1, 2].map((n) => facts(n, 1)).join('\n'), 'the block holds the facts and nothing else');
    }
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});
// The three tests below are for the reasons a failed attempt gives in the workflow's log.
test('workflow: a failed attempt of a lens or a verifier gives fixed facts, and nothing the CLI, jq or vote-ok printed in any form of a secret (RS-G-tailnoscrub)', (t) => {
  if (NO_SH) return t.skip(NO_SH);
  const wf = wfText();
  const forms = leakForms();
  const spoof = '::error title=spoof::from stderr\n::add-mask::e\n';
  // Each worker, one for each form and step, has its own answers. On the first try the CLI prints the text as it is
  // and on stderr, and jq and vote-ok fail with it in their message. On the second the CLI's answer is JSON around it.
  for (const step of ['lens', 'vote']) {
    const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'jbmem-wfleak-'));
    try {
      const at = (...p) => path.join(tmp, ...p);
      const sh = (name, text) => fs.writeFileSync(at('bin', name), `#!/bin/sh\n${text}\n`, { mode: 0o755 });
      for (const d of ['bin', 'dev', 'say', '.review']) fs.mkdirSync(at(d));
      fs.copyFileSync(path.join(__dirname, 'review-gate.js'), at('dev', 'review-gate.js'));
      fs.writeFileSync(at('.review', 'candidates.json'), JSON.stringify(VCANDS));
      const size = (s) => Buffer.byteLength(s);
      const want = {};
      for (const { id, text, known } of forms) {
        const said = known ? 'Invalid API key, an unknown message' : 'an unknown message';
        const inner = JSON.stringify({ findings: text, votes: text });
        const say = { out1: `${spoof}${text}\n`, err1: `${spoof}${text}`, jq1: `${spoof}jq: parse error: ${text}\n`, ok1: `${spoof}vote-${id}.json: not JSON ${text}\n`, out2: JSON.stringify({ result: inner }), err2: `${text}\n${spoof}`, find2: `${inner}\n` };
        for (const [k, v] of Object.entries(say)) fs.writeFileSync(at('say', `${id}.${k}`), v);
        const who = step === 'lens' ? `the ${id} reviewer` : `verifier ${id}`;
        want[id] = [`${who} gave no usable output (attempt 1 of 2)`, `the CLI: exit 3, stdout ${size(say.out1)} bytes (${said}), stderr ${size(say.err1)} bytes (${said})`,
          `jq: exit 5, stderr ${size(say.jq1)} bytes (jq: parse error, an unknown message)`, ...(step === 'vote' ? [`vote-ok: exit 7, stderr ${size(say.ok1)} bytes (an unknown message)`] : []),
          `${who} gave no usable output (attempt 2 of 2)`, `the CLI: exit 0, stdout ${size(say.out2)} bytes (${known ? 'Invalid API key' : 'an unknown message'}), stderr ${size(say.err2)} bytes (${said})`,
          'jq: exit 0, stderr 0 bytes', ...(step === 'vote' ? [`vote-ok: exit 1, stderr ${size(`vote-${id}.json: no votes array\n`)} bytes (vote-${id}.json: no votes array)`] : [])].join('\n');
      }
      sh('cli', `printf x >>"say/$FORM.n"; n=$(wc -c <"say/$FORM.n"); n=$((n)); cat "say/$FORM.out$n"; cat "say/$FORM.err$n" >&2; [ "$n" = 2 ] || exit 3`);
      sh('jq', `if [ "$(wc -c <"say/$FORM.n")" -eq 1 ]; then cat "say/$FORM.jq1" >&2; exit 5; fi; cat "say/$FORM.find2"`);
      sh('node', `if [ "$2" = vote-ok ] && [ "$(wc -c <"say/$FORM.n")" -eq 1 ]; then cat "say/$FORM.ok1" >&2; exit 7; fi; exec "$REAL_NODE" "$@"`);
      const [header, call] = step === 'lens' ? ['run() { # lens model', 'run "$id" m'] : ['vote() { # verifier', 'vote "$id"'];
      const script = ['set -uo pipefail', wfFn(wf, header).text, tailsText(wf), 'i=0', `for id in ${forms.map((f) => f.id).join(' ')}; do FORM=$id ${call} & i=$((i+1)); [ $((i%8)) -ne 0 ] || wait; done`, 'wait', `tails ${step}`].join('\n');
      const r = spawnSync('bash', ['-e', '-c', script], { cwd: tmp, encoding: 'utf8', timeout: 120000, maxBuffer: 64 << 20, env: { ...process.env, PATH: at('bin') + path.delimiter + process.env.PATH, REAL_NODE: process.execPath,
        PR: '7', TOOLS: 'a', READ_TOOLS: 'b', DENY_TOOLS: 'c', MODEL_VERIFY: 'm', CLAUDE_BIN: at('bin', 'cli') } });
      // Only the stop blocks' own lines are left out: a resume token is random hex, which can hold 4 characters of a form by chance.
      const blocks = stopBlocks(r.stderr);
      const shown = [r.stdout, ...blocks].join('\n');
      assert.deepEqual(forms.filter(({ mark }) => traces(shown, mark)).map(({ id }) => id), [], `${step}: these forms are in the log`);
      // The control: the files that stay on the runner hold each form.
      for (const { id, mark } of forms) assert.ok(traces(fs.readFileSync(at('.review', `${step === 'lens' ? 'err' : 'errvote'}-${id}.txt`), 'utf8'), mark), id);
      assert.equal(r.stdout, '');
      const who = (b) => /^(?:the (\S+) reviewer|verifier (\S+)) gave/.exec(b).slice(1).find(Boolean);
      assert.deepEqual(Object.fromEntries(blocks.map((b) => [who(b), b])), want);
      assert.equal(blocks.length, forms.length);
    } finally { fs.rmSync(tmp, { recursive: true, force: true }); }
  }
});
test('facts: the line for each program of a failed attempt, from its exit code and its files (RS-G-tailnoscrub)', () => {
  const run = require('./review-evals/run.js');
  // One function for both logs, not two that can drift apart.
  for (const k of ['KNOWN', 'END', 'output']) assert.equal(run[k], g[k], k);
  assert.deepEqual(g.JQ_KNOWN, ['jq: parse error', 'Cannot index', 'Could not open file']);
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'jbmem-facts-'));
  try {
    const put = (name, text) => { const f = path.join(tmp, name); fs.writeFileSync(f, text); return f; };
    const facts = (...a) => spawnSync(process.execPath, [CLI, 'facts', ...a], { encoding: 'utf8', timeout: 20000 });
    const line = (...a) => { const r = facts(...a); assert.deepEqual([r.status, r.stderr], [0, '']); return r.stdout; };
    const none = path.join(tmp, 'none');
    assert.equal(line('cli', '137', put('o', 'x "api_error_status":529 y'), put('e', '')), 'the CLI: exit 137, stdout 26 bytes ("api_error_status":529), stderr 0 bytes\n');
    assert.equal(line('cli', '0', none, none), 'the CLI: exit 0, stdout not read (ENOENT), stderr not read (ENOENT)\n');
    // A folder has a size of its own on each system; on Windows it may be 0, which reads as an empty file (not tried).
    if (process.platform !== 'win32') assert.equal(line('jq', '0', tmp), 'jq: exit 0, stderr not read (EISDIR)\n');
    for (const odd of ['', 'x', '-1', '1e3', '1 sk-ant-x', '1000']) assert.equal(line('jq', odd, none), 'jq: ended with no exit code, stderr not read (ENOENT)\n', odd);
    // What jq 1.7 printed on Linux: not JSON (two), JSON that is no object (two), no file.
    for (const [text, known] of [['jq: parse error: Invalid numeric literal at line 1, column 4', 'jq: parse error'], ['jq: parse error: Unfinished JSON term at EOF at line 1, column 10', 'jq: parse error'],
      ['jq: error (at /tmp/j:0): Cannot index string with string "result"', 'Cannot index'], ['jq: error (at /tmp/j:0): Cannot index array with string "result"', 'Cannot index'],
      ['jq: error: Could not open file /nonexist: No such file or directory', 'Could not open file'], ['Invalid API key', 'an unknown message']]) {
      assert.equal(line('jq', '5', put('j', `${text}\n`)), `jq: exit 5, stderr ${text.length + 1} bytes (${known})\n`);
    }
    // vote-ok: a whole reason of its own for this file, and for an id of these candidates.
    const cands = put('c.json', JSON.stringify([{ id: 'security-1' }, { id: 'security-10' }, { id: 'made up <b>' }, { id: 7 }]));
    const vote = (text, c = cands) => line('vote-ok', '1', put('v.txt', text), path.join(tmp, 'vote-2.json'), c).replace(/^vote-ok: exit 1, stderr \d+ bytes \((.*)\)\n$/, '$1');
    for (const why of ['missing', 'not JSON', 'no votes array', 'no verdict for security-1', 'no verdict for security-10', 'bad verdict for security-10']) assert.equal(vote(`vote-2.json: ${why}\n`), `vote-2.json: ${why}`);
    assert.equal(vote(`no candidates in ${none}\n`, none), `no candidates in ${none}`);
    for (const why of ['vote-2.json: no verdict for security-2', 'vote-2.json: no verdict for made up <b>', 'vote-2.json: no verdict for 7', 'vote-1.json: missing', 'vote-2.json: not JSON sk-ant-x', 'x vote-2.json: not JSON', 'Not logged in']) assert.equal(vote(`${why}\n`), 'an unknown message', why);
    // The reason that vote-ok itself gives is one of them.
    put('vote-2.json', '{"votes":[{"id":"security-1","verdict":"maybe"}]}');
    put('c.json', JSON.stringify([{ id: 'security-1', severity: 'blocking' }]));
    const own = spawnSync(process.execPath, [CLI, 'vote-ok', path.join(tmp, 'vote-2.json'), cands], { encoding: 'utf8', timeout: 20000 });
    assert.equal(vote(own.stderr), 'vote-2.json: bad verdict for security-1');
    const other = facts('other', '1', none);
    assert.deepEqual([other.status, other.stdout], [1, '']);
    assert.match(other.stderr, /^Error: facts: cli, jq or vote-ok$/m);
  } finally { fs.rmSync(tmp, { recursive: true, force: true }); }
});
test('workflow: the review job runs only code of the base branch: its checkout names no ref, and the PR\'s files are data under .review', () => {
  const wf = wfText();
  const job = wf.slice(wf.indexOf('\n  review:\n'), wf.indexOf('\n  gate:\n'));
  // With pull_request_target a checkout with no `ref` takes the base branch, and this job runs for no other event.
  assert.match(job, /\n    if: >-\n      github\.event_name == 'pull_request_target' &&\n/);
  assert.deepEqual(job.match(/\n      - uses: actions\/checkout@[^\n]*\n(?:        [^\n]*\n)*/g).map((s) => s.replace(/@[^\n]*/, '')), ['\n      - uses: actions/checkout\n        with:\n          persist-credentials: false\n          fetch-depth: 0\n']);
  const code = job.split('\n').filter((l) => !/^\s*#/.test(l)).join('\n');
  // Every script node is given is in dev/ of that checkout, and no step changes the checkout or leaves it.
  const scripts = [...code.matchAll(/\bnode\s+(\S+)/g)].map((m) => m[1]);
  assert.ok(scripts.length >= 6, String(scripts.length));
  assert.deepEqual([...new Set(scripts)].sort(), ['dev/review-gate.js', 'dev/tier.js']);
  assert.doesNotMatch(code, /\bgit\b[^\n]*\b(checkout|switch|restore|reset|merge|pull|apply|am|worktree|read-tree|checkout-index)\b|\bcd\s|working-directory|\b(source|eval)\s/);
  // Nor does one copy, unpack or edit files, which could put the PR's own review-gate.js in that place (`npm install` is the CLI's, in RUNNER_TEMP).
  const copies = /(?<![.\w-])(cp|mv|ln|tar|rsync|unzip|tee|dd|patch|perl|python3?|archive|update-index|sparse-checkout|submodule)\b|(?<!npm )\binstall\b|\bsed\s+(-\S+\s+)*-i|\bnode\s+-|GITHUB_PATH/;
  const lines = code.split('\n').filter((l) => !/^\s*- name: /.test(l));
  assert.deepEqual(lines.filter((l) => copies.test(l)), []);
  for (const l of ['cp -r .review/head/dev .', 'git archive "$HEAD_SHA" dev | tar x', 'install -m 755 a b', 'sed -E -i s/a/b/ dev/tier.js']) assert.match(l, copies);
  // What is written goes to .review, to nowhere, to stderr or to the runner's own files.
  // Two are no writes: the block mark of `if: >-` and jq's `length > 0`.
  const targets = [...code.matchAll(/(?:^|[^<>=-])>>?\s*("[^"]*"|[^\s;)&|]+)/gm)].map((m) => m[1].replace(/"/g, ''));
  const inReview = targets.filter((p) => /^\.review\//.test(p) && !p.includes('..'));
  assert.ok(inReview.length >= 20, String(inReview.length));
  assert.deepEqual([...new Set(targets.filter((p) => !inReview.includes(p)))].sort(), ['$GITHUB_ENV', '$GITHUB_STEP_SUMMARY', '$item', '$item.file', '-', '/dev/null', '0']);
  assert.match(code, /item="\.review\/item-\$n\.json"/);
  // Only what .github/workflows/auto-review.yml puts there: a path of the PR that would leave .review/head stops the run.
  assert.match(code, /case "\/\$p\/" in \*\/\.\.\/\*\|\/\/\*\) echo "unsafe path in the PR"; exit 1 ;; esac/);
});
test('workflow tests: every CLI stand-in is written executable, since Linux runs it as "$CLAUDE_BIN" (RS-G-stubmode)', () => {
  // Git Bash runs a file with a #! line whatever its mode, so only this check catches a missing mode here.
  const src = fs.readFileSync(__filename, 'utf8');
  const starts = [...src.matchAll(/fs\.writeFileSync\(stub, \[/g)].map((m) => m.index);
  assert.ok(starts.length >= 4, `stand-ins found: ${starts.length}`);
  for (const at of starts) {
    const end = src.indexOf("].join('\\n')", at);
    assert.ok(end > at, 'the stand-in ends with a join');
    assert.ok(src.startsWith("].join('\\n'), { mode: 0o755 });", end), `the stand-in at offset ${at} is written with mode 0o755`);
  }
});
test('candidates: every lens the tier started must have left its file, or the round fails naming it (RS-G-lensmissing)', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'gate-'));
  const cli = (...args) => spawnSync(process.execPath, [CLI, ...args], { encoding: 'utf8', timeout: 10000 });
  const tier = (lenses) => fs.writeFileSync(path.join(dir, 'tier.json'), JSON.stringify({ tier: 'medium', lenses }));
  try {
    fs.writeFileSync(path.join(dir, 'find-regression.json'), JSON.stringify({ findings: [{ severity: 'blocking', path: 'a.js', line: 1, title: 't' }] }));
    // The security lens was started and left no file: the round fails and names it.
    tier({ regression: true, security: true, docs: false });
    let r = cli('candidates', dir);
    assert.equal(r.status, 1, 'a started lens without its file fails the round');
    assert.match(r.stderr, /the security reviewer left no output \(find-security\.json is missing\)/);
    assert.equal(r.stdout, 'lenses started: regression,security; files: 1 of 2\n', 'one log line names the lenses and counts their files');
    assert.ok(!fs.existsSync(path.join(dir, 'candidates.json')), 'no candidates are written');
    // With its file there the round goes on; docs was not started, so it needs none,
    // and a stray file of it is not counted as a started lens's file.
    fs.writeFileSync(path.join(dir, 'find-security.json'), JSON.stringify({ findings: [] }));
    fs.writeFileSync(path.join(dir, 'find-docs.json'), JSON.stringify({ findings: [] }));
    r = cli('candidates', dir);
    assert.equal(r.status, 0, r.stderr);
    assert.equal(r.stdout, 'lenses started: regression,security; files: 2 of 2\n');
    fs.rmSync(path.join(dir, 'find-docs.json'));
    assert.deepEqual(JSON.parse(fs.readFileSync(path.join(dir, 'candidates.json'), 'utf8')).map((c) => c.id), ['regression-1']);
    // Two missing lenses are both named.
    fs.rmSync(path.join(dir, 'find-security.json'));
    fs.rmSync(path.join(dir, 'candidates.json'));
    tier({ regression: true, security: true, docs: true });
    r = cli('candidates', dir);
    assert.equal(r.status, 1);
    assert.match(r.stderr, /the security reviewer left no output[\s\S]*the docs reviewer left no output/);
    // No tier.json: nothing says which lenses ran, so the round fails.
    fs.rmSync(path.join(dir, 'tier.json'));
    r = cli('candidates', dir);
    assert.equal(r.status, 1);
    assert.match(r.stderr, /no lenses in tier\.json/);
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
  // The rule itself, after the CLI checks so the parent fails on the missing lens first.
  assert.deepEqual(g.lensesStarted({ lenses: { regression: true, security: true, docs: false } }), ['regression', 'security']);
  // Only exactly true starts a lens.
  assert.deepEqual(g.lensesStarted({ lenses: { regression: true, security: 'false', docs: 1 } }), ['regression']);
  for (const bad of [null, {}, { lenses: null }, { lenses: 'regression' }, { lenses: [true] }, { lenses: 7 }, { lenses: { regression: false } }, { lenses: { regression: 'true' } }, { lenses: { 'Reg-1': true } }]) {
    assert.equal(g.lensesStarted(bad), null, JSON.stringify(bad));
  }
});
// One step's `run: |` text from the workflow, dedented, as the runner writes it to a file.
const stepRun = (wf, name) => {
  const start = wf.indexOf(`\n      - name: ${name}\n`);
  const body = wf.indexOf('\n        run: |\n', start);
  const next = wf.indexOf('\n      - name: ', start + 1);
  assert.ok(start > 0 && body > start && (next < 0 || body < next), `step "${name}" is in the workflow`);
  // The block ends at its first line indented less than its own ten spaces, as YAML
  // reads it, so the last step of a job does not take in the next job.
  const lines = wf.slice(body + '\n        run: |\n'.length).split('\n');
  const end = lines.findIndex((l) => l.trim() !== '' && !l.startsWith('          '));
  return lines.slice(0, end < 0 ? lines.length : end).map((l) => l.slice(10)).join('\n') + '\n';
};
test('workflow: under bash -e, a lens whose worker dies before writing fails the lens step, and a normal round still passes (RS-G-lensmissing)', (t) => {
  if (spawnSync('bash', ['-c', 'true'], { timeout: 20000 }).status !== 0) return t.skip('bash is needed');
  const step = stepRun(wfText(), 'Find problems, one reviewer per lens, in parallel');
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'jbmem-lensgone-'));
  const sh = (p) => p.replace(/\\/g, '/');
  try {
    fs.mkdirSync(path.join(tmp, 'bin'));
    // A stand-in for the step's three jq calls: the CLI's `.result`, a lens switch from
    // tier.json, and the closing summary of candidates.json.
    fs.writeFileSync(path.join(tmp, 'bin', 'jq.cjs'), [
      'const [filter, file] = process.argv.slice(2);',
      'const t = require("fs").readFileSync(file, "utf8");',
      'let o = {}; try { if (t.trim()) o = JSON.parse(t); } catch { console.error("jq: parse error (stand-in)"); process.exit(2); }',
      'const m = /^\\.lenses\\.([a-z]+)$/.exec(filter);',
      'if (filter === \'.result // ""\') console.log(o.result ?? ""); else if (m) console.log(String((o.lenses || {})[m[1]] ?? null)); else console.log("{}");',
      '',
    ].join('\n'));
    fs.writeFileSync(path.join(tmp, 'bin', 'jq'), '#!/bin/bash\nexec node "$(dirname "$0")/jq.cjs" "$2" "$3"\n', { mode: 0o755 });
    // The stand-in CLI: the lens named in STUB_KILL kills its own worker, as a crash of
    // that worker's shell would; every other lens answers with no findings.
    const stub = path.join(tmp, 'stub.sh');
    fs.writeFileSync(stub, [
      '#!/bin/bash',
      'case "$2" in *"the security reviewer"*) l=security ;; *"the docs reviewer"*) l=docs ;; *) l=regression ;; esac',
      'echo "$l" >> "$STUB_LOG"',
      'if [ "$l" = "$STUB_KILL" ]; then kill -9 $PPID; sleep 1; exit 1; fi',
      'echo \'{"result":"{\\"findings\\":[]}"}\'',
      '',
    ].join('\n'), { mode: 0o755 });
    const go = (kill) => {
      const d = path.join(tmp, kill || 'none');
      fs.mkdirSync(path.join(d, '.review'), { recursive: true });
      fs.mkdirSync(path.join(d, 'dev'));
      fs.copyFileSync(path.join(__dirname, 'review-gate.js'), path.join(d, 'dev', 'review-gate.js'));
      fs.writeFileSync(path.join(d, '.review', 'tier.json'), JSON.stringify({ tier: 'high', lenses: { regression: true, security: true, docs: true } }));
      fs.writeFileSync(path.join(d, 'step.sh'), step);
      const r = spawnSync('bash', ['-e', 'step.sh'], { cwd: d, encoding: 'utf8', timeout: 60000, env: { ...process.env, PATH: sh(path.join(tmp, 'bin')) + path.delimiter + process.env.PATH,
        PR: '7', TOOLS: 'a', READ_TOOLS: 'b', DENY_TOOLS: 'c', MODEL_REGRESSION: 'm', MODEL_SECURITY: 'm', MODEL_DOCS: 'm',
        CLAUDE_BIN: sh(stub), STUB_KILL: kill, STUB_LOG: sh(path.join(d, 'calls.txt')) } });
      const finds = fs.readdirSync(path.join(d, '.review')).filter((n) => n.startsWith('find-')).sort();
      const calls = fs.existsSync(path.join(d, 'calls.txt')) ? fs.readFileSync(path.join(d, 'calls.txt'), 'utf8').trim().split('\n').sort() : [];
      return { r, finds, calls };
    };
    // A normal round: all three lenses answer, and the step passes.
    const none = go('');
    assert.deepEqual(none.calls, ['docs', 'regression', 'security'], 'the step started all three lenses');
    assert.equal(none.r.status, 0, none.r.stderr);
    assert.deepEqual(none.finds, ['find-docs.json', 'find-regression.json', 'find-security.json']);
    // The security worker dies before writing its file: the step fails and names it.
    const gone = go('security');
    assert.deepEqual(gone.calls, ['docs', 'regression', 'security']);
    assert.deepEqual(gone.finds, ['find-docs.json', 'find-regression.json'], 'the killed worker left no file');
    assert.notEqual(gone.r.status, 0, 'the lens step fails without the security lens');
    assert.match(gone.r.stderr, /the security reviewer left no output/);
    // The log line, after the fail-closed checks so the parent fails on the missing lens first.
    assert.match(none.r.stdout, /^lenses started: regression,security,docs; files: 3 of 3$/m, 'the log says which lenses ran');
    assert.match(gone.r.stdout, /^lenses started: regression,security,docs; files: 2 of 3$/m);
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});
test('landed: only a bot entry made after the snapshot whose last line is the item\'s own marker counts (RS-G-postlanded)', () => {
  const BOT = 'github-actions[bot]';
  const mark = `<!-- auto-review finding=regression-1 sha=${H} -->`;
  const roundMark = `<!-- auto-review round=2 sha=${H} base=main blocking=1 -->`;
  const item = { body: `**t**\n\nx\n${mark}` };
  const e = (id, body, login = BOT) => ({ id, user: { login }, body });
  // The plain yes: a new bot comment ending in the marker, whatever its line ends.
  assert.equal(g.landed([], [e(1, `other\n${mark}`)], item), true);
  assert.equal(g.landed([], [e(1, `other\r\n${mark}  \n`)], item), true);
  assert.equal(g.landed([], [e(1, '')], { body: `r\n${roundMark}` }), false);
  assert.equal(g.landed([], [e(1, ''), e(2, `Round 2\n${roundMark}`)], { body: `r\n${roundMark}` }), true);
  // Made before the snapshot (a re-run's earlier post), by another login, or with the marker not last: no.
  assert.equal(g.landed([e(1, mark)], [e(1, mark)], item), false);
  for (const login of ['mallory', 'github-actions', 'Github-actions[bot]', 'github-actions[bot] ']) {
    assert.equal(g.landed([], [e(1, mark, login)], item), false, login);
  }
  assert.equal(g.landed([], [{ id: 1, body: mark }], item), false, 'no user');
  assert.equal(g.landed([], [e(1, `${mark}\nmore`)], item), false);
  assert.equal(g.landed([], [], item), false);
  // Every text one change away from the marker, at every place: a character left out,
  // one put in (x), one changed (its code with the low bit flipped), two neighbors
  // swapped, the whole in capitals; none counts.
  let tried = 0;
  for (let i = 0; i <= mark.length; i++) {
    const near = [mark.slice(0, i) + 'x' + mark.slice(i)];
    if (i < mark.length) {
      near.push(mark.slice(0, i) + mark.slice(i + 1));
      near.push(mark.slice(0, i) + String.fromCharCode(mark.charCodeAt(i) ^ 1) + mark.slice(i + 1));
      if (i + 1 < mark.length && mark[i] !== mark[i + 1]) near.push(mark.slice(0, i) + mark[i + 1] + mark[i] + mark.slice(i + 2));
    }
    for (const n of near) {
      if (n.trim() === mark) continue;
      tried++;
      assert.equal(g.landed([], [e(1, `x\n${n}`)], item), false, JSON.stringify(n));
    }
  }
  assert.equal(g.landed([], [e(1, `x\n${mark.toUpperCase()}`)], item), false);
  assert.ok(tried > 3 * mark.length, `near texts tried: ${tried}`);
  // An item with no marker can match nothing for sure (GitHub adds empty bot reviews), so it is refused.
  for (const body of ['', 'text', `${mark}\nmore`, undefined, `x\n${mark} x`]) {
    assert.throws(() => g.landed([], [e(1, body || '')], { body }), /no marker/, String(body));
  }
  // A listing entry without a numeric id can't be told apart, so it is refused too.
  for (const bad of [null, 5, {}, { id: '1' }, { id: 1.5 }]) {
    assert.throws(() => g.landed([], [bad], item), /without an id/, JSON.stringify(bad));
    assert.throws(() => g.landed([bad], [], item), /without an id/, JSON.stringify(bad));
  }
  // The CLI: 0 landed, 1 not, 2 when it can't tell.
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'gate-landed-'));
  try {
    const w = (n, t) => fs.writeFileSync(path.join(dir, n), t);
    const cli = () => spawnSync(process.execPath, [CLI, 'landed', path.join(dir, 'b.jsonl'), path.join(dir, 'a.jsonl'), path.join(dir, 'item.json')], { encoding: 'utf8', timeout: 10000 });
    w('item.json', JSON.stringify(item));
    w('b.jsonl', '');
    w('a.jsonl', JSON.stringify(e(3, mark)) + '\n');
    assert.equal(cli().status, 0);
    w('b.jsonl', JSON.stringify(e(3, mark)) + '\n');
    assert.equal(cli().status, 1);
    w('a.jsonl', 'not json\n');
    let r = cli();
    assert.equal(r.status, 2);
    assert.match(r.stderr, /^landed: /);
    w('a.jsonl', '');
    w('item.json', JSON.stringify({ body: '' }));
    r = cli();
    assert.equal(r.status, 2);
    assert.match(r.stderr, /no marker/);
    fs.rmSync(path.join(dir, 'item.json'));
    assert.equal(cli().status, 2, 'a missing item file');
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
});
// Stand-ins for the post step, written to files with Function.prototype.toString so
// their source needs no escaping. gh answers the four calls the step makes, checks
// every argument and each request's keys, keeps the PR's comments and reviews in
// GH_STATE, and refuses any other call (exit 99) or a request of another shape (exit 98).
// As GitHub does, each review comment it takes also adds a review of the bot's with an
// empty body (seen on PR 153: comment 4697368757 sits under review 6060758482, whose
// body is empty).
function ghStandIn() {
  const fs = require('fs');
  const file = process.env.GH_STATE;
  const s = JSON.parse(fs.readFileSync(file, 'utf8'));
  const a = process.argv.slice(2);
  const save = () => fs.writeFileSync(file, JSON.stringify(s, null, 1));
  const base = 'repos/' + process.env.REPO + '/pulls/' + process.env.PR + '/';
  const kindOf = (p) => (p === base + 'comments' ? 'comments' : p === base + 'reviews' ? 'reviews' : null);
  const add = (kind, req, login) => {
    s[kind].push({ id: s.nextId++, user: { login }, ...req });
    if (kind === 'comments') s.reviews.push({ id: s.nextId++, user: { login }, body: '' });
  };
  const page = '?per_page=100';
  if (a.length === 5 && a[0] === 'api' && a[1] === '--paginate' && a[2].endsWith(page) && kindOf(a[2].slice(0, -page.length)) && a[3] === '--jq' && a[4] === '.[]') {
    const kind = kindOf(a[2].slice(0, -page.length));
    s.log.push('get ' + kind);
    const n = s.log.filter((l) => l.startsWith('get ')).length;
    save();
    if (s.getFail.includes(n)) { console.error('HTTP 502 (stand-in)'); process.exit(1); }
    for (const x of s[kind]) console.log(JSON.stringify(x));
    return;
  }
  if (a.length === 4 && a[0] === 'api' && kindOf(a[1]) && a[2] === '--input') {
    const kind = kindOf(a[1]);
    const req = JSON.parse(fs.readFileSync(a[3] === '-' ? 0 : a[3], 'utf8'));
    const keys = Object.keys(req).sort().join(',');
    const shape = kind === 'reviews' ? (keys === 'body,commit_id,event' && req.event === 'COMMENT' ? 'review' : null)
      : keys === 'body,commit_id,line,path,side' && req.side === 'RIGHT' && Number.isInteger(req.line) ? 'inline'
      : keys === 'body,commit_id,path,subject_type' && req.subject_type === 'file' ? 'file' : null;
    const last = String(req.body).split('\n').pop();
    const m = /finding=([a-z]+-[0-9]+) /.exec(last);
    if (!shape || req.commit_id !== s.head || typeof req.body !== 'string') {
      s.log.push('bad ' + kind + ' ' + keys); save(); console.error('stand-in: bad request ' + keys); process.exit(98);
    }
    const plan = kind === 'comments' ? s.commentPosts : s.reviewPosts;
    const how = plan.length ? plan.shift() : 'ok';
    s.log.push(['post', kind, m ? m[1] : 'round', shape, how].join(' '));
    if (how === 'ok' || how === 'landed') add(kind, req, 'github-actions[bot]');
    if (how === 'other') add(kind, req, 'mallory');
    save();
    if (how === 'ok') { console.log(JSON.stringify({ id: s.nextId - 1 })); return; }
    console.error(how === 'landed' ? 'unexpected end of JSON input' : 'HTTP 422 (stand-in)');
    process.exit(1);
  }
  s.log.push('unexpected ' + JSON.stringify(a)); save();
  console.error('stand-in: unexpected call ' + JSON.stringify(a));
  process.exit(99);
}
// The step's one jq call: del(.line, .side) + {subject_type: "file"} on a file (or on
// stdin, as the step before RS-G-postlanded gave it), printed compact.
function jqStandIn() {
  const fs = require('fs');
  const a = process.argv.slice(2);
  if (a.length < 2 || a.length > 3 || a[0] !== '-c' || a[1] !== 'del(.line, .side) + {subject_type: "file"}') {
    console.error('jq stand-in: unexpected call ' + JSON.stringify(a));
    process.exit(99);
  }
  const o = JSON.parse(fs.readFileSync(a.length === 3 ? a[2] : 0, 'utf8'));
  delete o.line;
  delete o.side;
  o.subject_type = 'file';
  console.log(JSON.stringify(o));
}
// The post step's text, in one place, so the parent-commit probe of RS-G-postlanded can
// swap in the old step's posting lines here.
const postStep = (wf) => stepRun(wf, 'Post each finding, then the round');
const POST_BOT = 'github-actions[bot]';
// Two findings, as payload writes them: regression-1 inline on a.js, security-1 file-level on b.js.
const POST_INPUT = { head: H, base: 'main', round: 2, tier: { tier: 'high' }, changed: ['a.js', 'b.js'],
  findings: { blocking: [{ id: 'regression-1', path: 'a.js', line: 3, title: 't1', evidence: 'e1', repro: 'r1' },
    { id: 'security-1', path: 'b.js', title: 't2', evidence: 'e2', repro: 'r2' }], notes: [] } };
const POST_ROUND = g.payload(POST_INPUT).review.body.split('\n').pop();
const hasBash = () => spawnSync('bash', ['-c', 'true'], { timeout: 20000 }).status === 0;
// Runs the post step once, as a file under `bash -e` like the runner, in a temp folder of
// its own that it removes. o: comments and reviews already on the PR; commentPosts and
// reviewPosts, how each POST in turn goes (ok; landed: kept, then an error; fail: an error;
// other: kept under another login, then an error); getFail, which GETs fail (1-based).
function runPost(name, o = {}) {
  const step = postStep(wfText());
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), `jbmem-postlanded-${name}-`));
  const sh = (p) => p.replace(/\\/g, '/');
  try {
    fs.mkdirSync(path.join(tmp, 'bin'));
    fs.writeFileSync(path.join(tmp, 'bin', 'gh.cjs'), `(${ghStandIn})();\n`);
    fs.writeFileSync(path.join(tmp, 'bin', 'gh'), '#!/bin/bash\nexec node "$(dirname "$0")/gh.cjs" "$@"\n', { mode: 0o755 });
    fs.writeFileSync(path.join(tmp, 'bin', 'jq.cjs'), `(${jqStandIn})();\n`);
    fs.writeFileSync(path.join(tmp, 'bin', 'jq'), '#!/bin/bash\nexec node "$(dirname "$0")/jq.cjs" "$@"\n', { mode: 0o755 });
    const d = path.join(tmp, 'w');
    fs.mkdirSync(path.join(d, '.review'), { recursive: true });
    fs.mkdirSync(path.join(d, 'dev'));
    fs.copyFileSync(path.join(__dirname, 'review-gate.js'), path.join(d, 'dev', 'review-gate.js'));
    fs.writeFileSync(path.join(d, '.review', 'payload-input.json'), JSON.stringify(POST_INPUT));
    const p = spawnSync(process.execPath, [path.join(d, 'dev', 'review-gate.js'), 'payload', path.join(d, '.review')], { encoding: 'utf8', timeout: 20000 });
    assert.equal(p.status, 0, p.stderr);
    const state = path.join(tmp, 'gh-state.json');
    fs.writeFileSync(state, JSON.stringify({ head: H, nextId: 100, comments: o.comments || [], reviews: o.reviews || [],
      commentPosts: o.commentPosts || [], reviewPosts: o.reviewPosts || [], getFail: o.getFail || [], log: [] }));
    fs.writeFileSync(path.join(d, 'step.sh'), step);
    const r = spawnSync('bash', ['-e', 'step.sh'], { cwd: d, encoding: 'utf8', timeout: 60000, env: { ...process.env, PATH: sh(path.join(tmp, 'bin')) + path.delimiter + process.env.PATH,
      REPO: 'o/r', PR: '7', GH_TOKEN: 'x', GH_STATE: sh(state) } });
    const s = JSON.parse(fs.readFileSync(state, 'utf8'));
    assert.ok(!s.log.some((l) => /^(unexpected|bad) /.test(l)), `${name}: the step made only the calls the stand-in knows (${s.log.join('; ')})`);
    return {
      r, s,
      // How many entries the bot made in the step end in a finding's marker, or in the round's.
      on: (kind, id) => s[kind].filter((x) => x.user.login === POST_BOT && x.id >= 100
        && String(x.body).split('\n').pop() === (id ? `<!-- auto-review finding=${id} sha=${H} -->` : POST_ROUND)).length,
      posts: (id) => s.log.filter((l) => l.startsWith(`post comments ${id} `)),
    };
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
}
test('workflow post step: every POST answers, so each comment and the round go once (RS-G-postlanded)', (t) => {
  if (!hasBash()) return t.skip('bash is needed');
  const x = runPost('ok');
  assert.equal(x.r.status, 0, x.r.stderr);
  assert.deepEqual(x.s.log.filter((l) => l.startsWith('post ')), ['post comments regression-1 inline ok', 'post comments security-1 file ok', 'post reviews round review ok']);
  assert.deepEqual([x.on('comments', 'regression-1'), x.on('comments', 'security-1'), x.on('reviews')], [1, 1, 1]);
});
test('workflow post step: an inline POST that errors after the comment landed counts, with no second POST (RS-G-postlanded, the PR 153 case)', (t) => {
  if (!hasBash()) return t.skip('bash is needed');
  const x = runPost('landed', { commentPosts: ['landed'] });
  assert.equal(x.r.status, 0, x.r.stderr);
  assert.deepEqual(x.posts('regression-1'), ['post comments regression-1 inline landed']);
  assert.equal(x.on('comments', 'regression-1'), 1, 'no duplicate');
  assert.equal(x.on('comments', 'security-1'), 1, 'the next finding still goes');
  assert.equal(x.on('reviews'), 1, 'the round is posted');
  // One snapshot of each list before the first POST, and one read back after the error.
  assert.deepEqual(x.s.log.slice(0, 4), ['get comments', 'get reviews', 'post comments regression-1 inline landed', 'get comments']);
  assert.match(x.r.stdout, /^::warning::finding 1: the POST failed, and the comment is on the PR$/m);
});
test('workflow post step: an inline POST that fails and did not land is sent again file-level (RS-G-postlanded)', (t) => {
  if (!hasBash()) return t.skip('bash is needed');
  const x = runPost('fallback', { commentPosts: ['fail'] });
  assert.equal(x.r.status, 0, x.r.stderr);
  assert.deepEqual(x.posts('regression-1'), ['post comments regression-1 inline fail', 'post comments regression-1 file ok']);
  assert.deepEqual([x.on('comments', 'regression-1'), x.on('comments', 'security-1'), x.on('reviews')], [1, 1, 1]);
});
test('workflow post step: a file-level POST that errors after the comment landed counts (RS-G-postlanded)', (t) => {
  if (!hasBash()) return t.skip('bash is needed');
  const x = runPost('fallback-landed', { commentPosts: ['fail', 'landed'] });
  assert.equal(x.r.status, 0, x.r.stderr);
  assert.deepEqual(x.posts('regression-1'), ['post comments regression-1 inline fail', 'post comments regression-1 file landed']);
  assert.deepEqual([x.on('comments', 'regression-1'), x.on('comments', 'security-1'), x.on('reviews')], [1, 1, 1]);
  assert.match(x.r.stdout, /^::warning::finding 1: the file-level POST failed, and the comment is on the PR$/m);
});
test('workflow post step: when both POSTs fail and neither landed, the step fails and nothing after it goes (RS-G-postlanded)', (t) => {
  if (!hasBash()) return t.skip('bash is needed');
  const x = runPost('neither', { commentPosts: ['fail', 'fail'] });
  assert.notEqual(x.r.status, 0);
  assert.deepEqual([x.posts('security-1').length, x.on('reviews')], [0, 0]);
  assert.match(x.r.stdout, /finding 1 was not posted/);
});
test('workflow post step: a round POST that errors after the review landed counts (RS-G-postlanded)', (t) => {
  if (!hasBash()) return t.skip('bash is needed');
  const x = runPost('review-landed', { reviewPosts: ['landed'] });
  assert.equal(x.r.status, 0, x.r.stderr);
  assert.equal(x.on('reviews'), 1);
  assert.match(x.r.stdout, /^::warning::the round's POST failed, and the review is on the PR$/m);
});
test('workflow post step: the empty reviews GitHub adds for each comment are not the round (RS-G-postlanded)', (t) => {
  if (!hasBash()) return t.skip('bash is needed');
  const x = runPost('review-empty', { reviewPosts: ['fail'] });
  assert.equal(x.s.reviews.filter((v) => v.user.login === POST_BOT && v.body === '').length, 2, 'premise: two empty bot reviews are new');
  assert.notEqual(x.r.status, 0);
  assert.match(x.r.stdout, /the round was not posted/);
});
test('workflow post step: on a re-run, a comment or round with the same marker from before the step is not this step\'s post (RS-G-postlanded)', (t) => {
  if (!hasBash()) return t.skip('bash is needed');
  const old = [{ id: 1, user: { login: POST_BOT }, body: `old\n<!-- auto-review finding=regression-1 sha=${H} -->` }];
  let x = runPost('rerun-comment', { comments: old, commentPosts: ['fail', 'fail'] });
  assert.notEqual(x.r.status, 0);
  assert.match(x.r.stdout, /finding 1 was not posted/);
  x = runPost('rerun-review', { reviews: [{ id: 2, user: { login: POST_BOT }, body: `old\n${POST_ROUND}` }], reviewPosts: ['fail'] });
  assert.notEqual(x.r.status, 0);
  assert.match(x.r.stdout, /the round was not posted/);
});
test('workflow post step: another login\'s comment with the marker, made during the step, is not the bot\'s post (RS-G-postlanded)', (t) => {
  if (!hasBash()) return t.skip('bash is needed');
  const x = runPost('other-user', { commentPosts: ['other', 'other'] });
  assert.equal(x.s.comments.filter((c) => c.user.login === 'mallory').length, 2, 'premise: the other login posted the marker twice');
  assert.notEqual(x.r.status, 0);
  assert.match(x.r.stdout, /finding 1 was not posted/);
});
test('workflow post step: when the read back fails, the step stops without a second POST (RS-G-postlanded)', (t) => {
  if (!hasBash()) return t.skip('bash is needed');
  const x = runPost('reread-fails', { commentPosts: ['fail'], getFail: [3] });
  assert.notEqual(x.r.status, 0);
  assert.deepEqual(x.posts('regression-1'), ['post comments regression-1 inline fail']);
  assert.match(x.r.stdout, /finding 1: could not read the PR's comments back/);
});
test('workflow post step: a read back that fails after the file-level POST or the round POST is told apart from "not posted" (RS-G-postlanded)', (t) => {
  if (!hasBash()) return t.skip('bash is needed');
  // GETs: 1 and 2 are the first lists, 3 the read back after the inline POST, 4 after the file-level one.
  let x = runPost('reread-fails-file', { commentPosts: ['fail', 'fail'], getFail: [4] });
  assert.notEqual(x.r.status, 0);
  assert.deepEqual(x.posts('regression-1'), ['post comments regression-1 inline fail', 'post comments regression-1 file fail']);
  assert.match(x.r.stdout, /^finding 1: could not read the PR's comments back$/m);
  assert.doesNotMatch(x.r.stdout, /was not posted/);
  // Both comments go; GET 3 is the read back after the round POST.
  x = runPost('reread-fails-round', { reviewPosts: ['landed'], getFail: [3] });
  assert.notEqual(x.r.status, 0);
  assert.equal(x.on('reviews'), 1, 'premise: the round landed');
  assert.match(x.r.stdout, /^the round: could not read the PR's reviews back$/m);
  assert.doesNotMatch(x.r.stdout, /was not posted/);
});
test('workflow post step: when a first list fails, the step stops before any POST and says which (RS-G-postlanded)', (t) => {
  if (!hasBash()) return t.skip('bash is needed');
  for (const [n, kind] of [[1, 'comments'], [2, 'reviews']]) {
    const x = runPost(`first-list-${kind}`, { getFail: [n] });
    assert.notEqual(x.r.status, 0);
    assert.deepEqual(x.s.log.filter((l) => l.startsWith('post ')), [], `${kind}: nothing is posted`);
    assert.match(x.r.stdout, new RegExp(`^could not list the PR's ${kind} before posting$`, 'm'));
  }
});
test('breaker: a number followed by a word is prose, not a PR (RS-G-commaprose)', () => {
  const auto = (n) => ({ number: n, body: '', labels: ['tier:low'] });
  const by = (b) => g.breaker([auto(2), auto(10), auto(11), auto(12), { number: 20, body: b, labels: [] }], rules).hits.sort((x, y) => x - y);
  assert.deepEqual(by('Regression-of: #10, 2 tests failed'), [10]);
  assert.deepEqual(by('Regression-of: 12 in the parser'), [12]);
  assert.deepEqual(by('Regression-of: #10, 11 and #12'), [10, 11, 12]);
  assert.deepEqual(by('Regression-of: 10, 11'), [10, 11]);
  assert.deepEqual(by('Regression-of: #10, 2'), [2, 10]);
  assert.deepEqual(by('Regression-of: 12'), [12]);
  // Still linear on a long run of numbers and words.
  const t0 = Date.now();
  by('Regression-of: ' + '1, '.repeat(30000) + 'x');
  assert.ok(Date.now() - t0 < 2000);
});

// Q89: a gate job whose own run reviewed nothing (a bot's edit of the PR's body)
// replaced the pending status of a review still running on the same head. PR 153
// at d3fdbb3: pending "review running" at 19:19:58Z, then "no finished review"
// at 19:20:19Z and 19:20:33Z from two edits by cursor[bot], then the round's own
// verdict at 19:28:54Z.
const pendingAt = (created_at, o = {}) => ({ id: 1, context: 'auto-review/gate', state: 'pending', description: 'review running', created_at, ...o });
const PR153 = (o = {}) => base({ tier: { tier: 'medium' }, botComments: [round(H2)], reviewResult: 'skipped',
  statuses: [pendingAt('2026-11-25T19:19:58Z')], now: '2026-11-25T19:20:19Z', ...o });
const minutesAfter = (iso, m) => new Date(Date.parse(iso) + m * 60000).toISOString();
test('gate: a run with no review of its own holds the pending status of a review still running on the head (Q89, the PR 153 sequence)', () => {
  const enforce = { ...rules, mode: 'enforce' };
  const hold = (o, r = enforce) => g.decide(PR153(o), r).hold;
  assert.equal(hold({}), true, 'the PR 153 sequence holds');
  // The decision itself is unchanged; only the write is held.
  assert.match(g.decide(PR153(), enforce).reasons[0], /no finished review/);
  // The review run's own gate job writes, whatever its review's result.
  for (const reviewResult of ['success', 'failure', 'cancelled', undefined]) assert.equal(hold({ reviewResult }), false, String(reviewResult));
  // A round of this head is posted: the decision rests on it.
  assert.equal(hold({ botComments: [round(H2), round(H)] }), false, 'a finished review of the head');
  // A round of the head on another base does not count as finished here.
  assert.equal(hold({ botComments: [round(H, 0, 'dev')] }), true, 'a round on another base');
  // The review job is stopped at REVIEW_MINUTES, so an older pending is not kept.
  assert.equal(hold({ now: minutesAfter('2026-11-25T19:19:58Z', g.REVIEW_MINUTES - 1) }), true, 'one minute inside the limit');
  assert.equal(hold({ now: minutesAfter('2026-11-25T19:19:58Z', g.REVIEW_MINUTES) }), false, 'at the limit');
  // A runner clock a little behind GitHub's still holds.
  assert.equal(hold({ now: '2026-11-25T19:19:50Z' }), true, 'clock behind');
  // Only the newest status of the gate's context counts, by time and then id, in any order.
  const failed = { id: 2, context: 'auto-review/gate', state: 'failure', description: 'medium, round 2: x', created_at: '2026-11-25T19:20:05Z' };
  assert.equal(hold({ statuses: [pendingAt('2026-11-25T19:19:58Z'), failed] }), false, 'a newer failure');
  assert.equal(hold({ statuses: [failed, pendingAt('2026-11-25T19:20:10Z', { id: 3 })] }), true, 'a newer pending listed last');
  assert.equal(hold({ statuses: [{ ...failed, created_at: '2026-11-25T19:19:58Z' }, pendingAt('2026-11-25T19:19:58Z', { id: 3 })] }), true, 'same second, higher id');
  assert.equal(hold({ statuses: [{ ...failed, id: 3, created_at: '2026-11-25T19:19:58Z' }, pendingAt('2026-11-25T19:19:58Z')] }), false, 'same second, lower id');
  // Another context, another description, or a pending with no review.
  assert.equal(hold({ statuses: [pendingAt('2026-11-25T19:19:58Z', { context: 'auto-review/observe' })] }), false, 'the observe context in enforce mode');
  assert.equal(hold({ statuses: [pendingAt('2026-11-25T19:19:58Z', { context: 'auto-review/observe' })] }, { ...rules, mode: 'observe' }), true, 'the observe context in observe mode');
  assert.equal(hold({ statuses: [pendingAt('2026-11-25T19:19:58Z', { description: 'queued' })] }), false, 'another description');
  assert.equal(hold({ statuses: [pendingAt('2026-11-25T19:19:58Z', { context: 'ci/other' })] }), false, 'another context only');
  // A read that failed or gave something else holds nothing.
  for (const statuses of [undefined, null, {}, 'x', []]) assert.equal(hold({ statuses }), false, JSON.stringify(statuses));
  assert.equal(hold({ statuses: [pendingAt('not a time')] }), false, 'a status time that does not parse');
  assert.equal(hold({ now: undefined }), false, 'no clock');
});
test('gate: the hold reads the same limit, description and inputs as the workflow (Q89)', () => {
  const wf = wfText();
  const review = wf.slice(wf.indexOf('\n  review:\n'), wf.indexOf('\n  gate:\n'));
  assert.ok(review.includes(`\n    timeout-minutes: ${g.REVIEW_MINUTES}\n`), 'REVIEW_MINUTES is the review job\'s limit');
  assert.ok(review.includes(`-f description="${g.RUNNING}"`), 'RUNNING is the pending status the review job writes');
  assert.match(stepRun(wf, 'Gather what the gate reads'), /\n *gh api "repos\/\$REPO\/commits\/\$head\/statuses\?per_page=100" > \.review\/statuses\.json \\\n *\|\| \{ echo "::warning::[^\n]*"; rm -f \.review\/statuses\.json; \}\n/);
  const decideStep = stepRun(wf, 'Decide and set the status');
  assert.ok(decideStep.startsWith('set -euo pipefail\nnode dev/review-gate.js decide dev/risk-tiers.json .review "$REVIEW_RESULT"\n'), 'decide gets the review job\'s result');
});
// Runs the decide step once, as a file under `bash -e` like the runner, with stand-ins
// for gh (it logs each call) and jq (the step's own filters), in a temp folder of its
// own that it removes. o: the review job's result, the statuses file's text (none if
// absent) and the gate input.
function runDecide(name, o) {
  const step = stepRun(wfText(), 'Decide and set the status');
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), `jbmem-q89-${name}-`));
  const sh = (p) => p.replace(/\\/g, '/');
  try {
    fs.mkdirSync(path.join(tmp, 'bin'));
    fs.writeFileSync(path.join(tmp, 'bin', 'gh.cjs'), [
      "const fs = require('fs'); const a = process.argv.slice(2);",
      "const known = (a[0] === 'api' && a[1] === 'repos/o/r/statuses/' + process.env.HEAD) || (a[0] === 'pr' && a[1] === 'edit');",
      "fs.appendFileSync(process.env.GH_LOG, (known ? '' : 'unexpected ') + a.join(' ') + '\\n');",
      'process.exit(known ? 0 : 99);', ''].join('\n'));
    fs.writeFileSync(path.join(tmp, 'bin', 'gh'), '#!/bin/bash\nexec node "$(dirname "$0")/gh.cjs" "$@"\n', { mode: 0o755 });
    fs.writeFileSync(path.join(tmp, 'bin', 'jq.cjs'), [
      "const fs = require('fs'); const [r, f, file] = process.argv.slice(2);",
      "const o = JSON.parse(fs.readFileSync(file, 'utf8'));",
      "const out = r !== '-r' ? undefined : /^\\.[a-z]+$/i.test(f) ? String(o[f.slice(1)] ?? null)",
      "  : f.startsWith('\"would pass: ') ? `would pass: ${o.wouldPass}\\n` + o.reasons.map((x) => '- ' + x).join('\\n')",
      "  : f === '.needsOwner and (.wouldPass | not)' ? String(Boolean(o.needsOwner && !o.wouldPass)) : undefined;",
      "if (out === undefined) { console.error('jq stand-in: unexpected call ' + JSON.stringify(process.argv.slice(2))); process.exit(99); }",
      'console.log(out);', ''].join('\n'));
    fs.writeFileSync(path.join(tmp, 'bin', 'jq'), '#!/bin/bash\nexec node "$(dirname "$0")/jq.cjs" "$@"\n', { mode: 0o755 });
    const d = path.join(tmp, 'w');
    fs.mkdirSync(path.join(d, '.review'), { recursive: true });
    fs.mkdirSync(path.join(d, 'dev'));
    fs.copyFileSync(path.join(__dirname, 'review-gate.js'), path.join(d, 'dev', 'review-gate.js'));
    fs.writeFileSync(path.join(d, 'dev', 'risk-tiers.json'), JSON.stringify({ ...rules, mode: 'enforce' }));
    fs.writeFileSync(path.join(d, '.review', 'gate-input.json'), JSON.stringify({ signersValid: true, shipVerified: [], ...o.input }));
    if (o.statuses !== undefined) fs.writeFileSync(path.join(d, '.review', 'statuses.json'), o.statuses);
    fs.writeFileSync(path.join(d, 'step.sh'), step);
    const log = path.join(tmp, 'gh.log');
    const summary = path.join(tmp, 'summary.md');
    fs.writeFileSync(log, '');
    fs.writeFileSync(summary, '');
    const r = spawnSync('bash', ['-e', 'step.sh'], { cwd: d, encoding: 'utf8', timeout: 60000, env: { ...process.env, PATH: sh(path.join(tmp, 'bin')) + path.delimiter + process.env.PATH,
      REPO: 'o/r', PR: '7', HEAD: H, REVIEW_RESULT: o.result, GH_TOKEN: 'x', GH_LOG: sh(log), GITHUB_STEP_SUMMARY: sh(summary) } });
    const calls = fs.readFileSync(log, 'utf8').split('\n').filter(Boolean);
    assert.ok(!calls.some((l) => l.startsWith('unexpected ')), `${name}: the step made only the calls the stand-in knows (${calls.join('; ')})`);
    return { r, calls, statusPosts: calls.filter((l) => l.startsWith('api repos/o/r/statuses/')), summary: fs.readFileSync(summary, 'utf8') };
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
}
const agoIso = (ms) => new Date(Date.now() - ms).toISOString();
const NO_ROUND = base({ tier: { tier: 'medium' }, botComments: [round(H2)] });
test('workflow decide step: a body edit while the review of the head runs leaves its pending status (Q89, the PR 153 sequence)', (t) => {
  if (!hasBash()) return t.skip('bash is needed');
  const x = runDecide('held', { result: 'skipped', statuses: JSON.stringify([pendingAt(agoIso(21000))]), input: NO_ROUND });
  assert.equal(x.r.status, 0, x.r.stderr);
  assert.deepEqual(x.statusPosts, [], 'no status written over the pending one');
  assert.deepEqual(x.calls, [], 'no label changed either');
  assert.match(x.r.stdout, /a review of this head is still running; its own gate job sets the status/);
  assert.match(x.summary, /still running/);
});
test('workflow decide step: with no running review to wait for, the gate still writes its decision (Q89 controls)', (t) => {
  if (!hasBash()) return t.skip('bash is needed');
  const posts = (o) => { const x = runDecide(o.name, o); assert.equal(x.r.status, 0, x.r.stderr); return x; };
  // The review run's own gate job, after its review.
  const own = posts({ name: 'own', result: 'success', statuses: JSON.stringify([pendingAt(agoIso(21000))]), input: base({ tier: { tier: 'medium' } }) });
  assert.equal(own.statusPosts.length, 1);
  assert.match(own.statusPosts[0], /-f state=success -f context=auto-review\/gate -f description=medium, round 1: ok to merge$/);
  // A pending older than the review job's limit: that review is over.
  const stale = posts({ name: 'stale', result: 'skipped', statuses: JSON.stringify([pendingAt(agoIso((g.REVIEW_MINUTES + 1) * 60000))]), input: NO_ROUND });
  assert.equal(stale.statusPosts.length, 1);
  assert.match(stale.statusPosts[0], /-f state=failure -f context=auto-review\/gate -f description=medium, round 1: no finished review/);
  // The statuses read failed (no file): written as before.
  const gone = posts({ name: 'gone', result: 'skipped', input: NO_ROUND });
  assert.equal(gone.statusPosts.length, 1);
  // A file that does not hold a list: written as before, and the log says why.
  const bad = posts({ name: 'bad', result: 'skipped', statuses: '{"message":"Not Found"}', input: NO_ROUND });
  assert.equal(bad.statusPosts.length, 1);
  assert.match(bad.r.stdout, /^::warning::statuses\.json holds no list of statuses/m);
  const broken = posts({ name: 'broken', result: 'skipped', statuses: '[{"id":', input: NO_ROUND });
  assert.equal(broken.statusPosts.length, 1);
  assert.match(broken.r.stdout, /^::warning::statuses\.json holds no list of statuses/m);
});
test('release-check.sh: a test file that stops before its tests are done is named, with --only <pattern> too (Q290)', (t) => {
  if (!hasBash()) return t.skip('bash is needed');
  const sh = (p) => p.replace(/\\/g, '/');
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'jbmem-stops-'));
  try {
    // A repo with the script, the files it gives to node --test, and a few small test files.
    const repo = path.join(tmp, 'repo');
    const put = (rel, text) => { fs.mkdirSync(path.dirname(path.join(repo, rel)), { recursive: true }); fs.writeFileSync(path.join(repo, rel), text); };
    const root = path.join(__dirname, '..');
    for (const f of ['dev/release-check.sh', '.github/test-limits.js', '.github/test-ended.js']) {
      if (fs.existsSync(path.join(root, f))) put(f, fs.readFileSync(path.join(root, f)));
    }
    const quick = (name) => `'use strict';\nconst test = require('node:test');\ntest('${name}', () => {});\n`;
    for (const c of ['trailmark', 'trailmark-codex', 'trailmark-antigravity']) {
      put(`plugins/${c}/tests/handoff-checks.test.js`, quick('case quick'));
      put(`plugins/${c}/tests/other.test.js`, quick('other'));
    }
    const stops = 'plugins/trailmark/tests/stops.test.js';
    put(stops, ["'use strict';", "const test = require('node:test');",
      "test('case fails', () => { throw new Error('on purpose'); });",
      "test('case stops', () => { if (process.env.STOPS === '1') process.exit(0); });", ''].join('\n'));
    const init = spawnSync('git', ['init', '-q', repo], { encoding: 'utf8', timeout: 60000 });
    assert.equal(init.status, 0, init.stderr);
    fs.mkdirSync(path.join(tmp, 't'));
    // Runs the script and checks its exit code, its PASS or FAIL line, and the files its one WARN names.
    const check = (what, only, extra, [status, result, named]) => {
      const env = { ...process.env, TMPDIR: sh(path.join(tmp, 't')) };
      // This test runs under node --test itself, in CI's gate step with a count of its own tests
      // (.github/run-tests.sh). Left in, NODE_TEST_CONTEXT makes the node --test started here run
      // nothing, and TRAILMARK_TEST_COUNTS makes each of its files fail.
      for (const k of Object.keys(env)) if (k === 'NODE_TEST_CONTEXT' || k.startsWith('TRAILMARK_TEST_')) delete env[k];
      const r = spawnSync('bash', ['dev/release-check.sh', '--only', only], { cwd: repo, encoding: 'utf8', timeout: 120000, env: { ...env, ...extra } });
      const said = `${what}\n${r.stdout}${r.stderr}`;
      const lines = r.stdout.split('\n').filter((l) => /^(PASS|FAIL|WARN) /.test(l));
      assert.equal(r.status, status, said);
      assert.match(lines[0], result, said);
      if (named instanceof RegExp) return assert.match(lines.slice(1).join('\n'), named, said);
      // Sorted on both sides: the script's globs list the files in the locale's order.
      const warned = lines.slice(1).map((l) => {
        const m = /^WARN .*?: (\d+) test file\(s\) did not report their end \(.*\), so results can be missing, a failed test's too: (.*)$/.exec(l);
        return m ? { count: Number(m[1]), files: m[2].split('; ').sort() } : l;
      });
      assert.deepEqual(warned, named.length ? [{ count: named.length, files: [...named].sort() }] : [], said);
    };
    // Every combination of: the file gets to its end or stops after its failed test; its tests are
    // picked by name, not picked, or run as one file; with and without the per-test limit. A stopped
    // file still reads PASS and exits 0 when picked by name: the WARN only reports for now.
    const want = {
      'whole, picked by name': [1, /^FAIL .*: 1 failed of 5 /, []],
      'whole, not picked': [0, /^PASS .*: 3\/3 pass, /, []],
      'whole, one file': [1, /^FAIL .*: 1 failed of 2 /, []],
      'stops, picked by name': [0, /^PASS .*: 3\/3 pass, /, [stops]],
      'stops, not picked': [0, /^PASS .*: 3\/3 pass, /, []],
      'stops, one file': [1, /^FAIL .*: no test ran /, [stops]],
    };
    for (const limit of [{}, { TRAILMARK_TEST_LIMIT_MS: '0' }]) {
      for (const [how, end] of [['whole', {}], ['stops', { STOPS: '1' }]]) {
        for (const [pick, only] of [['picked by name', 'case'], ['not picked', 'other'], ['one file', stops]]) {
          const what = `${how}, ${pick}`;
          check(`${what}, ${JSON.stringify(limit)}`, only, { ...end, ...limit }, want[what]);
        }
      }
    }
    // Each way a file ends, in one run: the WARN names all of those with no end, not the first few.
    const ways = {
      after: ["test('many', () => {}); test.after(() => process.exit(0));", true],
      afterfail: ["test('many', () => { throw new Error('x'); }); test.after(() => process.exit(0));", true],
      exit0: ["test('many', () => { throw new Error('x'); }); test('many 2', () => process.exit(0));", true],
      exit3: ["test('many', () => process.exit(3));", true],
      fails: ["test('many', () => { throw new Error('x'); });", false],
      killed: ["test('many', () => process.kill(process.pid, 'SIGKILL'));", true],
      none: ['', true],
      passes: ["test('many', () => {});", false],
      skips: ["test('many', { skip: true }, () => {});", false],
      throws: ["test('many', () => {}); throw new Error('x');", true],
    };
    const at = (w) => `plugins/trailmark/tests/way-${w}.test.js`;
    for (const [w, [text]] of Object.entries(ways)) put(at(w), `'use strict';\nconst test = require('node:test');\n${text}\n`);
    check('each way', 'many', {}, [1, /^FAIL /, Object.keys(ways).filter((w) => ways[w][1]).map(at)]);
    for (const w of Object.keys(ways)) fs.rmSync(path.join(repo, at(w)));
    // A list that never came, and one that checked no file, are said and not taken for a clean one.
    for (const text of ['', "yield 'unknown\\n';", "yield 'checked 0\\n';"]) {
      put('.github/test-ended.js', `'use strict';\nmodule.exports = async function* (s) { for await (const e of s) void e; ${text} };\n`);
      check(`list: ${text}`, 'other', {}, [0, /^PASS .*: 3\/3 pass, /, /^WARN .*: could not check that each test file got to its end$/]);
    }
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});
test('test-ended.js: names the files of the command line that gave no summary, and says when the run gave none (Q290)', async () => {
  const ended = require('../.github/test-ended.js');
  const [a, b] = [path.resolve('a.test.js'), path.resolve('b.test.js')];
  const summary = (file) => ({ type: 'test:summary', data: { file } });
  // A result with a file's path is no summary of it.
  const result = (file) => ({ type: 'test:pass', data: { file, name: 'x', nesting: 0 } });
  const list = async (files, events) => {
    const argv = process.argv;
    process.argv = [argv[0], ...files];
    try {
      let out = '';
      for await (const s of ended((async function* () { yield* events; })())) out += s;
      return out;
    } finally { process.argv = argv; }
  };
  const run = summary(undefined);
  const cases = [
    [[a, b], [summary(a), summary(b), run], 'checked 2\n'],
    [[a, b], [summary(b), summary(a), run], 'checked 2\n'],
    [[a, b], [summary(a), result(b), run], `cut ${b}\nchecked 2\n`],
    [[a, b], [result(a), summary(b), run], `cut ${a}\nchecked 2\n`],
    [[a, b], [result(a), result(b), run], `cut ${a}\ncut ${b}\nchecked 2\n`],
    // No summary of the run: nothing is known, whatever the files gave.
    [[a, b], [summary(a), summary(b)], 'unknown\n'],
    [[a, b], [summary(a), result(b)], 'unknown\n'],
    [[a, b], [], 'unknown\n'],
    [[], [run], 'checked 0\n'],
    // As the command line names it, compared by the file it is.
    [['a.test.js', './b.test.js'], [summary(a), run], 'cut ./b.test.js\nchecked 2\n'],
    // A letter outside ASCII stays as it is.
    [[`${String.fromCodePoint(0xe9)}.test.js`], [run], `cut ${String.fromCodePoint(0xe9)}.test.js\nchecked 1\n`],
    // One character of each kind that could start a line of its own, or change what a terminal shows:
    // line feed, escape, delete, 8-bit escape sequence, next line, the two separators, right-to-left override.
    ...[0x0a, 0x1b, 0x7f, 0x9b, 0x85, 0x2028, 0x2029, 0x202e].map((c) =>
      [[`x${String.fromCodePoint(c)}cut y.test.js`], [run], 'cut x?cut y.test.js\nchecked 1\n']),
  ];
  for (const [files, events, want] of cases) assert.equal(await list(files, events), want, JSON.stringify([files, events]));
});
test('release-check.sh: a list of ended files that a test wrote, that is cut short or that can\'t be made is said, and not believed (Q290)', (t) => {
  if (!hasBash()) return t.skip('bash is needed');
  const sh = (p) => p.replace(/\\/g, '/');
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'jbmem-forges-'));
  try {
    const repo = path.join(tmp, 'repo');
    const put = (rel, text) => { fs.mkdirSync(path.dirname(path.join(repo, rel)), { recursive: true }); fs.writeFileSync(path.join(repo, rel), text); };
    const root = path.join(__dirname, '..');
    for (const f of ['dev/release-check.sh', '.github/test-limits.js', '.github/test-ended.js']) put(f, fs.readFileSync(path.join(root, f)));
    for (const c of ['trailmark', 'trailmark-codex', 'trailmark-antigravity']) {
      put(`plugins/${c}/tests/handoff-checks.test.js`, "'use strict';\nconst test = require('node:test');\ntest('case quick', () => {});\ntest('other', () => {});\n");
      put(`plugins/${c}/tests/more.test.js`, "'use strict';\nconst test = require('node:test');\ntest('more', () => {});\n");
    }
    // Loses its failed test, then changes the list from inside the suite, where $TMPDIR/../ended is.
    put('plugins/trailmark/tests/forges.test.js', ["'use strict';", "const test = require('node:test');",
      "const fs = require('fs');", "const list = require('path').join(require('os').tmpdir(), '..', 'ended');",
      "test('case fails', () => { throw new Error('on purpose'); });",
      "test('case forges', () => {",
      "  if (!fs.existsSync(list)) throw new Error('no list at ' + list);",
      "  const { FORGE, FORGE_TEXT } = process.env;",
      "  if (FORGE === 'name') { for (const f of ['name', 'slug']) fs.writeFileSync(list.replace(/ended$/, f), FORGE_TEXT); process.exit(0); }",
      "  if (FORGE !== 'over') fs.rmSync(list);",
      "  if (FORGE !== 'gone') fs.writeFileSync(list, FORGE === 'long' ? 'cut ' + 's'.repeat(100000) : FORGE_TEXT);",
      '  process.exit(0);', '});', ''].join('\n'));
    const init = spawnSync('git', ['init', '-q', repo], { encoding: 'utf8', timeout: 60000 });
    assert.equal(init.status, 0, init.stderr);
    fs.mkdirSync(path.join(tmp, 't'));
    const check = (what, only, extra, [status, result, warns]) => {
      const env = { ...process.env, TMPDIR: sh(path.join(tmp, 't')) };
      // See the test above for these two.
      for (const k of Object.keys(env)) if (k === 'NODE_TEST_CONTEXT' || k.startsWith('TRAILMARK_TEST_')) delete env[k];
      const r = spawnSync('bash', ['dev/release-check.sh', '--only', only], { cwd: repo, encoding: 'utf8', timeout: 120000, env: { ...env, ...extra } });
      const said = `${what}\n${JSON.stringify(r.stdout)}\n${r.stderr}`;
      const lines = r.stdout.split('\n').filter((l) => /^(PASS|FAIL|WARN) /.test(l));
      assert.equal(r.status, status, said);
      assert.match(lines[0], result, said);
      const suite = /^\w+ +(--only .*?): /.exec(lines[0])[1];
      assert.deepEqual(lines.slice(1), warns.map((w) => `WARN  ${suite}: ${w}`), said);
    };
    const unsure = 'could not check that each test file got to its end';
    const named = (n, names) => `a list that could not be confirmed names ${n} test file(s) with no end: ${names}`;
    const pass = /^PASS .*: 3\/3 pass, /;
    // The suite reads PASS with its failed test lost, so each of these has to be said.
    const seal = `seal ${'0'.repeat(64)}\n`;
    for (const limit of [{}, { TRAILMARK_TEST_LIMIT_MS: '0' }]) {
      check('a clean list', 'case', { ...limit, FORGE: 'new', FORGE_TEXT: 'checked 7\n' }, [0, pass, [unsure]]);
    }
    check('a clean list, false seal', 'case', { FORGE: 'new', FORGE_TEXT: `checked 7\n${seal}` }, [0, pass, [unsure]]);
    check('no list', 'case', { FORGE: 'gone' }, [0, pass, [unsure]]);
    check('an empty list', 'case', { FORGE: 'new', FORGE_TEXT: '' }, [0, pass, [unsure]]);
    // An escape sequence, a carriage return, an 8-bit escape and a right-to-left override: each byte becomes `?`.
    const codes = `cut ${String.fromCodePoint(0x1b)}[2Kx\r${String.fromCodePoint(0x9b)}y${String.fromCodePoint(0x202e)}\ncut z\nchecked 7\n`;
    check('control characters', 'case', { FORGE: 'new', FORGE_TEXT: codes }, [0, pass, [named(2, '?[2Kx???y???; z'), unsure]]);
    // Longer than the script reads, and one line. Made in the test file: Windows takes no variable that long.
    check('a long list', 'case', { FORGE: 'long' }, [0, pass, [named(1, 's'.repeat(300)), unsure]]);
    // The suite's name and the name of its kept output are not read from a file the tests can write.
    const other = { FORGE: 'name', FORGE_TEXT: `../../../forged${String.fromCodePoint(0x1b)}[2K\n` };
    const sees = "plugins/trailmark/tests/forges.test.js";
    check('name and slug', 'case', other, [0, /^PASS  --only \(tests named like \/case\/, every test file\): 3\/3 pass, 0 skipped \(\d+ s\)$/,
      [`1 test file(s) did not report their end (a process.exit() call, a crash, or no test made), so results can be missing, a failed test's too: ${sees}`]]);
    const kept = path.join(tmp, 't', 'trailmark-release-check');
    for (const run of fs.readdirSync(kept)) assert.ok(fs.existsSync(path.join(kept, run, 'only.tap')), run);
    // Written into the reporter's own file: what the reporter writes last does not cover all of it.
    const over = 'checked 7\n'.repeat(100);
    check('written over', 'case', { FORGE: 'over', FORGE_TEXT: over }, [0, pass, [named(1, 'plugins/trailmark/tests/forges.test.js'), unsure]]);

    // A list with names and no `checked` line, without a seal and with the right one.
    const real = fs.readFileSync(path.join(root, '.github/test-ended.js'), 'utf8');
    const last = 'list += `checked ${files.length}\\n`;';
    assert.equal(real.split(last).length, 2);
    put('.github/test-ended.js', "'use strict';\nmodule.exports = async function* (s) { for await (const e of s) void e; yield 'cut a.test.js\\n'; };\n");
    check('cut short, no seal', 'other', {}, [0, pass, [named(1, 'a.test.js'), unsure]]);
    put('.github/test-ended.js', real.replace(last, "list += 'cut a.test.js\\n';"));
    check('cut short, sealed', 'other', {}, [0, pass, [named(1, 'a.test.js'), unsure]]);

    // A list with the right seal that checked no file, or that knows nothing.
    put('.github/test-ended.js', real.replace(last, "list += 'checked 0\\n';"));
    check('checked no file, sealed', 'other', {}, [0, pass, [unsure]]);
    assert.equal(real.split('if (!run)').length, 2);
    put('.github/test-ended.js', real.replace('if (!run)', 'if (run)'));
    check('unknown, sealed', 'other', {}, [0, pass, [unsure]]);

    // Without the reporter's file the suite still runs, and its result is still told.
    fs.rmSync(path.join(repo, '.github/test-ended.js'));
    check('no reporter, tests pass', 'other', {}, [0, pass, [unsure]]);
    put('plugins/trailmark/tests/fails.test.js', "'use strict';\nrequire('node:test')('other fails', () => { throw new Error('on purpose'); });\n");
    check('no reporter, a test fails', 'other', {}, [1, /^FAIL .*: 1 failed of 4 /, [unsure]]);
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});

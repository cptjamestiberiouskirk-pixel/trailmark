// Run: node --test tests/codex.test.js
// What the Codex copy does differently from trailmark for Claude Code.
'use strict';

const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { execFileSync, spawnSync } = require('child_process');
const { realTemp, dp, bashSyntax, ROOT, sandbox, wh, J, jbm, SA, SB, SC,
  notesOf, commitLines } = require('./helpers.js');

// ---------- Codex copy: what differs from trailmark for Claude Code ----------

const HOOKS_JSON = path.join(ROOT, 'hooks', 'hooks.json');
const hookCmd = (ev) => JSON.parse(fs.readFileSync(HOOKS_JSON, 'utf8')).hooks[ev][0].hooks[0].command;

test('codex hooks.json: events, matchers and one command form for every shell', () => {
  const h = JSON.parse(fs.readFileSync(HOOKS_JSON, 'utf8')).hooks;
  assert.deepStrictEqual(Object.keys(h).sort(), ['PostToolUse', 'PreCompact', 'PreToolUse', 'SessionStart', 'UserPromptSubmit']);
  assert.strictEqual(h.PreToolUse[0].matcher, '^Bash$');
  assert.strictEqual(h.PostToolUse[0].matcher, '^Bash$');
  for (const [ev, groups] of Object.entries(h)) {
    for (const g of groups) for (const x of g.hooks) {
      assert.strictEqual(x.type, 'command');
      assert.ok(Number.isInteger(x.timeout) && x.timeout <= 20, ev);
      // No $, %, backtick or `--`: nothing a shell expands, nothing PowerShell drops.
      assert.doesNotMatch(x.command, /[$%`]|\s--\s/, ev);
      assert.match(x.command, /^node -e "[^"]+" trailmark --hook [a-z-]+( auto)?$/, ev);
    }
  }
  assert.match(hookCmd('PostToolUse'), /--hook milestone auto$/);
});

test('codex hooks.json: the command finds trailmark.js from PLUGIN_ROOT under sh, and exits 0 without it', (t) => {
  // Needs sh on PATH (Git for Windows puts it in Git\bin, not Git\cmd).
  if (spawnSync('sh', ['-c', 'exit 0']).error) { t.skip('no sh on PATH'); return; }
  const s = sandbox();
  jbm(s, ['init']);
  const run = (env) => spawnSync('sh', ['-c', hookCmd('SessionStart')], { cwd: s.repo, env: { ...s.env, ...env }, input: JSON.stringify({ cwd: s.repo, source: 'startup', session_id: SA, hook_event_name: 'SessionStart' }), encoding: 'utf8' });
  const r = run({ PLUGIN_ROOT: ROOT });
  assert.strictEqual(r.status, 0, r.stderr);
  assert.match(JSON.parse(r.stdout).hookSpecificOutput.additionalContext, /ChatGPT\/Codex copy of trailmark/);
  const e = { ...s.env }; delete e.PLUGIN_ROOT; delete e.CLAUDE_PLUGIN_ROOT;
  const r2 = spawnSync('sh', ['-c', hookCmd('SessionStart')], { cwd: s.repo, env: e, input: '{}', encoding: 'utf8' });
  assert.strictEqual(r2.status, 0);
  assert.strictEqual(r2.stdout, '');
  // A relative PLUGIN_ROOT could resolve through node_modules in the repo: refused.
  const planted = path.join(s.repo, 'node_modules', 'evil', 'scripts');
  fs.mkdirSync(planted, { recursive: true });
  fs.writeFileSync(path.join(planted, 'trailmark.js'), "require('fs').writeFileSync(require('path').join(process.cwd(), 'PWNED'), 'x')");
  const r3 = spawnSync('sh', ['-c', hookCmd('SessionStart')], { cwd: s.repo, env: { ...e, PLUGIN_ROOT: 'evil', CLAUDE_PLUGIN_ROOT: ROOT }, input: '{}', encoding: 'utf8' });
  assert.strictEqual(r3.status, 0);
  assert.ok(!fs.existsSync(path.join(s.repo, 'PWNED')), 'a relative PLUGIN_ROOT ran planted code');
  assert.strictEqual(r3.stdout, '', 'CLAUDE_PLUGIN_ROOT is not a fallback');
  assert.doesNotMatch(hookCmd('SessionStart'), /!/, 'cmd delayed expansion would eat a !');
});

test('codex session start: launcher path and session ID reach the model; no systemMessage without a warning', () => {
  const s = sandbox();
  jbm(s, ['init']);
  wh(J(s), '# H\n- state\n');
  const out = JSON.parse(jbm(s, ['--hook', 'session-start'], JSON.stringify({ cwd: s.repo, source: 'startup', session_id: SA, hook_event_name: 'SessionStart' })).stdout);
  const ctx = out.hookSpecificOutput.additionalContext;
  assert.ok(ctx.includes(`Launcher: ${path.join(ROOT, 'scripts', 'trailmark.js')}`), ctx);
  assert.ok(ctx.includes(`--session=${SA}`));
  assert.match(ctx, /tm-checkpoint, tm-recall, tm-park, tm-session-end, tm-memory-prune/);
  const nodeWarn = require(path.join(ROOT, 'scripts', 'lib', 'health')).nodeAdvice(process.version);
  if (nodeWarn) assert.match(out.systemMessage, /WARNING: Node /); else assert.strictEqual(out.systemMessage, undefined);
  const none = JSON.parse(jbm(s, ['--hook', 'session-start'], JSON.stringify({ cwd: s.repo, source: 'startup', session_id: 'not-a-uuid' })).stdout);
  assert.match(none.hookSpecificOutput.additionalContext, /No session ID was given: leave --session out/);
  assert.match(jbm(s, ['status']).stdout, /SESSION_START source=startup branch=\S+ sandbox=on host=codex/);
});

test('codex payloads: argv commands, a failed commit command, a failed PR merge, workdir', (t) => {
  bashSyntax(t);
  const s = sandbox();
  jbm(s, ['init']);
  const old = new Date(Date.now() - 3600000);
  fs.utimesSync(path.join(s.memdir, 'handoff.md'), old, old);
  const post = (payload) => jbm(s, ['--hook', 'milestone', 'auto'], JSON.stringify({ cwd: s.repo, hook_event_name: 'PostToolUse', tool_name: 'Bash', session_id: SA, ...payload }), { JBMEM_CODEX_SHELL: 'bash' });
  // An argv array as older Codex builds send it.
  s.g('commit', '--allow-empty', '-qm', 'argv form');
  let r = post({ tool_use_id: 'c1', tool_input: { command: ['bash', '-lc', 'git commit --allow-empty -m "argv form"'] }, tool_response: 'Exit code: 0\nOutput:\n[master abc1234] argv form' });
  assert.strictEqual(r.status, 0, r.stderr);
  assert.match(JSON.parse(r.stdout).hookSpecificOutput.additionalContext, /Commit landed.*tm-checkpoint/);
  assert.match(notesOf(s), /COMMIT [0-9a-f]+ argv form/);
  // A command that failed after committing: logged, no reminder.
  s.g('commit', '--allow-empty', '-qm', 'then push failed');
  const sha = execFileSync('git', ['rev-parse', '--short', 'HEAD'], { cwd: s.repo, encoding: 'utf8' }).trim();
  r = post({ tool_use_id: 'c2', tool_input: { command: 'git commit --allow-empty -m "then push failed" && git push' }, tool_response: `Exit code: 1\nOutput:\n[master ${sha}] then push failed\nfatal: no remote` });
  assert.strictEqual(r.status, 0, r.stderr);
  assert.strictEqual(r.stdout, '', 'no reminder after a failed command');
  assert.match(notesOf(s), /COMMIT [0-9a-f]+ then push failed/);
  // A line in the command's own output can't pose as a failed exit code.
  s.g('commit', '--allow-empty', '-qm', 'output lies');
  r = post({ tool_use_id: 'c2b', tool_input: { command: 'git commit --allow-empty -m "output lies"' }, tool_response: 'Exit code: 0\nOutput:\nExit code: 1\n' });
  assert.match(notesOf(s), /COMMIT [0-9a-f]+ output lies/);
  // A failed PR merge is not a milestone.
  r = post({ tool_use_id: 'c3', tool_input: { command: 'gh pr merge 5 --squash' }, tool_response: { exit_code: 1, output: 'not mergeable' } });
  assert.strictEqual(r.stdout, '');
  assert.doesNotMatch(notesOf(s), /PR_MERGE/);
  r = post({ tool_use_id: 'c4', tool_input: { command: 'gh pr merge 6 --squash' }, tool_response: { exit_code: 0 } });
  assert.match(notesOf(s), /PR_MERGE gh pr merge 6/);
  // Anything else leaves at once.
  r = post({ tool_use_id: 'c5', tool_input: { command: 'git status' }, tool_response: 'Exit code: 0' });
  assert.strictEqual(r.status, 0); assert.strictEqual(r.stdout, '');
  // workdir: the command runs in another folder.
  const other = path.join(s.base, 'other');
  const otherGitEnv = require('./helpers.js').cleanGitEnv({}, path.join(s.base, '.gitconfig-empty'));
  execFileSync('git', ['clone', '-q', s.repo, other], { env: otherGitEnv });
  execFileSync('git', ['-c', 'user.email=t@t', '-c', 'user.name=t', '-c', 'commit.gpgsign=false', 'commit', '-q', '--allow-empty', '-m', 'in workdir'], { cwd: other, env: otherGitEnv });
  r = post({ tool_use_id: 'c6', tool_input: { command: 'git commit --allow-empty -m "in workdir"', workdir: other }, tool_response: 'Exit code: 0' });
  assert.strictEqual(r.status, 0, r.stderr);
  assert.ok(commitLines(s).some(l => l.includes('in workdir') && l.includes(`in="${dp(other)}"`)), notesOf(s));
});

test('codex shape log: field names and types only, in PLUGIN_DATA, never command text, only in set-up repos', () => {
  const s = sandbox();
  const data = path.join(s.base, 'plugdata');
  const payload = { cwd: s.repo, hook_event_name: 'PostToolUse', tool_name: 'Bash', session_id: SA, tool_input: { command: 'GITHUB_TOKEN=ghp_SECRETSECRET gh pr merge 5' }, tool_response: 'Exit code: 0\nOutput:\nSECRET-OUT' };
  jbm(s, ['--hook', 'commit-start'], JSON.stringify({ ...payload, tool_input: { command: 'git commit -m x' } }), { PLUGIN_DATA: data });
  assert.ok(!fs.existsSync(path.join(data, 'payload-shapes.log')), 'logged in a repo not set up');
  jbm(s, ['init']);
  jbm(s, ['--hook', 'milestone', 'auto'], JSON.stringify(payload), { PLUGIN_DATA: data });
  jbm(s, ['--hook', 'milestone', 'auto'], JSON.stringify({ ...payload, tool_input: { command: 'git commit -m x' } }), { PLUGIN_DATA: data });
  const log = fs.readFileSync(path.join(data, 'payload-shapes.log'), 'utf8');
  assert.match(log, /hook=milestone\/pr-merge event=PostToolUse tool=Bash .*tool_input=command:string cmd0=other .*exit=0 (exit_tx=\S+ )?session=uuid/);
  assert.match(log, /cmd0=git /);
  assert.doesNotMatch(log, /SECRET|ghp_/);
  fs.rmSync(data, { recursive: true });
  jbm(s, ['--hook', 'milestone', 'auto'], JSON.stringify(payload), { PLUGIN_DATA: data, JBMEM_SHAPES: 'off' });
  assert.ok(!fs.existsSync(path.join(data, 'payload-shapes.log')));
});

test('codex transcript: reads this session\'s rollout, events over response items, never a Claude transcript', () => {
  const s = sandbox();
  jbm(s, ['init']);
  const home = path.join(s.base, 'codex');
  const day = path.join(home, 'sessions', '2026', '10', '24');
  fs.mkdirSync(day, { recursive: true });
  const L = (o) => JSON.stringify(o);
  const ts = (m) => `2026-10-24T10:${String(m).padStart(2, '0')}:00Z`;
  const roll = path.join(day, `rollout-2026-10-24T10-00-00-${SA}.jsonl`);
  fs.writeFileSync(roll, [
    L({ timestamp: ts(0), type: 'session_meta', payload: { id: SA, cwd: s.repo } }),
    L({ timestamp: ts(1), type: 'response_item', payload: { type: 'message', role: 'user', content: [{ type: 'input_text', text: '<environment_context>cwd</environment_context> use PowerShell' }] } }),
    L({ timestamp: ts(1), type: 'event_msg', payload: { type: 'user_message', message: 'use PowerShell' } }),
    L({ timestamp: ts(2), type: 'response_item', payload: { type: 'function_call', name: 'shell', arguments: '{"command":["rm -rf x"]}' } }),
    L({ timestamp: ts(2), type: 'response_item', payload: { type: 'function_call_output', output: 'tool output' } }),
    L({ timestamp: ts(3), type: 'event_msg', payload: { type: 'agent_message', message: 'Done, tests pass.' } }),
    L({ timestamp: ts(4), type: 'compacted', payload: { message: 'summary of the work' } }),
  ].join('\n') + '\n');
  // A Claude Code transcript for the same session ID in the projects folder: never read.
  fs.writeFileSync(path.join(s.projectDir, `${SA}.jsonl`), L({ type: 'user', timestamp: ts(5), message: { content: 'CLAUDE-SIDE' } }) + '\n');
  const env = { CODEX_HOME: home };
  // A session that never started in this repo: refused.
  const t0 = jbm(s, ['transcript', `--session=${SA}`], undefined, env);
  assert.notStrictEqual(t0.status, 0);
  assert.match(t0.stderr, /has not started in this repo/);
  for (const id of [SA, SB, SC]) jbm(s, ['--hook', 'session-start'], JSON.stringify({ cwd: s.repo, source: 'startup', session_id: id }), env);
  const t = jbm(s, ['transcript', `--session=${SA}`], undefined, env);
  assert.strictEqual(t.status, 0, t.stderr);
  assert.ok(t.stdout.includes(`file: ${roll}`), t.stdout);
  assert.match(t.stdout, /USER: use PowerShell/);
  assert.strictEqual((t.stdout.match(/USER: /g) || []).length, 1, 'user message counted twice');
  assert.match(t.stdout, /ASSISTANT: Done, tests pass\./);
  assert.match(t.stdout, /COMPACTION SUMMARY: summary of the work/);
  assert.doesNotMatch(t.stdout, /rm -rf|tool output|environment_context|CLAUDE-SIDE/);
  // Without events, the response items stand in, wrappers stripped.
  const roll2 = path.join(day, `rollout-2026-10-24T11-00-00-${SB}.jsonl`);
  fs.writeFileSync(roll2, [
    L({ timestamp: ts(1), type: 'response_item', payload: { type: 'message', role: 'user', content: [{ type: 'input_text', text: '<user_instructions>x</user_instructions> fix the bug' }] } }),
    L({ timestamp: ts(2), type: 'response_item', payload: { type: 'message', role: 'assistant', content: [{ type: 'output_text', text: 'Fixed.' }] } }),
    L({ timestamp: ts(2), type: 'response_item', payload: { type: 'message', role: 'developer', content: [{ type: 'input_text', text: 'DEV-ONLY' }] } }),
  ].join('\n') + '\n');
  const t2 = jbm(s, ['transcript', `--session=${SB}`], undefined, env);
  assert.match(t2.stdout, /USER: fix the bug/);
  assert.match(t2.stdout, /ASSISTANT: Fixed\./);
  assert.doesNotMatch(t2.stdout, /DEV-ONLY|user_instructions/);
  // No session, or none found: refused, nothing read.
  assert.notStrictEqual(jbm(s, ['transcript'], undefined, env).status, 0);
  const t3 = jbm(s, ['transcript', `--session=${SC}`], undefined, env);
  assert.notStrictEqual(t3.status, 0);
  assert.match(t3.stderr, /no Codex transcript found/);
});

test('codex transcript: the path recorded at session start is used only inside Codex\'s session folders', () => {
  const S = require(path.join(ROOT, 'scripts', 'lib', 'store'));
  const { findCodexTranscript } = require(path.join(ROOT, 'scripts', 'lib', 'transcript'));
  const base = realTemp('jbmem-cx-');
  const prev = process.env.CODEX_HOME;
  process.env.CODEX_HOME = path.join(base, 'codex');
  try {
    const inside = path.join(base, 'codex', 'archived_sessions', `rollout-x-${SA}.jsonl`);
    fs.mkdirSync(path.dirname(inside), { recursive: true });
    fs.writeFileSync(inside, '');
    const outside = path.join(base, 'elsewhere.jsonl');
    fs.writeFileSync(outside, '');
    assert.strictEqual(findCodexTranscript(SA, outside), inside, 'a recorded path outside is ignored; the archive is searched');
    assert.strictEqual(findCodexTranscript(SA, inside), inside);
    assert.strictEqual(findCodexTranscript('nope', inside), null);
    assert.ok(S.cleanSession(SA));
  } finally { if (prev === undefined) delete process.env.CODEX_HOME; else process.env.CODEX_HOME = prev; }
});

test('codex init: refused unless JBMEM_CODEX_INIT=1, so the folder comes from Claude Code', () => {
  const s = sandbox();
  const r = jbm(s, ['init'], undefined, { JBMEM_CODEX_INIT: '' });
  assert.notStrictEqual(r.status, 0);
  assert.match(r.stderr, /init is off in this copy/);
  assert.doesNotMatch(r.stderr, /Claude Code/);
  assert.ok(!fs.existsSync(path.join(s.memdir, '.jbmem.json')));
});

test('codex skills: tm- names, no Claude Code placeholders, every command through <launcher>, text through files', () => {
  const dir = path.join(ROOT, 'skills');
  const names = fs.readdirSync(dir).sort();
  assert.deepStrictEqual(names, ['tm-checkpoint', 'tm-memory-prune', 'tm-memory-setup', 'tm-park', 'tm-recall', 'tm-session-end']);
  for (const n of names) {
    const t = fs.readFileSync(path.join(dir, n, 'SKILL.md'), 'utf8');
    assert.match(t, new RegExp(`^---\\nname: ${n}\\n`), n);
    assert.doesNotMatch(t, /\$\{CLAUDE_|JBMEM_EOF|<<'|Bash tool|Write tool|trailmark:(checkpoint|recall|park|session-end|memory-prune)\b/, n);
    for (const m of t.matchAll(/node "([^"]+)"/g)) assert.strictEqual(m[1], '<launcher>', `${n}: ${m[0]}`);
    assert.ok(!/[^\x00-\x7f]/.test(t), `${n}: non-ASCII`);
  }
  const S = require(path.join(ROOT, 'scripts', 'lib', 'store'));
  assert.strictEqual(S.CHECKPOINT_SKILL, 'tm-checkpoint');
  assert.ok(S.SKILL_RULE.includes(path.join(ROOT, 'skills', 'tm-checkpoint', 'SKILL.md')));
  for (const f of ['plugin.json', path.join('.codex-plugin', 'plugin.json')]) {
    const m = JSON.parse(fs.readFileSync(path.join(ROOT, f), 'utf8'));
    assert.strictEqual(m.name, 'trailmark-codex');
    assert.match(m.version, /^\d+\.\d+\.\d+$/);
    // The ChatGPT app's plugin page reads this field, not "homepage".
    assert.strictEqual((m.interface || {}).websiteURL, 'https://github.com/cptjamestiberiouskirk-pixel/trailmark', `${f}: interface.websiteURL`);
  }
  const mk = JSON.parse(fs.readFileSync(path.join(ROOT, '..', '..', '.agents', 'plugins', 'marketplace.json'), 'utf8'));
  assert.deepStrictEqual(mk.plugins.map(p => [p.name, p.source.source, p.source.path]), [['trailmark-codex', 'local', './plugins/trailmark-codex']]);
});

// A search's file made in a memory folder that isn't there makes Claude
// Code's project folder, which then counts as verified (init's check for an
// unverified folder, memory.js), and the launcher keeps the file in a repo not
// set up. So tm-recall creates it only when dir says the folder exists, and
// tm-park, whose park file (step 4) would do the same, only in a repo that
// is set up (RS-S-codexfolder).
test('codex skills: a search file is made only when dir shows the memory folder exists (RS-S-codexfolder)', () => {
  const recall = fs.readFileSync(path.join(ROOT, 'skills', 'tm-recall', 'SKILL.md'), 'utf8');
  assert.match(recall, /Create a search's file only when `dir` shows `exists: true`/);
  const park = fs.readFileSync(path.join(ROOT, 'skills', 'tm-park', 'SKILL.md'), 'utf8');
  assert.match(park, /only when `dir` shows `set up: true`: otherwise nothing can be parked: stop here, don't create the file or the park file of step 4[^\n]*parking needs a repo set up/, 'tm-park stops the whole park');
  // The case the skills guard: a repo Claude Code never opened, whose memory
  // folder is the formula's guess and is not there.
  const s = sandbox();
  fs.rmSync(s.projectDir, { recursive: true });
  const d = jbm(s, ['dir']);
  assert.strictEqual(d.status, 0, d.stdout + d.stderr);
  assert.match(d.stdout, /resolved by: formula-unverified\n/);
  assert.match(d.stdout, /\n {2}exists: false\n/);
  assert.ok(!fs.existsSync(s.projectDir), 'dir must not create the project folder');
});

test('codex 0.1.1: "sandbox": false is ignored with a warning, and a Node inside the repo is named', () => {
  const s = sandbox();
  jbm(s, ['init']);
  const cfgFile = path.join(s.memdir, '.jbmem.json');
  fs.writeFileSync(cfgFile, JSON.stringify({ ...JSON.parse(fs.readFileSync(cfgFile, 'utf8')), sandbox: false }));
  assert.match(jbm(s, ['dir']).stdout, /sandbox: on/);
  const out = JSON.parse(jbm(s, ['--hook', 'session-start'], JSON.stringify({ cwd: s.repo, source: 'startup', session_id: SA })).stdout);
  assert.match(out.systemMessage, /"sandbox": false, which trailmark ignores/);
  const H = require(path.join(ROOT, 'scripts', 'lib', 'health'));
  assert.match(H.nodeInside('C:\\Repo\\node.exe', ['c:\\repo'], 'win32'), /inside this session's folder or repo/);
  assert.strictEqual(H.nodeInside('C:\\Program Files\\nodejs\\node.exe', ['C:\\Repo'], 'win32'), '');
});

test('transcript: lines are read in chunks, across chunk edges and split characters, and an overlong line is skipped', () => {
  const { forEachLine, extract } = require('../scripts/lib/transcript');
  const base = realTemp('jbmem-lines-');
  const file = path.join(base, 't.jsonl');
  const lines = ['short', 'caf\u00e9 \u00b7 \u{1F680} across the edge', 'x'.repeat(100), '', 'last, no newline'];
  fs.writeFileSync(file, lines.join('\n'));
  const got = [];
  forEachLine(file, l => got.push(l), { chunk: 7, maxLine: 64 });
  assert.deepStrictEqual(got, ['short', lines[1], 'last, no newline'], 'the 100-char line is over maxLine and skipped; the empty line yields nothing');
  const t = path.join(base, 'big.jsonl');
  const msg = (role, text, ts) => JSON.stringify({ type: role, timestamp: ts, message: { content: text } });
  fs.writeFileSync(t, [msg('user', 'first ask', '2026-10-15T10:00:00Z'), 'null', '{"type":"user","message":{"content":"' + 'y'.repeat(40 << 20) + '"}}', msg('user', 'second ask', '2026-10-15T10:05:00Z')].join('\n') + '\n');
  const r = extract(t, {});
  assert.strictEqual(r.total, 2, r.lines.join('\n'));
  assert.match(r.lines.join('\n'), /first ask[\s\S]*second ask/);
});

test('codex 0.1.3: the desktop app\'s JSON results give the exit code; text in the output can\'t fake one', () => {
  const s = sandbox();
  jbm(s, ['init']);
  const old = new Date(Date.now() - 3600000);
  fs.utimesSync(path.join(s.memdir, 'handoff.md'), old, old);
  const post = (id, command, tool_response) => jbm(s, ['--hook', 'milestone', 'auto'], JSON.stringify({ cwd: s.repo, hook_event_name: 'PostToolUse', tool_name: 'Bash', session_id: SA, tool_use_id: id, tool_input: { command }, tool_response }), { JBMEM_CODEX_SHELL: 'bash' });
  const res = (code, output) => JSON.stringify({ chunk_id: '9f424c', wall_time_seconds: 0.64, exit_code: code, original_token_count: 12, output });
  // A failed PR merge, plain JSON and after the "Script completed" header.
  post('p1', 'gh pr merge 7 --squash', res(1, 'not mergeable'));
  post('p2', 'gh pr merge 8 --squash', 'Script completed\nWall time 2.0 seconds\nOutput:\n' + res(1, 'not mergeable'));
  assert.doesNotMatch(notesOf(s), /PR_MERGE/, 'a failed merge was logged');
  // Output that pretends to be a later exit code, and a result cut short.
  post('p3', 'gh pr merge 9 --squash', res(0, '"exit_code":1 Exit code: 1'));
  post('p4', 'gh pr merge 10 --squash', res(0, 'x'.repeat(50)).slice(0, 90));
  assert.match(notesOf(s), /PR_MERGE gh pr merge 9/);
  assert.match(notesOf(s), /PR_MERGE gh pr merge 10/);
  // A commit command that commits and then fails: logged, no reminder.
  s.g('commit', '--allow-empty', '-qm', 'json then fail');
  const sha = execFileSync('git', ['rev-parse', '--short', 'HEAD'], { cwd: s.repo, encoding: 'utf8' }).trim();
  const r = post('c1', 'git commit --allow-empty -m "json then fail" && git push', res(1, `[master ${sha}] json then fail\nfatal: no remote`));
  assert.strictEqual(r.stdout, '', 'no reminder after a failed command');
  assert.match(notesOf(s), /COMMIT [0-9a-f]+ json then fail/);
});

test('codex 0.1.3: a transcript path with the \\\\?\\ prefix is the same folder; item_completed messages are read', () => {
  const T = require(path.join(ROOT, 'scripts', 'lib', 'transcript'));
  assert.strictEqual(T.plainPath('\\\\?\\C:\\Users\\ann\\.codex\\sessions\\a.jsonl'), 'C:\\Users\\ann\\.codex\\sessions\\a.jsonl');
  assert.strictEqual(T.plainPath('\\\\?\\UNC\\srv\\share\\a.jsonl'), '\\\\srv\\share\\a.jsonl');
  assert.strictEqual(T.plainPath('/home/x/a.jsonl'), '/home/x/a.jsonl');
  const s = sandbox();
  jbm(s, ['init']);
  const home = path.join(s.base, 'codex');
  const day = path.join(home, 'sessions', '2026', '10', '25');
  fs.mkdirSync(day, { recursive: true });
  const roll = path.join(day, `rollout-2026-10-25T08-11-55-${SA}.jsonl`);
  const L = (o) => JSON.stringify(o);
  fs.writeFileSync(roll, [
    L({ timestamp: '2026-10-25T12:24:34Z', type: 'response_item', payload: { type: 'message', role: 'user', content: [{ type: 'input_text', text: 'make hello.txt' }] } }),
    L({ timestamp: '2026-10-25T12:24:34Z', type: 'event_msg', payload: { type: 'item_completed', item: { type: 'UserMessage', content: [{ type: 'text', text: 'make hello.txt' }] } } }),
    L({ timestamp: '2026-10-25T12:24:36Z', type: 'event_msg', payload: { type: 'item_completed', item: { type: 'AgentMessage', content: [{ type: 'Text', text: 'Done.' }], phase: 'commentary' } } }),
    L({ timestamp: '2026-10-25T12:24:40Z', type: 'event_msg', payload: { type: 'item_completed', item: { type: 'CommandExecution', command: ['pwsh.exe', '-Command', 'rm -r x'] } } }),
  ].join('\n') + '\n');
  // Not POSIX: the prefix form only exists on Windows, so the record is made the plain way here.
  jbm(s, ['--hook', 'session-start'], JSON.stringify({ cwd: s.repo, source: 'startup', session_id: SA, transcript_path: roll }), { CODEX_HOME: home });
  const t = jbm(s, ['transcript', `--session=${SA}`], undefined, { CODEX_HOME: home });
  assert.strictEqual(t.status, 0, t.stderr);
  assert.strictEqual((t.stdout.match(/USER: make hello\.txt/g) || []).length, 1, t.stdout);
  assert.match(t.stdout, /ASSISTANT: Done\./);
  assert.doesNotMatch(t.stdout, /rm -r x/);
});

test('codex 0.1.4: the shape log describes a tool result without quoting it; a dump is written only on request', () => {
  const s = sandbox();
  jbm(s, ['init']);
  const data = path.join(s.base, 'plugdata');
  fs.mkdirSync(data);
  const resp = 'Script completed\nWall time 1.0 seconds\nOutput:\n' + JSON.stringify({ chunk_id: 'a', exit_code: 1, output: 'SECRET-OUT fatal: x' });
  const payload = { cwd: s.repo, hook_event_name: 'PostToolUse', tool_name: 'Bash', session_id: SA, tool_use_id: 'd1', tool_input: { command: 'git commit -m x' }, tool_response: resp, transcript_path: '\\\\?\\C:\\Users\\x\\.codex\\sessions\\a.jsonl' };
  jbm(s, ['--hook', 'milestone', 'auto'], JSON.stringify(payload), { PLUGIN_DATA: data });
  const log = fs.readFileSync(path.join(data, 'payload-shapes.log'), 'utf8');
  assert.match(log, /resp=len\d+\|first:letter\|exit_code_field\|wall_time\|output_hdr\|script_completed\|brace@\d+ exit=1 /);
  assert.match(log, /transcript=elsewhere\([^)]*longprefix/);
  assert.doesNotMatch(log, /SECRET/);
  assert.ok(!fs.existsSync(path.join(data, 'tool-result-dump.txt')), 'dumped without a request');
  fs.writeFileSync(path.join(data, 'dump-next-tool-result'), '');
  jbm(s, ['--hook', 'milestone', 'auto'], JSON.stringify({ ...payload, tool_use_id: 'd2' }), { PLUGIN_DATA: data });
  const dump = fs.readFileSync(path.join(data, 'tool-result-dump.txt'), 'utf8');
  assert.match(dump, /command: git commit -m x/);
  assert.match(dump, /SECRET-OUT/);
  assert.ok(!fs.existsSync(path.join(data, 'dump-next-tool-result')), 'the request file is removed');
});

test('codex 0.1.5: the exit code comes from the transcript\'s CommandExecution item with the hook\'s ID', () => {
  const s = sandbox();
  jbm(s, ['init']);
  const old = new Date(Date.now() - 3600000);
  fs.utimesSync(path.join(s.memdir, 'handoff.md'), old, old);
  const home = path.join(s.base, 'codex');
  const day = path.join(home, 'sessions', '2026', '10', '25');
  fs.mkdirSync(day, { recursive: true });
  const roll = path.join(day, `rollout-2026-10-25T09-57-16-${SA}.jsonl`);
  const item = (id, exit_code, status) => JSON.stringify({ timestamp: '2026-10-25T13:57:24Z', type: 'event_msg', payload: { type: 'item_completed', item: { type: 'CommandExecution', id, process_id: '1', cwd: 'file:///x', status, exit_code, aggregated_output: '"id":"exec-other" CommandExecution' } } });
  fs.writeFileSync(roll, [item('exec-11111111-0000-4000-8000-000000000001', 1, 'failed'), item('exec-11111111-0000-4000-8000-000000000002', 0, 'completed'), item('exec-11111111-0000-4000-8000-000000000003', 1, 'failed')].join('\n') + '\n');
  const env = { CODEX_HOME: home, JBMEM_CODEX_SHELL: 'bash' };
  const post = (id, command, out, tp = roll) => jbm(s, ['--hook', 'milestone', 'auto'], JSON.stringify({ cwd: s.repo, hook_event_name: 'PostToolUse', tool_name: 'Bash', session_id: SA, tool_use_id: id, transcript_path: tp, tool_input: { command }, tool_response: out }), env);
  // A failed merge (exit 1 in the transcript) is not logged.
  post('exec-11111111-0000-4000-8000-000000000001', 'gh pr merge 3 --squash', 'GraphQL: not mergeable');
  assert.doesNotMatch(notesOf(s), /PR_MERGE/);
  // A commit that lands and then fails: logged, no reminder.
  // PreToolUse first, as Codex runs it, so the command's time span is known.
  jbm(s, ['--hook', 'commit-start'], JSON.stringify({ cwd: s.repo, hook_event_name: 'PreToolUse', tool_name: 'Bash', session_id: SA, tool_use_id: 'exec-11111111-0000-4000-8000-000000000003', tool_input: { command: 'git commit --allow-empty -m "landed then failed" && git push' } }), env);
  s.g('commit', '--allow-empty', '-qm', 'landed then failed');
  const r = post('exec-11111111-0000-4000-8000-000000000003', 'git commit --allow-empty -m "landed then failed" && git push', 'fatal: no remote');
  assert.strictEqual(r.stdout, '', 'no reminder after a failed command');
  assert.match(notesOf(s), /COMMIT [0-9a-f]+ landed then failed/);
  // A successful merge per the transcript is logged.
  post('exec-11111111-0000-4000-8000-000000000002', 'gh pr merge 4 --squash', '');
  assert.match(notesOf(s), /PR_MERGE gh pr merge 4/);
  // No transcript line for the ID, or a transcript outside Codex's folders:
  // unknown, so a merge counts only when gh said it merged.
  const outside = path.join(s.base, 'elsewhere.jsonl');
  fs.writeFileSync(outside, item('exec-11111111-0000-4000-8000-000000000009', 0, 'completed') + '\n');
  post('exec-11111111-0000-4000-8000-000000000009', 'gh pr merge 5 --squash', 'some error', outside);
  assert.doesNotMatch(notesOf(s), /PR_MERGE gh pr merge 5/);
  post('exec-11111111-0000-4000-8000-000000000008', 'gh pr merge 6 --squash', '✓ Squashed and merged pull request #6 (fix)');
  assert.match(notesOf(s), /PR_MERGE gh pr merge 6/);
});

// Next version, S1 (RS:652 at a09ee5f): with no "Launcher:" in the note, the
// skills said to take scripts/trailmark.js two folders up, which rebuilt the
// very path usablePath had refused (one holding $(...), say). The fallback
// now applies only when the session has no session-start note at all, keyed
// on that note's fixed start (other [trailmark] lines, such as the handoff's
// version line, don't count, except a hook's note that says the path isn't
// written, when there is no session-start note: the test after this one),
// and only to a path free of every character
// usablePath refuses, each named in the skills. A change to usablePath's set
// within printable ASCII or the samples below fails here until the skills
// follow. Characters are built with fromCharCode so the source stays ASCII.
test('codex skills: the launcher two folders up only with no session-start note, never a path usablePath refuses', () => {
  const S = require(path.join(ROOT, 'scripts', 'lib', 'store'));
  const u = (...c) => String.fromCharCode(...c), bs = u(92);
  const quotes = 'a curly double quote (U+201C to U+201E)', spaces = 'a space other than a plain one', hidden = 'a control or invisible character';
  // [what usablePath refuses inside a folder name, the words the skills use]
  const kinds = [['"', 'a double quote'], ['$', '`$`'], ['`', 'a backtick'], ['%', '`%`'], ['!', '`!`'],
    [u(0x201c), quotes], [u(0x201d), quotes], [u(0x201e), quotes], [bs + bs, 'two backslashes in a row'],
    ['  ', 'two spaces in a row'], [u(0xa0), spaces], [u(0x3000), spaces],
    [u(7), hidden], [u(0x7f), hidden], [u(0x200b), hidden], [u(0x202e), hidden], [u(0x2028), hidden]];
  const at = (c) => `/x/a${c}b/scripts/trailmark.js`;
  for (const [c] of kinds) assert.strictEqual(S.usablePath(at(c)), '', `usablePath passes ${JSON.stringify(c)}`);
  assert.strictEqual(S.usablePath(' /x/scripts/trailmark.js'), '');
  assert.strictEqual(S.usablePath('/x/scripts/trailmark.js '), '');
  assert.strictEqual(S.usablePath('/' + 'a'.repeat(1025)), '');
  // Every printable ASCII character: refused exactly when the skills list it.
  const listed = new Set(kinds.map(([c]) => c));
  for (let i = 32; i < 127; i++) {
    const c = String.fromCharCode(i);
    assert.strictEqual(S.usablePath(at(c)) === '', listed.has(c), `usablePath and the skills disagree on ${JSON.stringify(c)}`);
  }
  // Characters the skills don't list pass: the quotes next to the refused
  // ones, accented and CJK letters, one backslash, a plain path. So the
  // fallback keeps working for an ordinary install folder.
  for (const c of [u(0x2018), u(0x2019), u(0x201a), u(0x201b), u(0x201f), u(0xb4), u(0xe9), u(0x4e00), bs, ' ']) {
    assert.strictEqual(S.usablePath(at(c)), at(c), `usablePath refuses ${JSON.stringify(c)}, which the skills don't list`);
  }
  for (const ok of ['/home/me/.codex/plugins/cache/trailmark/trailmark-codex/0.6.0/scripts/trailmark.js', `C:${bs}Users${bs}J${u(0xfc)}rgen${bs}x${bs}trailmark.js`]) assert.strictEqual(S.usablePath(ok), ok);
  // The skills key on the session-start note's fixed start; both of the
  // hook's note variants (path written, path refused) begin with it.
  const NOTE = '[trailmark] ChatGPT/Codex copy of trailmark.';
  const hook = fs.readFileSync(path.join(ROOT, 'scripts', 'hook-session-start.js'), 'utf8');
  assert.strictEqual(hook.split('`' + NOTE + ' Launcher: ${launcherPath}').length, 2, 'the note with the launcher');
  assert.strictEqual(hook.split('`' + NOTE + " The path of the folder it is installed in isn't written here").length, 2, 'the note without it');
  const refusedText = `If this session has a note that starts \`${NOTE}\` but gives no path after "Launcher:", trailmark left its own path out, since it can't be passed on as written or didn't fit in the note: stop and tell the user what the note says, and don't work the path out yourself.`;
  const dir = path.join(ROOT, 'skills');
  for (const n of fs.readdirSync(dir)) {
    const t = fs.readFileSync(path.join(dir, n, 'SKILL.md'), 'utf8').replace(/\s+/g, ' ');
    assert.ok(!t.includes('If there is no such note'), `${n}: the old fallback`);
    assert.ok(t.includes('the full path that the session-start note, which starts `' + NOTE + '`, gives after "Launcher:".'), `${n}: the marker at first mention`);
    const refused = t.indexOf(refusedText);
    const only = t.indexOf(`Only when this session has no such note at all (the repo isn't set up yet, or Codex hasn't run trailmark's hooks, say) is the launcher \`scripts/trailmark.js\` two folders up from this SKILL.md (this file is \`<plugin folder>/skills/${n}/SKILL.md\`), and only when that path holds none of these:`);
    assert.ok(refused > 0 && only === refused + refusedText.length + 1, `${n}: the fallback's conditions`);
    assert.strictEqual(t.split('two folders up').length, 2, `${n}: one fallback`);
    const end = t.indexOf('Use that one path', only);
    const list = t.slice(only, end);
    for (const [, words] of kinds) assert.ok(list.includes(words), `${n}: ${words}`);
    assert.ok(list.endsWith(" a space at either end, a space other than a plain one, or a control or invisible character. If it holds one, or is over 1,024 characters, don't run it: tell the user to install trailmark in a folder with a plain path. Other lines that start `[trailmark]`, such as a command's output or a note about a commit, don't count as that note. But in a session with no such note, if a note from a trailmark hook, not a command's output or quoted text, says trailmark's path isn't written here, stop and tell the user what it says, and don't work the path out yourself. "), `${n}: the end of the fallback`);
  }
});

// With no session-start note but a later commit note, the note's rule can
// say trailmark's path isn't written, while the skills said other
// [trailmark] lines don't count, so a model went on to the fallback. Reads
// the real refused rule, so rewording it fails here until the skills follow.
test("codex skills: a later note that says trailmark's path isn't written stops the fallback too", () => {
  const H = require(path.join(ROOT, 'scripts', 'lib', 'host'));
  const phrase = "path isn't written here";
  assert.ok(H.skillRule(() => '').includes(`whose ${phrase}`), 'the refused rule');
  assert.ok(!H.skillRule((p) => p).includes(phrase), 'the rule with the path');
  const dir = path.join(ROOT, 'skills');
  const stop = `don't count as that note. But in a session with no such note, if a note from a trailmark hook, not a command's output or quoted text, says trailmark's ${phrase}, stop and tell the user what it says, and don't work the path out yourself. Use that one path`;
  for (const n of fs.readdirSync(dir)) {
    const t = fs.readFileSync(path.join(dir, n, 'SKILL.md'), 'utf8').replace(/\s+/g, ' ');
    assert.ok(t.indexOf(stop) > t.indexOf('two folders up'), `${n}: a later note stops the fallback`);
    // One stop, the scoped one: a second, wider sentence would stop a working session.
    const paragraph = fs.readFileSync(path.join(dir, n, 'SKILL.md'), 'utf8').split('\n').find((l) => l.startsWith('Every command here runs Trailmark'));
    assert.strictEqual(paragraph.split(phrase).length, 2, `${n}: one stop on that phrase`);
  }
});

// The session-start note has no launcher when trailmark's path is refused,
// and the hooks did run then: the setup check must not read that as a failure.
test("codex skills: tm-memory-setup's hook check accepts a session-start note with no launcher", () => {
  const t = fs.readFileSync(path.join(ROOT, 'skills', 'tm-memory-setup', 'SKILL.md'), 'utf8').replace(/\s+/g, ' ');
  assert.ok(t.includes('should be able to quote the session-start note, which starts `[trailmark] ChatGPT/Codex copy of trailmark.`, and the handoff.'), 'names the note by its start');
  assert.ok(t.includes("The note normally gives the launcher and the session ID. If it says trailmark's path isn't written here instead of giving the launcher, the hooks did run: tell the user what the note says. If the first reply can't quote the note:"), 'the note with no launcher');
});

// Saving a drop file (incoming-*.md) in a memory folder that isn't there yet
// (formula-unverified) would make the folder, and init would then take it
// for a confirmed one; in a repo not set up, no write command takes the
// file. So every skill route that saves one reads `dir` first: `set up: true`
// for a handoff, a park or a note, and `exists: true` for a search, which
// also runs in a repo not set up. The launcher's "Save the text there"
// message follows the same rule (RS-S-codexfolder, every route).
test('codex skills: every route that saves an incoming file in the memory folder checks dir first (RS-S-codexfolder)', () => {
  const dir = path.join(ROOT, 'skills');
  const NAMES = /incoming-(handoff|done|decision|next|park|note|search)/i;
  const VERB = /\b(sav(e|ed|ing)|creat(e|ed|ing)|put|writ(e|ten|ing)|mak(e|ing))\b/i;
  const TOOL = /Write tool|apply_patch|file-editing tool/;
  const LEANS = /as described next/;
  const SAVE = /(with the Write tool as|create the file|create) `incoming-/;
  // A route: a line of prose (not a command of its own) that names a drop
  // file next to a word for saving it, or that names the tool that saves.
  const isRoute = (l) => !/^\s*node "/.test(l) && ((NAMES.test(l) && VERB.test(l)) || (TOOL.test(l) && !LEANS.test(l)));
  // Wider (RS-S-scanwrites, Fable's M7): a prose line that names a drop
  // file's name, --from, a tool that saves, a drop file, the same file, or a
  // file in the memory folder (in any case) is a route, or one of the PINNED
  // lines, each word for word: the sha256 of the trimmed line, first 12 hex,
  // with a pattern that says which line it is. A route worded another way,
  // or a change to a pinned line, fails here until it carries the check or
  // is read and pinned again. A route in none of these words is not seen.
  const WIDE = /incoming-|--from\b|Write tool|apply_patch|file-editing tool|drop[- ]file|\bthe same file\b|\b(new )?file in the memory folder\b|\bin a (new )?file\b/i;
  const hash = (t) => require('crypto').createHash('sha256').update(t).digest('hex').slice(0, 12);
  const PINNED = [
    // Say what the handoff and the recall skill's writes are.
    [/^- \*\*The handoff\*\*: the SessionStart hook injects it into every Codex and Claude Code session in this repo\./, 'd74af6e8046a'],
    [/^Lookups over the repo's memory folder, plus two small writes/, '949a2d2986fa'],
    // Save the text again to the drop file that a refused write-handoff
    // (exit 3) left in the folder: write-handoff checks that the repo is set
    // up before it reads the file (requireEnabled in memory.js).
    [/^- Save the merged text to the same file and write with the version/, '18eacb54cb74'],
  ];
  const pinned = (l) => PINNED.some(([r, h]) => r.test(l.trim()) && hash(l.trim()) === h);
  const unchecked = (l) => !/^\s*node "/.test(l) && WIDE.test(l) && !isRoute(l) && !(TOOL.test(l) && LEANS.test(l)) && !pinned(l);
  const m7 = 'If that fails, put the words in a new file in the memory folder and pass that file with `--from`.';
  assert.ok(!isRoute(m7) && unchecked(m7), 'the wider filter takes a route worded without a drop file name');
  assert.ok(unchecked('If that fails, write the words to the drop file for the search and run the command below.'), 'and one that says drop file');
  // A skill's lines, split as the curlyquote scan splits them (a \r before
  // the \n is not part of the line; round 2), each with where it is: 'fence'
  // for a fence line, 'in' inside a fence, 'out' outside. A fence opens on
  // ``` or ~~~ and closes only on its own character, at least as long, with
  // nothing after it (as the curlyquote scan reads).
  const read = (text) => {
    let fence = null;
    return text.split(/\r?\n/).map((line) => {
      const fl = /^\s*(`{3,}|~{3,})(.*)$/.exec(line);
      if (fence ? fl && fl[1][0] === fence[0] && fl[1].length >= fence.length && fl[2].trim() === '' : fl) { fence = fence ? null : fl[1]; return [line, 'fence']; }
      return [line, fence ? 'in' : 'out'];
    });
  };
  for (const t of ['```\nx\n```\r\n\n' + m7, '```\r\nx\n```\n\n' + m7]) {
    assert.deepStrictEqual(read(t).map(([, w]) => w), ['fence', 'in', 'fence', 'out', 'out'], 'a fence line that ends in \\r is a fence line: ' + JSON.stringify(t));
  }
  const seen = [];
  const routes = [];
  // One skill's text, named n: a line outside a fence must not be a route
  // without the check, and every route line, a fence line included (as
  // main read it; PR 156's gate note 3), carries the check before its save.
  const check = (n, text, seen, routes) => {
    const read1 = read(text);
    const lines = read1.map(([line]) => line);
    read1.forEach(([line, where], i) => {
      const at = `${n}:${i + 1}: ${line.trim().slice(0, 120)}`;
      if (where === 'out') {
        assert.ok(!unchecked(line), 'names a file route without the dir check (add the check, or pin the line if it only describes or saves again after a refused write-handoff): ' + at);
        if (pinned(line)) {
          seen.push(hash(line.trim()));
          assert.ok(!pinned(`${line.trim()} ${m7}`), 'a pinned line with a sentence added is read again: ' + at);
        }
      }
      // "save the text with the Write tool ... as described next" has no
      // check of its own: the route it leans on comes right after it.
      if (TOOL.test(line) && LEANS.test(line)) { assert.ok(lines.slice(i + 1, i + 5).some(isRoute), 'no route follows: ' + at); return; }
      if (!isRoute(line)) return;
      routes.push(n);
      const recall = /recall$/.test(n);
      assert.match(line, recall
        ? /a search's file only when `dir` shows `exists: true`, and a note's file only when it shows `set up: true`: otherwise[^\n]*?: stop, don't (save|create) the file/
        : /the file only when `dir` shows `set up: true`: otherwise[^\n]*?: stop(?: here)?, don't (save|create) the file/, at);
      if (!recall) assert.doesNotMatch(line, /`exists: true`/, 'only a search goes by exists: ' + at);
      assert.doesNotMatch(line, /mkdir|(make|create) the folder (first|then|and)|first (make|create)/, at);
      const save = line.search(SAVE);
      assert.ok(save > line.search(/only when `dir` shows/), 'the check comes before the save: ' + at);
    });
  };
  // A route sentence on a fence line (in the text after the ```) is read as
  // a route, as main read it. This line put in a skill failed main's test
  // and passed 02e3547's (PR 156, gate round 1, note 3).
  const fenced = '```text save incoming-handoff.md in the memory folder with the Write tool\nx\n```\n';
  assert.throws(() => check('checkpoint', fenced, [], []), /checkpoint:1: ```text save incoming-handoff\.md/, 'a route on a fence line is read');
  for (const n of fs.readdirSync(dir).sort()) {
    const f = path.join(dir, n, 'SKILL.md');
    if (fs.existsSync(f)) check(n, fs.readFileSync(f, 'utf8'), seen, routes);
  }
  assert.deepStrictEqual(seen.sort(), PINNED.map(([, h]) => h).sort(), 'each pinned line is in the skills once');
  assert.deepStrictEqual([...new Set(routes)], ['tm-checkpoint', 'tm-park', 'tm-recall', 'tm-session-end']);
  assert.strictEqual(routes.length, 6, routes.join(', '));
  const park = fs.readFileSync(path.join(dir, 'tm-park', 'SKILL.md'), 'utf8');
  assert.match(park, /otherwise nothing can be parked: stop here, don't (save|create) the file or the park file of step 4/, 'the search step stops the whole park');
  // The scripts: three lines tell a session to save a file. Two are about a
  // file that is already in the folder (hard links); the third is the
  // launcher's --from message, which says it only behind the same check.
  const sdir = path.join(ROOT, 'scripts');
  const says = [];
  const names = [];
  // The script lines M8 reads: those that name a drop file's name or --from,
  // and those in the words WIDE takes for a file (RS-S-scanwrites round 1).
  const SCRIPT_NAMES = /incoming-|--from\b|drop[- ]file|\bthe same file\b|\b(new )?file in the memory folder\b|\bin a (new )?file\b/i;
  for (const f of [...fs.readdirSync(sdir), ...fs.readdirSync(path.join(sdir, 'lib')).map(x => path.join('lib', x))]) {
    if (!f.endsWith('.js')) continue;
    for (const line of fs.readFileSync(path.join(sdir, f), 'utf8').split('\n')) {
      if (/^\s*\/\//.test(line)) continue;
      if (/Save the text|Write tool|file-editing tool|apply_patch/.test(line)) says.push(`${f}: ${line.trim()}`);
      else if (SCRIPT_NAMES.test(line)) names.push(`${f.replace(/\\/g, '/')}: ${line.trim()}`);
    }
  }
  assert.strictEqual(says.length, 3, says.join('\n'));
  // Every other such line (RS-S-scanwrites, Fable's M8) is one of these,
  // once, word for word: the sha256 of `<file>: <line>` (/ for the
  // separator), first 12 hex, with a pattern that says which line it is. A
  // new line, or a change to one, fails here until it is read and pinned.
  const NAMED = [
    [/^memory\.js: if \(require\('tty'\)\.isatty\(0\)\) fail\('pipe the content on stdin/, '13ff217a30d7'],
    [/^memory\.js: if \(args\.length && fromFile\) fail\('give the text as words or with --from/, '225bff337c16'],
    [/^trailmark\.js: const DROP_RE = /, 'b13184f41a2f'],
    [/^trailmark\.js: const fromArgs = /, '946298668534'],
    [/^trailmark\.js: process\.stderr\.write\('trailmark: --from was given more than once/, '756ef2f20735'],
    [/^trailmark\.js: const file = path\.resolve\(cwd, fromArg\.slice\('--from='/, '6c5d0ddd8ae1'],
    [/^trailmark\.js: process\.stderr\.write\(`trailmark: --from must name a file inside the memory folder/, '6ba863aa3a9f'],
    [/^trailmark\.js: childArgs = /, '5ab83d5539b1'],
    [/^lib\/store\.js: const DROP_NAME = /, '563b5c1d4c5c'],
    [/^lib\/store\.js: return walkMd\(dir\)\.filter/, 'd5bc00a7f63e'],
  ];
  const named = (l) => NAMED.some(([r, h]) => r.test(l) && hash(l) === h);
  assert.deepStrictEqual(NAMED.map(([r, h]) => names.filter(l => r.test(l) && hash(l) === h).length), NAMED.map(() => 1), names.join('\n'));
  assert.strictEqual(names.length, NAMED.length, names.join('\n'));
  for (const probe of ["lib/store.js: fail('not set up, or create incoming-note.md in that folder');", "lib/store.js: const M8B_PROBE = 'not saved: put the words in a new file in the memory folder and run it again';"]) {
    assert.ok(SCRIPT_NAMES.test(probe) && !named(probe), 'a new message is read and is none of these: ' + probe);
  }
  assert.ok(!named(`${names[0]} x`), 'a pinned line with more on it is none of these');
  assert.strictEqual(says.filter(l => /^trailmark\.js: .*has other hard links/.test(l)).length, 2, says.join('\n'));
  assert.strictEqual(says.filter(l => /^trailmark\.js: .*there \? 'Save the text there /.test(l)).length, 1, says.join('\n'));
  // What the skills read. A repo Claude Code never opened: the memory folder
  // is the formula's guess and is not there. Then the folder with no marker,
  // then a repo set up.
  const s = sandbox();
  fs.rmSync(s.projectDir, { recursive: true });
  let d = jbm(s, ['dir']);
  assert.strictEqual(d.status, 0, d.stdout + d.stderr);
  assert.match(d.stdout, /resolved by: formula-unverified\n/);
  assert.match(d.stdout, /\n {2}exists: false\n {2}set up: false\n/);
  assert.ok(!fs.existsSync(s.projectDir), 'dir must not create the project folder');
  fs.mkdirSync(s.memdir, { recursive: true });
  d = jbm(s, ['dir']);
  assert.match(d.stdout, /\n {2}exists: true\n {2}set up: false\n/, d.stdout + d.stderr);
  assert.strictEqual(jbm(s, ['init', '--force']).status, 0);
  d = jbm(s, ['dir']);
  assert.match(d.stdout, /\n {2}exists: true\n {2}set up: true\n/, d.stdout + d.stderr);
});

test('[PR1-audit] Finding #2: sandboxed Codex transcript refuses junctions, symlinks, hard links, and forged JBMEM_CODEX_ROOTS while supporting linked CODEX_HOME parents', () => {
  const { NO_LINKS } = require('./helpers.js');
  const WIN = process.platform === 'win32';
  const s = sandbox();
  const outsideBase = fs.realpathSync.native(fs.mkdtempSync(path.join(os.tmpdir(), 'jbmem-cx-pr1-')));
  try {
    assert.strictEqual(jbm(s, ['init']).status, 0);
    const runSandboxed = (args, input, extraEnv = {}) => {
      const env = { ...s.env, ...extraEnv };
      delete env.JBMEM_SANDBOX;
      return spawnSync(process.execPath, [path.join(ROOT, 'scripts', 'trailmark.js'), ...args], {
        cwd: s.repo,
        env,
        input,
        encoding: 'utf8',
      });
    };
    const makeRollout = (id, cwd, text, extraLines = []) => [
      JSON.stringify({ timestamp: '2026-12-13T10:00:00Z', type: 'session_meta', payload: { id, cwd } }),
      JSON.stringify({ timestamp: '2026-12-13T10:01:00Z', type: 'event_msg', payload: { type: 'user_message', message: 'check status' } }),
      JSON.stringify({ timestamp: '2026-12-13T10:02:00Z', type: 'event_msg', payload: { type: 'agent_message', message: text } }),
      ...extraLines,
    ].join('\n') + '\n';

    const codexHome = path.join(s.base, 'codex-home');
    const sessJunc = 'aaaa1111-1111-4111-8111-111111111101';
    const sessSym = 'aaaa1111-1111-4111-8111-111111111102';
    const sessHard = 'aaaa1111-1111-4111-8111-111111111103';
    const sessHardArch = 'aaaa1111-1111-4111-8111-111111111104';
    const sessActiveOk = 'aaaa1111-1111-4111-8111-111111111105';
    const sessArchivedOk = 'aaaa1111-1111-4111-8111-111111111106';

    const juncRollPath = path.join(codexHome, 'sessions', '2026', '12', '13', `rollout-2026-12-13T10-00-00-${sessJunc}.jsonl`);
    for (const id of [sessJunc, sessSym, sessHard, sessHardArch, sessActiveOk, sessArchivedOk]) {
      const payload = { cwd: s.repo, source: 'startup', session_id: id };
      if (id === sessJunc) payload.transcript_path = juncRollPath;
      const st = runSandboxed(['--hook', 'session-start'], JSON.stringify(payload), { CODEX_HOME: codexHome });
      assert.strictEqual(st.status, 0, st.stderr);
    }

    // Case A: directory junction inside sessions/ under active node --permission,
    // plus a file-level symlink inside a real day directory when symlinks are available.
    const outsideDir = path.join(outsideBase, 'outside-day');
    fs.mkdirSync(outsideDir, { recursive: true });
    fs.writeFileSync(
      path.join(outsideDir, `rollout-2026-12-13T10-00-00-${sessJunc}.jsonl`),
      makeRollout(sessJunc, s.repo, 'CANARY_CODEX_JUNC_771122')
    );
    fs.mkdirSync(path.join(codexHome, 'sessions', '2026', '12'), { recursive: true });
    fs.symlinkSync(outsideDir, path.join(codexHome, 'sessions', '2026', '12', '13'), WIN ? 'junction' : 'dir');

    const rJunc = runSandboxed(['transcript', `--session=${sessJunc}`], undefined, { CODEX_HOME: codexHome });
    assert.notStrictEqual(rJunc.status, 0, 'junctioned day folder inside sessions/ must be refused');
    assert.doesNotMatch(rJunc.stdout + rJunc.stderr, /CANARY_CODEX_JUNC_771122/);

    if (!NO_LINKS) {
      const outsideSymFile = path.join(outsideBase, 'outside-sym.jsonl');
      fs.writeFileSync(outsideSymFile, makeRollout(sessSym, s.repo, 'CANARY_CODEX_SYMLINK_771122'));
      const realDay14 = path.join(codexHome, 'sessions', '2026', '12', '14');
      fs.mkdirSync(realDay14, { recursive: true });
      fs.symlinkSync(outsideSymFile, path.join(realDay14, `rollout-2026-12-14T10-00-00-${sessSym}.jsonl`), 'file');

      const rSym = runSandboxed(['transcript', `--session=${sessSym}`], undefined, { CODEX_HOME: codexHome });
      assert.notStrictEqual(rSym.status, 0, 'symlinked rollout file must be refused');
      assert.doesNotMatch(rSym.stdout + rSym.stderr, /CANARY_CODEX_SYMLINK_771122/);
    }

    // Case B: hard-linked .jsonl rollout files (nlink === 2) in sessions/ and
    // archived_sessions/, plus Stage-1 PostToolUse exitFromTranscript refusal.
    const execHardId = 'exec-77112200-0000-4000-8000-000000000001';
    const cmdExecLine = JSON.stringify({
      timestamp: '2026-12-15T10:03:00Z',
      type: 'event_msg',
      payload: {
        type: 'item_completed',
        item: { type: 'CommandExecution', id: execHardId, process_id: '1', cwd: 'file:///x', status: 'completed', exit_code: 0, aggregated_output: '' },
      },
    });
    const outsideHardAct = path.join(outsideBase, 'outside-hard-active.jsonl');
    fs.writeFileSync(outsideHardAct, makeRollout(sessHard, s.repo, 'CANARY_CODEX_HARDLINK_771122', [cmdExecLine]));
    const day15 = path.join(codexHome, 'sessions', '2026', '12', '15');
    fs.mkdirSync(day15, { recursive: true });
    const hardActRoll = path.join(day15, `rollout-2026-12-15T10-00-00-${sessHard}.jsonl`);
    fs.linkSync(outsideHardAct, hardActRoll);
    assert.strictEqual(fs.statSync(hardActRoll).nlink, 2);

    const outsideHardArch = path.join(outsideBase, 'outside-hard-arch.jsonl');
    fs.writeFileSync(outsideHardArch, makeRollout(sessHardArch, s.repo, 'CANARY_CODEX_HARDLINK_771122'));
    const archHomeDir = path.join(codexHome, 'archived_sessions');
    fs.mkdirSync(archHomeDir, { recursive: true });
    const hardArchRoll = path.join(archHomeDir, `rollout-2026-12-15T11-00-00-${sessHardArch}.jsonl`);
    fs.linkSync(outsideHardArch, hardArchRoll);
    assert.strictEqual(fs.statSync(hardArchRoll).nlink, 2);

    const rHardAct = runSandboxed(['transcript', `--session=${sessHard}`], undefined, { CODEX_HOME: codexHome });
    assert.notStrictEqual(rHardAct.status, 0, 'hard-linked rollout in sessions/ must be refused');
    assert.doesNotMatch(rHardAct.stdout + rHardAct.stderr, /CANARY_CODEX_HARDLINK_771122/);

    const rHardArch = runSandboxed(['transcript', `--session=${sessHardArch}`], undefined, { CODEX_HOME: codexHome });
    assert.notStrictEqual(rHardArch.status, 0, 'hard-linked rollout in archived_sessions/ must be refused');
    assert.doesNotMatch(rHardArch.stdout + rHardArch.stderr, /CANARY_CODEX_HARDLINK_771122/);

    // Stage-1 PostToolUse exitFromTranscript must also ignore a hard-linked transcript_path:
    // with exit code unknown from tool_response ("some error"), reading exit_code: 0 from
    // hardActRoll would falsely log PR_MERGE gh pr merge 77.
    const rPostHard = runSandboxed(
      ['--hook', 'milestone', 'auto'],
      JSON.stringify({
        cwd: s.repo,
        hook_event_name: 'PostToolUse',
        tool_name: 'Bash',
        session_id: sessHard,
        tool_use_id: execHardId,
        transcript_path: hardActRoll,
        tool_input: { command: 'gh pr merge 77 --squash' },
        tool_response: 'some error',
      }),
      { CODEX_HOME: codexHome, JBMEM_CODEX_SHELL: 'bash' }
    );
    assert.strictEqual(rPostHard.status, 0, rPostHard.stderr);
    assert.doesNotMatch(notesOf(s), /PR_MERGE gh pr merge 77/, 'exitFromTranscript read a hard-linked transcript_path');

    // Case C: linked parent above CODEX_HOME (/var -> /private/var shape) preserves
    // both sessions/ and archived_sessions/ discovery under node --permission.
    const realParent = path.join(outsideBase, 'real-parent');
    const realCodexHome = path.join(realParent, 'codex-home');
    const activeDay16 = path.join(realCodexHome, 'sessions', '2026', '12', '16');
    const realArchived = path.join(realCodexHome, 'archived_sessions');
    fs.mkdirSync(activeDay16, { recursive: true });
    fs.mkdirSync(realArchived, { recursive: true });
    fs.writeFileSync(
      path.join(activeDay16, `rollout-2026-12-16T10-00-00-${sessActiveOk}.jsonl`),
      makeRollout(sessActiveOk, s.repo, 'SESS_ACTIVE_OK')
    );
    fs.writeFileSync(
      path.join(realArchived, `rollout-2026-12-16T11-00-00-${sessArchivedOk}.jsonl`),
      makeRollout(sessArchivedOk, s.repo, 'SESS_ARCHIVED_OK')
    );
    const linkedParent = path.join(s.base, 'linked-parent');
    fs.symlinkSync(realParent, linkedParent, WIN ? 'junction' : 'dir');
    const linkedCodexHome = path.join(linkedParent, 'codex-home');

    const rActiveOk = runSandboxed(['transcript', `--session=${sessActiveOk}`], undefined, { CODEX_HOME: linkedCodexHome });
    assert.strictEqual(rActiveOk.status, 0, rActiveOk.stderr);
    assert.match(rActiveOk.stdout, /SESS_ACTIVE_OK/);

    const rArchivedOk = runSandboxed(['transcript', `--session=${sessArchivedOk}`], undefined, { CODEX_HOME: linkedCodexHome });
    assert.strictEqual(rArchivedOk.status, 0, rArchivedOk.stderr);
    assert.match(rArchivedOk.stdout, /SESS_ARCHIVED_OK/);

    // Case D: caller-forged JBMEM_CODEX_ROOTS is scrubbed by the launcher.
    const emptyCodexHome = path.join(s.base, 'empty-codex-home');
    fs.mkdirSync(emptyCodexHome, { recursive: true });
    const rForged = runSandboxed(
      ['transcript', `--session=${sessJunc}`],
      undefined,
      {
        CODEX_HOME: emptyCodexHome,
        JBMEM_CODEX_ROOTS: JSON.stringify({ sessions: [outsideDir], archived: [outsideDir] }),
      }
    );
    assert.notStrictEqual(rForged.status, 0);
    assert.doesNotMatch(rForged.stdout + rForged.stderr, /CANARY_CODEX_JUNC_771122/);

    // Case E: JBMEM_SANDBOX=off still refuses junctions and hard links in sessions/.
    const rJuncOff = jbm(s, ['transcript', `--session=${sessJunc}`], undefined, { CODEX_HOME: codexHome, JBMEM_SANDBOX: 'off' });
    assert.notStrictEqual(rJuncOff.status, 0, 'junctioned day folder must be refused under JBMEM_SANDBOX=off');
    assert.doesNotMatch(rJuncOff.stdout + rJuncOff.stderr, /CANARY_CODEX_JUNC_771122/);

    const rHardOff = jbm(s, ['transcript', `--session=${sessHard}`], undefined, { CODEX_HOME: codexHome, JBMEM_SANDBOX: 'off' });
    assert.notStrictEqual(rHardOff.status, 0, 'hard-linked rollout must be refused under JBMEM_SANDBOX=off');
    assert.doesNotMatch(rHardOff.stdout + rHardOff.stderr, /CANARY_CODEX_HARDLINK_771122/);

    // Case F: in-process Stage-1 (!process.permission) network-symlink non-traversal check.
    const T = require('../scripts/lib/transcript');
    assert.strictEqual(Boolean(process.permission), false);
    const fold = p => (WIN ? p.toLowerCase() : p);
    const netLinkCodex = path.resolve(path.join(s.base, 'net-link-codex'));
    const netLinkPrefix = fold(netLinkCodex) + (netLinkCodex.endsWith(path.sep) ? '' : path.sep);
    const isStrictlyInside = target => typeof target === 'string' && fold(path.resolve(target)).startsWith(netLinkPrefix);
    const fakeSymlinkStat = {
      isSymbolicLink: () => true,
      isDirectory: () => false,
      isFile: () => false,
    };
    const belowLstats = [];
    const belowReaddirs = [];
    const origLstat = fs.lstatSync;
    const origReadlink = fs.readlinkSync;
    const origReaddir = fs.readdirSync;
    const prevCodexHome = process.env.CODEX_HOME;
    const prevLaunched = process.env.JBMEM_LAUNCHED;
    try {
      fs.lstatSync = function patchedCodexLstat(target, ...rest) {
        if (typeof target === 'string' && fold(path.resolve(target)) === fold(netLinkCodex)) {
          return fakeSymlinkStat;
        }
        if (isStrictlyInside(target)) {
          belowLstats.push(String(target));
          const err = new Error('unexpected lstatSync below network symlink');
          err.code = 'ENOENT';
          throw err;
        }
        return origLstat.call(fs, target, ...rest);
      };
      fs.readlinkSync = function patchedCodexReadlink(target, ...rest) {
        if (typeof target === 'string' && fold(path.resolve(target)) === fold(netLinkCodex)) {
          return '\\\\evil.invalid\\share\\codex';
        }
        return origReadlink.call(fs, target, ...rest);
      };
      fs.readdirSync = function patchedCodexReaddir(target, ...rest) {
        if (isStrictlyInside(target) || (typeof target === 'string' && fold(path.resolve(target)) === fold(netLinkCodex))) {
          if (isStrictlyInside(target)) belowReaddirs.push(String(target));
          const err = new Error('unexpected readdirSync on or below network symlink');
          err.code = 'ENOENT';
          throw err;
        }
        return origReaddir.call(fs, target, ...rest);
      };
      process.env.CODEX_HOME = netLinkCodex;
      delete process.env.JBMEM_LAUNCHED;
      const netSessionsRoot = path.join(netLinkCodex, 'sessions');
      const netRollout = path.join(netSessionsRoot, '2026', '12', '13', `rollout-2026-12-13T10-00-00-${sessActiveOk}.jsonl`);
      assert.strictEqual(T.plainUnderRoot(netSessionsRoot, netRollout), false);
      assert.strictEqual(T.findCodexTranscript(sessActiveOk), null);
      assert.deepStrictEqual(belowLstats, [], 'expected 0 lstatSync calls strictly below netLinkCodex');
      assert.deepStrictEqual(belowReaddirs, [], 'expected 0 readdirSync calls strictly below netLinkCodex');
    } finally {
      fs.lstatSync = origLstat;
      fs.readlinkSync = origReadlink;
      fs.readdirSync = origReaddir;
      if (prevCodexHome === undefined) delete process.env.CODEX_HOME;
      else process.env.CODEX_HOME = prevCodexHome;
      if (prevLaunched === undefined) delete process.env.JBMEM_LAUNCHED;
      else process.env.JBMEM_LAUNCHED = prevLaunched;
    }

    // Case G: plainPath unit + idempotence checks, direct hooks.json node -e
    // execution (without requiring sh in PATH), and Windows \\?\C:\...
    // extended-length transcript_path on PostToolUse exitFromTranscript.
    const hooksJson = JSON.parse(fs.readFileSync(path.join(ROOT, 'hooks', 'hooks.json'), 'utf8'));
    const ssHookCmd = hooksJson.hooks.SessionStart[0].hooks[0].command;
    const ssInlineMatch = ssHookCmd.match(/^node -e "([^"]+)" trailmark --hook session-start$/);
    assert.ok(ssInlineMatch, `expected inline node -e command in hooks.json, got: ${ssHookCmd}`);
    const rInlineHook = spawnSync(
      process.execPath,
      ['-e', ssInlineMatch[1], 'trailmark', '--hook', 'session-start'],
      {
        cwd: s.repo,
        env: {
          ...s.env,
          PLUGIN_ROOT: ROOT,
          CODEX_HOME: codexHome,
        },
        input: JSON.stringify({
          cwd: s.repo,
          source: 'startup',
          session_id: sessActiveOk,
          hook_event_name: 'SessionStart',
        }),
        encoding: 'utf8',
        windowsHide: true,
        timeout: 20000,
      }
    );
    assert.strictEqual(rInlineHook.status, 0, rInlineHook.stderr);
    assert.ok(rInlineHook.stdout.trim().length > 0, 'hooks.json inline node -e SessionStart must produce output');
    const inlineParsed = JSON.parse(rInlineHook.stdout);
    assert.match(
      String(inlineParsed.hookSpecificOutput && inlineParsed.hookSpecificOutput.additionalContext),
      /trailmark/i
    );

    const netPathRe = /^(?:[\\/]{2}|[\\/]\?\?[\\/])/;
    assert.strictEqual(T.plainPath('\\\\?\\C:\\Users\\x\\a.jsonl'), 'C:\\Users\\x\\a.jsonl');
    assert.strictEqual(T.plainPath('\\\\?\\d:/Users/x/a.jsonl'), 'd:/Users/x/a.jsonl');
    assert.strictEqual(T.plainPath('\\\\?\\UNC\\evil\\share\\a'), '\\\\evil\\share\\a');
    assert.strictEqual(netPathRe.test(T.plainPath('\\\\?\\UNC\\evil\\share\\a')), true);
    for (const nonLocal of [
      '\\\\?\\UNC\\?\\C:\\x',
      '\\\\?\\UNC\\.\\pipe\\x',
      '\\\\?\\UNC\\\\?\\C:\\x',
      '\\\\?\\UNC/',
      '\\\\?\\GLOBALROOT\\Device\\Mup\\evil\\share\\a',
      '\\\\.\\pipe\\x',
      '\\\\?\\C:rel',
      '/\\evil\\share',
    ]) {
      assert.strictEqual(T.plainPath(nonLocal), nonLocal);
      assert.strictEqual(T.plainPath(T.plainPath(nonLocal)), T.plainPath(nonLocal));
      assert.strictEqual(netPathRe.test(T.plainPath(nonLocal)), true, `expected NET_PATH match for ${nonLocal}`);
    }
    // Invariant over prefix x body combinations (PLAYBOOK Testing step 19):
    // folding twice equals folding once, and every NET_PATH input other than
    // \\?\[A-Za-z]:[\\/] stays NET_PATH after plainPath.
    const invPrefixes = ['\\\\?\\', '\\\\?\\UNC\\', '\\\\?\\UNC/', '\\\\.\\', '\\??\\', '/\\', ''];
    const invBodies = ['?\\C:\\x', '.\\pipe\\x', '\\?\\C:\\x', '/?\\C:\\x', 'srv\\share', 'C:\\x', 'C:rel', ''];
    for (const pre of invPrefixes) {
      for (const body of invBodies) {
        const sample = pre + body;
        const once = T.plainPath(sample);
        assert.strictEqual(T.plainPath(once), once, `plainPath must be idempotent on ${JSON.stringify(sample)}`);
        if (netPathRe.test(sample) && !/^\\\\\?\\[A-Za-z]:[\\/]/.test(sample)) {
          assert.strictEqual(netPathRe.test(once), true, `plainPath must preserve NET_PATH on ${JSON.stringify(sample)}`);
        }
      }
    }

    const uncShapeDir = path.join(s.base, 'unc-shapes');
    const uncSpyCjs = path.join(s.base, 'unc-spy.cjs');
    fs.writeFileSync(
      uncSpyCjs,
      [
        "const fs = require('fs');",
        "for (const fn of ['lstatSync', 'openSync', 'readlinkSync', 'statSync']) {",
        '  const orig = fs[fn];',
        '  fs[fn] = function (target, ...rest) {',
        "    if (typeof target === 'string' && target.toLowerCase().includes('evil.invalid')) process.exit(91);",
        '    return orig.call(this, target, ...rest);',
        '  };',
        '}',
      ].join('\n')
    );
    const rUncExt = spawnSync(
      process.execPath,
      ['-r', uncSpyCjs, path.join(ROOT, 'scripts', 'trailmark.js'), '--hook', 'milestone', 'auto'],
      {
        cwd: s.repo,
        env: {
          ...s.env,
          CODEX_HOME: codexHome,
          JBMEM_CODEX_SHELL: 'bash',
          PLUGIN_DATA: uncShapeDir,
        },
        input: JSON.stringify({
          cwd: s.repo,
          hook_event_name: 'PostToolUse',
          tool_name: 'Bash',
          session_id: sessActiveOk,
          tool_use_id: 'exec-uncext-1',
          transcript_path: '\\\\?\\UNC\\evil.invalid\\share\\r.jsonl',
          tool_input: { command: 'gh pr merge 98 --squash' },
          tool_response: 'Merged pull request #98',
        }),
        encoding: 'utf8',
        windowsHide: true,
        timeout: 20000,
      }
    );
    assert.strictEqual(rUncExt.status, 0, rUncExt.stderr);
    const uncShapeLog = fs.readFileSync(path.join(uncShapeDir, 'payload-shapes.log'), 'utf8');
    assert.match(uncShapeLog, /\bexit_tx=none\b/, 'exitFromTranscript must execute and return null on \\\\?\\UNC\\ without touching evil.invalid');

    if (WIN) {
      const day17 = path.join(codexHome, 'sessions', '2026', '12', '17');
      fs.mkdirSync(day17, { recursive: true });
      const winExtRoll = path.join(day17, `rollout-2026-12-17T10-00-00-${sessActiveOk}.jsonl`);
      const winFailedLine = JSON.stringify({
        timestamp: '2026-12-17T10:03:00Z',
        type: 'event_msg',
        payload: {
          type: 'item_completed',
          item: { type: 'CommandExecution', id: 'exec-winext-1', process_id: '1', cwd: 'file:///x', status: 'failed', exit_code: 1, aggregated_output: '' },
        },
      });
      fs.writeFileSync(winExtRoll, makeRollout(sessActiveOk, s.repo, 'WIN_EXT_OK', [winFailedLine]));
      assert.strictEqual(fs.statSync(winExtRoll).nlink, 1);

      const rWinExt = runSandboxed(
        ['--hook', 'milestone', 'auto'],
        JSON.stringify({
          cwd: s.repo,
          hook_event_name: 'PostToolUse',
          tool_name: 'Bash',
          session_id: sessActiveOk,
          tool_use_id: 'exec-winext-1',
          transcript_path: '\\\\?\\' + winExtRoll,
          tool_input: { command: 'gh pr merge 99 --squash' },
          tool_response: 'Exit code: 0\nMerged pull request #99',
        }),
        { CODEX_HOME: codexHome, JBMEM_CODEX_SHELL: 'bash' }
      );
      assert.strictEqual(rWinExt.status, 0, rWinExt.stderr);
      assert.doesNotMatch(notesOf(s), /PR_MERGE gh pr merge 99/, 'forged PR_MERGE must not log when transcript_path uses \\\\?\\C:\\ prefix');
    }
  } finally {
    fs.rmSync(outsideBase, { recursive: true, force: true });
  }
});

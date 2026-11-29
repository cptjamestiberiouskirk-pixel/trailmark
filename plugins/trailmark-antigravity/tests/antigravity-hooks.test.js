'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { spawnSync, execFileSync } = require('child_process');

const AGY_LAUNCHER = path.resolve(__dirname, '..', 'scripts', 'trailmark.js');
const CC_LAUNCHER = path.resolve(__dirname, '..', '..', 'trailmark', 'scripts', 'trailmark.js');
const FIXTURES = path.join(__dirname, 'fixtures');
const { normalizeAntigravity, translateHookOutput, emptyHookJson } = require('../scripts/trailmark');
const S = require('../scripts/lib/store');

function readFixture(name) {
  return JSON.parse(fs.readFileSync(path.join(FIXTURES, name), 'utf8'));
}

function runNode(script, args, { cwd, env = {}, input } = {}) {
  return spawnSync(process.execPath, [script, ...args], {
    cwd,
    env: { ...process.env, ...env },
    input: input === undefined ? undefined : (typeof input === 'string' ? input : JSON.stringify(input)),
    encoding: 'utf8',
    windowsHide: true,
    timeout: 20000,
  });
}

function makeTempRepo() {
  const base = fs.mkdtempSync(path.join(os.tmpdir(), 'jbmem-agy-test-'));
  const claudeCfg = path.join(base, 'claude-cfg');
  const repo = path.join(base, 'repo');
  fs.mkdirSync(claudeCfg, { recursive: true });
  fs.mkdirSync(repo, { recursive: true });
  const gitEnv = {
    ...process.env,
    GIT_AUTHOR_NAME: 'Test User',
    GIT_AUTHOR_EMAIL: 'test-user.invalid',
    GIT_COMMITTER_NAME: 'Test User',
    GIT_COMMITTER_EMAIL: 'test-user.invalid',
  };
  execFileSync('git', ['init', '-b', 'main'], { cwd: repo, env: gitEnv, stdio: 'ignore', windowsHide: true });
  fs.writeFileSync(path.join(repo, 'README.md'), '# test\n');
  execFileSync('git', ['add', 'README.md'], { cwd: repo, env: gitEnv, stdio: 'ignore', windowsHide: true });
  execFileSync('git', ['commit', '-m', 'init'], { cwd: repo, env: gitEnv, stdio: 'ignore', windowsHide: true });
  return { base, claudeCfg, repo, gitEnv };
}

test('Task 3: normalizeAntigravity maps all 6 captured fixture shapes', () => {
  const ss = normalizeAntigravity(readFixture('session-start.json'), 'session-start');
  assert.equal(ss._noWorkspace, undefined);
  assert.equal(ss.session_id, '11111111-2222-4333-8444-555555555555');
  assert.equal(ss.cwd, 'E:\\TestRepo\\project');
  assert.equal(ss.hook_event_name, 'SessionStart');
  assert.equal(ss.lastUserInput, 'Check repository status');
  assert.ok(ss.transcript_path.endsWith('transcript_full.jsonl'));

  const preTool = normalizeAntigravity(readFixture('pre-tool-use.json'), 'commit-start');
  assert.equal(preTool.hook_event_name, 'PreToolUse');
  assert.equal(preTool.tool_use_id, 'call_0123456789abcdef0123');
  assert.equal(preTool.tool_input.command, 'git commit -m "feat: add feature"');
  assert.equal(preTool.tool_name, process.platform === 'win32' ? 'PowerShell' : 'Bash');

  // Critical live capture finding: PostToolUse sends "error": "" on success.
  const postOk = normalizeAntigravity(readFixture('post-tool-use-ok.json'), 'milestone');
  assert.equal(postOk.hook_event_name, 'PostToolUse');
  assert.equal(postOk.error, undefined);

  const postErr = normalizeAntigravity(readFixture('post-tool-use-error.json'), 'milestone');
  assert.equal(postErr.hook_event_name, 'PostToolUseFailure');
  assert.equal(postErr.error, 'exit status 1');

  const preInv = normalizeAntigravity(readFixture('pre-invocation.json'), 'pause-watch');
  assert.equal(preInv.hook_event_name, 'PreInvocation');
  assert.equal(preInv.lastUserInput, 'I am going to reboot my machine now');

  const postInv = normalizeAntigravity(readFixture('post-invocation.json'));
  assert.equal(postInv.hook_event_name, 'PostInvocation');

  const stop = normalizeAntigravity(readFixture('stop.json'));
  assert.equal(stop.hook_event_name, 'Stop');
});

test('Task 3: normalizeAntigravity handles IsDaemon, optional Cwd, and rejects hostile UNC paths', () => {
  const base = readFixture('pre-tool-use.json');
  base.toolCall.args.IsDaemon = true;
  base.toolCall.args.Cwd = 'sub/dir';
  const norm = normalizeAntigravity(base, 'commit-start');
  assert.equal(norm.tool_input.run_in_background, true);
  assert.equal(norm.codex_workdir, path.resolve('E:\\TestRepo\\project', 'sub/dir'));

  // Hostile UNC workspacePaths rejected as _noWorkspace.
  const unc = readFixture('session-start.json');
  unc.workspacePaths = ['\\\\evil-host\\share\\repo'];
  assert.equal(normalizeAntigravity(unc, 'session-start')._noWorkspace, true);

  // Hostile UNC transcriptPath and Cwd dropped.
  const hostile = readFixture('pre-tool-use.json');
  hostile.transcriptPath = '\\\\evil-host\\share\\transcript.jsonl';
  hostile.toolCall.args.Cwd = '\\\\evil-host\\share\\dir';
  const out = normalizeAntigravity(hostile, 'commit-start');
  assert.equal(out.transcript_path, undefined);
  assert.equal(out.codex_workdir, undefined);
});

test('Task 3: translateHookOutput converts Claude hook JSON to Antigravity injectSteps / allow / {}', () => {
  const ss = translateHookOutput('session-start', JSON.stringify({
    systemMessage: '[trailmark] warning',
    hookSpecificOutput: { hookEventName: 'SessionStart', additionalContext: 'handoff body' },
  }));
  assert.deepEqual(ss, {
    injectSteps: [
      { systemMessage: { systemMessage: '[trailmark] warning' } },
      { systemMessage: { systemMessage: 'handoff body' } },
    ],
  });
  assert.deepEqual(translateHookOutput('commit-start', ''), { decision: 'allow' });
  assert.deepEqual(translateHookOutput('milestone', JSON.stringify({ hookSpecificOutput: { additionalContext: 'x' } })), {});
  assert.deepEqual(translateHookOutput('pause-watch', ''), {});
  assert.deepEqual(emptyHookJson('commit-start'), { decision: 'allow' });
  assert.deepEqual(emptyHookJson('session-start'), {});
});

test('Task 4: missing or empty workspacePaths exits 0, writes nothing, emits valid JSON', () => {
  const { base, claudeCfg, repo } = makeTempRepo();
  try {
    for (const [hook, extra, expected] of [
      ['session-start', [], {}],
      ['commit-start', [], { decision: 'allow' }],
      ['milestone', ['auto'], {}],
      ['pause-watch', [], {}],
    ]) {
      const r = runNode(AGY_LAUNCHER, ['--hook', hook, ...extra], {
        cwd: repo,
        env: { CLAUDE_CONFIG_DIR: claudeCfg },
        input: { conversationId: '11111111-2222-4333-8444-555555555555', workspacePaths: [] },
      });
      assert.equal(r.status, 0, `${hook} stderr: ${r.stderr}`);
      assert.deepEqual(JSON.parse(r.stdout.trim()), expected);
    }
    assert.deepEqual(fs.readdirSync(claudeCfg), []);
  } finally {
    fs.rmSync(base, { recursive: true, force: true });
  }
});

test('Task 5 & Task 6: shared memory folder + linked worktree equality and JSON-only hook lifecycle', () => {
  const { base, claudeCfg, repo, gitEnv } = makeTempRepo();
  const wt = path.join(base, 'repo-wt');
  try {
    execFileSync('git', ['worktree', 'add', '-b', 'wt-branch', wt], { cwd: repo, env: gitEnv, stdio: 'ignore', windowsHide: true });

    // Compare resolved memory folder across Claude Code and Antigravity in main repo and linked worktree.
    const ccMain = JSON.parse(runNode(CC_LAUNCHER, ['dir', '--json'], { cwd: repo, env: { CLAUDE_CONFIG_DIR: claudeCfg } }).stdout);
    const agyMain = JSON.parse(runNode(AGY_LAUNCHER, ['dir', '--json'], { cwd: repo, env: { CLAUDE_CONFIG_DIR: claudeCfg } }).stdout);
    const ccWt = JSON.parse(runNode(CC_LAUNCHER, ['dir', '--json'], { cwd: wt, env: { CLAUDE_CONFIG_DIR: claudeCfg } }).stdout);
    const agyWt = JSON.parse(runNode(AGY_LAUNCHER, ['dir', '--json'], { cwd: wt, env: { CLAUDE_CONFIG_DIR: claudeCfg } }).stdout);

    assert.equal(agyMain.dir, ccMain.dir);
    assert.equal(agyWt.dir, ccMain.dir);
    assert.equal(ccWt.dir, ccMain.dir);

    // init requires JBMEM_ANTIGRAVITY_INIT=1.
    const refused = runNode(AGY_LAUNCHER, ['init', '--force'], { cwd: repo, env: { CLAUDE_CONFIG_DIR: claudeCfg } });
    assert.equal(refused.status, 1);

    const initOk = runNode(AGY_LAUNCHER, ['init', '--force'], {
      cwd: repo,
      env: { CLAUDE_CONFIG_DIR: claudeCfg, JBMEM_ANTIGRAVITY_INIT: '1' },
    });
    assert.equal(initOk.status, 0, initOk.stderr);

    const sid = '11111111-2222-4333-8444-555555555555';
    const pluginCwd = path.resolve(__dirname, '..');

    // SessionStart from linked worktree (process cwd = plugin root, workspacePaths[0] = wt).
    const ssRes = runNode(AGY_LAUNCHER, ['--hook', 'session-start'], {
      cwd: pluginCwd,
      env: { CLAUDE_CONFIG_DIR: claudeCfg },
      input: {
        conversationId: sid,
        cwd: wt,
        hookEventName: 'SessionStart',
        lastUserInput: 'hello',
        workspacePaths: [wt],
      },
    });
    assert.equal(ssRes.status, 0, ssRes.stderr);
    const ssJson = JSON.parse(ssRes.stdout.trim());
    assert.ok(Array.isArray(ssJson.injectSteps) && ssJson.injectSteps.length >= 1);
    const injected = ssJson.injectSteps.map(s => s.systemMessage.systemMessage).join('\n');
    assert.match(injected, /\[trailmark\] Antigravity copy of trailmark\./);

    // PreToolUse commit-start -> must return {"decision":"allow"} and record pending commit.
    const preRes = runNode(AGY_LAUNCHER, ['--hook', 'commit-start'], {
      cwd: pluginCwd,
      env: { CLAUDE_CONFIG_DIR: claudeCfg },
      input: {
        conversationId: sid,
        cwd: wt,
        hookEventName: 'PreToolUse',
        toolCall: {
          id: 'call_0123456789abcdef0123',
          name: 'run_command',
          args: { CommandLine: 'git commit -m "wt commit"' },
        },
        workspacePaths: [wt],
      },
    });
    assert.equal(preRes.status, 0, preRes.stderr);
    assert.deepEqual(JSON.parse(preRes.stdout.trim()), { decision: 'allow' });

    // Make an actual commit in the worktree, then run PostToolUse with error: "" (success).
    fs.writeFileSync(path.join(wt, 'a.txt'), 'hello\n');
    execFileSync('git', ['add', 'a.txt'], { cwd: wt, env: gitEnv, stdio: 'ignore', windowsHide: true });
    execFileSync('git', ['commit', '-m', 'wt commit'], { cwd: wt, env: gitEnv, stdio: 'ignore', windowsHide: true });

    const postRes = runNode(AGY_LAUNCHER, ['--hook', 'milestone', 'auto'], {
      cwd: pluginCwd,
      env: { CLAUDE_CONFIG_DIR: claudeCfg },
      input: {
        conversationId: sid,
        cwd: wt,
        error: '',
        hookEventName: 'PostToolUse',
        toolCall: {
          id: 'call_0123456789abcdef0123',
          name: 'run_command',
          args: { CommandLine: 'git commit -m "wt commit"' },
        },
        workspacePaths: [wt],
      },
    });
    assert.equal(postRes.status, 0, postRes.stderr);
    assert.deepEqual(JSON.parse(postRes.stdout.trim()), {});

    // Verify reminder was queued in the shared memory folder's state file.
    const recAfterPost = S.sessionRecord(agyMain.dir, sid);
    assert.ok(recAfterPost && Array.isArray(recAfterPost.pendingReminders) && recAfterPost.pendingReminders.length === 1);

    // PreInvocation #1: drains queued milestone reminder AND triggers pause-watch on reboot prompt.
    const preInv1 = runNode(AGY_LAUNCHER, ['--hook', 'pause-watch'], {
      cwd: pluginCwd,
      env: { CLAUDE_CONFIG_DIR: claudeCfg },
      input: {
        conversationId: sid,
        cwd: wt,
        hookEventName: 'PreInvocation',
        invocationNum: 0,
        lastUserInput: 'I am going to reboot my machine now',
        workspacePaths: [wt],
      },
    });
    assert.equal(preInv1.status, 0, preInv1.stderr);
    const inv1Json = JSON.parse(preInv1.stdout.trim());
    assert.ok(Array.isArray(inv1Json.injectSteps) && inv1Json.injectSteps.length === 1);
    const inv1Text = inv1Json.injectSteps[0].systemMessage.systemMessage;
    assert.match(inv1Text, /Commit landed\./);
    assert.match(inv1Text, /reboot/);

    // PreInvocation #2 with SAME lastUserInput: must be silent {} (already drained & input already claimed).
    const preInv2 = runNode(AGY_LAUNCHER, ['--hook', 'pause-watch'], {
      cwd: pluginCwd,
      env: { CLAUDE_CONFIG_DIR: claudeCfg },
      input: {
        conversationId: sid,
        cwd: wt,
        hookEventName: 'PreInvocation',
        invocationNum: 1,
        lastUserInput: 'I am going to reboot my machine now',
        workspacePaths: [wt],
      },
    });
    assert.equal(preInv2.status, 0, preInv2.stderr);
    assert.deepEqual(JSON.parse(preInv2.stdout.trim()), {});

    // PreInvocation #3 with NEW pause-word lastUserInput: triggers once again.
    const preInv3 = runNode(AGY_LAUNCHER, ['--hook', 'pause-watch'], {
      cwd: pluginCwd,
      env: { CLAUDE_CONFIG_DIR: claudeCfg },
      input: {
        conversationId: sid,
        cwd: wt,
        hookEventName: 'PreInvocation',
        invocationNum: 0,
        lastUserInput: 'closing this chat for today',
        workspacePaths: [wt],
      },
    });
    assert.equal(preInv3.status, 0, preInv3.stderr);
    const inv3Json = JSON.parse(preInv3.stdout.trim());
    assert.ok(Array.isArray(inv3Json.injectSteps) && inv3Json.injectSteps.length === 1);
    assert.match(inv3Json.injectSteps[0].systemMessage.systemMessage, /tm-checkpoint/);
  } finally {
    fs.rmSync(base, { recursive: true, force: true });
  }
});

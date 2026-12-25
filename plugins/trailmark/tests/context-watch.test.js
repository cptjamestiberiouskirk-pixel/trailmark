// Run: node --test tests/context-watch.test.js
// 0.6.0: the context watch. More of its tests are in commit-folders.test.js.
'use strict';

const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { execFileSync, spawnSync } = require('child_process');
const { realTemp, sandbox, wh, jbm, JBM, SA, cp, contextWatchSetup, askText } = require('./helpers.js');

// ---------- 0.6.0: the context watch ----------

test('0.6.0 context watch: asks at the first step of the compaction point, again at the next only without a checkpoint, and starts over after a compaction', () => {
  const c = contextWatchSetup(); // 400k window: compaction near 367k; steps 312k, 330k, 349k
  c.usage(300000);
  assert.strictEqual(c.run(), null, 'below the first step: silent');
  c.usage(315000);
  const a = c.run();
  assert.ok(a, 'crossing the first step asks');
  assert.match(askText(a), /about 315k tokens.*about 367k/);
  assert.match(askText(a), /trailmark:checkpoint/);
  assert.match(askText(a), /start no long operation/);
  assert.doesNotMatch(askText(a), /has not written/);
  assert.match(a.systemMessage, /^\[trailmark\] Context about 315k tokens, auto-compaction near 367k/);
  assert.strictEqual(a.hookSpecificOutput.hookEventName, 'PostToolUse');
  const r1 = c.rec();
  assert.strictEqual(r1.contextWatch.level, 1);
  assert.ok(r1.lastHintAt >= r1.contextWatch.firstAt, 'the request counts as a hint');
  c.usage(320000);
  assert.strictEqual(c.run(), null, 'the same step again: silent');
  c.usage(335000);
  const b = c.run();
  assert.match(askText(b), /has not written the handoff since the first request/, 'the next step asks again and says why');
  assert.strictEqual(c.rec().contextWatch.firstAt, r1.contextWatch.firstAt, 'the first request time is kept');
  assert.strictEqual(wh((a2, i) => jbm(c.s, a2, i), '# H\n## Next\n- x\n', [`--session=${SA}`]).status, 0);
  c.usage(350000);
  assert.strictEqual(c.run(), null, 'past the last step after this session checkpointed: silent');
  assert.strictEqual(c.rec().contextWatch.done, true);
  c.usage(355000);
  assert.strictEqual(c.run(), null, 'still high after the checkpoint: silent');
  c.boundary();
  c.usage(60000);
  assert.strictEqual(c.run(), null, 'after the compaction: silent');
  c.usage(316000);
  const d = c.run();
  assert.ok(d, 'crossing the first step after a compaction asks again');
  assert.doesNotMatch(askText(d), /has not written/);
});

test('0.6.0 context watch: a prompt counts too, and its text is added at about four characters a token', () => {
  const c = contextWatchSetup();
  c.usage(305000);
  assert.strictEqual(c.run({ hook_event_name: 'UserPromptSubmit', prompt: 'short' }), null);
  const a = c.run({ hook_event_name: 'UserPromptSubmit', prompt: 'x'.repeat(40000) }); // about 10k tokens more
  assert.ok(a, 'the prompt lifts it past the first step');
  assert.strictEqual(a.hookSpecificOutput.hookEventName, 'UserPromptSubmit');
});

test('0.6.0 context watch: a shrink by a fifth without a compaction entry starts over; a dip between 75% and the first step does not', () => {
  const c = contextWatchSetup();
  c.usage(315000);
  assert.ok(c.run());
  c.usage(290000); // about 79% of 367k: kept
  c.usage(316000);
  assert.strictEqual(c.run(), null, 'a dip that stays above 75% keeps the request');
  c.usage(240000); // a fifth below the last size seen
  c.usage(316000);
  assert.ok(c.run(), 'after a shrink the first step asks again');
});

test('0.6.0 context watch: silent in a subagent, for other events, in a repo not set up, when turned off, and with no usable entry', () => {
  const c = contextWatchSetup();
  c.usage(340000);
  assert.strictEqual(c.run({ agent_id: 'a1', agent_type: 'Explore' }), null, 'subagent');
  assert.strictEqual(c.run({ hook_event_name: 'Stop' }), null, 'another event');
  const cfgFile = path.join(c.s.memdir, '.jbmem.json');
  const cfg = JSON.parse(fs.readFileSync(cfgFile, 'utf8'));
  fs.writeFileSync(cfgFile, JSON.stringify({ ...cfg, contextWatch: { on: false } }));
  assert.strictEqual(c.run(), null, 'turned off in .jbmem.json');
  fs.writeFileSync(cfgFile, JSON.stringify(cfg));
  assert.ok(c.run(), 'on again');
  const n = contextWatchSetup({ init: false });
  n.usage(340000);
  assert.strictEqual(n.run(), null, 'repo not set up');
  const e = contextWatchSetup();
  e.usage(340000, '<synthetic>');
  e.usage(340000, 'claude-opus-5-5', { isSidechain: true });
  assert.strictEqual(e.run(), null, 'only synthetic and sidechain entries');
});

test('0.6.0 context watch: the window comes from the variable, then a model\'s own settings entry (dated IDs match), then the top-level value; "auto" on a 200k model means that model\'s own window', () => {
  // A dated model ID finds its modelSettings entry: 250k, so compaction near 217k.
  const d = contextWatchSetup({ model: 'claude-opus-5-5-20261001', settings: { autoCompactWindow: 400000, modelSettings: { 'claude-opus-5-5': { autoCompactWindow: 250000 } } } });
  d.usage(190000);
  assert.match(askText(d.run()), /about 217k/);
  // "auto" for a 200k model: its own window (compaction near 167k), not the top-level 150k.
  const a = contextWatchSetup({ model: 'claude-sonnet-4-6', settings: { autoCompactWindow: 150000, modelSettings: { 'claude-sonnet-4-6': { autoCompactWindow: 'auto' } } } });
  a.usage(110000);
  assert.strictEqual(a.run(), null, 'with 150k this would ask; with auto it is 66% of 167k');
  a.usage(145000);
  assert.match(askText(a.run()), /about 167k/);
  // The variable wins over the settings, and takes "200k".
  const v = contextWatchSetup();
  v.usage(150000);
  assert.match(askText(v.run({}, { CLAUDE_CODE_AUTO_COMPACT_WINDOW: '200k' })), /about 167k/);
  // The percentage override can only bring the point earlier: 50% of 400k.
  const p = contextWatchSetup();
  p.usage(175000);
  assert.match(askText(p.run({}, { CLAUDE_AUTOCOMPACT_PCT_OVERRIDE: '50' })), /about 200k/);
  // A 200k model is capped at its own window whatever the settings say.
  const cap = contextWatchSetup({ model: 'claude-sonnet-4-6', window: 400000 });
  cap.usage(150000);
  assert.match(askText(cap.run()), /about 167k/);
});

test('0.6.0 context watch: every step comes before the compaction point, at a 400k and a 200k window', () => {
  const { decide } = require('../scripts/hook-context-watch.js');
  const S = require('../scripts/lib/store.js');
  const cfg = S.loadConfig(realTemp('jbmem-cw-')).contextWatch;
  for (const [win, compactsAt] of [[400000, 367000], [200000, 167000]]) {
    const seen = [];
    let w = {};
    for (let t = 100000; t < compactsAt; t += 1000) {
      const d = decide(w, {}, { tokens: t, base: t, win, pct: 0, since: { min: t, boundary: false, reached: true } }, cfg, 1000);
      if (d.ask) seen.push(t);
      w = d.w;
    }
    assert.strictEqual(seen.length, 3, `${win}: all three steps before ${compactsAt}: ${seen}`);
  }
  // Configured steps are clamped to 80..99 and the reserve to 20k..50k.
  const dir = realTemp('jbmem-cw-');
  fs.writeFileSync(path.join(dir, '.jbmem.json'), JSON.stringify({ contextWatch: { steps: [10, 99, 99, 'x'], reserve: 5 } }));
  assert.deepStrictEqual(S.loadConfig(dir).contextWatch, { on: true, steps: [80, 99], reserve: 20000 });
});

test('0.6.0 context watch: below the first step the launcher starts no git and looks up no memory folder', () => {
  const c = contextWatchSetup();
  c.usage(250000);
  const log = path.join(c.s.base, 'spawned.txt');
  const spy = path.join(c.s.base, 'spy.cjs');
  fs.writeFileSync(spy, `const cp=require('child_process'),fs=require('fs');for(const k of ['spawnSync','execFileSync','execSync','spawn','execFile','exec']){const o=cp[k];cp[k]=function(...a){fs.appendFileSync(${JSON.stringify(log)},k+' '+a[0]+'\\n');return o.apply(this,a)}}`);
  assert.strictEqual(c.run({}, { NODE_OPTIONS: `--require ${spy}` }), null);
  assert.ok(!fs.existsSync(log), 'no child process: ' + (fs.existsSync(log) ? fs.readFileSync(log, 'utf8') : ''));
  c.usage(320000);
  assert.ok(c.run({}, { NODE_OPTIONS: `--require ${spy}` }), 'above it, it asks');
  assert.ok(fs.existsSync(log), 'and then git and the sandboxed script run');
});

test('0.6.0 context watch: a worktree session\'s transcript, outside the memory folder, is read by the launcher with the sandbox on', () => {
  const s = sandbox();
  const wt = path.join(s.repo, '.claude', 'worktrees', 'cw');
  s.g('worktree', 'add', '-q', '-b', 'cw', wt);
  const c = contextWatchSetup({ s });
  // The worktree session's transcript sits in the worktree's own project folder.
  const wtProject = path.join(s.cfg, 'projects', wt.replace(/[^a-zA-Z0-9]/g, '-'));
  fs.mkdirSync(wtProject, { recursive: true });
  const tp = path.join(wtProject, `${SA}.jsonl`);
  c.usage(320000);
  fs.copyFileSync(c.transcript, tp);
  const r = c.call({ transcript_path: tp }, { JBMEM_SHOW_GRANTS: '1' }, wt);
  assert.strictEqual(r.status, 0, r.stderr);
  assert.match(r.stderr, /trailmark grants: read=[^\n]*write=/);
  assert.ok(!r.stderr.includes(wtProject), 'the sandbox gets no grant on the transcript\'s folder');
  assert.match(askText(JSON.parse(r.stdout)), /about 320k/);
  assert.strictEqual(c.rec().contextWatch.level, 1, 'the state is in the main checkout\'s memory folder');
});

test('0.6.0 context watch: a transcript_path outside the projects folder, or deeper in it, is refused', () => {
  const c = contextWatchSetup();
  c.usage(340000);
  const outside = path.join(c.s.base, 'elsewhere', `${SA}.jsonl`);
  fs.mkdirSync(path.dirname(outside), { recursive: true });
  fs.copyFileSync(c.transcript, outside);
  assert.strictEqual(c.run({ transcript_path: outside }), null, 'outside the projects folder');
  const deeper = path.join(c.s.projectDir, 'sub', `${SA}.jsonl`);
  fs.mkdirSync(path.dirname(deeper), { recursive: true });
  fs.copyFileSync(c.transcript, deeper);
  assert.strictEqual(c.run({ transcript_path: deeper }), null, 'not directly in a project folder');
  assert.strictEqual(c.run({ transcript_path: c.transcript.replace(/\.jsonl$/, '.txt') }), null, 'not a .jsonl');
  assert.ok(c.run(), 'the real one asks');
});

// RS-H-samesince: two hooks whose launchers read the same seenAt carry the same
// `since`. Where it said to start over (a transcript not read that far, a
// compaction, a shrink), each one did, and the same request went out twice.
test('context watch: a hook whose launcher read an older seenAt than the saved one does not start over (next version)', () => {
  const { decide } = require(path.join(__dirname, '..', 'scripts', 'hook-context-watch.js'));
  const cfg = { on: true, steps: [85, 90, 95], reserve: 33000 };
  const before = { level: 1, firstAt: 900, seen: 320000, seenAt: 900, point: 367000 };
  for (const since of [{ reached: false }, { min: 320000, boundary: true, reached: true }, { min: 1000, boundary: false, reached: true }]) {
    const c = { tokens: 320000, base: 320000, win: 400000, pct: 0, since, seenAt: 900 };
    const a = decide(before, {}, c, cfg, 1000);
    assert.deepStrictEqual(a.ask, { repeat: false, level: 1 }, 'the first hook starts over and asks');
    const b = decide(a.w, {}, c, cfg, 1001);
    assert.strictEqual(b.ask, null, JSON.stringify(since));
    assert.deepStrictEqual(b.w, a.w);
    // A later step is a repeat request as usual.
    assert.deepStrictEqual(decide(a.w, {}, { ...c, tokens: 335000 }, cfg, 1002).ask, { repeat: true, level: 2 });
    // With no seenAt from the launcher, nothing is known: as before.
    assert.deepStrictEqual(decide(a.w, {}, { ...c, seenAt: 0 }, cfg, 1002).ask, { repeat: false, level: 1 });
  }
});

test('context watch: a bigger compaction point starts the steps over even when a sibling hook saved first (next version)', () => {
  const { decide } = require(path.join(__dirname, '..', 'scripts', 'hook-context-watch.js'));
  const cfg = { on: true, steps: [85, 90, 95], reserve: 33000 };
  const before = { level: 1, firstAt: 900, seen: 142000, seenAt: 900, point: 167000 };
  const since = { min: 142000, boundary: false, reached: true };
  // Both launchers read seenAt 900. The 200k hook saves first, at the top step.
  const small = decide(before, {}, { tokens: 160000, base: 160000, win: 200000, pct: 0, since, seenAt: 900 }, cfg, 1000);
  assert.deepStrictEqual(small.ask, { repeat: true, level: 3 });
  // The steps it passed were the smaller point's, with or without a `since`.
  const big = { tokens: 320000, base: 320000, win: 400000, pct: 0, since, seenAt: 900 };
  for (const c of [big, { ...big, since: null, seenAt: 0 }]) {
    const a = decide(small.w, {}, c, cfg, 1001);
    assert.deepStrictEqual(a.ask, { repeat: false, level: 1 }, JSON.stringify(c.since));
    assert.strictEqual(a.w.point, 367000);
    // A sibling with the same facts doesn't ask a second time.
    assert.strictEqual(decide(a.w, {}, c, cfg, 1002).ask, null, JSON.stringify(c.since));
  }
  // A smaller point than the saved one keeps the state, as before.
  const saved = decide(small.w, {}, big, cfg, 1001).w;
  assert.strictEqual(decide(saved, {}, { tokens: 150000, base: 150000, win: 200000, pct: 0, since, seenAt: 900 }, cfg, 1002).ask, null);
});

test('context watch: a hook behind a sibling with no step to ask leaves the saved state alone (next version)', () => {
  const { decide } = require(path.join(__dirname, '..', 'scripts', 'hook-context-watch.js'));
  const cfg = { on: true, steps: [85, 90, 95], reserve: 33000 };
  const small = { tokens: 198000, base: 198000, win: 200000, pct: 0 };
  const mid = { tokens: 201000, base: 201000, win: 300000, pct: 0 };
  const since = { min: 150000, boundary: false, reached: true };
  // With no `since`, or with one read before the sibling saved.
  for (const read of [{ since: null, seenAt: 0 }, { since, seenAt: 900 }]) {
    const a = decide({}, {}, { ...small, ...read }, cfg, 1000);
    assert.deepStrictEqual(a.ask, { repeat: false, level: 3 });
    const b = decide(a.w, {}, { ...mid, ...read }, cfg, 999);
    assert.strictEqual(b.ask, null);
    assert.deepStrictEqual(b.w, a.w, 'a bigger point with nothing to ask keeps the state');
    assert.strictEqual(decide(b.w, {}, { ...small, ...read }, cfg, 998).ask, null, 'no second first request');
  }
});

// RS-H-flipwipe: a bigger point with no step to ask cleared the saved state,
// so each flip back to the smaller window sent the first request again.
test('context watch: a window that flips to a bigger one with no step to ask asks once, not on every flip back (next version)', () => {
  const { decide } = require(path.join(__dirname, '..', 'scripts', 'hook-context-watch.js'));
  const cfg = { on: true, steps: [85, 90, 95], reserve: 33000 };
  // One hook after another: each launcher read the saved seenAt, and the
  // transcript was read back to it.
  const at = (t, win, w, now, since) => decide(w, {}, { tokens: t, base: t, win, pct: 0, since: since || { min: t, boundary: false, reached: true }, seenAt: w.seenAt }, cfg, now);
  const a = decide({}, {}, { tokens: 198000, base: 198000, win: 200000, pct: 0, since: null, seenAt: 0 }, cfg, 1000);
  assert.deepStrictEqual(a.ask, { repeat: false, level: 3 });
  // A 300k window compacts near 267k, and its first step is near 227k.
  let w = a.w;
  let now = 1000;
  for (const [t, win] of [[201000, 300000], [199000, 200000], [202000, 300000], [198000, 200000]]) {
    const d = at(t, win, w, ++now);
    assert.strictEqual(d.ask, null, `${t / 1000}k in the ${win / 1000}k window`);
    assert.deepStrictEqual(d.w, a.w, `${t / 1000}k in the ${win / 1000}k window`);
    assert.strictEqual(d.changed, false, 'nothing to write');
    w = d.w;
  }
  // The bigger point still starts the steps over once it has a step to ask.
  const grew = at(230000, 300000, a.w, 1001);
  assert.deepStrictEqual(grew.ask, { repeat: false, level: 1 });
  assert.strictEqual(grew.w.point, 267000);
  // Under the bigger point, a compaction or a shrink still starts over.
  assert.deepStrictEqual(at(201000, 300000, a.w, 1001, { min: 201000, boundary: true, reached: true }).w, {});
  assert.deepStrictEqual(at(201000, 300000, a.w, 1001, { min: 150000, boundary: false, reached: true }).w, {});
  assert.deepStrictEqual(at(201000, 300000, a.w, 1001, { reached: false }).w, {});
  // Until then the 75% line is the saved point's (125k), not the bigger
  // one's: 200k is under 75% of a 400k window's point (275k) and stays.
  assert.deepStrictEqual(at(200000, 400000, a.w, 1001).w, a.w);
  // So is the first step: a request made at 145k was from the real size, and
  // 120k is under the saved point's 75% line (above the shrink line, 116k).
  const low = { level: 1, firstAt: 900, seen: 145000, seenAt: 900, point: 167000 };
  assert.deepStrictEqual(at(120000, 400000, low, 1001).w, {});
});

// RS-H-nopoint: a state with a level and no usable point never started over
// when the window grew, because a comparison with NaN is false.
test('context watch: a saved state with no usable point starts over at a step of the current point (next version)', () => {
  const { decide } = require(path.join(__dirname, '..', 'scripts', 'hook-context-watch.js'));
  const cfg = { on: true, steps: [85, 90, 95], reserve: 33000 };
  const at = (t, win, w, now) => decide(w, {}, { tokens: t, base: t, win, pct: 0, since: { min: t, boundary: false, reached: true }, seenAt: w.seenAt }, cfg, now);
  // Asked at the top step of a 200k window, saved without its point. 320k is
  // the first step of a 400k window: a lower level than the saved one, so
  // only starting over can ask.
  const old = { level: 3, firstAt: 900, seen: 160000, seenAt: 900 };
  for (const point of [undefined, null, -5, 0, '167000', 1e9]) {
    const w = point === undefined ? old : { ...old, point };
    const d = at(320000, 400000, w, 1000);
    assert.deepStrictEqual(d.ask, { repeat: false, level: 1 }, `point ${JSON.stringify(point)}`);
    assert.strictEqual(d.w.point, 367000, 'the new state has its point');
    assert.strictEqual(at(321000, 400000, d.w, 1001).ask, null, 'and asks once');
  }
  // With no step to ask the state stays, and the 75% line and the first step
  // are the current point's: 195k is under 75% of a 300k window's point
  // (200k) and above the shrink line (184k), and 230k was past its first step.
  const mid = { level: 1, firstAt: 900, seen: 230000, seenAt: 900 };
  assert.deepStrictEqual(at(215000, 300000, mid, 1000).w, mid);
  assert.deepStrictEqual(at(195000, 300000, mid, 1000).w, {});
  assert.deepStrictEqual(at(195000, 300000, { ...mid, point: 0 }, 1000).w, {}, 'a point of 0 is no point');
  // A usable point is read as before: a smaller window keeps the state.
  const kept = { ...old, point: 367000 };
  assert.deepStrictEqual(at(160000, 200000, kept, 1000).w, kept);
});

test('context watch: a hook that ran late moves the saved seenAt forward, never back (next version)', () => {
  const { decide } = require(path.join(__dirname, '..', 'scripts', 'hook-context-watch.js'));
  const cfg = { on: true, steps: [85, 90, 95], reserve: 33000 };
  const since = { min: 320000, boundary: false, reached: true };
  const saved = { level: 1, firstAt: 900, seen: 320000, seenAt: 1001, point: 367000 };
  // This hook's launcher read 900 and its clock was read before the lock, at
  // 1000 or in the same millisecond as the saved state. It still raises the step.
  for (const now of [1000, 1001]) {
    const late = decide(saved, {}, { tokens: 335000, base: 335000, win: 400000, pct: 0, since, seenAt: 900 }, cfg, now);
    assert.deepStrictEqual(late.ask, { repeat: true, level: 2 });
    assert.ok(late.w.seenAt > 1001, String(late.w.seenAt));
    // A third hook, whose launcher read 1001, must see that a sibling saved after it.
    const third = decide(late.w, {}, { tokens: 320000, base: 320000, win: 400000, pct: 0, since: { reached: false }, seenAt: 1001 }, cfg, 1003);
    assert.strictEqual(third.ask, null, String(now));
  }
  // The same when the late hook starts the steps over for a bigger point.
  const grew = decide({ ...saved, point: 167000 }, {}, { tokens: 320000, base: 320000, win: 400000, pct: 0, since, seenAt: 900 }, cfg, 1000);
  assert.deepStrictEqual(grew.ask, { repeat: false, level: 1 });
  assert.ok(grew.w.seenAt > 1001, String(grew.w.seenAt));
  // A hook that isn't behind a sibling saves its own clock, as before.
  const own = decide(saved, {}, { tokens: 335000, base: 335000, win: 400000, pct: 0, since, seenAt: 1001 }, cfg, 2000);
  assert.strictEqual(own.w.seenAt, 2000);
  // A late hook with a later clock than the saved state keeps its own too.
  assert.strictEqual(decide(saved, {}, { tokens: 335000, base: 335000, win: 400000, pct: 0, since, seenAt: 900 }, cfg, 2000).w.seenAt, 2000);
});

test('context watch: the launcher tells the hook which seenAt it read, and the hook checks it (next version)', () => {
  const { contextFacts } = require(path.join(__dirname, '..', 'scripts', 'hook-context-watch.js'));
  const facts = (seenAt) => JSON.stringify({ context: { tokens: 320000, base: 320000, win: 400000, pct: 0, since: { reached: false }, seenAt } });
  const saved = process.env.JBMEM_GIT;
  try {
    process.env.JBMEM_GIT = facts(900);
    assert.strictEqual(contextFacts().seenAt, 900);
    for (const bad of ['900', -1, 1e15, null]) {
      process.env.JBMEM_GIT = facts(bad);
      assert.strictEqual(contextFacts().seenAt, 0, String(bad));
    }
  } finally {
    if (saved === undefined) delete process.env.JBMEM_GIT; else process.env.JBMEM_GIT = saved;
  }
  const c = contextWatchSetup();
  c.usage(320000);
  assert.match(askText(c.run()), /about 320k/);
  const seenAt = c.rec().contextWatch.seenAt;
  assert.ok(seenAt > 0);
  const log = path.join(c.s.base, 'facts.jsonl');
  const spy = path.join(c.s.base, 'facts-spy.cjs');
  fs.writeFileSync(spy, `const cp=require('child_process'),fs=require('fs');const o=cp.spawnSync;cp.spawnSync=function(f,a,opt){if(opt&&opt.env&&opt.env.JBMEM_GIT)fs.appendFileSync(${JSON.stringify(log)},opt.env.JBMEM_GIT+'\\n');return o.apply(this,arguments)};`);
  c.usage(320100);
  c.run({}, { NODE_OPTIONS: `--require ${JSON.stringify(spy)}` });
  const got = JSON.parse(fs.readFileSync(log, 'utf8').trim().split('\n').pop());
  assert.strictEqual(got.context.seenAt, seenAt);
});

// RS:638: two context-watch hooks whose launchers both read the record before
// the first request was saved carry no `since`, and decide() took that as a
// reason to start over: the same first request went out twice.
test('context watch: a hook whose launcher read the record before the first request was saved does not ask again (next version)', () => {
  const { decide } = require(path.join(__dirname, '..', 'scripts', 'hook-context-watch.js'));
  const cfg = { on: true, steps: [85, 90, 95], reserve: 33000 };
  const c = { tokens: 320000, base: 320000, win: 400000, pct: 0, since: null };
  const a = decide({}, {}, c, cfg, 1000);
  assert.deepStrictEqual(a.ask, { repeat: false, level: 1 });
  const b = decide(a.w, {}, c, cfg, 1001);
  assert.strictEqual(b.ask, null, JSON.stringify(b.ask));
  assert.deepStrictEqual(b.w, a.w);
  // With a checkpoint in between, too.
  assert.strictEqual(decide(a.w, { lastWrite: 1000 + 500 }, c, cfg, 1600).ask, null);
  // A later step is a repeat request as usual.
  const later = decide(a.w, {}, { ...c, tokens: 335000 }, cfg, 1002);
  assert.deepStrictEqual(later.ask, { repeat: true, level: 2 });
  // A state with no seenAt says nothing about when it was saved: asking once
  // more stays the safe side.
  assert.deepStrictEqual(decide({ level: 1, firstAt: 1000, seen: 320000, point: 367000 }, {}, c, cfg, 1001).ask, { repeat: false, level: 1 });
});

// RS-A-firstcheck: this hook runs after every tool call past the first step,
// and its only git work is finding the memory folder, which had no look at
// the time (handoff-checks.test.js has the other hooks and the library).
test('context watch: finding the memory folder is inside the hook\'s 5 s for git (RS-A-firstcheck)', () => {
  const c = contextWatchSetup();
  // Six files with a quote in them, included by the repo's config: git is
  // started to read each, and the config, seven calls.
  const inc = path.join(c.s.base, 'inc');
  fs.mkdirSync(inc);
  for (let i = 0; i < 6; i++) {
    fs.writeFileSync(path.join(inc, `i${i}`), `[x]\n\ty${i} = "q"\n`);
    fs.appendFileSync(path.join(c.s.repo, '.git', 'config'), `[include]\n\tpath = ${path.join(inc, `i${i}`).replace(/\\/g, '/')}\n`);
  }
  // The launcher with a preload that notes each git call that reads a config
  // file or asks for the root, runs every call with time to spare, and
  // stands both clocks still at the process's start, where the launcher's
  // hook time counts from (T0 and sinceT0 in trailmark.js): the system clock
  // at T0 and Node's monotonic clock at 0. They move together only when the
  // `at`th config file is read, by `by` ms. The hook's script, which the
  // launcher then starts, gets the same care (RS-T-firstcheckload in
  // dev/release-state.md): the preload notes the timeout the launcher gives
  // it (the hook's limit less the time gone on the clocks) and runs it with
  // 20 s. Run with the launcher's timeout, the script had only that timeout
  // in real time (6 s when 3 s are gone on the clocks), and under load it
  // could run past that and be stopped. A stop now means the script ran past 20 s,
  // though the launcher's message is the same.
  let made = 0;
  const hook = (at, by) => {
    const log = path.join(c.s.base, `calls${++made}.txt`);
    const stub = path.join(c.s.base, `clock${made}.cjs`);
    fs.writeFileSync(stub, `const cp = require('child_process');
const fs = require('fs');
const path = require('path');
const real = cp.execFileSync;
const realSpawn = cp.spawnSync;
const t0 = Math.floor(performance.timeOrigin);
let moved = 0; let files = 0;
Date.now = () => t0 + moved;
performance.now = () => moved;
cp.execFileSync = function (file, args, opts, ...rest) {
  let kind = '';
  if (Array.isArray(args)) kind = args.includes('--file') ? 'file' : args.includes('--git-common-dir') ? 'root' : '';
  if (kind) fs.appendFileSync(${JSON.stringify(log)}, JSON.stringify([kind, opts.timeout]) + String.fromCharCode(10));
  if (kind === 'file' && ++files === ${at}) moved += ${by};
  return real.call(this, file, args, { ...opts, timeout: 20000 }, ...rest);
};
cp.spawnSync = function (file, args, opts, ...rest) {
  if (!(Array.isArray(args) && args.some(a => !String(a).startsWith('-') && path.basename(String(a)) === 'hook-context-watch.js'))) return realSpawn.call(this, file, args, opts, ...rest);
  fs.appendFileSync(${JSON.stringify(log)}, JSON.stringify(['script', opts.timeout]) + String.fromCharCode(10));
  return realSpawn.call(this, file, args, { ...opts, timeout: 20000 }, ...rest);
};
`);
    const r = spawnSync(process.execPath, ['-r', stub, JBM, '--hook', 'context-watch'], { cwd: c.s.repo, env: c.s.env, encoding: 'utf8', input: JSON.stringify({
      session_id: SA, transcript_path: c.transcript, cwd: c.s.repo, hook_event_name: 'PostToolUse', tool_name: 'Bash', tool_response: { stdout: '' },
    }) });
    assert.strictEqual(r.status, 0, r.stdout + r.stderr);
    let calls = [];
    try { calls = fs.readFileSync(log, 'utf8').split('\n').filter(Boolean).map(l => JSON.parse(l)); } catch { calls = []; }
    const of = (kind) => calls.filter(x => x[0] === kind).map(x => x[1]);
    return { files: of('file'), root: of('root'), script: of('script'), out: r.stdout.trim() ? JSON.parse(r.stdout) : null };
  };
  c.usage(316000);
  // 3 s gone at the first file: the six after it get 2 s each, and so does
  // the call for the root. The hook asks as usual. The script gets the
  // hook's 9 s less the time gone.
  let h = hook(1, 3000);
  assert.deepStrictEqual({ files: h.files, root: h.root, script: h.script }, { files: [3000, ...Array(6).fill(2000)], root: [2000], script: [6000] });
  assert.match(askText(h.out), /trailmark:checkpoint/);
  // 4.8 s gone at the second file: no third file is read, no git is started
  // for the root, and the memory folder is still found: the next step asks.
  c.usage(335000);
  h = hook(2, 4800);
  assert.deepStrictEqual({ files: h.files, root: h.root, script: h.script }, { files: [3000, 3000], root: [], script: [4200] });
  assert.match(askText(h.out), /has not written the handoff since the first request/);
});

// RS-T-clockstep: the hook's time for finding the memory folder counts on
// Node's monotonic clock (sinceT0 in trailmark.js). A preload sets the system
// clock (Date.now) 20 s forward before the launcher's first line, as a clock
// change during the hook would, and notes the timeout of each git call that
// asks for the repo's root (rev-parse --git-common-dir, repoRoot in
// lib/paths.js). Read from Date.now, the hook would have no time left and
// start no git for the root (it then finds the root without git and still
// asks: seen on 762b728). With the launcher's time spent before its script
// (the JBMEM_SHOW_CLOCK run line) under 1500 ms, that call had its 3000 ms;
// a busy machine skips that check, with a note.
test('context watch: a system clock set forward during the hook takes no time from finding the memory folder (RS-T-clockstep)', (t) => {
  const c = contextWatchSetup();
  const roots = path.join(c.s.base, 'step-roots.txt');
  const stub = path.join(c.s.base, 'step.cjs');
  fs.writeFileSync(stub, `const cp = require('child_process');
const fs = require('fs');
const real = Date.now;
Date.now = () => real() + 20000;
const exec = cp.execFileSync;
cp.execFileSync = function (file, a, opts) {
  if (Array.isArray(a) && a.includes('--git-common-dir')) fs.appendFileSync(${JSON.stringify(roots)}, String(opts && opts.timeout) + String.fromCharCode(10));
  return exec.apply(this, arguments);
};
`);
  c.usage(316000);
  const spawnAt = Date.now();
  const r = spawnSync(process.execPath, ['-r', stub, JBM, '--hook', 'context-watch'], { cwd: c.s.repo, env: { ...c.s.env, JBMEM_SHOW_CLOCK: '1' }, encoding: 'utf8', input: JSON.stringify({
    session_id: SA, transcript_path: c.transcript, cwd: c.s.repo, hook_event_name: 'PostToolUse', tool_name: 'Bash', tool_response: { stdout: '' },
  }) });
  const endAt = Date.now();
  assert.strictEqual(r.status, 0, r.stdout + r.stderr);
  assert.match(askText(JSON.parse(r.stdout || 'null')), /trailmark:checkpoint/);
  const run = /^trailmark run: script spent=(-?\d+) timeout=(\d+)$/m.exec(r.stderr);
  assert.ok(run, `the launcher wrote no JBMEM_SHOW_CLOCK run line (stderr: ${JSON.stringify(r.stderr)})`);
  // The time spent the check below is gated on: inside the spawn, 50 ms
  // either way for two readings of the system clock.
  assert.ok(Number(run[1]) >= 0 && Number(run[1]) <= endAt - spawnAt + 50, `the script's time spent is not inside the spawn's ${endAt - spawnAt} ms: ${run[0]}`);
  if (Number(run[1]) >= 1500) return t.diagnostic(`the launcher spent ${run[1]} ms before its script: the root call was not checked`);
  let calls = [];
  try { calls = fs.readFileSync(roots, 'utf8').split('\n').filter(Boolean).map(Number); } catch { calls = []; }
  assert.ok(calls.includes(3000), `finding the memory folder started no git for the root with its 3000 ms (root calls: ${JSON.stringify(calls)}; ${run[0]})`);
});

// ---------- Q213: the compaction point with no window size set ----------

// Every session ID, size and version below is invented. The sizes are the
// markers the tests check, so no two meanings share a number in one test.
const { spawn } = require('child_process');
const { SB, SC, stateOf, notesOf } = require('./helpers.js');
const { readCompactions, cutFacts, windowFor, estimateWindow, autoKey, watchedFrom, MAX_CUTS } = require('../scripts/lib/contextwatch.js');
const { decide, learn, pickPoint, cleanPoints, KEEP_POINTS, KEEP_KEYS } = require('../scripts/hook-context-watch.js');
const OPUS = 'claude-opus-5-5';
const SONNET = 'claude-sonnet-5-5';
const ESTIMATE = /\(estimate, not measured\)/;
const keyText = (over = {}) => { const w = { model: OPUS, entry: 'unset', top: 'unset', pct: 0, mil: 'on', ...over }; return `${w.model} entry=${w.entry} top=${w.top} pct=${w.pct} 1m=${w.mil}`; };

// A transcript of one session, and its hook runs. cut() writes an automatic
// compaction of the main thread, shaped as Claude Code writes one.
function autoSession(c, { id = SA, model = OPUS, version = '2.1.0' } = {}) {
  const file = path.join(c.s.projectDir, `${id}.jsonl`);
  const put = o => fs.appendFileSync(file, JSON.stringify({ isSidechain: false, sessionId: id, version, timestamp: new Date().toISOString(), ...o }) + '\n');
  const usage = (n, extra = {}, m = model) => put({ type: 'assistant', message: { role: 'assistant', model: m, content: [{ type: 'text', text: 'ok' }], usage: { input_tokens: 100, cache_creation_input_tokens: 0, cache_read_input_tokens: n - 300, output_tokens: 200 } }, ...extra });
  const cut = (preTokens, meta = {}, extra = {}) => put({ type: 'system', subtype: 'compact_boundary', compactMetadata: { trigger: 'auto', preTokens, postTokens: 45678, durationMs: 100, ...meta }, ...extra });
  const run = (env = {}, payload = {}) => c.run({ session_id: id, transcript_path: file, ...payload }, env);
  const at = (n, env) => { usage(n); return run(env); };
  return { file, put, usage, cut, run, at };
}
// 125k: past the launcher's early exit with no size set (120k), under the
// first step of the lowest estimate (142k), so the hook runs and asks nothing.
const QUIET = 125000;
const autoSetup = (over = {}) => contextWatchSetup({ settings: {}, ...over });
const pointsOf = c => stateOf(c.s).compactPoints || {};
const sizesOf = (c, key = keyText()) => (pointsOf(c)[key] || []).map(p => p.size);
const missedIn = c => notesOf(c.s).split('\n').filter(l => l.includes('CONTEXT_WATCH_MISSED'));
const savePoints = (c, map) => {
  const f = path.join(c.s.memdir, '.jbmem-state.json');
  let st = {};
  try { st = JSON.parse(fs.readFileSync(f, 'utf8')); } catch { st = {}; }
  fs.writeFileSync(f, JSON.stringify({ ...st, compactPoints: map }));
};

// The tests that run in this process come first, and the ones that start the
// hook last: with --test-force-exit, the results of several quick tests at the
// end of a file were lost when the runner was busy (the count was short, with
// a WARN that names SimpleWriteWrap).

// On the code before Q213 this fails on the key alone: the sources and sizes
// are the same there.
test('context watch: every combination of the four places a window can be set gives the right source, size and key (Q213)', () => {
  // Each place has its own size, so the answer says where it came from.
  const values = {
    env: [[undefined, null], ['auto', null], ['610000', 610000]],
    block: [[undefined, null], ['auto', null], ['520k', 520000]],
    entry: [[undefined, null, 'unset'], ['auto', null, 'auto'], [430000, 430000, '430000'], [null, null, 'other']],
    top: [[undefined, null, 'unset'], ['auto', null, 'auto'], ['340k', 340000, '340000'], ['soon', null, 'other']],
  };
  const base = realTemp('jbmem-cw-');
  const user = path.join(base, 'settings.json');
  const project = path.join(base, 'p', '.claude', 'settings.json');
  fs.mkdirSync(path.dirname(project), { recursive: true });
  let tried = 0;
  for (const files of [1, 2]) for (const env of values.env) for (const block of values.block) for (const entry of values.entry) for (const top of values.top) {
    const s = {};
    if (block[0] !== undefined) s.env = { CLAUDE_CODE_AUTO_COMPACT_WINDOW: block[0] };
    if (entry[0] !== undefined) s.modelSettings = { [OPUS]: { autoCompactWindow: entry[0] } };
    // With two files, the top-level value is in the project's, which wins
    // over an entry in the user's.
    if (top[0] !== undefined && files === 1) s.autoCompactWindow = top[0];
    fs.writeFileSync(user, JSON.stringify(s));
    fs.writeFileSync(project, JSON.stringify(files === 2 && top[0] !== undefined ? { autoCompactWindow: top[0] } : {}));
    const setting = files === 2 ? (top[0] !== undefined ? top[1] : entry[1]) : (entry[0] !== undefined ? entry[1] : top[1]);
    const want = env[1] ? [610000, 'env'] : block[1] ? [520000, 'settings env'] : setting ? [setting, 'settings'] : [1000000, 'model'];
    const got = windowFor(OPUS, { configDir: base, projectDir: path.join(base, 'p'), env: env[0] === undefined ? {} : { CLAUDE_CODE_AUTO_COMPACT_WINDOW: env[0] } });
    const label = JSON.stringify([files, env[0], block[0], entry[0], top[0]]);
    assert.deepStrictEqual([got.win, got.source], want, label);
    assert.strictEqual(got.key, want[1] === 'model' ? keyText({ entry: entry[2], top: top[2] }) : undefined, label);
    tried++;
  }
  assert.strictEqual(tried, 2 * 3 * 3 * 4 * 4);
  // A name and a value made to be slow are passed over: comparing them takes
  // time that grows with the square of its length.
  fs.writeFileSync(user, JSON.stringify({ modelSettings: { ['['.repeat(200000)]: { autoCompactWindow: 430000 } } }));
  fs.writeFileSync(project, JSON.stringify({ autoCompactWindow: `1${' '.repeat(200000)}x` }));
  const t0 = process.hrtime.bigint();
  assert.strictEqual(windowFor(OPUS, { configDir: base, projectDir: path.join(base, 'p'), env: {} }).key, keyText({ top: 'other' }));
  assert.ok(Number(process.hrtime.bigint() - t0) / 1e6 < 5000);
  // A name that isn't plain gives no key, and a [1m] name is not the plain one.
  for (const bad of ['', 'a b', 'x'.repeat(81), 'a"b', '\u00e9']) assert.strictEqual(autoKey(bad, undefined, undefined, {}), '', JSON.stringify(bad));
  assert.strictEqual(autoKey(`${OPUS}[1m]`, undefined, undefined, {}), keyText({ model: `${OPUS}[1m]` }));
});

test('context watch: which points count, for every number of them from this session, this version and others (Q213)', () => {
  // The marker is the size: 1xx,000 this session's, 2xx,000 the same
  // version's, 3xx,000 the others', and a higher last part is newer.
  let tried = 0;
  for (let own = 0; own <= 4; own++) for (let same = 0; same <= 4; same++) for (let other = 0; other <= 4; other++) {
    const make = (n, kind, p) => Array.from({ length: n }, (_, i) => ({ size: kind * 100000 + i, at: 1000 + i * 10 + kind, ...p }));
    const groups = [
      make(own, 1, { session: SA, version: '2.0.0' }), // this session's count first from an older version too
      make(same, 2, { session: SB, version: '2.1.0' }),
      make(other, 3, { session: SC, version: '2.0.0' }),
    ];
    const order = groups.flatMap(g => g.slice().reverse()).map(p => p.size).slice(0, 3).sort((a, b) => a - b);
    const want = [0, order[0], order[0], order[1]][order.length];
    const list = groups.flat();
    for (const l of [list, list.slice().reverse(), list.slice().sort((a, b) => (a.size % 7) - (b.size % 7))]) {
      assert.strictEqual(pickPoint(l, SA, '2.1.0'), want, `${own} own, ${same} same version, ${other} others`);
      tried++;
    }
  }
  assert.strictEqual(tried, 375);
  // A low outlier among three never decides, at any place; of two, the lower does.
  const p = (size, at) => ({ size, at, version: '', session: SC });
  for (let i = 0; i < 3; i++) {
    const sizes = [368000, 366000, 367000];
    sizes[i] = 307000;
    const got = pickPoint(sizes.map((s, j) => p(s, 100 + j)), SA, '');
    assert.strictEqual(got, Math.min(...sizes.filter(s => s !== 307000)), String(i));
  }
  assert.strictEqual(pickPoint([p(368000, 1), p(307000, 2)], SA, ''), 307000);
  assert.strictEqual(pickPoint([p(368000, 1)], SA, ''), 368000);
  // With no version known, no point counts as the same version's.
  const v = (size, at) => ({ ...p(size, at), version: '2.1.0' });
  assert.strictEqual(pickPoint([p(300000, 1), p(310000, 2), v(320000, 3), v(330000, 4), v(340000, 5)], SA, ''), 330000);
});

test('context watch: every combination of what a compaction record can be is learned or logged as missed only when it should be (Q213)', () => {
  const dir = realTemp('jbmem-cw-');
  const T = Date.now() - 600000;
  const iso = ms => new Date(ms).toISOString();
  const yes = [true, false];
  let tried = 0;
  const seen = { learned: 0, missed: 0 };
  for (const auto of yes) for (const main of yes) for (const sized of yes) for (const sameModel of yes) for (const sameSettings of yes) for (const afterNote of yes) for (const asked of yes) for (const fresh of yes) for (const on of yes) for (const stays of yes) {
    const file = path.join(dir, `${tried}.jsonl`);
    const lines = [
      { type: 'assistant', timestamp: iso(T), version: '2.1.0', message: { model: sameModel ? OPUS : SONNET, usage: { input_tokens: 300000 } } },
      { type: 'system', subtype: 'compact_boundary', isSidechain: !main, timestamp: iso(T + 2000), version: '2.1.0', compactMetadata: { trigger: auto ? 'auto' : 'manual', preTokens: sized ? 345678 : -345678 } },
      { type: 'assistant', timestamp: iso(T + 4000), version: '2.1.0', message: { model: stays ? OPUS : 'claude-haiku-5-5', usage: { input_tokens: 130000 } } },
    ];
    fs.writeFileSync(file, lines.map(l => JSON.stringify(l) + '\n').join(''));
    const now = keyText();
    const rec = {
      start: T - 1000,
      autoCompact: { key: sameSettings ? now : keyText({ top: 'auto' }), since: afterNote ? T + 1000 : T + 3000, read: fresh ? T : T + 2000, asked: asked ? T + 1500 : 0, over: '' },
    };
    const read = readCompactions(file, { after: watchedFrom(rec).at });
    const cuts = cutFacts(read.cuts, m => (m ? keyText({ model: m }) : ''));
    const ctx = { base: 130000, key: now, version: read.version, last: read.last, cuts };
    const l = learn(rec, {}, ctx, { session: SA, since: on ? 0 : T + 2500, now: T + 5000 });
    const label = JSON.stringify({ auto, main, sized, sameModel, sameSettings, afterNote, asked, fresh, on, stays });
    const counts = auto && main && sized && fresh && on;
    const learned = counts && sameModel && sameSettings && afterNote && stays;
    // The size it reached is a lower bound for the estimate, also when the
    // user or a change of model made the compaction.
    assert.strictEqual(l.least, main && sized && fresh && sameModel && sameSettings && afterNote ? 345678 : 0, label);
    assert.deepStrictEqual(l.points, learned ? { [now]: [{ size: 345678, at: T + 2000, version: '2.1.0', session: SA }] } : null, label);
    assert.strictEqual(l.point, learned ? 345678 : 0, label);
    assert.deepStrictEqual(l.missed, counts && !asked ? [{ size: 345678, at: T + 2000 }] : [], label);
    // Run again on what it saved, it does nothing: one record, once.
    const again = learn({ ...rec, autoCompact: l.a }, l.points || {}, ctx, { session: SA, now: T + 6000 });
    assert.deepStrictEqual([again.points, again.missed, again.changed], [null, [], false], label);
    assert.strictEqual(l.a.read, T + 4000, 'the newest entry read is where the next read starts');
    assert.strictEqual(read.requestAt, T + 4000);
    // A forked session's transcript holds the same record: saved once.
    if (learned) assert.strictEqual(learn(rec, l.points, ctx, { session: SB, now: T + 5000 }).points, null, label);
    if (learned) seen.learned++;
    if (l.missed.length) seen.missed++;
    tried++;
  }
  // 1,024 combinations; five of the ten have to hold for a missed line (with
  // no request), and nine for a learned point.
  assert.deepStrictEqual({ tried, ...seen }, { tried: 1024, learned: 2, missed: 16 });
});

test('context watch: the hook checks every number and name the launcher hands it (Q213)', () => {
  const { contextFacts } = require('../scripts/hook-context-watch.js');
  const now = Date.now();
  const cut = { at: now - 1000, size: 345678, auto: true, version: '2.1.0', key: keyText(), switched: false };
  const read = (over) => {
    const saved = process.env.JBMEM_GIT;
    process.env.JBMEM_GIT = JSON.stringify({ context: { tokens: 130000, base: 130000, win: 200000, pct: 0, auto: true, key: keyText(), version: '2.1.0', last: now, cuts: [cut], ...over } });
    try { return contextFacts(); } finally { if (saved === undefined) delete process.env.JBMEM_GIT; else process.env.JBMEM_GIT = saved; }
  };
  const good = read({});
  assert.deepStrictEqual([good.auto, good.key, good.version, good.last, good.cuts], [true, keyText(), '2.1.0', now, [cut]]);
  assert.deepStrictEqual([read({ requestAt: now, cap: 200000 }).requestAt, read({ requestAt: 'x', cap: 200000 }).requestAt, read({ cap: 200000 }).cap, read({ cap: -1 }).cap, read({ cap: 'x' }).cap], [now, 0, 200000, 0, 0]);
  assert.deepStrictEqual([read({ auto: 'yes' }).auto, read({ auto: 1 }).key], [false, '']);
  // One edit away from a good key, at every place: another character put in.
  const key = keyText({ pct: 95 });
  for (let i = 0; i <= key.length; i++) for (const ch of ['\n', '"', '<', '/']) assert.strictEqual(read({ key: key.slice(0, i) + ch + key.slice(i) }).key, '', String(i));
  for (const bad of [null, 5, [key], '', key.slice(1).replace(/^\S+/, ''), key.replace('unset', 'none'), key.replace('1m=on', '1m=maybe')]) assert.strictEqual(read({ key: bad }).key, '', JSON.stringify(bad));
  for (const bad of [null, 2, '2.1', '2.1.0 x', 'v2.1.0', '2.1.0\n', '2.1.0-' + 'x'.repeat(21)]) assert.strictEqual(read({ version: bad }).version, '', JSON.stringify(bad));
  for (const bad of [null, 'now', -1, 1e15]) assert.strictEqual(read({ last: bad }).last, 0, JSON.stringify(bad));
  for (const bad of [null, 'x', {}, 5]) assert.deepStrictEqual(read({ cuts: bad }).cuts, [], JSON.stringify(bad));
  for (const bad of [null, 5, [], { ...cut, at: 0 }, { ...cut, at: 'x' }]) assert.deepStrictEqual(read({ cuts: [bad, cut] }).cuts, [cut], JSON.stringify(bad));
  for (const bad of [{ size: 999 }, { size: '345678' }, { size: 1000001 }, { auto: 'auto' }]) assert.strictEqual(read({ cuts: [{ ...cut, ...bad }] }).cuts[0].auto, false, JSON.stringify(bad));
  assert.deepStrictEqual([undefined, false, 'yes', true].map(switched => read({ cuts: [{ ...cut, switched }] }).cuts[0].switched), [false, false, false, true]);
  assert.strictEqual(read({ cuts: Array(MAX_CUTS + 5).fill(cut) }).cuts.length, MAX_CUTS);
  // A compaction from the future is not handled, so the next look at it can be.
  const rec = { start: 1, autoCompact: { key: keyText(), since: 1, read: now - 5000, asked: 0, over: '' } };
  const l = learn(rec, {}, { base: 130000, key: keyText(), version: '', last: 0, cuts: [{ ...cut, at: now + 3600000 }] }, { session: SA, now });
  assert.deepStrictEqual([l.points, l.missed, l.a.read], [null, [], now - 5000]);
  // Saved times from the future count as missing: the settings are noted anew,
  // and the request before doesn't hide what came after it.
  const far = now + 3600000;
  const m = learn({ start: 1, autoCompact: { ...rec.autoCompact, since: far, asked: far } }, {}, { base: 130000, key: keyText(), version: '', last: now, cuts: [cut] }, { session: SA, now });
  assert.deepStrictEqual([m.points, m.missed.length, m.a.since, m.a.asked], [null, 1, now, 0]);
  // The lower bound is for an estimate: with a size set there is no key, and a
  // record made by hand can't move the point. Only a size counts.
  const bound = (key, most) => learn({ start: 1, autoCompact: { key, since: 1, read: now, asked: 0, over: '', most } }, {}, { base: 130000, key, version: '', last: now, cuts: [] }, { session: SA, now }).least;
  assert.deepStrictEqual([bound(keyText(), 190000), bound('', 190000), ...[null, 'x', 999, 1000001, 190000.5].map(v => bound(keyText(), v))], [190000, 0, 0, 0, 0, 0, 0]);
  // With nothing else to save, where the next read starts is saved once it has
  // moved five minutes, so a long session is not read back further each time.
  const moved = ms => learn(rec, {}, { base: 130000, key: keyText(), version: '', last: rec.autoCompact.read + ms, cuts: [] }, { session: SA, now: now + ms }).changed;
  assert.deepStrictEqual([moved(299999), moved(300000)], [false, true]);
  // Past a learned point: every number of points from before that request, from
  // after it, and from another session. Two of its own from after it end it.
  for (let old = 0; old <= 2; old++) for (let since = 0; since <= 3; since++) for (let other = 0; other <= 2; other++) {
    const own = (n, size, from) => Array.from({ length: n }, (_, i) => ({ size: size + i, at: from + i, version: '', session: SA }));
    const list = [...own(old, 200000, 100), ...own(since, 340000, 300), ...own(other, 200010, 400).map(p => ({ ...p, session: SB }))];
    const o = learn({ start: 1, autoCompact: { key: keyText(), since: 1, read: now, asked: 0, over: keyText(), overAt: 200 } }, { [keyText()]: list }, { base: 130000, key: keyText(), version: '', last: now, requestAt: now, cuts: [] }, { session: SA, now });
    const label = JSON.stringify({ old, since, other });
    assert.strictEqual(o.a.over, since >= 2 ? '' : keyText(), label);
    if (since < 2) assert.strictEqual(o.point, 0, label);
    else assert.ok(o.point >= 340000, label);
  }
  for (const bad of [null, 'x', -1]) assert.strictEqual(read({ settingsAt: bad }).settingsAt, 0, JSON.stringify(bad));
  assert.strictEqual(read({ settingsAt: now }).settingsAt, now);
  // A request past the learned point by more than a tenth turns the session to
  // the estimate for good only when it is from after both times: when the hook
  // saw the settings, and when a settings file last changed.
  const saved = { [keyText()]: [{ size: 200000, at: now - 9000, version: '', session: SB }] };
  for (const [since, settingsAt, want] of [[100, 100, true], [101, 100, false], [100, 101, false], [101, 101, false]]) {
    const o = learn({ start: 1, autoCompact: { key: keyText(), since, read: now, asked: 0, over: '' } }, saved, { base: 300000, key: keyText(), version: '', last: now, requestAt: 100, settingsAt, cuts: [] }, { session: SA, now });
    assert.deepStrictEqual([o.point, o.a.over], [0, want ? keyText() : ''], `${since} ${settingsAt}`);
  }
});

test('context watch: a transcript\'s compactions are read back past the first megabyte, at most the newest 20, each with its own request\'s model (Q213)', () => {
  const dir = realTemp('jbmem-cw-');
  const T = Date.now() - 3600000;
  const req = (ms, model) => JSON.stringify({ type: 'assistant', timestamp: new Date(ms).toISOString(), version: '2.1.0', message: { model, usage: { input_tokens: 5000 } } });
  const cut = (ms, n) => JSON.stringify({ type: 'system', subtype: 'compact_boundary', timestamp: new Date(ms).toISOString(), version: '2.1.0', compactMetadata: { trigger: 'auto', preTokens: n } });
  const filler = JSON.stringify({ type: 'user', message: { content: `"compact_boundary" ${'x'.repeat(700000)}` } });
  const file = path.join(dir, 'big.jsonl');
  // The model's request is a megabyte before its compaction, which is a
  // megabyte before the end; the request read first is another model's.
  fs.writeFileSync(file, [req(T, 'claude-a-1'), filler, filler, cut(T + 10, 300001), filler, filler, req(T + 20, 'claude-b-1')].join('\n') + '\n');
  const r = readCompactions(file, { after: T });
  assert.deepStrictEqual(r.cuts, [{ at: T + 10, size: 300001, auto: true, version: '2.1.0', model: 'claude-a-1', next: 'claude-b-1' }]);
  assert.deepStrictEqual([r.version, r.last], ['2.1.0', T + 20]);
  assert.deepStrictEqual(readCompactions(file, { after: T + 10 }).cuts, [], 'its own time counts as handled');
  assert.strictEqual(readCompactions(file, { after: T + 9 }).cuts.length, 1);
  // Two with no request between them share the one before; a request with an
  // unusable name gives none, and an earlier one's is not taken instead.
  const two = path.join(dir, 'two.jsonl');
  fs.writeFileSync(two, [req(T, 'claude-a-1'), cut(T + 1, 300001), cut(T + 2, 300002), req(T + 3, 'a b'), cut(T + 4, 300003)].join('\n') + '\n');
  assert.deepStrictEqual(readCompactions(two, { after: T - 1 }).cuts.map(x => x.model), ['claude-a-1', 'claude-a-1', '']);
  assert.deepStrictEqual(readCompactions(two, { after: T + 1 }).cuts.map(x => x.model), ['claude-a-1', ''], 'also when the read has got back to where it starts');
  assert.deepStrictEqual(readCompactions(two, { after: T - 1 }).cuts.map(x => x.next), ['', '', null], 'the first request after each, none yet after the last');
  // Entries from the future are left out, and don't move where a read starts.
  const ahead = path.join(dir, 'ahead.jsonl');
  const far = Date.now() + 3600000;
  fs.writeFileSync(ahead, [req(T, 'claude-a-1'), cut(T + 1, 300001), cut(far, 300002), req(far, 'claude-a-1')].join('\n') + '\n');
  const h = readCompactions(ahead, { after: T });
  assert.deepStrictEqual([h.cuts.map(x => x.size), h.last], [[300001], T + 1]);
  // Where a read starts: the newest entry handled, else when the session was
  // first known.
  for (const [rec, want] of [[null, [0, false]], [5, [0, false]], [{}, [0, false]], [{ start: 7, first: 5 }, [5, false]], [{ start: 5, first: 7 }, [5, false]], [{ start: 7 }, [7, false]], [{ first: 7 }, [7, false]], [{ start: 'x', first: -1 }, [0, false]], [{ start: 5, autoCompact: { read: 9 } }, [9, true]], [{ start: 5, autoCompact: { read: '9' } }, [5, false]], [{ start: 5, autoCompact: null }, [5, false]], [{ start: 5, autoCompact: { read: far } }, [5, false]], [{ start: far, first: 5 }, [5, false]]]) {
    const w = watchedFrom(rec);
    assert.deepStrictEqual([w.at, w.handled], want, JSON.stringify(rec));
  }
  assert.deepStrictEqual([MAX_CUTS, KEEP_POINTS, KEEP_KEYS], [20, 8, 20], 'as docs/how-it-works.md and SECURITY.md say');
  const many = path.join(dir, 'many.jsonl');
  fs.writeFileSync(many, Array.from({ length: MAX_CUTS + 5 }, (_, i) => [req(T + i * 10, `claude-m-${i}`), cut(T + i * 10 + 5, 300000 + i)]).flat().join('\n') + '\n');
  const m = readCompactions(many, { after: T - 1 }).cuts;
  assert.deepStrictEqual(m.map(x => [x.size, x.model, x.next]), Array.from({ length: MAX_CUTS }, (_, i) => [300005 + i, `claude-m-${i + 5}`, i + 1 < MAX_CUTS ? `claude-m-${i + 6}` : null]));
  assert.strictEqual(readCompactions(path.join(dir, 'none.jsonl'), { after: T }), null);
});

// readCompactions says so where readUsage gives no size: at the same entries,
// whatever their time.
test('context watch: a compaction with no request after it is told apart from one with a request, wherever the read starts (Q213)', () => {
  const { readUsage } = require('../scripts/lib/contextwatch.js');
  const file = path.join(realTemp('jbmem-cw-'), 'ends.jsonl');
  const T = Date.now() - 600000;
  const iso = ms => new Date(ms).toISOString();
  const req = { type: 'assistant', timestamp: iso(T), version: '2.1.0', message: { model: OPUS, usage: { input_tokens: 5000 } } };
  const cut = { type: 'system', subtype: 'compact_boundary', timestamp: iso(T + 5), version: '2.1.0', compactMetadata: { trigger: 'auto', preTokens: 300004 } };
  const large = { type: 'user', message: { content: `"compact_boundary" ${'x'.repeat(1200000)}` } };
  const later = { ...req, timestamp: iso(T + 9) };
  for (const [name, tail, want] of [
    ['a request', [], false],
    ['a compaction', [cut], true],
    ['one with no usable time', [{ ...cut, timestamp: 'x' }], true],
    ['one with no usable size', [{ ...cut, compactMetadata: null }], true],
    ['a subagent\'s', [{ ...cut, isSidechain: true }], false],
    ['a request after it', [cut, later], false],
    ['a subagent\'s request after it', [cut, { ...later, isSidechain: true }], true],
    ['one after a request after one', [cut, later, cut], true],
    ['more than a megabyte after it', [cut, large], true],
    ['more than a megabyte and a request after it', [cut, large, later], false],
  ]) {
    fs.writeFileSync(file, [req, ...tail].map(o => JSON.stringify(o) + '\n').join(''));
    for (const after of [T - 1, T + 5, T + 20]) {
      assert.deepStrictEqual([readCompactions(file, { after }).pending, readUsage(file) === null], [want, want], `${name}, read from ${after - T} ms`);
    }
  }
  // Nothing says yet which model goes on: never taken for the same one.
  const facts = next => cutFacts([{ at: T, size: 300004, auto: true, version: '', model: OPUS, next }], m => (m ? keyText({ model: m }) : ''))[0].switched;
  assert.deepStrictEqual([OPUS, SONNET, '', null].map(facts), [false, true, true, true]);
});

test('context watch: a learned point decides as a window with that point does, at every size (Q213)', () => {
  const cfg = { on: true, steps: [85, 90, 95], reserve: 33000 };
  const LEARNED = 334000;
  let w1 = {};
  let w2 = {};
  const asked = [];
  for (let t = 200000; t <= 367000; t += 500) {
    const c = { tokens: t, base: t, pct: 0, since: { min: t, boundary: false, reached: true }, seenAt: w1.seenAt || 0 };
    const a = decide(w1, {}, { ...c, win: LEARNED + 33000 }, cfg, t);
    // The estimate's window beside it changes nothing.
    const b = decide(w2, {}, { ...c, win: 400000, point: LEARNED }, cfg, t);
    assert.deepStrictEqual(b, a, String(t));
    if (b.ask) asked.push(t);
    w1 = a.w;
    w2 = b.w;
  }
  assert.deepStrictEqual(asked, [284000, 301000, 317500], '85, 90 and 95% of the learned point');
});

test('context watch, no size set: the point is learned from the session\'s own automatic compaction and saved once, and the request names it (Q213)', () => {
  const c = autoSetup();
  const a = autoSession(c);
  assert.strictEqual(a.at(QUIET), null);
  a.cut(368123);
  assert.strictEqual(a.at(60000), null, 'under the early exit: nothing runs');
  assert.deepStrictEqual(sizesOf(c), []);
  assert.strictEqual(a.at(312000), null, 'under 85% of 368,123 (312,905)');
  const saved = pointsOf(c)[keyText()];
  assert.strictEqual(saved.length, 1);
  assert.deepStrictEqual({ ...saved[0], at: 0 }, { size: 368123, at: 0, version: '2.1.0', session: SA });
  assert.ok(Math.abs(Date.now() - saved[0].at) < 60000, 'with the record\'s own time');
  const ask = a.at(313000);
  assert.match(askText(ask), /about 313k tokens.*about 368k/);
  assert.match(ask.systemMessage, /auto-compaction near 368k: /);
  assert.doesNotMatch(askText(ask) + ask.systemMessage, /estimate/);
  assert.strictEqual(a.at(314000), null, 'the same step: silent');
  assert.deepStrictEqual(sizesOf(c), [368123], 'the same record is saved once');
  assert.strictEqual(JSON.stringify(c.rec().contextWatch).includes('368123'), true, 'the state has the point it asked under');
  assert.deepStrictEqual(Object.keys(c.rec().contextWatch).sort(), ['firstAt', 'level', 'point', 'seen', 'seenAt'], 'and nothing new');
});

test('context watch, no size set: another session goes by the saved points, a point that moves is followed, and one low outlier is not (Q213)', () => {
  const c = autoSetup();
  const a = autoSession(c);
  a.at(QUIET);
  for (const n of [368000, 366000, 367000]) { a.cut(n); assert.strictEqual(a.at(QUIET), null, `${n}`); }
  assert.deepStrictEqual(sizesOf(c), [367000, 366000, 368000], 'newest first');
  // A new session with nothing of its own: the median of the three, 367k,
  // whose first step is 311,950.
  const b = autoSession(c, { id: SB });
  assert.strictEqual(b.at(311000), null);
  assert.match(askText(b.at(312500)), /about 367k/);
  // One compaction far too early: still 367k in session A, whose own
  // points come first (307k, 367k, 366k: the median is 366k).
  a.cut(307000);
  assert.strictEqual(a.at(300000), null, 'past 85% of the outlier (260,950): silent');
  assert.match(askText(a.at(312000)), /about 366k/);
  // The point moves down for good: after two at the new place it is followed.
  a.cut(290000);
  a.at(QUIET);
  a.cut(291000);
  a.at(QUIET);
  assert.match(askText(a.at(250000)), /about 291k/, 'the median of 291k, 290k and 307k');
});

test('context watch, no size set: a typed /compact, a subagent\'s compaction and a compaction with no usable size are not learned (Q213)', () => {
  const c = autoSetup();
  const a = autoSession(c);
  a.at(QUIET);
  a.cut(151000, { trigger: 'manual' });
  a.at(QUIET);
  a.cut(202000, {}, { isSidechain: true });
  a.at(QUIET);
  const bad = [undefined, null, 'x', '203000', -203000, 0, 999, 1000001, 203000.5, [203000], { n: 203000 }];
  for (const v of bad) a.cut(v);
  for (const compactMetadata of [undefined, null, 'auto', 203000, []]) a.cut(0, {}, { compactMetadata });
  for (const trigger of [undefined, null, 'AUTO', true, ['auto']]) a.cut(203000, { trigger });
  for (const timestamp of [undefined, null, '', 'soon', 1767323045000, '2199-01-01T00:00:00.000Z']) a.cut(203000, {}, { timestamp });
  fs.appendFileSync(a.file, '{"type":"system","subtype":"compact_boundary","compactMetadata":{"trigger":"auto","preTokens":203000\n');
  assert.strictEqual(a.at(QUIET), null);
  assert.deepStrictEqual(pointsOf(c), {});
  // 203k from the ones whose size is good and whose trigger isn't "auto".
  assert.strictEqual(a.at(172000), null);
  assert.match(askText(a.at(173000)), /about 203k \(estimate, not measured\)/, 'so the point is the estimate');
  // The control: the same session learns a good one, at both ends of the range.
  a.cut(1000);
  a.at(QUIET);
  a.cut(1000000);
  a.at(QUIET);
  assert.deepStrictEqual(sizesOf(c), [1000000, 1000]);
});

test('context watch, no size set: a point is used only for its own model, the one of the request before the compaction, and one that a change of model may have caused is not learned (Q213)', () => {
  const c = autoSetup();
  const a = autoSession(c);
  a.at(QUIET);
  a.cut(301000);
  // The next request is another model's: a smaller window may have caused the
  // compaction, so it says nothing about the first model's.
  a.usage(QUIET, {}, SONNET);
  assert.strictEqual(a.run(), null);
  assert.deepStrictEqual(pointsOf(c), {});
  assert.strictEqual(missedIn(c).length, 1, 'it is still a compaction that no request came before');
  a.usage(QUIET);
  assert.strictEqual(a.run(), null, 'back on the first model');
  // A dated name of the same model is no change.
  a.cut(368000);
  a.usage(QUIET, {}, `${OPUS}-20261001`);
  assert.strictEqual(a.run(), null);
  assert.deepStrictEqual(pointsOf(c)[keyText()].map(p => p.size), [368000]);
  assert.deepStrictEqual(Object.keys(pointsOf(c)), [keyText()]);
  // The model changes after the next request, before the hook runs: the
  // compaction is still the first model's.
  a.cut(368000);
  a.usage(QUIET);
  a.usage(QUIET, {}, SONNET);
  assert.strictEqual(a.run(), null);
  assert.deepStrictEqual(sizesOf(c), [368000, 368000]);
  assert.deepStrictEqual(Object.keys(pointsOf(c)), [keyText()]);
  a.usage(145000, {}, SONNET);
  assert.match(askText(a.run()), /about 167k \(estimate, not measured\)/, 'nothing measured for the other model');
  const b = autoSession(c, { id: SB });
  assert.strictEqual(b.at(312000), null);
  assert.match(askText(b.at(313000)), /about 368k\./);
  // A dated name is the same model.
  const d = autoSession(c, { id: SC, model: `${OPUS}-20261001` });
  assert.match(askText(d.at(313000)), /about 368k\./);
});

// Such a name has no key to save a point under. The usable one is the control.
test('context watch, no size set: a compaction next to a request whose model name the watch can\'t use is not learned (Q213)', () => {
  const names = { usable: OPUS, at: `${OPUS}@20261001`, colon: `eu.${OPUS}-v1:0`, slash: `models/${OPUS}`, space: 'a b', long: 'x'.repeat(81), empty: '' };
  let tried = 0;
  const c = autoSetup();
  const a = autoSession(c);
  for (const [name, model] of Object.entries(names)) for (const where of ['before', 'after', 'both']) {
    fs.rmSync(path.join(c.s.memdir, '.jbmem-state.json'), { force: true });
    fs.writeFileSync(a.file, '');
    const label = `${name}, ${where}`;
    a.usage(QUIET, {}, where === 'after' ? OPUS : model);
    assert.strictEqual(a.run(), null, label);
    a.cut(345678);
    a.usage(QUIET, {}, where === 'before' ? OPUS : model);
    assert.strictEqual(a.run(), null, label);
    assert.deepStrictEqual(pointsOf(c), name === 'usable' ? { [keyText()]: [{ size: 345678, at: pointsOf(c)[keyText()]?.[0].at, version: '2.1.0', session: SA }] } : {}, label);
    tried++;
  }
  assert.strictEqual(tried, 21);
});

test('context watch, no size set: a point measured under other settings is not used, whichever setting differs (Q213)', () => {
  const entry = v => ({ modelSettings: { [OPUS]: { autoCompactWindow: v } } });
  const cases = [
    ['the model\'s entry', { entry: 'auto' }, entry('auto'), {}],
    ['the top-level value', { top: 'auto' }, { autoCompactWindow: 'auto' }, {}],
    ['a size at the top under an "auto" entry', { entry: 'auto', top: '150000' }, { ...entry('auto'), autoCompactWindow: '150k' }, {}],
    ['an entry that is no window', { entry: 'other' }, entry('soon'), {}],
    ['1M turned off', { mil: 'off' }, {}, { CLAUDE_CODE_DISABLE_1M_CONTEXT: '1' }],
    ['the percentage', { pct: 95 }, {}, { CLAUDE_AUTOCOMPACT_PCT_OVERRIDE: '95' }],
  ];
  const c = autoSetup();
  const all = [['none', {}, {}, {}], ...cases];
  let n = 0;
  for (const [name, over, settings, env] of all) {
    // Every other key has a point; this one has none yet.
    savePoints(c, Object.fromEntries(all.filter(x => x[0] !== name).map(x => [keyText(x[1]), [{ size: 368000, at: Date.now(), version: '2.1.0', session: SC }]])));
    fs.writeFileSync(path.join(c.s.cfg, 'settings.json'), JSON.stringify(settings));
    const id = `44444444-aaaa-4bbb-8ccc-00000000000${++n}`;
    const s = autoSession(c, { id });
    assert.match(askText(s.at(145000, env)), /about 167k \(estimate, not measured\)/, name);
    // And what this one measures is saved under its own key.
    s.cut(300000 + n);
    s.at(QUIET, env);
    assert.deepStrictEqual(sizesOf(c, keyText(over)), [300000 + n], name);
  }
  assert.strictEqual(new Set(all.map(x => keyText(x[1]))).size, all.length, 'no two cases share a key');
});

test('context watch, no size set: a compaction from before the hook first saw the current settings is not learned (Q213)', () => {
  const c = autoSetup({ settings: { autoCompactWindow: 400000 } });
  const settings = v => fs.writeFileSync(path.join(c.s.cfg, 'settings.json'), JSON.stringify(v));
  const a = autoSession(c);
  assert.strictEqual(a.at(300000), null, 'a size is set, and the hook ran');
  a.cut(367001);
  settings({});
  a.at(QUIET); // the first run with no size set
  assert.deepStrictEqual(pointsOf(c), {}, 'made with the size set');
  a.cut(367002);
  settings({ autoCompactWindow: 'auto' });
  a.at(QUIET);
  assert.deepStrictEqual(pointsOf(c), {}, 'the setting changed before the hook ran again');
  a.cut(367003);
  a.at(QUIET);
  assert.deepStrictEqual(sizesOf(c, keyText({ top: 'auto' })), [367003]);
  // A size set, compacted under and taken out again between two runs: the
  // launcher left early at 300k (below 760k), so only the settings file's own
  // time shows it. 967k is what a 1M window gives.
  settings({ autoCompactWindow: 1000000 });
  assert.strictEqual(a.at(300000), null);
  a.cut(967000);
  settings({ autoCompactWindow: 'auto' });
  // A file's time can lag a few ms behind the clock the cut took its time from.
  const changed = new Date(Date.now() + 20);
  fs.utimesSync(path.join(c.s.cfg, 'settings.json'), changed, changed);
  a.at(QUIET);
  assert.deepStrictEqual(sizesOf(c, keyText({ top: 'auto' })), [367003], 'made with a size set that the hook never saw');
  a.cut(367005);
  a.at(QUIET);
  assert.deepStrictEqual(sizesOf(c, keyText({ top: 'auto' })), [367005, 367003], 'and the next one is learned');
  // A session's first run: what is in the transcript already is older.
  const b = autoSession(c, { id: SB });
  b.usage(QUIET);
  b.cut(367004);
  b.at(QUIET);
  assert.deepStrictEqual(sizesOf(c, keyText({ top: 'auto' })), [367005, 367003]);
});

test('context watch, no size set: with nothing measured the point is an estimate that doubles with the requests, and both messages say so (Q213)', () => {
  // Each request size and the point: 200k, 400k, 800k and 1M less the reserve.
  const c = autoSetup();
  let n = 0;
  for (const [size, point] of [[145000, '167k'], [200000, '167k'], [320000, '367k'], [400000, '367k'], [660000, '767k'], [830000, '967k']]) {
    const s = autoSession(c, { id: `55555555-aaaa-4bbb-8ccc-00000000000${++n}` });
    const ask = s.at(size);
    assert.match(askText(ask), new RegExp(`auto-compacts it at about ${point} \\(estimate, not measured\\)\\.`), String(size));
    assert.match(ask.systemMessage, new RegExp(`auto-compaction near ${point} \\(estimate, not measured\\): `), String(size));
  }
  // One session through the doublings: each bigger estimate starts its steps over.
  const g = autoSession(c, { id: SB });
  const asked = [];
  for (const size of [141000, 145000, 201000, 311000, 313000, 401000, 651000, 653000, 801000, 821000, 823000]) if (g.at(size)) asked.push(size);
  assert.deepStrictEqual(asked, [145000, 313000, 653000, 823000]);
  for (const [base, win] of [[1, 200000], [200000, 200000], [200001, 400000], [400000, 400000], [400001, 800000], [800000, 800000], [800001, 1000000], [1000000, 1000000], [5000000, 1000000]]) assert.strictEqual(estimateWindow(base), win, String(base));
});

test('context watch, no size set: a request past a learned point by more than a tenth puts that session, and no other, on the estimate (Q213)', () => {
  const c = autoSetup();
  savePoints(c, { [keyText()]: [{ size: 200000, at: Date.now(), version: '2.1.0', session: SC }] });
  const a = autoSession(c);
  assert.match(askText(a.at(220000)), /about 200k\./, 'a tenth past it, and no more: still the learned point');
  assert.strictEqual(c.rec().autoCompact.over, '');
  assert.strictEqual(a.at(220001), null, 'now the estimate: 367k, whose first step is not reached');
  assert.strictEqual(c.rec().autoCompact.over, keyText());
  assert.match(askText(a.at(313000)), /about 367k \(estimate, not measured\)/);
  a.cut(150000, { trigger: 'manual' });
  assert.match(askText(a.at(145000)), /about 167k \(estimate, not measured\)/, 'and after a compaction too');
  const b = autoSession(c, { id: SB });
  assert.match(askText(b.at(172000)), /about 200k\./, 'another session still goes by it');
  // A big request made while a size was set says nothing about the point under
  // "auto", for that call or later: only a request made since does.
  const settings = v => fs.writeFileSync(path.join(c.s.cfg, 'settings.json'), JSON.stringify(v));
  const d = autoSession(c, { id: SC });
  settings({ autoCompactWindow: 1000000 });
  assert.strictEqual(d.at(300000), null);
  settings({});
  assert.strictEqual(d.run(), null, 'the estimate for a 300k request');
  assert.strictEqual(d.run(), null, 'and again: still the same request');
  assert.strictEqual(stateOf(c.s).sessions[SC].autoCompact.over, '');
  d.cut(150000, { trigger: 'manual' });
  assert.match(askText(d.at(172000)), /about 200k\./, 'the learned point still stands');
  // The same when the hook had run before the size was set, and never while it
  // was: the launcher leaves early below 760k then. The settings file's own
  // time shows it. One dated in the future says nothing.
  const e = autoSession(c, { id: '66666666-aaaa-4bbb-8ccc-000000000001' });
  const over = () => stateOf(c.s).sessions['66666666-aaaa-4bbb-8ccc-000000000001'].autoCompact.over;
  assert.strictEqual(e.at(QUIET), null);
  settings({ autoCompactWindow: 1000000 });
  assert.strictEqual(e.at(300000), null);
  settings({});
  assert.strictEqual(e.run(), null);
  assert.strictEqual(over(), '');
  e.cut(150000, { trigger: 'manual' });
  assert.match(askText(e.at(172000)), /about 200k\./);
  const ahead = new Date(Date.now() + 86400000);
  fs.utimesSync(path.join(c.s.cfg, 'settings.json'), ahead, ahead);
  assert.strictEqual(e.at(220001), null);
  assert.strictEqual(over(), keyText());
});

test('context watch, no size set: a session past a learned point goes by its own points again once it has measured two since (Q213)', () => {
  const c = autoSetup();
  savePoints(c, { [keyText()]: [{ size: 200000, at: Date.now(), version: '2.1.0', session: SC }] });
  const a = autoSession(c);
  a.at(QUIET);
  a.at(220001);
  assert.strictEqual(c.rec().autoCompact.over, keyText());
  a.cut(341000);
  a.at(QUIET);
  assert.strictEqual(c.rec().autoCompact.over, keyText(), 'one is not enough');
  assert.match(askText(a.at(313000)), /about 367k \(estimate, not measured\)/);
  a.cut(343000);
  a.at(QUIET);
  assert.strictEqual(c.rec().autoCompact.over, '');
  assert.match(askText(a.at(291000)), /about 341k\./, 'the median of 343k, 341k and the 200k it passed');
  // Passing its own points by more than a tenth starts it again: the ones from
  // before that don't count.
  a.at(376000);
  assert.strictEqual(c.rec().autoCompact.over, keyText());
  a.cut(381000);
  a.at(QUIET);
  assert.strictEqual(c.rec().autoCompact.over, keyText());
  a.cut(383000);
  a.at(QUIET);
  assert.strictEqual(c.rec().autoCompact.over, '');
  assert.match(askText(a.at(325000)), /about 381k\./);
});

test('context watch, no size set: the largest size the session was compacted at is a lower bound for the estimate, and for nothing else (Q213)', () => {
  const c = autoSetup();
  const a = autoSession(c);
  a.at(QUIET);
  // Only /compact: nothing is learned, but the session did get this far.
  a.cut(190000, { trigger: 'manual' });
  assert.strictEqual(a.at(161000), null, 'under 85% of 190k (161,500), and past 85% of 167k');
  assert.deepStrictEqual(pointsOf(c), {});
  assert.match(askText(a.at(162000)), /about 190k \(estimate, not measured\)/);
  a.cut(170000, { trigger: 'manual' });
  assert.strictEqual(a.at(161000), null, 'the largest, not the last');
  assert.match(askText(a.at(162000)), /about 190k \(estimate, not measured\)/);
  // A bigger request's own window gives more than the bound, and then counts.
  assert.strictEqual(a.at(201000), null);
  assert.match(askText(a.at(313000)), /about 367k \(estimate, not measured\)/);
  // Sizes that say nothing: no usable one, a subagent's, another model's.
  a.cut(-250000, { trigger: 'manual' });
  a.cut(260000, { trigger: 'manual' }, { isSidechain: true });
  assert.match(askText(a.at(162000)), /about 190k \(estimate, not measured\)/);
  // Another model or setting starts without it.
  a.cut(150000, { trigger: 'manual' });
  a.usage(145000, {}, SONNET);
  assert.match(askText(a.run()), /about 167k \(estimate, not measured\)/);
  // Not when it was reached before the settings now in force.
  const b = autoSession(c, { id: SB });
  b.usage(QUIET);
  b.cut(191000, { trigger: 'manual' });
  assert.match(askText(b.at(145000)), /about 167k \(estimate, not measured\)/);
  // And a measured point stays as it is.
  savePoints(c, { [keyText()]: [{ size: 180000, at: Date.now(), version: '2.1.0', session: SC }] });
  const d = autoSession(c, { id: '88888888-aaaa-4bbb-8ccc-000000000001' });
  d.at(QUIET);
  d.cut(192000, { trigger: 'manual' });
  assert.match(askText(d.at(155000)), /about 180k\./);
});

test('context watch, no size set: a point measured with a bigger window than this session shows is left out until a request is that big (Q213)', () => {
  // By its name this model has 200k. One session was given 1M with [1m], which
  // the transcript doesn't show, so both sessions share a key.
  const model = 'claude-sonnet-4-5';
  const c = autoSetup();
  const big = autoSession(c, { id: SB, model });
  big.at(830000);
  for (const n of [966000, 967000, 968000]) { big.cut(n); big.at(QUIET); }
  assert.deepStrictEqual(sizesOf(c, keyText({ model })), [968000, 967000, 966000]);
  assert.strictEqual(big.at(145000), null, 'its own points show its window, also after a compaction');
  const small = autoSession(c, { model });
  assert.match(askText(small.at(145000)), /about 167k \(estimate, not measured\)/);
  small.cut(166000);
  small.at(QUIET);
  assert.match(askText(small.at(145000)), /about 166k\./, 'its own point, and not the median with the bigger window\'s');
  assert.strictEqual(big.at(145000), null, 'and the first session still goes by its own');
  // A request over 200k shows the bigger window, and then those count.
  const other = autoSession(c, { id: SC, model, version: '2.2.0' });
  assert.strictEqual(other.at(200001), null);
  assert.match(askText(other.at(823000)), /about 967k\./);
  // At the edge: 200k is still the smaller window, one more is not.
  savePoints(c, { [keyText({ model })]: [{ size: 230000, at: Date.now(), version: '2.1.0', session: SB }] });
  const edge = autoSession(c, { id: '77777777-aaaa-4bbb-8ccc-000000000002', model });
  assert.match(askText(edge.at(200000)), /about 167k \(estimate, not measured\)/);
  assert.match(askText(edge.at(200001)), /about 230k\./);
  // A model that is 1M by its name needs no such sign.
  savePoints(c, { [keyText()]: [{ size: 300000, at: Date.now(), version: '2.1.0', session: SB }] });
  const native = autoSession(c, { id: '77777777-aaaa-4bbb-8ccc-000000000001' });
  assert.strictEqual(native.at(145000), null);
});

test('context watch: hooks that wait on the lock at once save one point and one missed line, and an estimate without a usable model name says so (Q213)', async () => {
  const S = require('../scripts/lib/store.js');
  const c = autoSetup();
  const a = autoSession(c);
  a.at(QUIET);
  a.cut(361000);
  a.usage(QUIET);
  // Four hooks start while this holds the lock, so each reads the state before
  // any of them has saved. (On a machine too slow to start them in that time,
  // the later ones read what the first saved, and the count is the same.)
  const payload = JSON.stringify({ session_id: SA, transcript_path: a.file, cwd: c.s.repo, hook_event_name: 'PostToolUse', tool_name: 'Bash', tool_response: { stdout: '' } });
  // From a file: a pipe would reach them only once this lets go.
  const file = path.join(c.s.base, 'payload.json');
  fs.writeFileSync(file, payload);
  const inputs = [0, 1, 2, 3].map(() => fs.openSync(file, 'r'));
  const ends = [];
  S.withLock(c.s.memdir, () => {
    for (const input of inputs) {
      const p = spawn(process.execPath, [JBM, '--hook', 'context-watch'], { cwd: c.s.repo, env: c.s.env, stdio: [input, 'ignore', 'ignore'] });
      ends.push(new Promise(done => { p.on('close', done); }));
    }
    Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 1200);
  });
  assert.deepStrictEqual(await Promise.all(ends), [0, 0, 0, 0]);
  for (const fd of inputs) fs.closeSync(fd);
  // Node closes the children's handles at the end of a turn of the event loop,
  // and the tests after this one never give it a whole one.
  await new Promise(done => { setImmediate(() => setImmediate(done)); });
  a.run(); // had all four waited past their limit, this one saves it
  assert.strictEqual(missedIn(c).length, 1, missedIn(c).join('\n'));
  assert.deepStrictEqual(sizesOf(c), [361000]);
  // No model name to save under: the estimate, labeled.
  const b = autoSession(c, { id: SB, model: 'a b' });
  assert.match(askText(b.at(145000)), /about 167k \(estimate, not measured\)/);
  b.cut(362000);
  b.at(QUIET);
  assert.deepStrictEqual(Object.keys(pointsOf(c)), [keyText()]);
});

test('context watch: an automatic compaction with no request before it leaves one CONTEXT_WATCH_MISSED line, with numbers only (Q213)', () => {
  const LINE = /^- \d\d:\d\d CONTEXT_WATCH_MISSED tokens=(\d+) minutes_ago=\d+ session=11111111$/;
  const c = autoSetup();
  const a = autoSession(c);
  a.at(QUIET);
  a.cut(361000);
  a.at(QUIET);
  a.at(QUIET);
  assert.deepStrictEqual(missedIn(c).map(l => LINE.exec(l) && LINE.exec(l)[1]), ['361000'], missedIn(c).join('\n'));
  // Asked, then compacted: nothing was missed. A manual one never counts, but
  // a request from before it doesn't cover the automatic one after it.
  assert.ok(a.at(313000));
  a.cut(362000);
  a.at(QUIET);
  assert.strictEqual(missedIn(c).length, 1, 'asked before it');
  a.cut(200000, { trigger: 'manual' });
  a.at(QUIET);
  assert.strictEqual(missedIn(c).length, 1, 'the user chose the moment');
  assert.ok(a.at(313000));
  a.cut(314000, { trigger: 'manual' });
  a.cut(363000);
  a.at(QUIET);
  assert.deepStrictEqual(missedIn(c).map(l => LINE.exec(l) && LINE.exec(l)[1]), ['361000', '363000']);
  // The hook's first look at a session comes after its compaction: missed if
  // Trailmark knew the session then, and not learned, as its settings then
  // aren't known. A session it asked before keeps no sign of when, so none.
  const f = autoSetup();
  const start = id => jbm(f.s, ['--hook', 'session-start'], JSON.stringify({ cwd: f.s.repo, session_id: id, source: 'startup', hook_event_name: 'SessionStart' }));
  const old = autoSession(f);
  old.usage(QUIET);
  old.cut(364000);
  assert.strictEqual(start(SA).status, 0);
  old.usage(QUIET);
  old.cut(365000);
  old.at(QUIET);
  assert.deepStrictEqual(missedIn(f).map(l => LINE.exec(l) && LINE.exec(l)[1]), ['365000'], 'the one from after the session was known');
  assert.deepStrictEqual(pointsOf(f), {});
  assert.strictEqual(start(SB).status, 0);
  const stateFile = path.join(f.s.memdir, '.jbmem-state.json');
  const st = stateOf(f.s);
  st.sessions[SB].contextWatch = {};
  fs.writeFileSync(stateFile, JSON.stringify(st));
  const asked = autoSession(f, { id: SB });
  asked.usage(QUIET);
  asked.cut(366000);
  asked.at(QUIET);
  assert.strictEqual(missedIn(f).length, 1);
  // With a size set too.
  const d = contextWatchSetup();
  const e = autoSession(d);
  e.at(300000);
  e.cut(367000);
  e.at(300000);
  assert.strictEqual(missedIn(d).length, 1);
  assert.deepStrictEqual(pointsOf(d), {}, 'and nothing is learned there');
});

// The hook takes a moment, and a compaction can end in it: after the launcher's
// first read of the transcript and before its next (git runs in between), or
// after its last one (as the sandboxed script starts).
test('context watch: a compaction that ends while the hook runs counts as one that ended just before it, whichever read it falls after (Q213)', () => {
  const c = autoSetup();
  const a = autoSession(c);
  const stateFile = path.join(c.s.memdir, '.jbmem-state.json');
  const flag = path.join(c.s.base, 'compacted.txt');
  const spy = path.join(c.s.base, 'compacts.cjs');
  // Writes the compaction just before the launcher starts git, or the script.
  fs.writeFileSync(spy, `const cp=require('child_process'),fs=require('fs');const E=process.env;for(const k of ['spawnSync','execFileSync','spawn','execFile']){const o=cp[k];cp[k]=function(...x){const git=/git/i.test(require('path').basename(String(x[0])));if(git===(E.CW_AT==='git')&&!fs.existsSync(E.CW_FLAG)){fs.writeFileSync(E.CW_FLAG,'');fs.appendFileSync(E.CW_FILE,JSON.stringify({...JSON.parse(E.CW_LINE),timestamp:new Date().toISOString()})+'\\n')}return o.apply(this,x)}}`);
  const yes = [true, false];
  let tried = 0;
  for (const set of yes) for (const asked of yes) {
    const env = set ? { CLAUDE_CODE_AUTO_COMPACT_WINDOW: '200k' } : {};
    // 145k is past the first step of 167k, the point of a 200k window and of
    // the lowest estimate, and 151k is past the second.
    fs.rmSync(stateFile, { force: true });
    fs.writeFileSync(a.file, '');
    assert.strictEqual(Boolean(a.at(asked ? 145000 : QUIET, env)), asked);
    const start = [fs.readFileSync(stateFile, 'utf8'), fs.readFileSync(a.file, 'utf8')];
    for (const auto of yes) for (const same of yes) {
      const trigger = auto ? 'auto' : 'manual';
      const session = (size, at, label) => {
        fs.writeFileSync(stateFile, start[0]);
        fs.writeFileSync(a.file, start[1]);
        const missed = missedIn(c).length;
        a.usage(size);
        if (at) {
          fs.rmSync(flag, { force: true });
          const said = a.run({ ...env, NODE_OPTIONS: `--require ${JSON.stringify(spy)}`, CW_AT: at, CW_FLAG: flag, CW_FILE: a.file, CW_LINE: JSON.stringify({ type: 'system', subtype: 'compact_boundary', isSidechain: false, sessionId: SA, version: '2.1.0', compactMetadata: { trigger, preTokens: 163000 } }) });
          assert.ok(fs.existsSync(flag), `${label}: the compaction ended during the run`);
          if (at === 'git') {
            assert.strictEqual(said, null, `${label}: nothing is said about a size from before the compaction`);
            assert.strictEqual(fs.readFileSync(stateFile, 'utf8'), start[0], `${label}: nothing is saved`);
          }
        } else a.cut(163000, { trigger });
        a.usage(QUIET, {}, same ? OPUS : SONNET);
        assert.strictEqual(a.run(env), null, label);
        return { sizes: Object.values(pointsOf(c)).flat().map(p => p.size), missed: missedIn(c).length - missed, most: stateOf(c.s).sessions[SA].autoCompact.most };
      };
      const facts = { set, asked, auto, same };
      const before = session(QUIET, '', JSON.stringify(facts));
      assert.deepStrictEqual([before.sizes, before.missed], [!set && auto && same ? [163000] : [], auto && !asked ? 1 : 0], JSON.stringify(facts));
      // 125k would ask nothing, and 151k would.
      for (const size of [QUIET, 151000]) for (const at of ['git', 'script']) {
        const label = JSON.stringify({ ...facts, size, at });
        assert.deepStrictEqual(session(size, at, label), before, `${label}: the same as for one that ended before the run`);
        tried++;
      }
    }
  }
  assert.strictEqual(tried, 64);
});

test('context watch: no missed line and nothing learned while the watch is off, nor for that time once it is on again (Q213)', () => {
  const c = autoSetup();
  const cfgFile = path.join(c.s.memdir, '.jbmem.json');
  const cfg = JSON.parse(fs.readFileSync(cfgFile, 'utf8'));
  const a = autoSession(c);
  a.at(QUIET);
  const before = JSON.stringify(stateOf(c.s));
  fs.writeFileSync(cfgFile, JSON.stringify({ ...cfg, contextWatch: { on: false } }));
  a.cut(361000);
  assert.strictEqual(a.at(145000), null);
  assert.strictEqual(JSON.stringify(stateOf(c.s)), before, 'off: nothing is written');
  const grants = () => c.call({ transcript_path: a.file }, { JBMEM_SHOW_GRANTS: '1' }).stderr.includes('trailmark grants');
  assert.strictEqual(grants(), false, 'and the launcher starts no script');
  // On again, a while later: the file's time is after the compaction's.
  fs.writeFileSync(cfgFile, JSON.stringify(cfg));
  const later = new Date(Date.now() + 1000);
  fs.utimesSync(cfgFile, later, later);
  a.at(QUIET);
  assert.deepStrictEqual(missedIn(c), []);
  assert.deepStrictEqual(pointsOf(c), {});
  // A file dated in the future says nothing, or it would stay off until then.
  const ahead = new Date(Date.now() + 86400000);
  fs.utimesSync(cfgFile, ahead, ahead);
  a.cut(363000);
  a.at(QUIET);
  assert.deepStrictEqual(sizesOf(c), [363000]);
  // The control: one made while it is on counts for both.
  fs.utimesSync(cfgFile, new Date(1e12), new Date(1e12));
  a.cut(362000);
  a.usage(QUIET);
  assert.strictEqual(grants(), true, 'and the script runs');
  assert.strictEqual(missedIn(c).length, 2);
  assert.deepStrictEqual(sizesOf(c), [362000, 363000]);
});

test('context watch, no size set: below 80% of the lowest estimate\'s point no git starts, and past it git does (Q213)', () => {
  const c = autoSetup();
  const log = path.join(c.s.base, 'spawned-auto.txt');
  const spy = path.join(c.s.base, 'spy-auto.cjs');
  fs.writeFileSync(spy, `const cp=require('child_process'),fs=require('fs');for(const k of ['spawnSync','execFileSync','execSync','spawn','execFile','exec']){const o=cp[k];cp[k]=function(...a){fs.appendFileSync(${JSON.stringify(log)},k+'\\n');return o.apply(this,a)}}`);
  const a = autoSession(c);
  const starts = (n, env = {}) => { fs.rmSync(log, { force: true }); a.at(n, { NODE_OPTIONS: `--require ${spy}`, ...env }); return fs.existsSync(log); };
  assert.strictEqual(starts(119900), false, 'the lowest point is 150k, with the biggest reserve; its first step is 120k');
  assert.strictEqual(starts(120000), true);
  // The percentage brings the point, and the exit, down: 50% of 200k.
  const env = { CLAUDE_AUTOCOMPACT_PCT_OVERRIDE: '50' };
  assert.strictEqual(starts(79900, env), false);
  assert.strictEqual(starts(80000, env), true);
});

// This one passes on the code before Q213 as well: a set window is not to
// change.
test('context watch: a set window size is exact from each source, whatever points are saved (Q213)', () => {
  const NUM = { env: 260000, block: 280000, entry: 300000, top: 320000 };
  const c = contextWatchSetup();
  let n = 0;
  for (const source of ['env', 'block', 'entry', 'top']) {
    savePoints(c, Object.fromEntries(['unset', 'auto', 'other', String(NUM.entry)].flatMap(e => ['unset', 'auto', String(NUM.top)].map(t => [keyText({ entry: e, top: t }), [{ size: 368000, at: Date.now(), version: '2.1.0', session: SC }]]))));
    const settings = {
      block: { env: { CLAUDE_CODE_AUTO_COMPACT_WINDOW: String(NUM.block) } },
      entry: { modelSettings: { [OPUS]: { autoCompactWindow: NUM.entry } } },
      top: { autoCompactWindow: NUM.top },
    }[source] || {};
    fs.writeFileSync(path.join(c.s.cfg, 'settings.json'), JSON.stringify(settings));
    const env = source === 'env' ? { CLAUDE_CODE_AUTO_COMPACT_WINDOW: String(NUM.env) } : {};
    const point = NUM[source] - 33000;
    const s = autoSession(c, { id: `66666666-aaaa-4bbb-8ccc-00000000000${++n}` });
    assert.strictEqual(s.at(Math.floor(point * 0.85) - 1000, env), null, source);
    const ask = s.at(Math.ceil(point * 0.85) + 1000, env);
    assert.match(askText(ask), new RegExp(`auto-compacts it at about ${Math.round(point / 1000)}k\\. `), source);
    assert.match(ask.systemMessage, new RegExp(`auto-compaction near ${Math.round(point / 1000)}k: `), source);
  }
});

test('context watch: what is saved is checked and bounded, and outlives the session records (Q213)', () => {
  const now = Date.now();
  const good = (size, at, session = SC) => ({ size, at, version: '2.1.0', session });
  // Bad values around good ones: only the good ones are read.
  const bad = [null, 1, 'x', [], {}, good(999, now), good(1000001, now), good('368000', now), good(368000.5, now), good(368000, 0), good(368000, -1), good(368000, 'now'), good(368000, now + 3600000)];
  const cleaned = cleanPoints(JSON.parse(JSON.stringify({ [keyText()]: [...bad, good(368000, now - 5)], 'no key': [good(368000, now)], constructor: [good(368000, now)], toString: 5, [keyText({ top: 'auto' })]: 'x', [keyText({ entry: 'auto' })]: bad }).replace('"no key"', '"__proto__"')), now);
  assert.deepStrictEqual([...cleaned], [[keyText(), [good(368000, now - 5)]]]);
  assert.deepStrictEqual([...cleanPoints({ [keyText()]: [{ size: 368000, at: now, version: '2.1.0; rm', session: '../x' }] }, now)], [[keyText(), [{ size: 368000, at: now, version: '', session: '' }]]], 'a bad version or session is dropped, not the point');
  for (const v of [null, undefined, [], 'x', 5]) assert.strictEqual(cleanPoints(v, now).size, 0, JSON.stringify(v));
  // The newest KEEP_POINTS of a key and KEEP_KEYS keys are kept.
  const keys = Array.from({ length: KEEP_KEYS + 1 }, (_, i) => keyText({ model: `claude-m-${i}` }));
  const saved = Object.fromEntries(keys.map((key, i) => [key, Array.from({ length: KEEP_POINTS }, (_, j) => good(300000 + j, now - 100000 + i * 100 + j))]));
  const rec = { start: 1, autoCompact: { key: keys[3], since: 1, read: now - 50, asked: 0, over: '' } };
  const l = learn(rec, saved, { base: QUIET, key: keys[3], version: '2.1.0', last: now, cuts: [{ at: now - 10, size: 345678, auto: true, version: '2.1.0', key: keys[3] }] }, { session: SA, now });
  assert.strictEqual(l.points[keys[3]].length, KEEP_POINTS);
  assert.strictEqual(l.points[keys[3]][0].size, 345678);
  assert.ok(!l.points[keys[3]].some(p => p.size === 300000), 'its oldest is gone');
  // A key with too many (a file edited by hand) is cut too, though nothing is
  // added there.
  const many = Array.from({ length: 5 * KEEP_POINTS }, (_, j) => good(310000 + j, now - 5000 + j));
  const cutToo = learn(rec, { ...saved, [keys[5]]: many }, { base: QUIET, key: keys[3], version: '2.1.0', last: now, cuts: [{ at: now - 10, size: 345678, auto: true, version: '2.1.0', key: keys[3] }] }, { session: SA, now });
  assert.deepStrictEqual(cutToo.points[keys[5]], many.slice(-KEEP_POINTS).reverse());
  assert.deepStrictEqual(Object.keys(l.points).sort(), keys.slice(1).sort(), 'the key with the oldest points is gone');
  // Through the hook: a record of 15 days ago is dropped, its points stay, and
  // a session record that isn't one is no obstacle.
  const c = autoSetup();
  const f = path.join(c.s.memdir, '.jbmem-state.json');
  fs.writeFileSync(f, JSON.stringify({
    sessions: { [SC]: { seen: now - 15 * 24 * 3600 * 1000 }, [SA]: { autoCompact: 'x', contextWatch: 5 } },
    compactPoints: { [keyText()]: [good(368000, now - 15 * 24 * 3600 * 1000), ...bad] },
  }));
  const a = autoSession(c);
  assert.match(askText(a.at(313000)), /about 368k\./);
  assert.deepStrictEqual(Object.keys(stateOf(c.s).sessions), [SA]);
  a.cut(367000);
  a.at(QUIET);
  assert.deepStrictEqual(pointsOf(c)[keyText()].map(p => [p.size, p.session]), [[367000, SA], [368000, SC]], 'and the bad ones are not written back');
});

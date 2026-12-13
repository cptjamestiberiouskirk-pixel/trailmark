'use strict';
// The Antigravity context watch (lib/agywatch.js, the launcher's PreInvocation
// handler and hook-pause-watch.js): checkpoint requests before a compaction
// and the handoff handed back after one.

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { spawnSync, execFileSync } = require('child_process');

const LAUNCHER = path.resolve(__dirname, '..', 'scripts', 'trailmark.js');
const PLUGIN_CWD = path.resolve(__dirname, '..');
const S = require('../scripts/lib/store');
const W = require('../scripts/lib/agywatch');

const MODEL = 'gemini-4-carbon-medium';
const CFG = { on: true, steps: [85, 90, 95], points: {} };

function call(step, input, cache, out = 500, model = MODEL) {
  return { step_index: step, source: 'MODEL', type: 'PLANNER_RESPONSE', status: 'DONE', created_at: '2026-11-30T05:48:39Z', model, input_tokens: input, cache_read_tokens: cache, output_tokens: out };
}
function compaction(step, input, cache, out = 6000) {
  return { step_index: step, source: 'SYSTEM', type: 'CHECKPOINT', status: 'DONE', created_at: '2026-11-30T05:50:49Z', input_tokens: input, cache_read_tokens: cache, output_tokens: out, content: '# Resuming from a compaction\n\nYou are continuing work.' };
}
function browserCheckpoint(step) {
  return { step_index: step, source: 'SYSTEM', type: 'CHECKPOINT', status: 'DONE', created_at: '2026-11-30T05:50:49Z', content: '# Browser Session Checkpoint\n\nPages open.' };
}
function toolRow(step, chars) {
  return { step_index: step, source: 'MODEL', type: 'GENERIC', status: 'DONE', created_at: '2026-11-30T05:49:00Z', content: 'x'.repeat(chars) };
}
const jsonl = rows => rows.map(r => JSON.stringify(r)).join('\n') + '\n';

function tempDir(t, prefix) {
  const d = fs.mkdtempSync(path.join(os.tmpdir(), prefix));
  t.after(() => { if (!process.env.JBMEM_TEST_KEEP) fs.rmSync(d, { recursive: true, force: true }); });
  return d;
}

test('agywatch readContext: last call plus the rows after it, a compaction, a browser checkpoint', (t) => {
  const d = tempDir(t, 'jbmem-agycw-read-');
  const f = path.join(d, 'transcript.jsonl');
  fs.writeFileSync(f, jsonl([call(1, 1000, 400000), toolRow(2, 4000), toolRow(3, 200000)]));
  const r = W.readContext(f);
  assert.equal(r.base, 401500);
  assert.equal(r.tokens, 401500 + 1000 + 25000, 'a row counts a quarter of its text, at most 25,000');
  assert.equal(r.model, MODEL);
  assert.equal(r.compact, null);

  // The newest token row is a compaction: the next call starts from the
  // summary, not from the call before it.
  fs.writeFileSync(f, jsonl([call(1, 5413, 506650, 1639), compaction(5, 3020, 512064)]));
  const c = W.readContext(f);
  assert.equal(c.base, 0);
  assert.equal(c.model, MODEL, 'the model of the call before the compaction');
  assert.deepEqual(c.compact, { step: 5, size: 515084, after: 0, model: MODEL });

  fs.writeFileSync(f, jsonl([call(1, 5413, 506650), compaction(5, 3020, 512064), call(6, 39760, 0, 624)]));
  const after = W.readContext(f);
  assert.equal(after.base, 40384);
  assert.equal(after.compact.after, 1);

  fs.writeFileSync(f, jsonl([call(1, 5413, 506650), compaction(5, 3020, 512064), call(6, 1, 1), call(7, 1, 1), call(8, 39760, 0)]));
  assert.equal(W.readContext(f).compact, null, 'more than two calls after it: an old compaction');

  fs.writeFileSync(f, jsonl([call(1, 1000, 100000), browserCheckpoint(2)]));
  assert.equal(W.readContext(f).compact, null, 'a browser checkpoint is not a compaction');

  fs.writeFileSync(f, jsonl([toolRow(1, 100)]));
  assert.equal(W.readContext(f), null, 'no call and no compaction: nothing to go on');
});

test('agywatch decide: steps, repeat only before a handoff write, reset below 75%', () => {
  const at = n => ({ tokens: n, base: n, model: MODEL, compact: null });
  const t0 = 1_800_000_000_000;
  let d = W.decide(undefined, {}, at(400000), CFG, t0);
  assert.equal(d.ask, null, '400k is under 85% of 510k');
  assert.equal(d.changed, false, 'nothing changes, so the launcher starts no hook');

  d = W.decide(undefined, {}, at(440000), CFG, t0);
  assert.deepEqual(d.ask, { repeat: false, level: 1 });
  assert.equal(d.point, 510000);
  const w1 = d.w;

  d = W.decide(w1, {}, at(445000), CFG, t0 + 1000);
  assert.equal(d.ask, null, 'the same step asks once');
  assert.equal(d.changed, false);

  d = W.decide(w1, {}, at(460000), CFG, t0 + 2000);
  assert.deepEqual(d.ask, { repeat: true, level: 2 }, 'the next step asks again while no handoff was written');

  d = W.decide(w1, { lastWrite: t0 + 1500 }, at(460000), CFG, t0 + 2000);
  assert.equal(d.ask, null, 'written since the first request: no more requests');
  assert.equal(d.w.done, true);

  d = W.decide({ ...w1, done: true }, {}, at(100000), CFG, t0 + 3000);
  assert.deepEqual(d.w, {}, 'below 75% of the point the steps start over');

  d = W.decide(undefined, {}, at(440000), { ...CFG, on: false }, t0);
  assert.equal(d.ask, null, 'contextWatch.on false asks nothing');

  d = W.decide(undefined, {}, { ...at(440000), model: 'some-other-model' }, CFG, t0);
  assert.equal(d.ask, null, 'a model with no point stays silent');
  d = W.decide(undefined, {}, { ...at(440000), model: 'some-other-model' }, { ...CFG, points: { 'some-other-model': 500000 } }, t0);
  assert.deepEqual(d.ask, { repeat: false, level: 1 }, 'a point from .jbmem.json');
});

test('agywatch decide: a new compaction hands the handoff back once, and its size becomes the point', () => {
  const t0 = 1_800_000_000_000;
  const ctx = { tokens: 2000, base: 0, model: 'claude-opus-5-5-medium', compact: { step: 40, size: 655984, after: 0, model: 'claude-opus-5-5-medium' } };
  let d = W.decide({ level: 3, firstAt: t0, point: 510000 }, {}, ctx, CFG, t0);
  assert.equal(d.reinject, true);
  assert.deepEqual(d.w, { compactStep: 40, learned: { model: 'claude-opus-5-5-medium', size: 655984 } }, 'the steps start over');
  const w = d.w;
  d = W.decide(w, {}, { ...ctx, compact: { ...ctx.compact, after: 1 } }, CFG, t0 + 1);
  assert.equal(d.reinject, false, 'the same compaction is handed back once');
  d = W.decide(w, {}, { tokens: 560000, base: 560000, model: 'claude-opus-5-5-medium', compact: null }, CFG, t0 + 2);
  assert.deepEqual(d.ask, { repeat: false, level: 1 }, '560k is past 85% of the learned 655,984');
  d = W.decide(undefined, {}, ctx, { ...CFG, on: false }, t0);
  assert.equal(d.reinject, true, 'contextWatch.on false still hands the handoff back');
});

test('agywatch decide: only the watch\'s own fields are kept from the saved state', () => {
  const t0 = 1_800_000_000_000;
  const point = W.pointFor(MODEL, CFG, { model: MODEL, size: 600000 });
  // Level 1 of the learned point, so decide keeps the earlier ask.
  const ctx = { tokens: Math.ceil(point * 0.86), base: 100000, model: MODEL, compact: null };
  // A hand-edited state with a deep value: Node 22's JSON.stringify throws
  // on it, so decide must not carry it over.
  const deep = JSON.parse('['.repeat(6000) + ']'.repeat(6000));
  const prev = { compactStep: 4, learned: { model: MODEL, size: 600000, x: 1 }, level: 1, firstAt: t0, point, done: true, junk: deep };
  const d = W.decide(prev, {}, ctx, CFG, t0 + 1);
  assert.deepEqual(d.w, { compactStep: 4, learned: { model: MODEL, size: 600000 }, level: 1, firstAt: t0, point, done: true });
  assert.equal(d.changed, true, 'the cleaned state is saved once');
  assert.equal(W.decide(d.w, {}, ctx, CFG, t0 + 2).changed, false, 'and then stays');
  assert.equal(W.decide(deep, {}, ctx, CFG, t0).changed, true, 'a list for a state starts over');
});

test('agywatch decide: a compaction step below a saved one is still a new compaction', () => {
  const t0 = 1_800_000_000_000;
  const ctx = { tokens: 2000, base: 0, model: MODEL, compact: { step: 120, size: 515000, after: 0, model: MODEL } };
  // A forged row with a huge step_index was saved first.
  const d = W.decide({ compactStep: 999999999 }, {}, ctx, CFG, t0);
  assert.equal(d.reinject, true, 'the real compaction is handed back');
  assert.equal(d.w.compactStep, 120);
  assert.equal(W.decide(d.w, {}, { ...ctx, compact: { ...ctx.compact, after: 1 } }, CFG, t0 + 1).reinject, false, 'once');
});

test('agywatch config: points are held to model names and the range', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'jbmem-agycw-cfg-'));
  try {
    fs.writeFileSync(path.join(dir, '.jbmem.json'), JSON.stringify({ contextWatch: { steps: [70, 92, 92], points: { 'good-model': 9e9, 'bad model': 600000, 'small': 5, '<x>': 500000, 'txt': 'big' }, reserve: 40000 } }));
    const c = S.loadConfig(dir).contextWatch;
    assert.deepEqual(c, { on: true, steps: [80, 92], points: { 'good-model': 2000000, small: 100000 } });
    fs.writeFileSync(path.join(dir, '.jbmem.json'), '{}');
    assert.deepEqual(S.loadConfig(dir).contextWatch, { on: true, steps: [85, 90, 95], points: {} });
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('agywatch readContext: a compaction is learned from the call before it, by that call\'s model', (t) => {
  const d = tempDir(t, 'jbmem-agycw-learn-');
  const f = path.join(d, 'transcript.jsonl');
  const opus = 'claude-opus-5-5-medium';
  // Shaped as seen in a local transcript: the CHECKPOINT row's own size was
  // 482,042, the call before it 655,984; the call after it is another model.
  fs.writeFileSync(f, jsonl([call(1, 1200, 653784, 1000, opus), compaction(2, 2042, 480000), call(3, 39000, 0, 600, MODEL)]));
  const r = W.readContext(f);
  assert.deepEqual(r.compact, { step: 2, size: 655984, after: 1, model: opus }, 'how far the compacted model ran');
  assert.equal(r.model, MODEL, 'the model now');
  const dd = W.decide(undefined, {}, r, CFG, 1_800_000_000_000);
  assert.deepEqual(dd.w.learned, { model: opus, size: 655984 });
  assert.equal(W.checkContext(JSON.parse(JSON.stringify(r))).compact.model, opus, 'the hook keeps the model');
});

test('agywatch readContext: a newest call with an unusable model name is not taken for the compacted model', (t) => {
  const d = tempDir(t, 'jbmem-agycw-badname-');
  const f = path.join(d, 'transcript.jsonl');
  // The call after the compaction names a model the watch refuses (a space).
  fs.writeFileSync(f, jsonl([call(1, 1200, 653784, 1000, MODEL), compaction(2, 2042, 480000), call(3, 39000, 420000, 600, 'some model')]));
  const r = W.readContext(f);
  assert.equal(r.compact.model, MODEL, 'the compacted model is known');
  assert.equal(r.model, '', 'the model now is not known');
  assert.equal(W.checkContext(JSON.parse(JSON.stringify(r))).model, '', 'nor in the hook');
  const dd = W.decide(undefined, {}, r, CFG, 1_800_000_000_000);
  assert.equal(dd.point, 0, 'a model with no name gets no point');
  assert.equal(dd.ask, null, 'and no request');
  assert.equal(dd.reinject, true, 'the handoff is still handed back');
});

test('agywatch decide: a compaction whose model is out of reach teaches no point', (t) => {
  const d = tempDir(t, 'jbmem-agycw-unseen-');
  const f = path.join(d, 'transcript.jsonl');
  const opus = 'claude-opus-5-5-medium';
  // A 9 MB row between the compacted call and the compaction puts that call
  // beyond the 8 MB tail, so the compacted model is not known.
  fs.writeFileSync(f, jsonl([call(1, 1200, 653784, 1000, opus), toolRow(2, 9_000_000), compaction(3, 2042, 480000), call(4, 39000, 0, 600, MODEL)]));
  const r = W.readContext(f);
  assert.equal(r.compact.model, '', 'the call before the compaction is beyond the tail');
  assert.equal(r.model, MODEL, 'the model now');
  const now = 1_800_000_000_000;
  let dd = W.decide(undefined, {}, r, CFG, now);
  assert.equal(dd.reinject, true, 'the handoff is still handed back');
  assert.equal(dd.w.learned, undefined, 'the model now never ran that far');
  const before = { model: MODEL, size: 700000 };
  dd = W.decide({ compactStep: 1, learned: before }, {}, r, CFG, now);
  assert.deepEqual(dd.w.learned, before, 'an earlier learned point stays');
});

test('agywatch decide: a model with a bigger point and back asks nothing again', () => {
  const t0 = 1_800_000_000_000;
  const BIG = 'big-model';
  const cfg = { ...CFG, points: { [BIG]: 1000000 } };
  const at = (n, model) => ({ tokens: n, base: n, model, compact: null });
  let d = W.decide(undefined, {}, at(440000, MODEL), cfg, t0);
  assert.deepEqual(d.ask, { repeat: false, level: 1 });
  const w = d.w;
  d = W.decide(w, {}, at(445000, BIG), cfg, t0 + 1);
  assert.equal(d.ask, null);
  assert.equal(d.changed, false, 'below the bigger point\'s first step the state stays');
  d = W.decide(d.w, {}, at(446000, MODEL), cfg, t0 + 2);
  assert.equal(d.ask, null, 'back to the first model: its step does not ask again');
  d = W.decide(w, {}, at(860000, BIG), cfg, t0 + 3);
  assert.deepEqual(d.ask, { repeat: false, level: 1 }, 'the bigger point\'s own step starts over and asks');
  assert.equal(d.w.point, 1000000, 'the biggest point asked under is kept');
  d = W.decide(d.w, {}, at(700000, BIG), cfg, t0 + 4);
  assert.deepEqual(d.w, {}, 'below 75% of the saved point the steps start over');
});

test('agywatch readContext: a tail of broken lines gives no numbers, and gives them up quickly', (t) => {
  const d = tempDir(t, 'jbmem-agycw-bad-');
  const f = path.join(d, 'transcript.jsonl');
  fs.writeFileSync(f, jsonl([call(1, 1000, 400000)]) + 'x\n'.repeat(3 << 20));
  const t1 = Date.now();
  const r = W.readContext(f);
  const ms = Date.now() - t1;
  assert.equal(r, null, 'too many lines that do not parse: no numbers');
  assert.ok(ms < 3000, `read in ${ms} ms`);
  // A few broken lines (a write cut short) are skipped.
  fs.writeFileSync(f, jsonl([call(1, 1000, 400000)]) + 'x\n'.repeat(50) + jsonl([toolRow(2, 400)]));
  const ok = W.readContext(f);
  assert.equal(ok.base, 401500);
  assert.equal(ok.tokens, 401600);
});

test('agywatch readContext: the newest of two compactions, broken lines counted per pass, sums the hook refuses', (t) => {
  const d = tempDir(t, 'jbmem-agycw-r2-');
  const f = path.join(d, 'transcript.jsonl');
  // Two compactions with no model call between them: the newer one counts.
  fs.writeFileSync(f, jsonl([call(1, 5000, 500000), compaction(5, 3000, 480000), compaction(9, 3000, 30000), call(10, 40000, 0)]));
  const r = W.readContext(f);
  assert.equal(r.compact.step, 9, 'the newest compaction');
  assert.equal(W.decide({ compactStep: 5 }, {}, r, CFG, 1_800_000_000_000).reinject, true, 'and it is handed back');
  // Broken lines in the last 1 MB are read in both passes; each pass has
  // its own count, so 600 of them don't use up the limit of 1,000.
  const filler = jsonl(Array.from({ length: 4000 }, (_, i) => toolRow(i + 2, 300)));
  fs.writeFileSync(f, jsonl([call(1, 1000, 300000)]) + filler + '{"broken":\n'.repeat(600));
  assert.ok(fs.statSync(f).size > (1 << 20), 'the call is older than the last 1 MB');
  const two = W.readContext(f);
  assert.ok(two, 'numbers from the second pass');
  assert.equal(two.base, 301500);
  // A sum of 1e9 or more is refused, as the hook's checkContext refuses it.
  fs.writeFileSync(f, jsonl([call(1, 9e8, 9e8, 9e8)]));
  assert.equal(W.readContext(f), null);
});

test('agywatch readContext: a total the hook would refuse gives no numbers, so no hook starts for it', (t) => {
  const d = tempDir(t, 'jbmem-agycw-r3-');
  const f = path.join(d, 'transcript.jsonl');
  // A call just under 1e9 is kept, and the hook keeps it too.
  fs.writeFileSync(f, jsonl([call(1, 999_990_000, 0, 0)]));
  const under = W.readContext(f);
  assert.equal(under.tokens, 999_990_000);
  assert.ok(W.checkContext(under), 'the hook keeps it');
  // The rows after it push the total over: no numbers, as the hook would
  // refuse them, and so the launcher asks nothing.
  fs.writeFileSync(f, jsonl([call(1, 999_990_000, 0, 0), toolRow(2, 100000)]));
  const over = W.readContext(f);
  assert.equal(over, null);
  // The edge: a total of 999,999,999 is kept by both, exactly 1e9 by neither.
  fs.writeFileSync(f, jsonl([call(1, 999_974_999, 0, 0), toolRow(2, 100000)]));
  const edge = W.readContext(f);
  assert.equal(edge.tokens, 999_999_999);
  assert.ok(W.checkContext(edge), 'the hook keeps 999,999,999');
  fs.writeFileSync(f, jsonl([call(1, 999_975_000, 0, 0), toolRow(2, 100000)]));
  assert.equal(W.readContext(f), null, 'exactly 1e9 gives no numbers');
  assert.equal(W.checkContext({ ...edge, tokens: 1e9 }), null, 'as the hook refuses exactly 1e9');
});

test('agywatch readContext: a compaction step that rounds to 1e9 is skipped, as the hook would drop it', (t) => {
  const d = tempDir(t, 'jbmem-agycw-r4-');
  const f = path.join(d, 'transcript.jsonl');
  fs.writeFileSync(f, jsonl([call(1, 600000, 0), compaction(999_999_999.7, 3000, 480000), call(3, 50000, 0)]));
  const r = W.readContext(f);
  assert.ok(r, 'numbers from the calls');
  assert.equal(r.compact, null, 'no compaction the hook would drop');
  assert.equal(W.checkContext(r).compact, null);
  // A step just under the edge still counts, in both.
  fs.writeFileSync(f, jsonl([call(1, 600000, 0), compaction(999_999_999.4, 3000, 480000), call(3, 50000, 0)]));
  const k = W.readContext(f);
  assert.equal(k.compact.step, 999_999_999);
  assert.equal(W.checkContext(k).compact.step, 999_999_999);
});

test('pause-watch contextStep: a hand-back that fails to build is tried again on the next call', (t) => {
  const dir = tempDir(t, 'jbmem-agycw-step-');
  fs.writeFileSync(path.join(dir, 'handoff.md'), '# Handoff: t\n\n## Next actions\n1. STEP-MARK-3K\n');
  const H = require('../scripts/hook-pause-watch');
  const sid = '5d1b2c3d-4e5f-4a6b-8c7d-9e0f1a2b3c4d';
  const t0 = 1_800_000_000_000;
  const ctx = { tokens: 40000, base: 40000, model: MODEL, compact: { step: 9, size: 515084, after: 1, model: MODEL } };
  assert.throws(() => H.contextStep(dir, sid, ctx, CFG, t0, [], () => { throw new Error('build failed'); }), /build failed/);
  const rec = S.sessionRecord(dir, sid);
  assert.ok(!rec || !rec.agyWatch, 'nothing saved, so the compaction is still new');
  let spare = -1;
  const out = H.contextStep(dir, sid, ctx, CFG, t0 + 1, ['LATER-TEXT'], n => { spare = n; return S.buildInjection(dir, { source: 'compact', session: sid, spare: n }).text; });
  assert.match(out.inj, /STEP-MARK-3K/);
  assert.equal(spare, 'LATER-TEXT'.length + 2, 'room kept for the text after it');
  assert.equal(S.sessionRecord(dir, sid).agyWatch.compactStep, 9);
});

function runNode(args, { cwd, env, input }) {
  return spawnSync(process.execPath, [LAUNCHER, ...args], { cwd, env: { ...process.env, ...env }, input: input === undefined ? undefined : JSON.stringify(input), encoding: 'utf8', windowsHide: true, timeout: 20000 });
}

function cleanGitEnv(base, extraEnv = {}) {
  const emptyGitCfg = path.join(base, '.gitconfig-empty');
  if (!fs.existsSync(emptyGitCfg)) fs.writeFileSync(emptyGitCfg, '');
  const env = {};
  for (const [k, v] of Object.entries(process.env)) {
    if (/^GIT_CONFIG(?:$|_COUNT$|_PARAMETERS$|_KEY_|_VALUE_)/i.test(k)) continue;
    env[k] = v;
  }
  env.GIT_CONFIG_NOSYSTEM = '1';
  env.GIT_CONFIG_GLOBAL = emptyGitCfg;
  return { ...env, ...extraEnv };
}

test('PreInvocation: a checkpoint request near the point, then the handoff back after the compaction', (t) => {
  const base = tempDir(t, 'jbmem-agycw-hook-');
  const claudeCfg = path.join(base, 'claude-cfg');
  const repo = path.join(base, 'repo');
  const agyHome = path.join(base, 'agy');
  fs.mkdirSync(claudeCfg, { recursive: true });
  fs.mkdirSync(repo, { recursive: true });
  const gitEnv = cleanGitEnv(base, { GIT_AUTHOR_NAME: 'T', GIT_AUTHOR_EMAIL: 't.invalid', GIT_COMMITTER_NAME: 'T', GIT_COMMITTER_EMAIL: 't.invalid' });
  const git = (...a) => execFileSync('git', a[0] === 'commit' ? ['-c', 'user.name=T', '-c', 'user.email=t.invalid', '-c', 'commit.gpgsign=false', ...a] : a, { cwd: repo, stdio: 'ignore', windowsHide: true, env: gitEnv });
  git('init', '-b', 'main');
  fs.writeFileSync(path.join(repo, 'README.md'), '# t\n');
  git('add', 'README.md');
  git('commit', '-m', 'init');
  const env = { CLAUDE_CONFIG_DIR: claudeCfg, ANTIGRAVITY_HOME: agyHome };
  assert.equal(runNode(['init', '--force'], { cwd: repo, env: { ...env, JBMEM_ANTIGRAVITY_INIT: '1' } }).status, 0);
  const dir = JSON.parse(runNode(['dir', '--json'], { cwd: repo, env }).stdout).dir;
  const head = execFileSync('git', ['rev-parse', '--short=7', 'HEAD'], { cwd: repo, encoding: 'utf8', windowsHide: true }).trim();
  fs.writeFileSync(path.join(dir, 'handoff.md'), `# Handoff: t\nUpdated: 2026-11-30 10:00 | branch main | HEAD ${head}\n\n## Next actions\n1. HANDOFF-MARK-7Q\n`);
  // A commit after the handoff, for the hand-back's commits since its HEAD.
  fs.writeFileSync(path.join(repo, 'b.txt'), 'b\n');
  git('add', 'b.txt');
  git('commit', '-m', 'COMMIT-MARK-5Z');

  const sid = '7a1b2c3d-4e5f-4a6b-8c7d-9e0f1a2b3c4d';
  const logs = path.join(agyHome, 'brain', sid, '.system_generated', 'logs');
  fs.mkdirSync(logs, { recursive: true });
  const tf = path.join(logs, 'transcript_full.jsonl');
  const hook = () => {
    const r = runNode(['--hook', 'pause-watch'], { cwd: PLUGIN_CWD, env, input: { conversationId: sid, hookEventName: 'PreInvocation', lastUserInput: 'go on', transcriptPath: tf, workspacePaths: [repo] } });
    assert.equal(r.status, 0, r.stderr);
    return JSON.parse(r.stdout.trim());
  };

  fs.writeFileSync(tf, jsonl([call(1, 1000, 300000)]));
  assert.deepEqual(hook(), {}, 'far from the point: nothing');

  fs.writeFileSync(tf, jsonl([call(1, 1000, 300000), call(2, 2000, 440000)]));
  const asked = hook();
  const toModel = asked.injectSteps.map(s => s.systemMessage.systemMessage).join('\n');
  const toUser = asked.injectSteps.map(s => (s.systemMessage.metadata || {}).user_markdown || '').join('\n');
  assert.match(toModel, /compacts it at about 510k/);
  assert.match(toModel, new RegExp(S.CHECKPOINT_SKILL.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')));
  assert.match(toUser, /asked the agent to checkpoint first/);
  assert.equal(S.sessionRecord(dir, sid).agyWatch.level, 1);

  assert.deepEqual(hook(), {}, 'the same step asks once');

  fs.appendFileSync(tf, jsonl([compaction(3, 3020, 512064)]));
  const back = hook();
  const text = back.injectSteps.map(s => s.systemMessage.systemMessage).join('\n');
  assert.match(text, /HANDOFF-MARK-7Q/, 'the handoff is handed back');
  assert.match(text, /A compaction just ran/);
  assert.match(text, new RegExp(`written at HEAD ${head}; HEAD has 1 newer commit:`), 'with the commits since its HEAD');
  assert.match(text, /COMMIT-MARK-5Z/);
  assert.equal(S.sessionRecord(dir, sid).agyWatch.compactStep, 3);

  fs.appendFileSync(tf, jsonl([call(4, 39760, 0, 624)]));
  assert.deepEqual(hook(), {}, 'handed back once');
});

test('PreInvocation: a transcriptPath outside the conversation\'s brain folder is not read', (t) => {
  const base = tempDir(t, 'jbmem-agycw-out-');
  const claudeCfg = path.join(base, 'claude-cfg');
  const repo = path.join(base, 'repo');
  const agyHome = path.join(base, 'agy');
  fs.mkdirSync(claudeCfg, { recursive: true });
  fs.mkdirSync(repo, { recursive: true });
  execFileSync('git', ['init', '-b', 'main'], { cwd: repo, env: cleanGitEnv(base), stdio: 'ignore', windowsHide: true });
  const env = { CLAUDE_CONFIG_DIR: claudeCfg, ANTIGRAVITY_HOME: agyHome };
  assert.equal(runNode(['init', '--force'], { cwd: repo, env: { ...env, JBMEM_ANTIGRAVITY_INIT: '1' } }).status, 0);
  const sid = '8b1b2c3d-4e5f-4a6b-8c7d-9e0f1a2b3c4d';
  const other = path.join(agyHome, 'brain', '9c1b2c3d-4e5f-4a6b-8c7d-9e0f1a2b3c4d', '.system_generated', 'logs');
  fs.mkdirSync(other, { recursive: true });
  const tf = path.join(other, 'transcript_full.jsonl');
  fs.writeFileSync(tf, jsonl([call(1, 2000, 470000)]));
  const r = runNode(['--hook', 'pause-watch'], { cwd: PLUGIN_CWD, env, input: { conversationId: sid, hookEventName: 'PreInvocation', lastUserInput: 'go on', transcriptPath: tf, workspacePaths: [repo] } });
  assert.equal(r.status, 0, r.stderr);
  assert.deepEqual(JSON.parse(r.stdout.trim()), {}, 'another conversation\'s transcript is never read');
});

test('PreInvocation: the handoff handed back with a pause note stays inside the injection budget', (t) => {
  const base = tempDir(t, 'jbmem-agycw-cap-');
  const claudeCfg = path.join(base, 'claude-cfg');
  const repo = path.join(base, 'repo');
  const agyHome = path.join(base, 'agy');
  fs.mkdirSync(claudeCfg, { recursive: true });
  fs.mkdirSync(repo, { recursive: true });
  execFileSync('git', ['init', '-b', 'main'], { cwd: repo, env: cleanGitEnv(base), stdio: 'ignore', windowsHide: true });
  const env = { CLAUDE_CONFIG_DIR: claudeCfg, ANTIGRAVITY_HOME: agyHome };
  assert.equal(runNode(['init', '--force'], { cwd: repo, env: { ...env, JBMEM_ANTIGRAVITY_INIT: '1' } }).status, 0);
  const dir = JSON.parse(runNode(['dir', '--json'], { cwd: repo, env }).stdout).dir;
  const items = Array.from({ length: 200 }, (_, i) => `${i + 1}. item ${i + 1}: ${'words '.repeat(15)}`).join('\n');
  fs.writeFileSync(path.join(dir, 'handoff.md'), `# Handoff: t\n\n## Next actions\n0. HEAD-MARK-5R\n${items}\n`);
  const sid = '6e1b2c3d-4e5f-4a6b-8c7d-9e0f1a2b3c4d';
  const logs = path.join(agyHome, 'brain', sid, '.system_generated', 'logs');
  fs.mkdirSync(logs, { recursive: true });
  const tf = path.join(logs, 'transcript_full.jsonl');
  fs.writeFileSync(tf, jsonl([call(1, 1000, 300000), compaction(2, 3020, 512064)]));
  const r = runNode(['--hook', 'pause-watch'], { cwd: PLUGIN_CWD, env, input: { conversationId: sid, hookEventName: 'PreInvocation', lastUserInput: 'I am going to reboot my machine now', transcriptPath: tf, workspacePaths: [repo] } });
  assert.equal(r.status, 0, r.stderr);
  const out = JSON.parse(r.stdout.trim());
  const toModel = out.injectSteps.filter(s => !s.systemMessage.metadata).map(s => s.systemMessage.systemMessage).join('\n');
  assert.match(toModel, /HEAD-MARK-5R/, 'the handoff is handed back');
  assert.match(toModel, /it matched "reboot"/, 'the pause note is there too');
  assert.ok(toModel.length <= S.loadConfig(dir).budgets.injectChars, `${toModel.length} chars`);
});

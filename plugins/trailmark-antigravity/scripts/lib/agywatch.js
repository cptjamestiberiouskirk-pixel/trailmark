'use strict';
// Antigravity's context watch: the numbers the PreInvocation hook needs to
// ask for a checkpoint before Antigravity compacts the conversation, and to
// hand the handoff back once a compaction has run.
//
// Antigravity writes each model call to the conversation's transcript as a
// PLANNER_RESPONSE row with input_tokens (the uncached part),
// cache_read_tokens and output_tokens, and a compaction as a CHECKPOINT row
// from SYSTEM whose content starts "# Resuming from a compaction" (a
// "# Browser Session Checkpoint" row is not one). Local transcripts read on
// 2026-11-30: gemini-4-carbon-medium compacted 12 times in 6 conversations,
// never after a request of 510,006 tokens or less and always at one of
// 513,176 or more, so its point is 510,000. Other models get a point from
// .jbmem.json (contextWatch.points) or from how far they ran before this
// conversation's last compaction whose model the watch could see; with none,
// the watch stays silent.
//
// readContext runs in the launcher, outside the sandbox, on a file
// findAntigravityTranscript has already held to this conversation's brain
// folder. decide is pure: the launcher runs it on a plain read to see whether
// the sandboxed hook needs to start at all, and the hook runs it again under
// the state lock.

const fs = require('fs');
const { performance } = require('perf_hooks');
const { openPlain } = require('./plainfile');

const TAIL_SIZES = [1 << 20, 8 << 20];
// One row after the last model call (a tool result, a prompt) counts for at
// most this many tokens, as in the Claude Code copy (contextwatch.js).
const MAX_EXTRA = 25000;
// Antigravity writes one JSON object per line. A tail with more lines than
// this that don't parse, or one that takes longer than this to read over
// both passes, gives no numbers on this call: the watch asks nothing and
// hands nothing back, rather than hold up the model call (a tail of short
// broken lines took 12 to 19 s to parse whole).
const MAX_BAD_LINES = 1000;
const SCAN_MS = 1000;
const COMPACT_PREFIX = '# Resuming from a compaction';
// Model calls after a compaction that still get the handoff back: the hook
// can miss the first one (out of time), and the order in which Antigravity
// writes the CHECKPOINT row and runs PreInvocation is not known.
const MAX_AFTER = 2;
const FORGET_BELOW = 0.75;
const POINT_RANGE = [100000, 2000000];
// Measured points only (see above), by exact model name.
const BUILT_IN = { 'gemini-4-carbon-medium': 510000 };
const MODEL_RE = /^[A-Za-z0-9._:-]{1,100}$/;

const isObj = v => v !== null && typeof v === 'object' && !Array.isArray(v);
// Rounded first, so the range holds for the number used: 999999999.5
// would round to 1e9, which the hook's checkContext refuses.
const count = v => {
  if (!Number.isFinite(v) || v < 0) return NaN;
  const r = Math.round(v);
  return r < 1e9 ? r : NaN;
};
const when = v => (Number.isFinite(v) && v > 0 && v < 1e14 ? v : 0);
const cleanModel = v => (typeof v === 'string' && MODEL_RE.test(v) ? v : '');

// The context the next model call starts from, read from the end of the
// transcript: the last model call's size (input + cache read + output), plus
// an estimate for each row written after it (a quarter of its text, capped),
// and the newest compaction when no more than MAX_AFTER model calls follow
// it. Null when there is nothing to go on, or when the tail can't be read
// within MAX_BAD_LINES and SCAN_MS.
function readContext(file, limits = {}) {
  const lim = {
    bad: 0,
    maxBad: Number.isFinite(limits.maxBad) ? limits.maxBad : MAX_BAD_LINES,
    until: performance.now() + (Number.isFinite(limits.ms) ? limits.ms : SCAN_MS),
  };
  let fd;
  let out = null;
  try {
    fd = openPlain(file, { singleLink: true });
    const size = fs.fstatSync(fd).size;
    for (const want of TAIL_SIZES) {
      const len = Math.min(want, size);
      const buf = Buffer.alloc(len);
      const got = fs.readSync(fd, buf, 0, len, size - len);
      const lines = buf.slice(0, got).toString('utf8').split('\n');
      if (len < size) lines.shift(); // cut off by the read
      // The second pass reads the first one's lines again: the count of
      // broken lines is per pass, the time is shared.
      lim.bad = 0;
      out = scan(lines, lim);
      if (out.cut) return null;
      if (out.done || len >= size) break;
    }
  } catch {
    return null;
  } finally {
    if (fd !== undefined) try { fs.closeSync(fd); } catch { /* ignore */ }
  }
  if (!out || (!out.last && !out.compact)) return null;
  const base = out.fresh ? 0 : (out.last ? out.last.tokens : 0);
  // checkContext refuses a total of 1e9 or more, so the launcher gives no
  // numbers for it either and starts no hook the hook would refuse.
  const tokens = base + out.extra;
  if (!(tokens < 1e9)) return null;
  return {
    tokens,
    base,
    model: out.model,
    compact: out.compact,
  };
}

// Newest row first. Stops at the model call before the newest compaction, or
// once more than MAX_AFTER model calls are behind it. Both passes of
// readContext share `lim`'s time limit; each counts its own broken lines.
function scan(lines, lim) {
  let last = null;
  let model = '';
  let extra = 0;
  let calls = 0;
  let compact = null;
  let fresh = false;
  for (let i = lines.length - 1; i >= 0; i--) {
    if ((i & 1023) === 0 && performance.now() > lim.until) return { cut: true };
    const line = lines[i];
    if (!line) continue;
    // Quotes inside JSON strings are escaped, so these match only real fields.
    const isCall = line.includes('"type":"PLANNER_RESPONSE"');
    const isCheck = line.includes('"type":"CHECKPOINT"');
    let o;
    try { o = JSON.parse(line); } catch {
      if (++lim.bad > lim.maxBad) return { cut: true };
      continue;
    }
    if (!isObj(o)) continue;
    if (isCall && o.type === 'PLANNER_RESPONSE') {
      const t = tokensOf(o);
      if (!t) continue;
      if (compact) {
        // The call before the compaction: the model that was compacted, and
        // how far it ran. The CHECKPOINT row's own size can be far below that
        // (482,042 against a last call of 655,984 for one Claude model).
        compact.model = cleanModel(o.model);
        compact.size = Math.max(compact.size, t.tokens);
        // With no model call since, the next one is most likely the compacted
        // model. A call since whose name the watch refuses stays unknown: it
        // is not taken for the compacted model, whose point may not be its own.
        if (!last) model = compact.model;
        return { last, model, extra, compact, fresh, done: true };
      }
      calls++;
      if (!last) { last = t; model = cleanModel(o.model); }
      if (calls > MAX_AFTER) return { last, model, extra, compact: null, fresh: false, done: true };
      continue;
    }
    if (isCheck && o.type === 'CHECKPOINT' && o.source === 'SYSTEM' && typeof o.content === 'string' && o.content.startsWith(COMPACT_PREFIX)) {
      // An older compaction behind the newest one, with no model call
      // between them, is skipped: the newest one is the one to record.
      if (compact) continue;
      const step = count(o.step_index);
      const t = tokensOf(o);
      if (!Number.isFinite(step)) continue;
      compact = { step, size: t ? t.tokens - t.out : 0, after: calls, model: '' };
      // No model call since: the next one starts from the compaction's
      // summary, not from the call before it.
      if (!last) fresh = true;
      continue;
    }
    if (!last && !compact) {
      const text = typeof o.content === 'string' ? o.content : '';
      extra += Math.min(MAX_EXTRA, Math.ceil(text.length / 4));
    }
  }
  return { last, model, extra, compact, fresh, done: false };
}

function tokensOf(o) {
  const input = count(o.input_tokens);
  const cache = Number.isFinite(o.cache_read_tokens) ? count(o.cache_read_tokens) : 0;
  const out = Number.isFinite(o.output_tokens) ? count(o.output_tokens) : 0;
  if (!Number.isFinite(input) || !Number.isFinite(cache) || !Number.isFinite(out)) return null;
  const tokens = input + cache + out;
  // A call's count stays in the range checkContext keeps; readContext checks
  // the total with the rows after it again.
  return tokens > 0 && tokens < 1e9 ? { tokens, out } : null;
}

// The compaction point for a model: .jbmem.json first, then a measured one,
// then this conversation's own last compaction.
function pointFor(model, cfg, learned) {
  const m = cleanModel(model);
  if (!m) return 0;
  const own = cfg && isObj(cfg.points) && Object.prototype.hasOwnProperty.call(cfg.points, m) ? count(cfg.points[m]) : NaN;
  if (own > 0) return own;
  if (Object.prototype.hasOwnProperty.call(BUILT_IN, m)) return BUILT_IN[m];
  if (isObj(learned) && learned.model === m) {
    const s = count(learned.size);
    if (s >= POINT_RANGE[0] && s <= POINT_RANGE[1]) return s;
  }
  return 0;
}

// The launcher's numbers, checked again in the sandboxed hook.
function checkContext(c) {
  if (!isObj(c)) return null;
  const tokens = count(c.tokens);
  const base = count(c.base);
  if (!Number.isFinite(tokens) || !Number.isFinite(base)) return null;
  let compact = null;
  if (isObj(c.compact)) {
    const step = count(c.compact.step);
    const size = count(c.compact.size);
    const after = count(c.compact.after);
    if (Number.isFinite(step) && Number.isFinite(size) && Number.isFinite(after)) compact = { step, size, after, model: cleanModel(c.compact.model) };
  }
  return { tokens, base, model: cleanModel(c.model), compact };
}

// The new state for this session's record (rec.agyWatch), whether to ask
// for a checkpoint, and whether to hand the handoff back after a compaction.
//   - A compaction newer than the one recorded starts the steps over, keeps
//     how far the compacted model ran as its point when nothing else gives
//     one, and hands the handoff back when no more than MAX_AFTER model calls
//     came after it.
//   - It asks at the first step it reaches, and again at a later step only
//     while this session has not written the handoff since the first request
//     (rec.lastWrite).
//   - Below 75% of the point the steps start over. A point bigger than the
//     biggest one asked under (another model) starts them over only once the
//     context reaches one of its steps, and until then its 75% line is the
//     saved point's, as in the Claude Code copy (RS-H-flipwipe): a switch to
//     a model with a bigger point and back asks nothing again.
// Pure: no clock, no files.
const STATE_KEYS = new Set(['compactStep', 'level', 'firstAt', 'point', 'done']);
// The saved state is data from a file: only the watch's own fields, as plain
// values, are kept, so nothing deep reaches JSON.stringify (Node 22 throws on
// a value nested a few thousand levels). `dirty` when anything was dropped,
// so the cleaned state is saved.
function cleanPrev(prev) {
  if (!isObj(prev)) return { p: {}, dirty: prev !== undefined && prev !== null };
  const p = {};
  let dirty = false;
  for (const k of Object.keys(prev)) {
    const v = prev[k];
    if (k === 'learned') {
      if (isObj(v) && typeof v.model === 'string' && typeof v.size === 'number') {
        p.learned = { model: v.model, size: v.size };
        if (Object.keys(v).length !== 2) dirty = true;
      } else dirty = true;
    } else if (STATE_KEYS.has(k) && (v === null || ['number', 'string', 'boolean'].includes(typeof v))) p[k] = v;
    else dirty = true;
  }
  return { p, dirty };
}

function decide(prev, rec, ctx, cfg, now) {
  const { p, dirty } = cleanPrev(prev);
  let w = { ...p };
  let reinject = false;
  const c = ctx.compact;
  const doneStep = Number.isFinite(count(w.compactStep)) ? count(w.compactStep) : -1;
  // A step other than the recorded one is a new compaction, below it too: scan
  // gives only the newest compaction, within MAX_AFTER calls, so the same one
  // is not seen as new twice, and a forged huge step_index can't hold back
  // the hand-back of a real compaction after it.
  if (c && c.step !== doneStep) {
    // Only the model that was compacted ran that far. When the call before the
    // compaction is beyond the tail, its model is not known and the size is
    // the CHECKPOINT row's own, which can be far below the point: no point is
    // learned then, and an earlier learned one stays.
    const by = cleanModel(c.model);
    const learned = by && c.size >= POINT_RANGE[0] && c.size <= POINT_RANGE[1]
      ? { model: by, size: c.size }
      : (isObj(w.learned) ? w.learned : null);
    w = { compactStep: c.step };
    if (learned) w.learned = learned;
    reinject = c.after <= MAX_AFTER;
  }
  const on = !!(cfg && cfg.on);
  const point = on ? pointFor(ctx.model, cfg, w.learned) : 0;
  let ask = null;
  if (point > 0) {
    const steps = Array.isArray(cfg.steps) ? cfg.steps : [];
    const level = steps.filter(s => ctx.tokens >= point * s / 100).length;
    const saved = count(w.point);
    const known = saved > 0;
    const asked = count(w.level) > 0;
    const grown = asked && !(known && point <= saved);
    const ref = grown && known ? saved : point;
    if (asked && ((grown && level) || ctx.tokens < ref * FORGET_BELOW)) {
      const keep = {};
      if ('compactStep' in w) keep.compactStep = w.compactStep;
      if ('learned' in w) keep.learned = w.learned;
      w = keep;
    }
    const firstAt = when(w.firstAt);
    if (count(w.level) > 0 && !w.done && firstAt > 0 && when(rec && rec.lastWrite) > firstAt) w.done = true;
    const had = count(w.level) || 0;
    if (level && !w.done && level > had) {
      ask = { repeat: had > 0, level };
      w.level = level;
      w.firstAt = firstAt > 0 ? firstAt : now;
      // The biggest point asked under, so a flip back to it later does not
      // start the steps over again.
      w.point = Math.max(point, count(w.point) || 0);
    }
  }
  return { w, ask, reinject, point, changed: dirty || JSON.stringify(w) !== JSON.stringify(p) };
}

module.exports = { readContext, decide, pointFor, checkContext, BUILT_IN, MAX_AFTER, MAX_BAD_LINES, POINT_RANGE, COMPACT_PREFIX };

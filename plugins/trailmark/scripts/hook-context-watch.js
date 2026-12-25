#!/usr/bin/env node
// PostToolUse and UserPromptSubmit hook: ask Claude to run the checkpoint
// skill before Claude Code's auto-compaction summarizes the session, so its
// decisions and next steps are in handoff.md first.
//
// The launcher (trailmark.js) reads the session's context size from its
// transcript, works out the auto-compact window, and starts this script only
// once the size could be past a step; it passes the numbers in JBMEM_GIT
// (context). This script reads .jbmem.json, decides, and keeps its state in
// this session's record of .jbmem-state.json, under the lock:
//   - Steps are percentages of the compaction point (the window less the
//     reserve, or the percentage override), never of the window: Claude Code
//     compacts a fixed amount below it.
//   - It asks at the first step it reaches, and again at a later step only
//     while this session has not written the handoff since the first request
//     (rec.lastWrite, as the milestone hints use it).
//   - It starts over after a compaction, or when the context has shrunk by a
//     fifth from the last size seen, or fell below 75% of the compaction point
//     (the launcher reads that from the transcript since the last request),
//     or when the compaction point grew past the biggest one it asked under
//     and the context reaches a step of the bigger point, since the steps it
//     passed were a smaller point's. Before that step the state stays as the
//     smaller point left it. A point that shrinks keeps the state: its steps
//     come sooner. Keeping the biggest point means a window that flips back
//     and forth starts the steps over only once. A saved state whose point
//     isn't a number above 0 (a file edited by hand) starts over at the next
//     step it reaches, in any window, and its 75% line is the current point's.
//     Between 75% and the first step nothing changes, so a large tool result
//     that lifts the estimate over a step and drops back asks only once.
//   - An ask made while the transcript's own size (before the estimate for
//     what came after it) is under the first step came from the estimate,
//     and is kept until the transcript itself reaches that step: the 75%
//     rule above doesn't clear it (a compaction or a shrink still does), so
//     an estimate that runs high can't ask again and again. At the first
//     step the steps start over if the handoff was written since that ask,
//     so the request that ends them is made from the real size; otherwise
//     Claude is still on it and the state carries on from there.
//   - A request ignores hints.minMinutesBetween (it is the last chance before
//     the compaction) and sets lastHintAt, so milestone hints don't follow it
//     straight away.
//
// With a window size set, the compaction point is worked out from it, as
// above. With none set ("auto" or nothing), Claude Code compacts where it
// chooses, so the point comes from what was measured (learn and pickPoint):
//   - Each automatic compaction of the main thread leaves its size in the
//     transcript. The launcher passes the ones this hook hasn't handled, and
//     each is saved once, in compactPoints of the state file, under its model
//     and the settings that left the window to Claude Code. compactPoints is
//     outside the session records, which are dropped after 14 days.
//   - autoCompact in the session's record holds the settings key seen last and
//     since when (a compaction from before that, or from before a settings
//     file last changed, is not learned: another setting may have been behind
//     it), the newest transcript entry handled, the first request to
//     checkpoint since the last compaction handled (a later one can come after
//     a compaction that ended while the hook ran), the largest size the
//     session was compacted at under that key since then (most), and a key
//     whose learned point this session passed by more than a tenth, and when.
//   - A session past a learned point normally goes by the estimate until it
//     has measured two points of its own since (docs/how-it-works.md).
//   - A compaction that the next request follows with another model is not
//     learned: a change to a smaller window may have caused it.
//   - With nothing measured, the point is an estimate (estimateWindow), and
//     both messages say so. It is at least most (above), since the session
//     did get that far.
// An automatic compaction that no request came before is logged as one
// CONTEXT_WATCH_MISSED line in the day's log, with any window.
// Normally started by trailmark.js under the sandbox.

'use strict';

const path = require('path');
const S = require('./lib/store');
const { compactPoint, KEY_RE, VERSION_RE, SKEW_MS, MAX_CUTS, cutSize, asTime, watchedFrom } = require('./lib/contextwatch');
const { plainMtime } = require('./lib/plainfile');
const { readPayload, memoryDirOrExit, emit, guard } = require('./lib/hookio');

const SHRINK = 0.8;
const FORGET_BELOW = 0.75;
// The measured points kept: this many for each key, and this many keys.
const KEEP_POINTS = 8;
const KEEP_KEYS = 20;
// How many points of its own a session past a learned point has to measure
// before learned points count for it again.
const OWN_POINTS = 2;
// How far the newest entry handled moves before it is saved with nothing else
// to save: the launcher reads the transcript back to the saved one each time.
const READ_EVERY = 5 * 60 * 1000;
// A request more than a tenth past a learned point shows that the point is
// wrong for this session. In whole numbers, so the edge is exact.
const passed = (base, point) => 10 * base > 11 * point;

const isObj = v => v !== null && typeof v === 'object' && !Array.isArray(v);
const count = v => (Number.isFinite(v) && v >= 0 && v < 1e9 ? Math.round(v) : NaN);
// A time in ms since 1970, or 0.
const when = asTime;
const keyOf = v => (typeof v === 'string' && KEY_RE.test(v) ? v : '');
const version = v => (typeof v === 'string' && VERSION_RE.test(v) ? v : '');

// The launcher's numbers, checked: anything else ends the hook silently.
function contextFacts() {
  let c;
  try { c = JSON.parse(process.env.JBMEM_GIT || '').context; } catch { return null; }
  if (!isObj(c)) return null;
  const out = { tokens: count(c.tokens), base: count(c.base), win: count(c.win), pct: Number.isFinite(c.pct) && c.pct >= 0 && c.pct <= 100 ? c.pct : 0 };
  if (!(out.tokens > 0) || !(out.base > 0) || !(out.win >= 100000) || out.win > 1000000) return null;
  const s = isObj(c.since) ? c.since : null;
  out.since = s ? { min: count(s.min), boundary: s.boundary === true, reached: s.reached === true } : null;
  out.seenAt = when(c.seenAt);
  out.auto = c.auto === true;
  out.key = out.auto ? keyOf(c.key) : '';
  out.version = version(c.version);
  out.last = when(c.last);
  out.requestAt = when(c.requestAt);
  out.settingsAt = when(c.settingsAt);
  out.cap = count(c.cap) > 0 ? count(c.cap) : 0;
  out.cuts = (Array.isArray(c.cuts) ? c.cuts.slice(-MAX_CUTS) : []).filter(x => isObj(x) && when(x.at))
    .map(x => ({ at: x.at, size: cutSize(x.size), auto: x.auto === true && cutSize(x.size) > 0, version: version(x.version), key: keyOf(x.key), switched: x.switched === true }));
  return out;
}

// The saved points, checked: the state file is data. Under each usable key,
// the usable points, newest first; a point from the future is dropped, or it
// would stay the newest for good.
function cleanPoints(saved, now) {
  const out = new Map();
  if (!isObj(saved)) return out;
  for (const key of Object.keys(saved).filter(keyOf).slice(0, 10 * KEEP_KEYS)) {
    if (!Array.isArray(saved[key])) continue;
    const list = saved[key].slice(0, 10 * KEEP_POINTS)
      .filter(p => isObj(p) && cutSize(p.size) && when(p.at) && p.at <= now + SKEW_MS)
      .map(p => ({ size: p.size, at: p.at, version: version(p.version), session: S.cleanSession(p.session) }));
    if (list.length) out.set(key, list.sort((a, b) => b.at - a.at));
  }
  return out;
}

// The point to go by, from one key's points: this session's first, then those
// from the same Claude Code version, then the others, each newest first. The
// median of the first three, or the lower of two, so one that lies far off
// among three doesn't decide. The size is the point itself: no reserve comes
// off it. 0 with none.
function pickPoint(list, session, ver) {
  const rank = p => (session && p.session === session ? 0 : ver && p.version === ver ? 1 : 2);
  const first = list.slice().sort((a, b) => rank(a) - rank(b) || b.at - a.at).slice(0, 3).map(p => p.size).sort((a, b) => a - b);
  return first.length ? first[(first.length - 1) >> 1] : 0;
}

// Handles the compactions the launcher found. Pure, and run twice as decide
// is. rec: this session's record; saved: compactPoints of the state file;
// since: compactions from before this time are not learned from or logged as
// missed, but count for the largest size (main). Returns the new autoCompact,
// the points to save (null when none is new), the learned point to go by (0:
// none), the least an estimate may be, the missed compactions, and whether
// anything has to be saved.
function learn(rec, saved, ctx, { session, since = 0, now }) {
  const old = isObj(rec) && isObj(rec.autoCompact) ? rec.autoCompact : {};
  const from = watchedFrom(rec, now);
  // A time from the future (a clock set back since, or a file edited by hand)
  // counts as missing, or nothing would be learned until the clock got there.
  const past = v => (when(v) <= now + SKEW_MS ? when(v) : 0);
  const a = { key: keyOf(old.key), since: past(old.since), read: from.at, asked: past(old.asked), over: keyOf(old.over), overAt: past(old.overAt), most: cutSize(old.most) };
  // Since when the settings are known: when this hook first saw them, or when a
  // settings file last changed if that is later, since a size set and taken
  // out again while the launcher left early was never seen here. (One that
  // went with its whole file leaves no time to see.)
  const known = Math.max(a.since, past(ctx.settingsAt));
  const points = cleanPoints(saved, now);
  const missed = [];
  let handled = 0;
  let added = false;
  // The first look at a session that was asked before this was kept: that
  // request counts, and with its state possibly cleared since, a compaction
  // before this look can't be told to be missed.
  const before = isObj(rec) && rec.contextWatch !== undefined;
  if (!from.handled && isObj(rec) && isObj(rec.contextWatch)) a.asked = past(rec.contextWatch.firstAt);
  for (const c of ctx.cuts) {
    if (!from.at || c.at <= from.at || c.at > now + SKEW_MS) continue;
    handled++;
    const ours = Boolean(c.key && c.key === a.key && a.since && c.at >= known);
    if (ours) a.most = Math.max(a.most, c.size);
    if (c.auto && c.at >= since) {
      if (ours && !c.switched) {
        const list = points.get(c.key) || [];
        if (!list.some(p => p.at === c.at && p.size === c.size)) {
          list.push({ size: c.size, at: c.at, version: c.version, session });
          points.set(c.key, list.sort((x, y) => y.at - x.at));
          added = true;
        }
      }
      if (!(a.asked && a.asked <= c.at) && (from.handled || !before)) missed.push({ size: c.size, at: c.at });
    }
    if (a.asked <= c.at) a.asked = 0;
    a.read = Math.max(a.read, c.at);
  }
  let changed = handled > 0 || !from.handled;
  if (ctx.last <= now + SKEW_MS) a.read = Math.max(a.read, ctx.last);
  if (!a.read) a.read = now;
  if (a.read - from.at >= READ_EVERY) changed = true;
  if (a.key !== ctx.key || !a.since) {
    a.key = ctx.key;
    a.since = now;
    a.most = 0;
    changed = true;
  }
  // The transcript's model name doesn't show a 1M context chosen with [1m], so
  // one key can hold points of two windows. A point bigger than the window this
  // session can be shown to have is another window's. The last request shows it
  // (ctx.cap), and so does a point this session measured itself.
  const saves = points.get(ctx.key) || [];
  const bigger = p => ctx.cap > 0 && p.size > ctx.cap;
  const fits = saves.some(p => bigger(p) && session && p.session === session) ? saves : saves.filter(p => !bigger(p));
  if (ctx.key && a.over === ctx.key && session && saves.filter(p => p.session === session && p.at > a.overAt).length >= OWN_POINTS) {
    a.over = '';
    a.overAt = 0;
    changed = true;
  }
  let point = ctx.key ? pickPoint(fits, session, ctx.version) : 0;
  if (point && passed(ctx.base, point)) {
    // Until the session has measured points of its own since, unless the
    // request may be from before the current settings: then only until the
    // next one shows more.
    if (ctx.requestAt >= Math.max(a.since, known) && a.over !== ctx.key) {
      a.over = ctx.key;
      a.overAt = ctx.requestAt;
      changed = true;
    }
    point = 0;
  }
  if (ctx.key && a.over === ctx.key) point = 0;
  const newest = [...points].sort((x, y) => y[1][0].at - x[1][0].at).slice(0, KEEP_KEYS).map(([key, list]) => [key, list.slice(0, KEEP_POINTS)]);
  return { a, points: added ? Object.fromEntries(newest) : null, point, least: ctx.key ? a.most : 0, missed, changed };
}

// The new state for this session's record and whether to ask. Pure: run once
// on a plain read (most runs change nothing and write nothing), then again
// under the lock.
function decide(prev, rec, ctx, cfg, now) {
  let w = isObj(prev) ? { ...prev } : {};
  // ctx.point: a learned point (learn), which is where it compacts. ctx.least:
  // the least an estimate may be.
  const point = ctx.point > 0 ? ctx.point : Math.max(compactPoint(ctx.win, cfg.reserve, ctx.pct), ctx.least || 0);
  const level = cfg.steps.filter(s => ctx.tokens >= point * s / 100).length;
  const seen = count(w.seen);
  const pt = Math.round(point);
  // A point bigger than the saved one starts the steps over only once it has
  // a step to ask. Until then the state stays as the smaller point left it,
  // and the 75% line and the first step below are that point's: clearing it
  // here made every flip back to the smaller window ask the first request
  // again (RS-H-flipwipe).
  // A saved state always has the point it asked under. One without a usable
  // point (a file edited by hand) counts as a smaller point's, measured from
  // the current one: left as it was, its level would stand whatever the
  // window became (RS-H-nopoint).
  const saved = count(w.point);
  const known = saved > 0;
  const grown = Boolean(w.level) && !(known && pt <= saved);
  const ref = grown && known ? saved : point;
  const line = ref * FORGET_BELOW;
  const first = cfg.steps.length ? ref * Math.min(...cfg.steps) / 100 : Infinity;
  // Start over: a compaction since the last request, a shrink, a fall below
  // 75% of the compaction point, a compaction point bigger than any asked
  // under once the context reaches one of its steps, or a transcript that
  // couldn't be read back that far (asking once more is the safe side).
  // The launcher passes `since` only when the record it read had a seenAt, so
  // a state that has one with no `since` here was saved after that read: two
  // hooks ran at once (parallel tool calls) and the other one asked. Its state
  // stands, or the same first request would go out twice (RS:638). A saved
  // seenAt newer than the one the launcher read says the same when there is a
  // `since`: it was measured from that older point (RS-H-samesince).
  const crossed = ctx.since ? ctx.seenAt > 0 && when(w.seenAt) > ctx.seenAt : when(w.seenAt) > 0;
  // `now` was read before the lock, so a hook behind a sibling can hold an
  // older clock than the saved state. What it saves still has to be newer, or
  // a third hook that read the sibling's seenAt couldn't tell it was crossed.
  const stamp = crossed ? Math.max(now, when(w.seenAt) + 1) : now;
  // A bigger point is measured against the saved one, not against what the
  // launcher read, so it holds whichever hook saved first. It starts over
  // only to ask, behind a sibling or not: with nothing to ask it would just
  // wipe what was saved, and the next hook would ask the same thing again.
  if (grown && level) w = {};
  else if (w.level && !crossed) {
    const s = ctx.since;
    const low = Math.min(ctx.base, s && Number.isFinite(s.min) ? s.min : Infinity);
    if (!s || s.boundary || !s.reached || (seen > 0 && low < seen * SHRINK)) w = {};
    else if (seen > 0 && seen < first) {
      // Asked from an estimate: kept until the transcript reaches the first
      // step; there, start over if the handoff was written since, else carry
      // on from here (seenAt too, so the launcher reads on from now).
      if (ctx.base >= first) w = when(rec && rec.lastWrite) > when(w.firstAt) ? {} : { ...w, seen: ctx.base, seenAt: now };
    } else if (low < line) w = {};
  }
  const firstAt = when(w.firstAt);
  if (w.level && !w.done && firstAt > 0 && when(rec && rec.lastWrite) > firstAt) w.done = true;
  if (!level || w.done || level <= (count(w.level) || 0)) {
    return { w, ask: null, point, changed: JSON.stringify(w) !== JSON.stringify(isObj(prev) ? prev : {}) };
  }
  const repeat = count(w.level) > 0;
  // The biggest point asked under: a smaller one kept here would let the next
  // flip back to the bigger window start the steps over again.
  const keep = Math.max(pt, count(w.point) || 0);
  return { w: { level, firstAt: firstAt > 0 ? firstAt : now, seen: ctx.base, seenAt: stamp, point: keep }, ask: { repeat, level }, point, changed: true };
}

const k = n => `${Math.round(n / 1000)}k`;

function main() {
  const payload = readPayload();
  const event = payload.hook_event_name === 'UserPromptSubmit' ? 'UserPromptSubmit' : 'PostToolUse';
  if (payload.agent_id || payload.agent_type) return;
  const session = S.cleanSession(payload.session_id);
  if (!session) return;
  const ctx = contextFacts();
  if (!ctx) return;
  const { dir } = memoryDirOrExit(payload);
  const cfg = S.loadConfig(dir).contextWatch;
  if (!cfg.on) return;
  const now = Date.now();
  // The watch may have been off until .jbmem.json last changed, so a
  // compaction from before that is not learned from or logged as missed. A
  // file dated in the future says nothing.
  const changedAt = when(plainMtime(path.join(dir, S.MARKER)));
  const since = changedAt <= now + SKEW_MS ? changedAt : 0;
  const step = (state, rec) => {
    const l = learn(rec, state.compactPoints, ctx, { session, since, now });
    return { l, d: decide(rec && rec.contextWatch, rec, { ...ctx, point: l.point, least: l.least }, cfg, now) };
  };
  const state0 = S.readState(dir);
  const first = step(state0, (isObj(state0.sessions) && state0.sessions[session]) || null);
  if (!first.l.changed && !first.d.changed) return;
  let out = null;
  try {
    out = S.updateState(dir, session, (state, rec) => {
      const { l, d } = step(state, rec);
      if (d.changed) rec.contextWatch = d.w;
      if (d.ask) { rec.lastHintAt = now; l.a.asked = l.a.asked || now; }
      rec.autoCompact = l.a;
      if (l.points) state.compactPoints = l.points;
      return { ...d, estimate: ctx.auto && !l.point, missed: l.missed };
    });
  } catch (e) {
    if (e && e.code === 'ERR_ACCESS_DENIED') throw e;
    return; // busy or unreadable state: no request, so none is counted
  }
  if (!out) return;
  // One line for each, numbers only (S.note adds the session's short ID): its
  // size, and how long ago it was.
  for (const m of out.missed) {
    try { S.note(dir, `CONTEXT_WATCH_MISSED tokens=${m.size} minutes_ago=${Math.max(0, Math.round((now - m.at) / 60000))}`, session); } catch (e) { if (e && e.code === 'ERR_ACCESS_DENIED') throw e; }
  }
  if (!out.ask) return;
  const again = out.ask.repeat ? ' This session has not written the handoff since the first request.' : '';
  const at = `${k(out.point)}${out.estimate ? ' (estimate, not measured)' : ''}`;
  emit({
    systemMessage: `[trailmark] Context about ${k(ctx.tokens)} tokens, auto-compaction near ${at}: asked Claude to checkpoint first.`,
    hookSpecificOutput: {
      hookEventName: event,
      additionalContext: `[trailmark] This session's context is about ${k(ctx.tokens)} tokens, and Claude Code auto-compacts it at about ${at}.${again} Run the ${S.CHECKPOINT_SKILL} skill now, so this session's decisions and next steps are in the handoff before the compaction summarizes them. A step that is about to finish may finish first, but start no long operation before the checkpoint. ${S.SKILL_RULE}`,
    },
  });
}

if (require.main === module) guard(main);

module.exports = { decide, contextFacts, learn, pickPoint, cleanPoints, KEEP_POINTS, KEEP_KEYS };

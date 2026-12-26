// A linked worktree's entry in its repo, and what this memory folder knows
// of it. The same file in all three copies.
//
// A repo's list of worktrees (.git/worktrees) is the repo's own word, except
// that `git worktree repair` rewrites an entry for whatever folder's .git
// names it, a copied or unpacked one included, and says nothing of memory.
// So the state file keeps where each entry pointed when a session started
// there. An entry that points somewhere else now, or one never seen here
// that was rewritten after it was made (gitbin.js, ownedRoot), opens nothing
// until the user confirms it from the main checkout (confirm).
//
// It runs in the launcher, before the sandbox.
'use strict';

const fs = require('fs');
const path = require('path');
const P = require('./paths');
const { worktreeOf, notThere } = require('./gitbin');
const S = require('./store');

const LAUNCHER = path.join(__dirname, '..', 'trailmark.js');

// The entry (its full path) with the folder it now has. Entries of the same
// repo that are gone (git worktree remove, prune) go too: git makes a new
// one under an old name only for `git worktree add`.
function put(state, wt) {
  const old = state.worktrees && typeof state.worktrees === 'object' && !Array.isArray(state.worktrees) ? state.worktrees : {};
  const all = path.dirname(wt.entry);
  const gone = (k) => { try { fs.lstatSync(k); return false; } catch (e) { return notThere(e, k); } };
  state.worktrees = Object.fromEntries(Object.entries(old).filter(([k]) => k !== wt.entry && !(path.dirname(k) === all && gone(k))));
  state.worktrees[wt.entry] = wt.path;
}

// Session start in a worktree: remember where its entry points. A busy
// memory folder is left for the next start.
function remember(loc) {
  if (!loc.worktree || P.knownWorktree(loc.dir, loc.worktree.entry) === loc.worktree.path) return;
  try { S.updateState(loc.dir, '', (state) => put(state, loc.worktree), { waitMs: 300 }); } catch { /* the next start */ }
}

const command = () => {
  const l = S.usablePath(LAUNCHER);
  return l ? `node "${l}" confirm-worktree` : 'the confirm-worktree command of the trailmark.js in trailmark\'s install folder';
};

// Why the memory of the repo that this folder's .git names isn't used here,
// and what to do, on one line; '' when that repo isn't set up. Fixed text:
// the folder, its name and the repo it names may all come from someone else,
// so no path is in it but the launcher's.
function refusal(loc) {
  const r = loc && loc.refused;
  if (!r) return '';
  const dir = P.memoryDirOf(r.root).dir;
  if (P.samePath(dir, loc.dir) || !S.isEnabled(dir)) return '';
  const why = r.listed
    ? 'that repo\'s entry for this worktree was changed after it was made or last used (git worktree move and repair do that)'
    : 'that repo doesn\'t list this folder as its worktree';
  const first = r.listed ? '' : 'run git worktree repair with this folder\'s full path, then ';
  return `[trailmark] This folder's .git names a repo that has Trailmark memory, but ${why}, so that memory is not read or written here. If the user moved this worktree here: in that repo's main checkout, ${first}run ${command()} with this folder's full path, which lets sessions here read and write that memory. If the user didn't, or doesn't know, do neither: the folder may be someone else's. That is the user's decision, so ask first.`;
}

const shown = (p) => S.escapeTags(S.fieldText(p, 400));

// confirm-worktree <full path>, run from the main checkout. Returns the
// exit code.
function confirm(args, cwd) {
  const no = (t) => { process.stderr.write(`trailmark: ${t} Nothing was changed.\n`); return 1; };
  const names = args.filter(a => !a.startsWith('--session='));
  if (names.length !== 1 || names[0].startsWith('-') || !path.isAbsolute(names[0])) {
    return no('confirm-worktree takes the full path of one worktree, in quotes. It lets sessions in that folder read and write this repo\'s memory.');
  }
  // The folder's own word is no use here, so not from the folder itself:
  // the root has to be the one this folder is in, not one its .git names.
  const seen = {};
  const root = P.repoRoot(cwd, undefined, undefined, { seen });
  let main = false;
  try { main = fs.lstatSync(path.join(root, '.git')).isDirectory(); } catch { main = false; }
  if (seen.worktree || seen.refused || !main) return no('run confirm-worktree from the main checkout of the repo whose memory it opens, not from a worktree or from the folder it names.');
  const dir = P.memoryDirOf(root).dir;
  if (!S.isEnabled(dir)) return no('this repo is not set up for Trailmark, so there is no memory to open.');
  const wt = worktreeOf(cwd, root, names[0]);
  if (!wt) return no(`this repo doesn't list ${shown(names[0])} as a worktree. If you moved the worktree there yourself, run git worktree repair with that path here first, then this command again.`);
  try { S.updateState(dir, '', (state) => put(state, wt)); } catch (e) {
    return no(`the memory folder's state file could not be saved (${(e && e.code) || 'error'}).`);
  }
  console.log(`Confirmed: sessions in ${shown(wt.path)} now read and write the memory of ${shown(root)} (its handoff, notes and parked work). To end that, remove the worktree with git worktree remove.`);
  return 0;
}

module.exports = { remember, refusal, confirm };

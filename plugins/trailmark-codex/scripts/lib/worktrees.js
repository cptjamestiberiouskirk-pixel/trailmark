// The line for a folder whose .git names a repo that doesn't confirm it
// (gitbin.js, ownedRoot). The same file in all three copies.
//
// A repo's list of worktrees (.git/worktrees) is the repo's own word, except
// that `git worktree repair` rewrites an entry for whatever folder's .git
// names it, a copied or unpacked one included. So an entry counts only as
// `git worktree add` made it, and nothing here can say otherwise for it: a
// command that did could be run by the session it is meant to keep out.
//
// It runs in the launcher, before the sandbox.
'use strict';

const P = require('./paths');
const S = require('./store');

// Why the memory of the repo that this folder's .git names isn't used here,
// and what to do, on one line; '' when that repo isn't set up. loc:
// findMemoryDir's answer for the folder; used: the memory folder the session
// uses, where that is another one. Fixed text: the folder, its name and the
// repo it names may all come from someone else, so no path is in it.
function refusal(loc, used) {
  const r = loc && loc.refused;
  if (!r) return '';
  const dir = P.memoryDirOf(r.root).dir;
  if (P.samePath(dir, loc.dir) || (used && P.samePath(dir, used)) || !S.isEnabled(dir)) return '';
  const why = r.listed
    ? 'that repo\'s entry for this worktree isn\'t as git worktree add made it (git worktree move and repair change it, and so does a copy)'
    : 'that repo doesn\'t list this folder as its worktree';
  const first = r.listed ? '' : ' (git removes one that was moved by hand only after git worktree repair with its full path)';
  return `[trailmark] This folder's .git names a repo that has Trailmark memory, but ${why}, so that memory is not read or written here. If this is the user's own worktree of that repo, it uses that memory again once it is removed with git worktree remove and added again with git worktree add, in that repo's main checkout${first}. Uncommitted work in it has to be committed first. If the user didn't make this worktree, or doesn't know, leave it: the folder may be someone else's. That is the user's decision, so ask first.`;
}

module.exports = { refusal };

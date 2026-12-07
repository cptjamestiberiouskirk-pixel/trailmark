#!/usr/bin/env bash
# install.sh -- installs trailmark for Claude Code, Codex and Antigravity, or
# any one or two of them, on macOS or Linux, from this release folder. None of
# the three needs another one installed.
#
# Which tools: the ones named with --claude, --codex and --antigravity. With
# none named, each tool whose command (claude, codex, agy) is on PATH.
#
# What it does, in order. It stops at the first step that fails and says why.
#   1. Leaves out PATH entries that aren't absolute folders (".", empty,
#      relative) for this run and says so. Checks Node (present, and not
#      older than its line's October 2026 security release), git and the
#      command of each tool.
#   2. Checks this folder and the folders above it: the hooks are loaded from
#      here, so write access for other users or a shared group, another owner
#      above it, or a link inside it is refused.
#   3. Runs the sandbox check (Node's permission model on this machine) of
#      each tool's copy of trailmark.
#   4. Claude Code: refuses if trailmark is already installed from another
#      marketplace, if jb-memory (its old name) is installed, or if a
#      marketplace named trailmark-claude points at another folder, since two
#      copies would each run the hooks (--repoint allows the last case); then
#      claude plugin validate. Antigravity: agy plugin validate --strict, and an
#      earlier install of trailmark-antigravity is left as it is (a stop when
#      --antigravity was named, a warning when agy was only found on PATH).
#   5. Claude Code: claude plugin marketplace add <this folder>, claude plugin
#      install trailmark@trailmark-claude (user scope). trailmark@trailmark,
#      the id up to 0.6.3, is moved first when it is installed at user scope:
#      uninstalled, its marketplace (trailmark) removed, and after the install
#      its copy left in Claude Code's plugin cache deleted. Turned off before,
#      it is turned off again after.
#   6. Codex: codex plugin marketplace add <this folder>. Installing in the
#      ChatGPT desktop app is a manual step; it prints what to do.
#   7. Antigravity: agy plugin install <this folder>/plugins/trailmark-antigravity.
#
# It downloads nothing, changes no file in this folder and touches no repo.
# The only settings it changes are the ones the claude, codex and agy commands
# write when a marketplace is added or removed and a plugin installed or
# uninstalled. The only files it deletes are the old copies of step 5.
#
#   ./install.sh                 install for each tool found on PATH
#   ./install.sh --claude        install for Claude Code
#   ./install.sh --codex         add the Codex marketplace
#   ./install.sh --antigravity   install for Antigravity
#                                (the three can be combined)
#   ./install.sh --check         run steps 1 to 4, change nothing
#   ./install.sh --doctor        --check for trailmark doctor (installed Antigravity ok)
#   ./install.sh --uninstall     uninstall from the tools named, or from each
#                                one found; for Claude Code under the new and
#                                the old id (memory folders are kept)
#   ./install.sh --allow-old-node  continue on a Node below the security floor
#   ./install.sh --preflight     --check for the migration script, for Claude
#                                Code: jb-memory, which it removes after these
#                                checks, doesn't count
#   ./install.sh --repoint       let an existing trailmark-claude marketplace
#                                that points elsewhere point here instead, or
#                                move trailmark@trailmark from another folder

set -u

# Programs are run by name (node, claude, codex, agy, git, find and the rest),
# so PATH keeps only absolute folders: an empty entry or "." would find a
# program in the current folder, which may be a repo. Done before anything runs.
NEWPATH=''
IFS_OLD="$IFS"; IFS=':'; set -f
for e in $PATH; do
  case "$e" in /*) NEWPATH="${NEWPATH:+$NEWPATH:}$e" ;; esac
done
set +f; IFS="$IFS_OLD"
if [ "$NEWPATH" != "$PATH" ]; then PATH_DROPPED=1; else PATH_DROPPED=0; fi
PATH="$NEWPATH"; export PATH

case "$0" in */*) SELF_DIR="${0%/*}" ;; *) SELF_DIR=. ;; esac
HERE="$(CDPATH='' cd -- "$SELF_DIR" && pwd -P)"
MKT=trailmark-claude
PLUGIN=trailmark
# The marketplace name up to 0.6.3: trailmark@trailmark is moved to the new id.
OLD_MKT=trailmark
AGY_PLUGIN=trailmark-antigravity
CLAUDE=0; CODEX=0; AGY=0; CHECK=0; UNINSTALL=0; OLDNODE=0; REPOINT=0; PREFLIGHT=0; DOCTOR=0
for a in "$@"; do
  case "$a" in
    --claude) CLAUDE=1 ;;
    --codex) CODEX=1 ;;
    --antigravity) AGY=1 ;;
    --check) CHECK=1 ;;
    --doctor) DOCTOR=1; CHECK=1 ;;
    --uninstall) UNINSTALL=1 ;;
    --allow-old-node) OLDNODE=1 ;;
    --repoint) REPOINT=1 ;;
    --preflight) PREFLIGHT=1; CHECK=1 ;;
    -h|--help) awk 'NR == 1 { next } /^#/ { sub(/^# ?/, ""); print; next } { exit }' "$0"; exit 0 ;;
    *) echo "Unknown option: $a (see --help)"; exit 2 ;;
  esac
done

step() { printf '\n=== %s\n' "$1"; }
ok()   { printf '  ok    %s\n' "$1"; }
warn() { printf '  WARN  %s\n' "$1"; }
fail() { printf '  FAIL  %s\n' "$1"; exit 1; }
have() { command -v "$1" >/dev/null 2>&1; }

# The migration's preflight is about the Claude Code plugin only.
PFDEF=0
if [ "$PREFLIGHT" = 1 ] && [ "$CLAUDE$CODEX$AGY" = 000 ]; then CLAUDE=1; PFDEF=1; fi
# No tool named: each one whose command is on PATH. For --uninstall, Codex
# also counts when its config.toml is there (the ChatGPT app without the CLI).
# HOME can be unset (set -u): then only CODEX_HOME names the file.
if [ -n "${CODEX_HOME:-}" ]; then CODEX_CFG="$CODEX_HOME/config.toml"
elif [ -n "${HOME:-}" ]; then CODEX_CFG="$HOME/.codex/config.toml"
else CODEX_CFG=''; fi
PICKED=named
if [ "$CLAUDE$CODEX$AGY" = 000 ]; then
  PICKED=found
  have claude && CLAUDE=1
  if have codex || { [ "$UNINSTALL" = 1 ] && [ -e "$CODEX_CFG" ]; }; then CODEX=1; fi
  have agy && AGY=1
  [ "$CLAUDE$CODEX$AGY" != 000 ] || fail 'none of claude (Claude Code), codex (Codex) or agy (Antigravity) is on PATH. Install one, open a new terminal and run this again, or name the tool: --claude, --codex or --antigravity.'
fi
NAMES=''
[ "$CLAUDE" = 1 ] && NAMES="${NAMES:+$NAMES, }Claude Code"
[ "$CODEX" = 1 ] && NAMES="${NAMES:+$NAMES, }Codex"
[ "$AGY" = 1 ] && NAMES="${NAMES:+$NAMES, }Antigravity"

if [ "$UNINSTALL" = 1 ]; then
  step "Uninstall ($NAMES)"
  # Exit 2 when a step failed for a reason other than "already gone".
  RC=0
  if [ "$CLAUDE" = 1 ]; then
    if ! have claude; then warn 'claude is not on PATH, so the Claude Code plugin was left as it is.'; RC=2
    else
      # The new id, then the old one (trailmark@trailmark, up to 0.6.3).
      for M in "$MKT" "$OLD_MKT"; do
        if OUT="$(claude plugin uninstall "$PLUGIN@$M" --json 2>&1)"; then ok "uninstalled $PLUGIN@$M"
        elif printf '%s' "$OUT" | grep -Eq '"failureCode"[[:space:]]*:[[:space:]]*"not_installed"'; then ok "$PLUGIN@$M was not installed"
        else warn "claude plugin uninstall $PLUGIN@$M failed: $OUT"; RC=2; fi
        if OUT="$(claude plugin marketplace remove "$M" --json 2>&1)"; then ok "removed the marketplace $M"
        elif printf '%s' "$OUT" | grep -Eq '"failureCode"[[:space:]]*:[[:space:]]*"not_configured"'; then ok "the marketplace $M was not configured"
        else warn "claude plugin marketplace remove $M failed: $OUT"; RC=2; fi
      done
    fi
  fi
  if [ "$CODEX" = 1 ]; then
    # The ChatGPT app lists an installed plugin only through its marketplace,
    # so the marketplace stays until trailmark-codex is uninstalled there.
    # A config.toml that is there but can't be read keeps it too.
    # With HOME and CODEX_HOME both unset there is no config.toml to check.
    if [ -z "$CODEX_CFG" ]; then
      warn 'HOME and CODEX_HOME are both unset, so config.toml could not be checked and the trailmark-codex marketplace was kept.'
      RC=2
    elif [ -e "$CODEX_CFG" ] && ! [ -r "$CODEX_CFG" ]; then
      warn "$CODEX_CFG can't be read, so the trailmark-codex marketplace was kept: if trailmark-codex is installed, the ChatGPT app shows it only through that marketplace."
      RC=2
    elif [ -f "$CODEX_CFG" ] && grep -Eq '^[[:space:]]*\[[[:space:]]*plugins[[:space:]]*\.[[:space:]]*"trailmark-codex@' "$CODEX_CFG"; then
      warn 'trailmark-codex is still installed in the ChatGPT app. Uninstall it there first (Plugins), then run this again to remove its marketplace: the app shows it only through that marketplace.'
      RC=2
    elif have codex; then
      if OUT="$(codex plugin marketplace remove trailmark-codex 2>&1)"; then ok 'removed the trailmark-codex marketplace from Codex'
      elif printf '%s' "$OUT" | grep -Eqi 'not configured|not found|no such marketplace'; then ok 'the trailmark-codex marketplace was not added in Codex'
      else warn "codex plugin marketplace remove trailmark-codex failed: $OUT"; RC=2; fi
    else
      warn 'codex is not on PATH. Remove the trailmark-codex marketplace in the ChatGPT app (Plugins).'
    fi
  fi
  if [ "$AGY" = 1 ]; then
    if ! have agy; then warn 'agy is not on PATH, so the Antigravity plugin was left as it is.'; RC=2
    elif ! AL="$(agy plugin list --json 2>/dev/null)" || ! AW="$(printf '%s' "$AL" | node "$HERE/tools/install-check.js" agy-installed)"; then
      warn 'agy plugin list --json could not be read, so the Antigravity plugin was left as it is.'; RC=2
    elif [ -z "$AW" ]; then ok "$AGY_PLUGIN was not installed in Antigravity"
    elif OUT="$(agy plugin uninstall "$AGY_PLUGIN" 2>&1)"; then ok "uninstalled $AGY_PLUGIN from Antigravity"
    else warn "agy plugin uninstall $AGY_PLUGIN failed: $OUT"; RC=2; fi
  fi
  echo
  echo 'Done. The memory folders (~/.claude/projects/<repo>/memory) were kept; each repo'"'"'s'
  echo 'handoff and logs stay there. Delete .jbmem.json in one to stop using it.'
  exit "$RC"
fi

# A tool's command, found through an absolute PATH folder.
tool_path() {
  case "$(command -v "$1")" in
    /*) ;;
    *) fail "$1 is found as $(command -v "$1"), through a PATH entry that isn't an absolute folder. Remove that entry from PATH, then run this again." ;;
  esac
}

if [ "$PFDEF" = 1 ]; then step "Check the tools (for $NAMES; the --preflight default)"
else step "Check the tools (for $NAMES; tools $PICKED)"; fi
if [ "$PATH_DROPPED" = 1 ]; then warn 'PATH holds an empty entry, "." or a relative folder, so programs named by bare name can be found in the current folder (a repo). This run left those entries out (so a program found only through one counts as missing); remove them from PATH, since every hook starts node by name.'; fi
command -v node >/dev/null 2>&1 || fail 'node is not on PATH. Install the Node.js LTS (24.22.1 or later), open a new terminal and run this again.'
# Before node runs at all: with "." or an empty entry in PATH, the node found
# could be one in the current folder (a repo).
case "$(command -v node)" in
  /*) ;;
  *) fail "node is found as $(command -v node), through a PATH entry that isn't an absolute folder (\".\" or empty). Remove that entry from PATH, then run this again." ;;
esac
NODEV="$(node -p 'process.version' 2>/dev/null)" || fail 'node did not run.'
CHECK_JS="$HERE/tools/install-check.js"
ADVICE="$(node "$CHECK_JS" node-advice 2>/dev/null)" || fail 'could not run tools/install-check.js; is this the release folder?'
if [ -n "$ADVICE" ]; then
  if [ "$OLDNODE" = 1 ]; then warn "$ADVICE (continuing: --allow-old-node)"; else fail "$ADVICE Or run again with --allow-old-node."; fi
else ok "node $NODEV ($(command -v node))"; fi
case "$(command -v node)" in
  "$HERE"/*) fail 'the node on PATH is inside this folder. Use the installed Node.' ;;
esac
if command -v git >/dev/null 2>&1; then ok "$(git --version)"; else warn 'git is not on PATH. trailmark works, but logs no commits and shows no branch until it is.'; fi
if [ "$CLAUDE" = 1 ]; then
  have claude || fail 'claude is not on PATH. Install Claude Code first, or leave out --claude.'
  tool_path claude
  CV="$(claude --version 2>/dev/null | head -n1)"
  ok "claude $CV"
  node -e '
const m=/(\d+)\.(\d+)\.(\d+)/.exec(process.argv[1]||""); if(!m) process.exit(0);
const v=[+m[1],+m[2],+m[3]], f=[2,1,304];
for (let i=0;i<3;i++){ if(v[i]!==f[i]){ process.exit(v[i]<f[i]?1:0);} }' "$CV" \
    || warn 'this Claude Code is older than 2.1.304, the oldest version tested. Hooks need command hooks with args and if; update Claude Code if the [trailmark] line never appears.'
fi
if [ "$CODEX" = 1 ]; then
  if have codex; then tool_path codex; ok "codex $(codex --version 2>/dev/null | head -n1)"
  else warn 'codex is not on PATH. The checks still run; add the marketplace from the ChatGPT app (MANUAL.md, "Codex").'; fi
fi
if [ "$AGY" = 1 ]; then
  have agy || fail 'agy is not on PATH. Install Antigravity and its agy command first, or leave out --antigravity.'
  tool_path agy
  ok "agy ($(command -v agy))"
fi


step 'Check this folder'
echo "  $HERE"
if [ "$CLAUDE" = 1 ]; then [ -f "$HERE/.claude-plugin/marketplace.json" ] || fail 'no .claude-plugin/marketplace.json here; run install.sh from the release folder.'; fi
if [ "$CODEX" = 1 ]; then [ -f "$HERE/.agents/plugins/marketplace.json" ] || fail 'no .agents/plugins/marketplace.json here; run install.sh from the release folder.'; fi
if [ "$AGY" = 1 ]; then [ -f "$HERE/plugins/$AGY_PLUGIN/.antigravity-plugin/plugin.json" ] || fail "no plugins/$AGY_PLUGIN/.antigravity-plugin/plugin.json here; run install.sh from the release folder."; fi
WW="$(find "$HERE" \( -type d -o -type f \) -perm -0002 ! -type l -print -quit 2>/dev/null)"
[ -z "$WW" ] || fail "other users can write to $WW. The hooks are loaded from this folder, so fix that first (chmod -R go-w \"$HERE\")."
# Group write is fine only for a group that is yours alone (a user private
# group named after you). A shared group such as staff or users is not.
# Where no group is named after you (macOS: staff), any group write counts:
# find can't test against a group that doesn't exist, and would match nothing.
ME="$(id -un)"
if find "$HERE" -maxdepth 0 -group "$ME" >/dev/null 2>&1; then
  OWNGRP_NOT="! -group $ME"
  case "$ME" in *[!A-Za-z0-9._-]*) OWNGRP_NOT='' ;; esac
  # A group named after you that lists other members isn't yours alone.
  if command -v getent >/dev/null 2>&1; then
    MEMBERS="$(getent group "$ME" | cut -d: -f4)"
    case ",$MEMBERS," in ",,"|",$ME,") ;; *) OWNGRP_NOT='' ;; esac
    # Users whose primary group it is aren't listed there.
    GID="$(getent group "$ME" | cut -d: -f3)"
    if [ -n "$GID" ] && getent passwd | awk -F: -v g="$GID" -v me="$ME" '$4==g && $1!=me {found=1} END {exit !found}'; then OWNGRP_NOT=''; fi
  fi
else
  OWNGRP_NOT=''
fi
# shellcheck disable=SC2086
GW="$(find "$HERE" \( -type d -o -type f \) -perm -0020 ! -type l $OWNGRP_NOT -print -quit 2>/dev/null)"
[ -z "$GW" ] || fail "members of a shared group can write to $GW. The hooks are loaded from this folder, so fix that first (chmod -R go-w \"$HERE\")."
# Access-list entries (setfacl) can grant others write access that the mode
# bits above don't show. Linux; on macOS, chmod -N removes them (ls -le).
# Only an entry that lets a named user or group write counts.
# An entry for yourself doesn't count, the mask's limit (#effective) does,
# and on a folder above the release, default: entries (for new files) don't.
acl_write() {
  DEFAULTS_TOO="$1"; shift
  getfacl "$@" -s -p 2>/dev/null | awk -v me="$ME" -v dflt="$DEFAULTS_TOO" '
    /^# file: / { f = substr($0, 9); next }
    {
      line = $0
      if (line ~ /^default:/) { if (dflt != 1) next; sub(/^default:/, "", line) }
      if (line !~ /^(user|group):[^:]+:/) next
      split(line, a, ":")
      if (a[1] == "user" && a[2] == me) next
      perm = substr(a[3], 1, 3)
      if (match(line, /#effective:[rwx-]+/)) perm = substr(line, RSTART + 11, 3)
      if (substr(perm, 2, 1) == "w") { print f; exit }
    }'
}
if command -v getfacl >/dev/null 2>&1; then
  ACL="$(acl_write 1 -R "$HERE")"
  [ -z "$ACL" ] || fail "$ACL has access-list entries (setfacl) that let others write there. The hooks are loaded from this folder, so remove them first (setfacl -R -b \"$HERE\")."
fi
# The release ships no links, and a link could point at something others can write.
LK="$(find "$HERE" -type l -print -quit 2>/dev/null)"
[ -z "$LK" ] || fail "$LK is a link. The release has none; replace it with the real file or folder."
# The folders above it count too: whoever can write to a parent, or owns it,
# can replace this folder. A sticky folder (such as /tmp) stops that for others.
P="$(dirname "$HERE")"
while [ -n "$P" ]; do
  if [ -z "$(find "$P" -maxdepth 0 -perm -1000 2>/dev/null)" ]; then
    if [ -n "$(find "$P" -maxdepth 0 -perm -0002 2>/dev/null)" ]; then fail "other users can write to $P, which holds this folder. Move the release under your home folder."; fi
    # shellcheck disable=SC2086
    if [ -n "$(find "$P" -maxdepth 0 -perm -0020 $OWNGRP_NOT 2>/dev/null)" ]; then fail "members of a shared group can write to $P, which holds this folder. Move the release under your home folder."; fi
  fi
  if command -v getfacl >/dev/null 2>&1 && [ -n "$(acl_write 0 "$P")" ]; then fail "$P, which holds this folder, has access-list entries (setfacl) that let others write there. Move the release under your home folder."; fi
  if [ -z "$(find "$P" -maxdepth 0 \( -user "$ME" -o -user 0 \) 2>/dev/null)" ]; then fail "$P, which holds this folder, belongs to another user. Move the release under your home folder."; fi
  [ "$P" = "/" ] && break
  P="$(dirname "$P")"
done
OWNER_BAD="$(find "$HERE" ! -user "$(id -u)" -print -quit 2>/dev/null)"
[ -z "$OWNER_BAD" ] || warn "$OWNER_BAD is owned by another user. Anyone who owns a file here can change what the hooks run."
ok 'only you can write here'

step 'Sandbox check'
# Each tool's own copy. They share these files word for word, so a failure
# names the copy whose files to look at.
sandbox_check() {
  SC="$(cd "$HERE" && node "plugins/$1/scripts/trailmark.js" --sandbox-check 2>&1)"; SCR=$?
  printf '%s\n' "$SC" | sed "s|^|  [$1] |"
  [ $SCR -eq 0 ] && printf '%s' "$SC" | grep -q '^SANDBOX OK' || fail "the sandbox check of plugins/$1 did not pass. See MANUAL.md, \"Sandbox check failed\"."
}
if [ "$CLAUDE" = 1 ]; then sandbox_check trailmark; fi
if [ "$CODEX" = 1 ]; then sandbox_check trailmark-codex; fi
if [ "$AGY" = 1 ]; then sandbox_check "$AGY_PLUGIN"; fi

if [ "$CLAUDE" = 1 ]; then
  step 'Claude Code: check for other copies'
  LIST="$(claude plugin list --json 2>/dev/null)" || fail 'claude plugin list --json failed, so other installs could not be checked.'
  OTHERS_MODE=others; [ "$PREFLIGHT" = 1 ] && OTHERS_MODE=others-new
  OTHER="$(printf '%s' "$LIST" | node "$CHECK_JS" "$OTHERS_MODE")" || fail 'could not read the output of claude plugin list --json.'
  [ -z "$OTHER" ] || fail "another copy is already installed as $OTHER (jb-memory is Trailmark's old name). Two copies would each run every hook. Uninstall it first, at each scope listed: claude plugin uninstall <id> --scope <scope> (in that folder for a project or local scope)"
  MLIST="$(claude plugin marketplace list --json 2>/dev/null)" || fail 'claude plugin marketplace list --json failed, so other marketplaces could not be checked.'
  WHERE="$(printf '%s' "$MLIST" | node "$CHECK_JS" marketplace)" || fail 'could not read the output of claude plugin marketplace list --json.'
  if [ -n "$WHERE" ] && [ "$WHERE" != "$HERE" ]; then
    if [ "$REPOINT" = 1 ]; then warn "the $MKT marketplace pointed at $WHERE; it will point here (--repoint)."
    else fail "a marketplace named $MKT already points at $WHERE. Run again with --repoint to point it here, or install from that folder."; fi
  fi
  ok 'no other Trailmark or jb-memory install'
  # trailmark@trailmark (the id up to 0.6.3) at user scope:
  # "on|off|none<TAB>keep<TAB>path", the path last as it can be empty.
  OLDLINE="$(printf '%s' "$LIST" | node "$CHECK_JS" old-install)" || fail 'could not read the output of claude plugin list --json.'
  IFS="$(printf '\t')" read -r OLD_STATE OLD_KEEP OLD_PATH <<EOF
$OLDLINE
EOF
  OLD=''; [ "$OLD_STATE" = on ] || [ "$OLD_STATE" = off ] && OLD=1
  [ -z "$OLD" ] || ok "$PLUGIN@$OLD_MKT (user scope, $OLD_STATE) will be moved to $PLUGIN@$MKT"
  # A marketplace still named trailmark that points here would take this
  # folder's place: claude plugin marketplace add finds the folder already
  # added and keeps the old name. It is removed first unless another installed
  # plugin comes from it.
  OLD_WHERE="$(printf '%s' "$MLIST" | node "$CHECK_JS" marketplace "$OLD_MKT")" || fail 'could not read the output of claude plugin marketplace list --json.'
  REMOVE_OLD_MKT=0
  [ -n "$OLD_WHERE" ] && [ "$OLD_KEEP" != 1 ] && REMOVE_OLD_MKT=1
  # Moving an install from another folder (or GitHub) to this one changes where
  # the plugin comes from, so it needs --repoint, as for trailmark-claude above.
  if [ -n "$OLD_WHERE" ] && [ "$OLD_WHERE" != "$HERE" ] && { [ -n "$OLD" ] || [ "$REMOVE_OLD_MKT" = 1 ]; }; then
    if [ "$REPOINT" = 1 ]; then warn "the $OLD_MKT marketplace (the name up to 0.6.3) pointed at $OLD_WHERE; $PLUGIN@$MKT will come from here (--repoint)."
    else fail "a marketplace named $OLD_MKT (the name up to 0.6.3) points at $OLD_WHERE. Run again with --repoint to move to $PLUGIN@$MKT from this folder, or install from that folder."; fi
  fi
  [ "$REMOVE_OLD_MKT" = 1 ] && ok "the marketplace $OLD_MKT ($OLD_WHERE) will be removed"
  # Read-only, so part of the checks: the migration runs them before it
  # removes anything.
  claude plugin validate "$HERE" >/dev/null || fail "claude plugin validate failed; run it by hand to see why: claude plugin validate \"$HERE\""
  ok 'claude plugin validate passes'
fi

if [ "$AGY" = 1 ]; then
  step 'Antigravity: check the plugin'
  # Any of these is a stop when --antigravity was named. With agy only found
  # on PATH, Antigravity is left out with a warning and the other tools go
  # on. An installed copy is never replaced here: updating it is left to the
  # user (MANUAL.md, section 12).
  AGY_WHY=''
  if ! agy plugin validate --strict "$HERE/plugins/$AGY_PLUGIN" >/dev/null 2>&1; then
    AGY_WHY="agy plugin validate --strict failed; run it by hand to see why: agy plugin validate --strict \"$HERE/plugins/$AGY_PLUGIN\"."
  else
    ok 'agy plugin validate --strict passes'
    if ! AL="$(agy plugin list --json 2>/dev/null)"; then AGY_WHY='agy plugin list --json failed, so an earlier install could not be checked.'
    elif ! AW="$(printf '%s' "$AL" | node "$CHECK_JS" agy-installed)"; then AGY_WHY='could not read the output of agy plugin list --json.'
    elif [ -n "$AW" ]; then
      if [ "$DOCTOR" = 1 ]; then ok "$AGY_PLUGIN is installed in Antigravity ($AW)"
      else AGY_WHY="$AGY_PLUGIN is already installed in Antigravity ($AW). To update it to this release, run: agy plugin install \"$HERE/plugins/$AGY_PLUGIN\" (MANUAL.md, section 12)."
      fi
    else ok "$AGY_PLUGIN is not installed yet"; fi
  fi
  if [ -n "$AGY_WHY" ]; then
    if [ "$PICKED" = named ]; then fail "$AGY_WHY"; fi
    warn "$AGY_WHY Antigravity is left as it is."
    AGY=0
  fi
fi

# Only reached when every tool found was left out above.
if [ "$CLAUDE$CODEX$AGY" = 000 ]; then fail 'nothing to install: each tool found was left out (the WARN lines above say why).'; fi

if [ "$CHECK" = 1 ]; then echo; echo 'Checks done: nothing was changed.'; exit 0; fi

if [ "$CLAUDE" = 1 ]; then
  step 'Install for Claude Code'
  AGAIN=''
  if [ -n "$OLD" ] || [ "$REMOVE_OLD_MKT" = 1 ]; then AGAIN=" Run this installer again to finish: it installs $PLUGIN@$MKT from this folder."; fi
  # The run again no longer sees the old id, so it says here what that run skips.
  if [ "$OLD_STATE" = off ]; then AGAIN="$AGAIN Then turn it off, as $PLUGIN@$OLD_MKT was: claude plugin disable $PLUGIN@$MKT --scope user"; fi
  if [ -n "$OLD" ]; then
    OUT="$(claude plugin uninstall "$PLUGIN@$OLD_MKT" --scope user --json 2>&1)" || fail "claude plugin uninstall $PLUGIN@$OLD_MKT failed, so nothing was changed: $OUT"
    ok "uninstalled $PLUGIN@$OLD_MKT"
  fi
  if [ "$REMOVE_OLD_MKT" = 1 ]; then
    OUT="$(claude plugin marketplace remove "$OLD_MKT" --json 2>&1)" || fail "claude plugin marketplace remove $OLD_MKT failed: $OUT.$AGAIN"
    ok "removed the marketplace $OLD_MKT"
  fi
  claude plugin marketplace add "$HERE" || fail "claude plugin marketplace add failed.$AGAIN"
  claude plugin install "$PLUGIN@$MKT" || fail "claude plugin install failed.$AGAIN"
  if [ -n "$OLD" ]; then
    if [ "$OLD_STATE" = off ]; then
      if claude plugin disable "$PLUGIN@$MKT" --scope user >/dev/null 2>&1; then ok "turned $PLUGIN@$MKT off, as $PLUGIN@$OLD_MKT was"
      else warn "$PLUGIN@$OLD_MKT was turned off, and turning $PLUGIN@$MKT off failed. To turn it off: claude plugin disable $PLUGIN@$MKT --scope user"; fi
    fi
    if [ -n "$OLD_PATH" ]; then
      CLEARED="$(node "$CHECK_JS" clear-cache "$OLD_PATH" 2>&1)"; CRC=$?
      printf '%s\n' "$CLEARED" | sed '/^$/d; s/^/  /'
      [ $CRC -eq 0 ] || warn 'an old copy was kept in the plugin cache (above), so Trailmark reports another copy until it is gone. Remove that folder by hand.'
    fi
  fi
fi

CODEX_ADDED=0
if [ "$CODEX" = 1 ]; then
  step 'Codex'
  if have codex; then
    if codex plugin marketplace add "$HERE"; then CODEX_ADDED=1; else warn 'codex plugin marketplace add failed.'; fi
    echo '  Next, in the ChatGPT desktop app: restart it, open Plugins, choose the'
    echo '  trailmark-codex marketplace, install trailmark-codex, then review and trust'
    echo '  its hooks. MANUAL.md, "Codex", has the rest.'
  else
    warn "codex is not on PATH. In the ChatGPT app, add $HERE as a plugin marketplace, or install the Codex CLI and run this again; see MANUAL.md, \"Codex\"."
  fi
fi

if [ "$AGY" = 1 ]; then
  step 'Install for Antigravity'
  # Name only what worked: a Claude Code failure stops before this, a Codex
  # one only warns.
  DONE_BEFORE=''
  if [ "$CLAUDE" = 1 ]; then DONE_BEFORE=' Claude Code is installed.'; fi
  if [ "$CODEX_ADDED" = 1 ]; then DONE_BEFORE="$DONE_BEFORE The trailmark-codex marketplace is added to Codex."; fi
  agy plugin install "$HERE/plugins/$AGY_PLUGIN" || fail "agy plugin install failed.$DONE_BEFORE plugins/$AGY_PLUGIN/README.md covers an \"Access is denied\" stop on Windows."
fi

step 'Done'
echo '  Next, in each repo you want Trailmark in:'
if [ "$CLAUDE" = 1 ]; then
  echo '    Claude Code: start it there and run /trailmark:memory-setup, then start a'
  echo '      new session and look for the [trailmark] status line ("sandbox on").'
fi
if [ "$CODEX$AGY" != 00 ]; then
  if [ "$CLAUDE" = 1 ]; then echo '    Codex and Antigravity read the same note, so that setup covers them too.'
  else
    echo '    Set the repo up once, in a terminal outside the agent, from its top folder:'
    echo "      \"$HERE/trailmark\" init"
    echo '      (it asks you to type the repo folder name; or run one of the single-command lines below)'
    if [ "$CODEX" = 1 ]; then echo "      JBMEM_CODEX_INIT=1 node \"$HERE/plugins/trailmark-codex/scripts/trailmark.js\" init --force"; fi
    if [ "$AGY" = 1 ]; then echo "      JBMEM_ANTIGRAVITY_INIT=1 node \"$HERE/plugins/$AGY_PLUGIN/scripts/trailmark.js\" init --force"; fi
    echo '      (add --public for a public repo; one line is enough, since the tools'
    echo '      share the note)'
  fi
  if [ "$AGY" = 1 ]; then echo '    Antigravity: start a new conversation there and run /tm-memory-setup.'; fi
fi
echo "  MANUAL.md in this folder covers the rest, and \"$HERE/trailmark\" doctor (run inside a repo) checks the setup."
case "$CLAUDE$CODEX" in
  11) echo '  Keep this folder where it is: Claude Code loads the plugin from it, and the Codex marketplace points at it.' ;;
  10) echo '  Keep this folder where it is: Claude Code loads the plugin from it.' ;;
  01) echo '  Keep this folder where it is: the Codex marketplace points at it.' ;;
esac
exit 0

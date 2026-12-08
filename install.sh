#!/bin/sh
# install.sh -- installs trailmark for Claude Code, Codex and Antigravity, or
# any one or two of them, on macOS or Linux, from this release folder. None of
# the three needs another one installed.
#
# Which tools: the ones named with --claude, --codex and --antigravity. With
# none named, each tool whose command (claude, codex, agy) is on PATH.
#
# What it does, in order. It stops at the first step that fails and says why.
#   1. Leaves out PATH entries that aren't absolute local folders (".", empty,
#      relative, "//*" network or network-linked) for this run and says so.
#      Checks Node (present, and not older than its line's October 2026
#      security release), git and the command of each tool.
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
# so PATH keeps only absolute local folders: an empty entry, ".", a relative
# folder, "//*" or a folder linked to "//*" is left out before anything runs.
NL_CHAR='
'
IS_WIN_SH=0
if [ ! -L /bin/sh.exe ] && [ -f /bin/sh.exe ]; then IS_WIN_SH=1
elif [ ! -L /usr/bin/sh.exe ] && [ -f /usr/bin/sh.exe ]; then IS_WIN_SH=1
fi
trim_dir_sh() {
  case "$1" in
    /) printf '/' ;;
    *) printf '%s' "${1%/}" ;;
  esac
}
CD_PHYS_OUT=''
cd_phys_clean() {
  CD_PHYS_OUT=''
  CPC_RAW="$(CDPATH='' cd -P -- "$1" 2>/dev/null && pwd -P && printf x)" || return 1
  CPC_RAW="${CPC_RAW%x}"
  case "$CPC_RAW" in
    *"$NL_CHAR") CPC_VAL="${CPC_RAW%?}" ;;
    *) CPC_VAL="$CPC_RAW" ;;
  esac
  case "$CPC_VAL" in
    ''|//*|*"$NL_CHAR"*) return 1 ;;
  esac
  CD_PHYS_OUT="$CPC_VAL"
  return 0
}
dir_has_no_symlink() {
  case "$1" in
    ''|//*|*"$NL_CHAR"*) return 1 ;;
    /*) ;;
    *) return 1 ;;
  esac
  DNS_REM="${1#/}"
  DNS_ACC=''
  if [ -z "$DNS_REM" ]; then
    [ ! -L / ] && [ -d / ]
    return $?
  fi
  while [ -n "$DNS_REM" ]; do
    case "$DNS_REM" in
      */*) DNS_SEG="${DNS_REM%%/*}"; DNS_REM="${DNS_REM#*/}" ;;
      *) DNS_SEG="$DNS_REM"; DNS_REM='' ;;
    esac
    [ -z "$DNS_SEG" ] || [ "$DNS_SEG" = . ] && continue
    [ "$DNS_SEG" = .. ] && return 1
    DNS_ACC="$DNS_ACC/$DNS_SEG"
    if [ -L "$DNS_ACC" ] || [ ! -d "$DNS_ACC" ]; then return 1; fi
  done
  return 0
}
CWD_LOG_RAW="$(pwd -L 2>/dev/null && printf x || true)"
CWD_LOG_INIT=''
if [ -n "$CWD_LOG_RAW" ]; then
  CWD_LOG_RAW="${CWD_LOG_RAW%x}"
  case "$CWD_LOG_RAW" in *"$NL_CHAR") CWD_LOG_RAW="${CWD_LOG_RAW%?}" ;; esac
  case "$CWD_LOG_RAW" in ''|//*|*"$NL_CHAR"*) ;; /*) CWD_LOG_INIT="$(trim_dir_sh "$CWD_LOG_RAW")" ;; esac
fi
CWD_PHYS_INIT=''
if cd_phys_clean .; then
  CWD_PHYS_INIT="$(trim_dir_sh "$CD_PHYS_OUT")"
fi

ORIG_PATH="${PATH:-}"
HERE=''
NEWPATH=''
SAFE_PRE_PATH=''
SAFE_PRE_BUILT=0
READLINK_BIN=''
build_safe_pre_path() {
  [ "$SAFE_PRE_BUILT" = 1 ] && return 0
  SAFE_PRE_BUILT=1
  SAFE_PRE_PATH=''
  IFS_PRE="$IFS"; IFS=':'; set -f
  for e_pre in $ORIG_PATH; do
    if dir_has_no_symlink "$e_pre" && cd_phys_clean "$e_pre"; then
      EC_PRE="$(trim_dir_sh "$e_pre")"
      ER_PRE="$(trim_dir_sh "$CD_PHYS_OUT")"
      SKIP_PRE=0
      if [ -n "$CWD_LOG_INIT" ] && { [ "$EC_PRE" = "$CWD_LOG_INIT" ] || [ "$ER_PRE" = "$CWD_LOG_INIT" ]; }; then SKIP_PRE=1; fi
      if [ -n "$CWD_PHYS_INIT" ] && { [ "$EC_PRE" = "$CWD_PHYS_INIT" ] || [ "$ER_PRE" = "$CWD_PHYS_INIT" ]; }; then SKIP_PRE=1; fi
      if [ -n "$HERE" ]; then
        if [ "$HERE" = / ]; then SKIP_PRE=1
        else
          case "$EC_PRE" in "$HERE"|"$HERE"/*) SKIP_PRE=1 ;; esac
          case "$ER_PRE" in "$HERE"|"$HERE"/*) SKIP_PRE=1 ;; esac
        fi
      fi
      [ "$SKIP_PRE" = 0 ] && SAFE_PRE_PATH="${SAFE_PRE_PATH:+$SAFE_PRE_PATH:}$e_pre"
    fi
  done
  set +f; IFS="$IFS_PRE"
}
find_local_readlink() {
  [ -n "$READLINK_BIN" ] && return 0
  for rl_cand in /usr/bin/readlink /bin/readlink /run/current-system/sw/bin/readlink /nix/var/nix/profiles/default/bin/readlink /run/current-system/profile/bin/readlink; do
    if [ ! -L "$rl_cand" ] && [ -f "$rl_cand" ] && [ -x "$rl_cand" ]; then READLINK_BIN="$rl_cand"; return 0; fi
    if [ -f "$rl_cand" ] && [ -x "$rl_cand" ]; then READLINK_BIN="$rl_cand"; return 0; fi
  done
  if [ -n "$NEWPATH" ]; then
    RL_SEARCH="$NEWPATH"
  else
    build_safe_pre_path
    RL_SEARCH="$SAFE_PRE_PATH"
  fi
  if [ -n "$RL_SEARCH" ]; then
    rl_cand=''
    RL_IFS="$IFS"; IFS=':'; set -f
    for rl_d in $RL_SEARCH; do
      [ -z "$rl_d" ] && continue
      if [ "$rl_d" = / ]; then rl_base=/readlink; else rl_base="${rl_d%/}/readlink"; fi
      if [ -L "$rl_base" ] || { [ "$IS_WIN_SH" = 1 ] && [ -L "$rl_base.exe" ]; }; then
        set +f; IFS="$RL_IFS"
        return 1
      elif [ -f "$rl_base" ] && [ -x "$rl_base" ]; then
        rl_cand="$rl_base"
        break
      elif [ "$IS_WIN_SH" = 1 ] && [ -f "$rl_base.exe" ] && [ -x "$rl_base.exe" ]; then
        rl_cand="$rl_base.exe"
        break
      fi
    done
    set +f; IFS="$RL_IFS"
    case "$rl_cand" in
      //*|''|*"$NL_CHAR"*) return 1 ;;
      /*/*) rl_dir="${rl_cand%/*}" ;;
      /*) rl_dir=/ ;;
      *) return 1 ;;
    esac
    if [ -z "$NEWPATH" ] && ! dir_has_no_symlink "$rl_dir"; then return 1; fi
    if [ ! -L "$rl_cand" ] && [ -f "$rl_cand" ] && [ -x "$rl_cand" ] && cd_phys_clean "$rl_dir"; then
      rl_pdir="$(trim_dir_sh "$CD_PHYS_OUT")"
      if [ -n "$CWD_LOG_INIT" ] && [ "$rl_pdir" = "$CWD_LOG_INIT" ]; then return 1; fi
      if [ -n "$CWD_PHYS_INIT" ] && [ "$rl_pdir" = "$CWD_PHYS_INIT" ]; then return 1; fi
      if [ -n "$HERE" ]; then
        [ "$HERE" = / ] && return 1
        case "$rl_pdir" in "$HERE"|"$HERE"/*) return 1 ;; esac
      fi
      READLINK_BIN="$rl_cand"
      return 0
    fi
  fi
  return 1
}

# Walks an absolute path one part at a time without following network symlinks.
# Sets WALK_STATE to local-dir, local-file, missing or unsafe, WALK_PATH to the
# resolved path (or WALK_ANC on missing), and WALK_NET=1 when a "//*" link was seen.
walk_local_path() {
  WALK_STATE=missing
  WALK_PATH=''
  WALK_ANC=''
  WALK_NET=0
  [ -n "$1" ] || return 0
  case "$1" in
    //*) WALK_STATE=unsafe; WALK_NET=1; return 0 ;;
    ''|*"$NL_CHAR"*) WALK_STATE=unsafe; return 0 ;;
    /*) ;;
    *) WALK_STATE=unsafe; return 0 ;;
  esac
  WLP_CUR="$1"
  WLP_HOPS=0
  while [ "$WLP_HOPS" -le 40 ]; do
    WLP_ACC=''
    WLP_REM="${WLP_CUR#/}"
    WLP_RELINK=0
    if [ -z "$WLP_REM" ]; then
      WALK_STATE=local-dir
      WALK_PATH=/
      return 0
    fi
    while [ -n "$WLP_REM" ]; do
      case "$WLP_REM" in
        */*) WLP_SEG="${WLP_REM%%/*}"; WLP_REM="${WLP_REM#*/}" ;;
        *) WLP_SEG="$WLP_REM"; WLP_REM='' ;;
      esac
      if [ -z "$WLP_SEG" ] || [ "$WLP_SEG" = . ]; then continue; fi
      if [ "$WLP_SEG" = .. ]; then
        case "$WLP_ACC" in
          /*/*) WLP_ACC="${WLP_ACC%/*}" ;;
          *) WLP_ACC='' ;;
        esac
        continue
      fi
      WLP_PARENT="${WLP_ACC:-/}"
      WLP_ACC="$WLP_ACC/$WLP_SEG"
      if [ -L "$WLP_ACC" ]; then
        WLP_HOPS=$((WLP_HOPS + 1))
        if [ "$WLP_HOPS" -gt 40 ] || ! find_local_readlink; then
          WALK_STATE=unsafe
          return 0
        fi
        WLP_RAW="$("$READLINK_BIN" "$WLP_ACC" 2>/dev/null && printf x)" || { WALK_STATE=unsafe; return 0; }
        WLP_RAW="${WLP_RAW%x}"
        case "$WLP_RAW" in
          *"$NL_CHAR") WLP_TGT="${WLP_RAW%?}" ;;
          *) WLP_TGT="$WLP_RAW" ;;
        esac
        case "$WLP_TGT" in
          //*) WALK_STATE=unsafe; WALK_NET=1; return 0 ;;
          ''|*"$NL_CHAR"*) WALK_STATE=unsafe; return 0 ;;
          /*) WLP_NEXT="$WLP_TGT" ;;
          *)
            if [ "$WLP_PARENT" = / ]; then WLP_NEXT="/$WLP_TGT"; else WLP_NEXT="$WLP_PARENT/$WLP_TGT"; fi
            ;;
        esac
        if [ -n "$WLP_REM" ]; then WLP_CUR="${WLP_NEXT%/}/$WLP_REM"; else WLP_CUR="$WLP_NEXT"; fi
        case "$WLP_CUR" in //*) WALK_STATE=unsafe; WALK_NET=1; return 0 ;; esac
        WLP_RELINK=1
        break
      fi
      if [ -n "$WLP_REM" ]; then
        if [ ! -d "$WLP_ACC" ]; then
          case "/$WLP_REM/" in */../*) WALK_STATE=unsafe; return 0 ;; esac
          if [ -e "$WLP_ACC" ] || [ ! -x "$WLP_PARENT" ]; then
            WALK_STATE=unsafe
          elif cd_phys_clean "$WLP_PARENT"; then
            WALK_STATE=missing
            WALK_ANC="$CD_PHYS_OUT"
          else
            WALK_STATE=unsafe
          fi
          return 0
        fi
      fi
    done
    [ "$WLP_RELINK" = 1 ] && continue
    [ -n "$WLP_ACC" ] || WLP_ACC=/
    WLP_LAST_PARENT="${WLP_ACC%/*}"
    [ -n "$WLP_LAST_PARENT" ] || WLP_LAST_PARENT=/
    if [ -d "$WLP_ACC" ]; then
      cd_phys_clean "$WLP_ACC" || { WALK_STATE=unsafe; return 0; }
      WALK_STATE=local-dir
      WALK_PATH="$CD_PHYS_OUT"
    elif [ -f "$WLP_ACC" ]; then
      cd_phys_clean "$WLP_LAST_PARENT" || { WALK_STATE=unsafe; return 0; }
      WALK_STATE=local-file
      if [ "$CD_PHYS_OUT" = / ]; then WALK_PATH="/${WLP_ACC##*/}"; else WALK_PATH="$CD_PHYS_OUT/${WLP_ACC##*/}"; fi
    elif [ -e "$WLP_ACC" ] || [ ! -x "$WLP_LAST_PARENT" ]; then
      WALK_STATE=unsafe
    elif cd_phys_clean "$WLP_LAST_PARENT"; then
      WALK_STATE=missing
      WALK_ANC="$CD_PHYS_OUT"
    else
      WALK_STATE=unsafe
    fi
    return 0
  done
  WALK_STATE=unsafe
}

case "$0" in
  //*) echo 'install.sh: refused network path.' >&2; exit 1 ;;
  /*)
    [ -n "$CWD_PHYS_INIT" ] || { echo 'install.sh: could not resolve local working folder.' >&2; exit 1; }
    SELF_ABS="$0"
    ;;
  */*)
    [ -n "$CWD_PHYS_INIT" ] || { echo 'install.sh: could not resolve local working folder.' >&2; exit 1; }
    if [ "$CWD_PHYS_INIT" = / ]; then SELF_ABS="/$0"; else SELF_ABS="$CWD_PHYS_INIT/$0"; fi
    ;;
  *) echo 'install.sh: invoke ./install.sh (or /path/to/install.sh) rather than passing a bare name.' >&2; exit 1 ;;
esac
walk_local_path "$SELF_ABS"
if [ "$WALK_STATE" != local-file ] || [ -z "$WALK_PATH" ]; then
  echo 'install.sh: could not resolve local release folder.' >&2
  exit 1
fi
SELF_RESOLVED="$WALK_PATH"
HERE="${SELF_RESOLVED%/*}"
[ -n "$HERE" ] || HERE=/
READLINK_BIN=''
SAFE_PRE_BUILT=0

PATH_DROPPED=0
case ":$ORIG_PATH:" in *::*) PATH_DROPPED=1 ;; esac
IFS_OLD="$IFS"; IFS=':'; set -f
for e in $ORIG_PATH; do
  [ -z "$e" ] && continue
  case "$e" in
    //*) PATH_DROPPED=1 ;;
    /*)
      walk_local_path "$e"
      if [ "$WALK_STATE" = local-dir ]; then
        case "$WALK_PATH" in *:*|*"$NL_CHAR"*|'') continue ;; esac
        EC_NP="$(trim_dir_sh "$e")"
        ER_NP="$(trim_dir_sh "$WALK_PATH")"
        SKIP_NP=0
        if [ -n "$CWD_LOG_INIT" ] && { [ "$EC_NP" = "$CWD_LOG_INIT" ] || [ "$ER_NP" = "$CWD_LOG_INIT" ]; }; then SKIP_NP=1; fi
        if [ -n "$CWD_PHYS_INIT" ] && { [ "$EC_NP" = "$CWD_PHYS_INIT" ] || [ "$ER_NP" = "$CWD_PHYS_INIT" ]; }; then SKIP_NP=1; fi
        [ "$SKIP_NP" = 0 ] && NEWPATH="${NEWPATH:+$NEWPATH:}$WALK_PATH"
      elif [ "$WALK_STATE" = missing ]; then
        case "$e:$WALK_ANC" in *"$NL_CHAR"*) continue ;; esac
        case "$WALK_ANC" in *:*|'') continue ;; esac
        EC_NP="$(trim_dir_sh "$e")"
        EA_NP="$(trim_dir_sh "$WALK_ANC")"
        SKIP_NP=0
        if [ -n "$CWD_LOG_INIT" ] && { [ "$EC_NP" = "$CWD_LOG_INIT" ] || [ "$EA_NP" = "$CWD_LOG_INIT" ]; }; then SKIP_NP=1; fi
        if [ -n "$CWD_PHYS_INIT" ] && { [ "$EC_NP" = "$CWD_PHYS_INIT" ] || [ "$EA_NP" = "$CWD_PHYS_INIT" ]; }; then SKIP_NP=1; fi
        [ "$SKIP_NP" = 0 ] && NEWPATH="${NEWPATH:+$NEWPATH:}$e"
      elif [ "$WALK_NET" = 1 ]; then
        PATH_DROPPED=1
      fi
      ;;
    *) PATH_DROPPED=1 ;;
  esac
done
set +f; IFS="$IFS_OLD"
if [ -n "$NEWPATH" ]; then PATH="$NEWPATH"; export PATH; fi
READLINK_BIN=''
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
    -h|--help)
      HELP_LN=0
      while IFS= read -r HELP_L; do
        HELP_LN=$((HELP_LN + 1))
        [ "$HELP_LN" -eq 1 ] && continue
        case "$HELP_L" in
          '# '*) printf '%s\n' "${HELP_L#\# }" ;;
          '#'*) printf '%s\n' "${HELP_L#\#}" ;;
          *) break ;;
        esac
      done < "$SELF_RESOLVED"
      exit 0 ;;
    *) echo "Unknown option: $a (see --help)"; exit 2 ;;
  esac
done
if [ "$UNINSTALL" = 1 ] && [ "$CHECK" = 1 ]; then
  echo 'install.sh: --uninstall cannot be combined with --check, --doctor or --preflight.' >&2
  exit 2
fi

step() { printf '\n=== %s\n' "$1"; }
ok()   { printf '  ok    %s\n' "$1"; }
warn() { printf '  WARN  %s\n' "$1"; }
fail() { printf '  FAIL  %s\n' "$1"; exit 1; }
SCAN_STATE=missing
SCAN_RAW=''
SCAN_PATH=''
SCAN_EXEC=''
scan_path_cmd() {
  SCAN_STATE=missing
  SCAN_RAW=''
  SCAN_PATH=''
  SCAN_EXEC=''
  [ -n "$NEWPATH" ] || return 1
  SPC_NAME="$1"
  SPC_IFS="$IFS"; IFS=':'; set -f
  for spc_d in $NEWPATH; do
    [ -z "$spc_d" ] && continue
    if [ "$spc_d" = / ]; then spc_base="/$SPC_NAME"; else spc_base="${spc_d%/}/$SPC_NAME"; fi
    for spc_phase in sym1 sym2 file1 file2; do
      spc_hit=''
      spc_is_sym=0
      case "$spc_phase" in
        sym1) [ -L "$spc_base" ] && { spc_hit="$spc_base"; spc_is_sym=1; } ;;
        sym2) [ "$IS_WIN_SH" = 1 ] && [ -L "$spc_base.exe" ] && { spc_hit="$spc_base.exe"; spc_is_sym=1; } ;;
        file1) [ ! -L "$spc_base" ] && { [ "$IS_WIN_SH" = 0 ] || [ ! -L "$spc_base.exe" ]; } && [ -f "$spc_base" ] && [ -x "$spc_base" ] && spc_hit="$spc_base" ;;
        file2) [ "$IS_WIN_SH" = 1 ] && [ ! -L "$spc_base.exe" ] && [ -f "$spc_base.exe" ] && [ -x "$spc_base.exe" ] && spc_hit="$spc_base.exe" ;;
      esac
      [ -n "$spc_hit" ] || continue
      set +f; IFS="$SPC_IFS"
      walk_local_path "$spc_hit"
      if [ "$spc_is_sym" = 1 ] && [ "$WALK_STATE" = missing ]; then
        IFS=':'; set -f
        continue
      fi
      SCAN_RAW="$spc_hit"
      if [ "$WALK_STATE" = local-file ] && [ -f "$WALK_PATH" ] && [ -x "$WALK_PATH" ]; then
        SPC_PDIR="${WALK_PATH%/*}"
        [ -n "$SPC_PDIR" ] || SPC_PDIR=/
        SPC_PDIR="$(trim_dir_sh "$SPC_PDIR")"
        if { [ -n "$CWD_LOG_INIT" ] && [ "$SPC_PDIR" = "$CWD_LOG_INIT" ]; } || { [ -n "$CWD_PHYS_INIT" ] && [ "$SPC_PDIR" = "$CWD_PHYS_INIT" ]; }; then
          SCAN_STATE=unsafe
          return 1
        fi
        SCAN_STATE=ok
        SCAN_PATH="$WALK_PATH"
        if [ "${WALK_PATH##*/}" = "$SPC_NAME" ] || { [ "$IS_WIN_SH" = 1 ] && [ "${WALK_PATH##*/}" = "$SPC_NAME.exe" ]; }; then
          SCAN_EXEC="$WALK_PATH"
        else
          SCAN_EXEC="$spc_hit"
        fi
        return 0
      fi
      SCAN_STATE=unsafe
      return 1
    done
  done
  set +f; IFS="$SPC_IFS"
  return 1
}
have() {
  scan_path_cmd "$1"
}
have_optional() {
  if scan_path_cmd "$1"; then return 0; fi
  if [ "$SCAN_STATE" = unsafe ] && [ -n "$SCAN_RAW" ]; then
    fail "$1 ($SCAN_RAW) could not be verified as a local file. Remove network links from PATH, then run this again."
  fi
  return 1
}

[ -n "$NEWPATH" ] || fail 'PATH holds no absolute local folder. Restore standard system folders (/usr/bin:/bin) to PATH and run this again.'

# The migration's preflight is about the Claude Code plugin only.
PFDEF=0
if [ "$PREFLIGHT" = 1 ] && [ "$CLAUDE$CODEX$AGY" = 000 ]; then CLAUDE=1; PFDEF=1; fi
# No tool named: each one whose command is on PATH. For --uninstall, Codex
# also counts when its config.toml is there (the ChatGPT app without the CLI).
# HOME can be unset (set -u): then only CODEX_HOME names the file.
if [ -n "${CODEX_HOME:-}" ]; then
  case "$CODEX_HOME" in
    //*) CODEX_CFG="$CODEX_HOME/config.toml" ;;
    /) CODEX_CFG="/config.toml" ;;
    *) CODEX_CFG="${CODEX_HOME%/}/config.toml" ;;
  esac
elif [ -n "${HOME:-}" ]; then
  case "$HOME" in
    //*) CODEX_CFG="$HOME/.codex/config.toml" ;;
    /) CODEX_CFG="/.codex/config.toml" ;;
    *) CODEX_CFG="${HOME%/}/.codex/config.toml" ;;
  esac
else CODEX_CFG=''; fi
CODEX_CFG_STATE=missing
CODEX_CFG_SAFE=''
if [ -n "$CODEX_CFG" ]; then
  walk_local_path "$CODEX_CFG"
  CODEX_CFG_STATE="$WALK_STATE"
  if [ "$WALK_STATE" = local-file ]; then CODEX_CFG_SAFE="$WALK_PATH"; fi
fi
PICKED=named
if [ "$CLAUDE$CODEX$AGY" = 000 ]; then
  PICKED=found
  have claude && CLAUDE=1
  if have codex || { [ "$UNINSTALL" = 1 ] && [ "$CODEX_CFG_STATE" != missing ]; }; then CODEX=1; fi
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
    elif [ "$CODEX_CFG_STATE" != local-file ] && [ "$CODEX_CFG_STATE" != missing ]; then
      warn "$CODEX_CFG could not be verified as a local plain file, so the trailmark-codex marketplace was kept: if trailmark-codex is installed, the ChatGPT app shows it only through that marketplace."
      RC=2
    elif [ "$CODEX_CFG_STATE" = local-file ] && ! [ -r "$CODEX_CFG_SAFE" ]; then
      warn "$CODEX_CFG can't be read, so the trailmark-codex marketplace was kept: if trailmark-codex is installed, the ChatGPT app shows it only through that marketplace."
      RC=2
    elif [ "$CODEX_CFG_STATE" = local-file ] && grep -Eq '^[[:space:]]*\[[[:space:]]*plugins[[:space:]]*\.[[:space:]]*"trailmark-codex@' "$CODEX_CFG_SAFE"; then
      warn 'trailmark-codex is still installed in the ChatGPT app. Uninstall it there first (Plugins), then run this again to remove its marketplace: the app shows it only through that marketplace.'
      RC=2
    elif have codex; then
      if OUT="$("$SCAN_EXEC" plugin marketplace remove trailmark-codex 2>&1)"; then ok 'removed the trailmark-codex marketplace from Codex'
      elif printf '%s' "$OUT" | grep -Eqi 'not configured|not found|no such marketplace'; then ok 'the trailmark-codex marketplace was not added in Codex'
      else warn "codex plugin marketplace remove trailmark-codex failed: $OUT"; RC=2; fi
    elif [ "$SCAN_STATE" = unsafe ] && [ -n "$SCAN_RAW" ]; then
      warn "codex ($SCAN_RAW) could not be verified as a local file, so the trailmark-codex marketplace was kept."
      RC=2
    else
      warn 'codex is not on PATH. Remove the trailmark-codex marketplace in the ChatGPT app (Plugins).'
    fi
  fi
  if [ "$AGY" = 1 ]; then
    if ! have agy; then warn 'agy is not on PATH, so the Antigravity plugin was left as it is.'; RC=2
    else
      AGY_UNINST_BIN="$SCAN_EXEC"
      if ! have node; then warn 'node is not on PATH, so the Antigravity plugin was left as it is.'; RC=2
      else
        NODE_UNINST_BIN="$SCAN_EXEC"
        NODE_UNINST_DIR="${SCAN_PATH%/*}"
        [ -n "$NODE_UNINST_DIR" ] || NODE_UNINST_DIR=/
        NODE_RAW_DIR="${SCAN_RAW%/*}"
        [ -n "$NODE_RAW_DIR" ] || NODE_RAW_DIR=/
        NODE_IN_HERE=0
        if [ "$HERE" = / ] || [ "$NODE_UNINST_DIR" = "$HERE" ] || [ "$NODE_RAW_DIR" = "$HERE" ]; then NODE_IN_HERE=1
        else
          case "$NODE_UNINST_DIR" in "$HERE"/*) NODE_IN_HERE=1 ;; esac
          case "$NODE_RAW_DIR" in "$HERE"/*) NODE_IN_HERE=1 ;; esac
        fi
        if [ "$NODE_IN_HERE" = 1 ]; then warn 'the node on PATH is inside this folder, so the Antigravity plugin was left as it is.'; RC=2
        elif ! AL="$("$AGY_UNINST_BIN" plugin list --json 2>/dev/null)" || ! AW="$(printf '%s' "$AL" | "$NODE_UNINST_BIN" "$HERE/tools/install-check.js" agy-installed)"; then
          warn 'agy plugin list --json could not be read, so the Antigravity plugin was left as it is.'; RC=2
        elif [ -z "$AW" ]; then ok "$AGY_PLUGIN was not installed in Antigravity"
        elif OUT="$("$AGY_UNINST_BIN" plugin uninstall "$AGY_PLUGIN" 2>&1)"; then ok "uninstalled $AGY_PLUGIN from Antigravity"
        else warn "agy plugin uninstall $AGY_PLUGIN failed: $OUT"; RC=2; fi
      fi
    fi
  fi
  echo
  echo 'Done. The memory folders (~/.claude/projects/<repo>/memory) were kept; each repo'"'"'s'
  echo 'handoff and logs stay there. Delete .jbmem.json in one to stop using it.'
  exit "$RC"
fi

# A tool's command, found through an absolute PATH folder without following unsafe symlinks.
tool_path() {
  if ! scan_path_cmd "$1"; then
    if [ "$SCAN_STATE" = unsafe ] && [ -n "$SCAN_RAW" ]; then
      fail "$1 ($SCAN_RAW) could not be verified as a local file. Remove network links from PATH, then run this again."
    fi
    fail "$1 is not on PATH."
  fi
  if [ "$1" = node ]; then
    TP_DIR="${SCAN_PATH%/*}"
    [ -n "$TP_DIR" ] || TP_DIR=/
    TP_RAW_DIR="${SCAN_RAW%/*}"
    [ -n "$TP_RAW_DIR" ] || TP_RAW_DIR=/
    if [ "$HERE" = / ] || [ "$TP_DIR" = "$HERE" ] || [ "$TP_RAW_DIR" = "$HERE" ]; then fail 'the node on PATH is inside this folder. Use the installed Node.'; fi
    case "$TP_DIR" in "$HERE"/*) fail 'the node on PATH is inside this folder. Use the installed Node.' ;; esac
    case "$TP_RAW_DIR" in "$HERE"/*) fail 'the node on PATH is inside this folder. Use the installed Node.' ;; esac
  fi
}

if [ "$PFDEF" = 1 ]; then step "Check the tools (for $NAMES; the --preflight default)"
else step "Check the tools (for $NAMES; tools $PICKED)"; fi
if [ "$PATH_DROPPED" = 1 ]; then warn 'PATH holds an empty entry, ".", a relative folder, a "//" network path or a folder linked to "//", so programs named by bare name can be found in the current folder (a repo) or on a share. This run left those entries out (so a program found only through one counts as missing); remove them from PATH, since every hook starts node by name.'; fi
# Before node runs at all: scan PATH with lstat before stat so shadowed network symlinks fail closed without touching shares.
if ! scan_path_cmd node; then
  if [ "$SCAN_STATE" = unsafe ] && [ -n "$SCAN_RAW" ]; then
    fail "node ($SCAN_RAW) could not be verified as a local file. Remove network links from PATH, then run this again."
  fi
  fail 'node is not on PATH. Install the Node.js LTS (24.22.1 or later), open a new terminal and run this again.'
fi
tool_path node
NODE_RAW="$SCAN_RAW"
NODEV="$(node -p 'process.version' 2>/dev/null)" || fail 'node did not run.'
CHECK_JS="$HERE/tools/install-check.js"
ADVICE="$(node "$CHECK_JS" node-advice 2>/dev/null)" || fail 'could not run tools/install-check.js; is this the release folder?'
if [ -n "$ADVICE" ]; then
  if [ "$OLDNODE" = 1 ]; then warn "$ADVICE (continuing: --allow-old-node)"; else fail "$ADVICE Or run again with --allow-old-node."; fi
else ok "node $NODEV ($NODE_RAW)"; fi
if scan_path_cmd git; then
  GIT_BIN="$SCAN_EXEC"
  ok "$("$GIT_BIN" --version)"
elif [ "$SCAN_STATE" = unsafe ] && [ -n "$SCAN_RAW" ]; then
  warn "git ($SCAN_RAW) could not be verified as a local file and was skipped."
else warn 'git is not on PATH. trailmark works, but logs no commits and shows no branch until it is.'; fi
if [ "$CLAUDE" = 1 ]; then
  if ! scan_path_cmd claude; then
    [ "$SCAN_STATE" = unsafe ] && [ -n "$SCAN_RAW" ] && fail "claude ($SCAN_RAW) could not be verified as a local file. Remove network links from PATH, then run this again."
    fail 'claude is not on PATH. Install Claude Code first, or leave out --claude.'
  fi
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
  if scan_path_cmd codex; then tool_path codex; ok "codex $(codex --version 2>/dev/null | head -n1)"
  elif [ "$SCAN_STATE" = unsafe ] && [ -n "$SCAN_RAW" ]; then fail "codex ($SCAN_RAW) could not be verified as a local file. Remove network links from PATH, then run this again."
  else warn 'codex is not on PATH. The checks still run; add the marketplace from the ChatGPT app (MANUAL.md, "Codex").'; fi
fi
if [ "$AGY" = 1 ]; then
  if ! scan_path_cmd agy; then
    [ "$SCAN_STATE" = unsafe ] && [ -n "$SCAN_RAW" ] && fail "agy ($SCAN_RAW) could not be verified as a local file. Remove network links from PATH, then run this again."
    fail 'agy is not on PATH. Install Antigravity and its agy command first, or leave out --antigravity.'
  fi
  tool_path agy
  ok "agy ($SCAN_RAW)"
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
  if have_optional getent; then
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
if have_optional getfacl; then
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
  if have_optional getfacl && [ -n "$(acl_write 0 "$P")" ]; then fail "$P, which holds this folder, has access-list entries (setfacl) that let others write there. Move the release under your home folder."; fi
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

# install.ps1 -- installs trailmark for Claude Code, Codex and Antigravity, or
# any one or two of them, on Windows, from this release folder. None of the
# three needs another one installed. Runs under Windows PowerShell 5.1 or
# PowerShell 7. install.cmd runs it without changing the machine's execution
# policy.
#
# Which tools: the ones named with -Claude, -Codex and -Antigravity. With none
# named, each tool whose command (claude, codex, agy) is on PATH.
#
# What it does, in order. It stops at the first step that fails and says why.
#   1. Checks Node (present, and not older than its line's October 2026
#      security release), git and the command of each tool.
#   2. Checks this folder and the folders above it: the hooks are loaded from
#      here, so write rights for anyone but you, Administrators, SYSTEM,
#      TrustedInstaller and CREATOR OWNER, or another owner, are refused.
#   3. Checks NoDefaultCurrentDirectoryInExePath (see MANUAL.md); with
#      -SetNoCwdLookup it sets it to 1 for your user.
#   4. Runs the sandbox check (Node's permission model on this PC) of each
#      tool's copy of trailmark.
#   5. Claude Code: refuses if trailmark is already installed from another
#      marketplace, if jb-memory (its old name) is installed, or if a
#      marketplace named trailmark-claude points at another folder, since two
#      copies would each run the hooks (-Repoint allows the last case); then
#      claude plugin validate. Antigravity: agy plugin validate --strict, and an
#      earlier install of trailmark-antigravity is left as it is (a stop when
#      -Antigravity was named, a warning when agy was only found on PATH).
#   6. Claude Code: claude plugin marketplace add <this folder>, claude plugin
#      install trailmark@trailmark-claude (user scope). trailmark@trailmark,
#      the id up to 0.6.3, is moved first when it is installed at user scope:
#      uninstalled, its marketplace (trailmark) removed, and after the install
#      its copy left in Claude Code's plugin cache deleted. Turned off before,
#      it is turned off again after.
#   7. Codex: codex plugin marketplace add <this folder>.
#   8. Antigravity: agy plugin install <this folder>\plugins\trailmark-antigravity.
#   9. With -Watchdog: runs tools\windows\install-trailmark-watchdog.ps1, which adds
#      two scheduled tasks that watch this folder (it asks before recording).
#
# It downloads nothing, changes no file in this folder and touches no repo.
# Settings it changes: what the claude, codex and agy commands write when a
# marketplace is added or removed and a plugin installed or uninstalled, and,
# only with -SetNoCwdLookup, one user environment variable. The only files it
# deletes are the old copies of step 6.
#
#   .\install.ps1                  install for each tool found on PATH
#   .\install.ps1 -Claude          install for Claude Code
#   .\install.ps1 -Codex           add the Codex marketplace
#   .\install.ps1 -Antigravity     install for Antigravity
#                                  (the three can be combined)
#   .\install.ps1 -Watchdog        also install trailmark-watchdog
#   .\install.ps1 -SetNoCwdLookup  also set NoDefaultCurrentDirectoryInExePath=1
#   .\install.ps1 -Check           run the checks only, change nothing
#   .\install.ps1 -Doctor          -Check for trailmark doctor (installed Antigravity ok)
#   .\install.ps1 -Uninstall       uninstall from the tools named, or from each
#                                  one found; for Claude Code under the new and
#                                  the old id (memory folders are kept)
#   .\install.ps1 -AllowOldNode    continue on a Node below the security floor
#   .\install.ps1 -Preflight       -Check for the migration script, for Claude
#                                  Code: jb-memory, which it removes after these
#                                  checks, doesn't count
#   .\install.ps1 -Repoint         let an existing trailmark-claude marketplace
#                                  that points elsewhere point here instead, or
#                                  move trailmark@trailmark from another folder

param(
  [switch]$Claude,
  [switch]$Codex,
  [switch]$Antigravity,
  [switch]$Watchdog,
  [switch]$SetNoCwdLookup,
  [switch]$Check,
  [switch]$Uninstall,
  [switch]$AllowOldNode,
  [switch]$Repoint,
  [switch]$Preflight,
  [switch]$Doctor,
  [switch]$FindNode
)
$tmIsWin = ([Environment]::OSVersion.Platform -eq [PlatformID]::Win32NT)
# Shared Windows local-path and reparse-point helpers for -FindNode and the main
# installer: checks QueryDosDeviceW before GetDriveTypeW (expanding drive-letter
# \??\<drive>:\ subst targets and refusing network/WSL redirectors and non-\Device\
# DOS targets without opening them), allows in-place local OneDrive
# IO_REPARSE_TAG_CLOUD* directories, and walks every component across up to 40
# subst or reparse hops with FILE_FLAG_OPEN_REPARSE_POINT and FSCTL_GET_REPARSE_POINT
# before GetFinalPathNameByHandleW so network links are refused without following
# them. Uses .NET methods and kernel32 P/Invoke only (zero cmdlets).
if ($tmIsWin) {
  if (-not ('TmKernel32Path' -as [type])) {
    $tmAsmName = [Reflection.AssemblyName]::new('TmWin32PathAsm')
    $tmAbMethod = [Reflection.Emit.AssemblyBuilder].GetMethod('DefineDynamicAssembly', [Type[]]@([Reflection.AssemblyName], [Reflection.Emit.AssemblyBuilderAccess]))
    $tmAb = $(if ($tmAbMethod) { [Reflection.Emit.AssemblyBuilder]::DefineDynamicAssembly($tmAsmName, [Reflection.Emit.AssemblyBuilderAccess]::Run) } else { [AppDomain]::CurrentDomain.DefineDynamicAssembly($tmAsmName, [Reflection.Emit.AssemblyBuilderAccess]::Run) })
    $tmMb = $tmAb.DefineDynamicModule('TmWin32PathMod')
    $tmTb = $tmMb.DefineType('TmKernel32Path', [Reflection.TypeAttributes]::Public -bor [Reflection.TypeAttributes]::Abstract -bor [Reflection.TypeAttributes]::Sealed)
    $tmPFlags = [Reflection.MethodAttributes]::Public -bor [Reflection.MethodAttributes]::Static -bor [Reflection.MethodAttributes]::PinvokeImpl
    $tmMOpen = $tmTb.DefinePInvokeMethod('CreateFileW', 'kernel32.dll', $tmPFlags, [Reflection.CallingConventions]::Standard, [IntPtr], [Type[]]@([string], [uint32], [uint32], [IntPtr], [uint32], [uint32], [IntPtr]), [Runtime.InteropServices.CallingConvention]::Winapi, [Runtime.InteropServices.CharSet]::Unicode)
    $tmMOpen.SetImplementationFlags($tmMOpen.GetMethodImplementationFlags() -bor [Reflection.MethodImplAttributes]::PreserveSig)
    $tmMInfo = $tmTb.DefinePInvokeMethod('GetFileInformationByHandle', 'kernel32.dll', $tmPFlags, [Reflection.CallingConventions]::Standard, [bool], [Type[]]@([IntPtr], [byte[]]), [Runtime.InteropServices.CallingConvention]::Winapi, [Runtime.InteropServices.CharSet]::Unicode)
    $tmMInfo.SetImplementationFlags($tmMInfo.GetMethodImplementationFlags() -bor [Reflection.MethodImplAttributes]::PreserveSig)
    $tmMIoctl = $tmTb.DefinePInvokeMethod('DeviceIoControl', 'kernel32.dll', $tmPFlags, [Reflection.CallingConventions]::Standard, [bool], [Type[]]@([IntPtr], [uint32], [IntPtr], [uint32], [byte[]], [uint32], [uint32].MakeByRefType(), [IntPtr]), [Runtime.InteropServices.CallingConvention]::Winapi, [Runtime.InteropServices.CharSet]::Unicode)
    $tmMIoctl.SetImplementationFlags($tmMIoctl.GetMethodImplementationFlags() -bor [Reflection.MethodImplAttributes]::PreserveSig)
    $tmMQdd = $tmTb.DefinePInvokeMethod('QueryDosDeviceW', 'kernel32.dll', $tmPFlags, [Reflection.CallingConventions]::Standard, [uint32], [Type[]]@([string], [char[]], [uint32]), [Runtime.InteropServices.CallingConvention]::Winapi, [Runtime.InteropServices.CharSet]::Unicode)
    $tmMQdd.SetImplementationFlags($tmMQdd.GetMethodImplementationFlags() -bor [Reflection.MethodImplAttributes]::PreserveSig)
    $tmMGdt = $tmTb.DefinePInvokeMethod('GetDriveTypeW', 'kernel32.dll', $tmPFlags, [Reflection.CallingConventions]::Standard, [uint32], [Type[]]@([string]), [Runtime.InteropServices.CallingConvention]::Winapi, [Runtime.InteropServices.CharSet]::Unicode)
    $tmMGdt.SetImplementationFlags($tmMGdt.GetMethodImplementationFlags() -bor [Reflection.MethodImplAttributes]::PreserveSig)
    $tmMFinal = $tmTb.DefinePInvokeMethod('GetFinalPathNameByHandleW', 'kernel32.dll', $tmPFlags, [Reflection.CallingConventions]::Standard, [uint32], [Type[]]@([IntPtr], [Text.StringBuilder], [uint32], [uint32]), [Runtime.InteropServices.CallingConvention]::Winapi, [Runtime.InteropServices.CharSet]::Unicode)
    $tmMFinal.SetImplementationFlags($tmMFinal.GetMethodImplementationFlags() -bor [Reflection.MethodImplAttributes]::PreserveSig)
    $tmMClose = $tmTb.DefinePInvokeMethod('CloseHandle', 'kernel32.dll', $tmPFlags, [Reflection.CallingConventions]::Standard, [bool], [Type[]]@([IntPtr]), [Runtime.InteropServices.CallingConvention]::Winapi, [Runtime.InteropServices.CharSet]::Unicode)
    $tmMClose.SetImplementationFlags($tmMClose.GetMethodImplementationFlags() -bor [Reflection.MethodImplAttributes]::PreserveSig)
    [void]$tmTb.CreateType()
  }
  function Test-TmBadSegmentChars([string]$Seg) {
    for ($k = 0; $k -lt $Seg.Length; $k++) {
      $c = [int][char]$Seg[$k]
      if ($c -lt 32 -or $c -eq 0xFFFD -or $c -eq 34 -or $c -eq 42 -or $c -eq 58 -or $c -eq 60 -or $c -eq 62 -or $c -eq 63 -or $c -eq 124) { return $true }
    }
    return $false
  }
  function Test-TmStrictReparseSegments([string]$Text, [bool]$AllowRelative) {
    if (-not $Text -or $Text.Length -gt 4096) { return $false }
    $s = $Text.Replace('/'[0], '\'[0])
    $startIdx = 0
    if ($AllowRelative) {
      if ($s.StartsWith('\'[0]) -or $s.IndexOf(':'[0]) -ge 0) { return $false }
    } else {
      if ($s -notmatch '^[A-Za-z]:\\') { return $false }
      $startIdx = 1
    }
    $segs = $s.Split('\'[0])
    for ($i = $startIdx; $i -lt $segs.Length; $i++) {
      $g = $segs[$i]
      if (-not $g -or $g -eq '.' -or $g -eq '..') { continue }
      if (Test-TmBadSegmentChars $g) { return $false }
      $lastCh = $g[$g.Length - 1]
      if ($lastCh -eq '.'[0] -or $lastCh -eq ' '[0]) { return $false }
    }
    return $true
  }
  function ConvertTo-TmCleanWinDir([string]$Raw) {
    if (-not $Raw -or $Raw.Length -gt 4096) { return '' }
    $s = $Raw.Replace('/'[0], '\'[0])
    if ($s.StartsWith('\\?\') -and $s.Length -ge 7 -and $s.Substring(4) -match '^[A-Za-z]:\\') { $s = $s.Substring(4) }
    if ($s -match '^\\\\|^\\\?\?\\' -or $s -notmatch '^[A-Za-z]:\\') { return '' }
    $segs = $s.Split('\'[0])
    $out = [System.Collections.Generic.List[string]]::new()
    $out.Add($segs[0])
    for ($i = 1; $i -lt $segs.Length; $i++) {
      $g = $segs[$i]
      if (-not $g -or $g -eq '.') { continue }
      if ($g -eq '..') { if ($out.Count -gt 1) { $out.RemoveAt($out.Count - 1) }; continue }
      if (Test-TmBadSegmentChars $g) { return '' }
      $trimmed = $g.TrimEnd('.'[0], ' '[0])
      if (-not $trimmed) { return '' }
      $out.Add($trimmed)
    }
    $joined = [string]::Join('\', $out)
    if ($joined.Length -eq 2) { $joined += '\' }
    if ($joined.Length -gt 4096) { return '' }
    return $joined
  }
  function Read-TmReparseTarget([byte[]]$Buf, [uint32]$BytesRet, [string]$ParentDir) {
    if (-not $Buf -or $BytesRet -lt 8) { return '' }
    $tag = [BitConverter]::ToInt32($Buf, 0)
    if ($tag -eq 0xA000000C) {
      if ($BytesRet -lt 20) { return '' }
      $subOff = [int][BitConverter]::ToUInt16($Buf, 8)
      $subLen = [int][BitConverter]::ToUInt16($Buf, 10)
      $flags = [BitConverter]::ToUInt32($Buf, 16)
      if ($subLen -le 0 -or ($subLen % 2) -ne 0 -or (20 + $subOff + $subLen) -gt [int]$BytesRet) { return '' }
      $sub = [Text.Encoding]::Unicode.GetString($Buf, 20 + $subOff, $subLen)
      if (($flags -band 1) -ne 0) {
        if (-not (Test-TmStrictReparseSegments $sub $true)) { return '' }
        return (ConvertTo-TmCleanWinDir ($ParentDir.TrimEnd('\'[0]) + '\' + $sub))
      }
      if ($sub -match '^(\\\?\?\\|\\\\\?\\)[A-Za-z]:(\\|$)') {
        $sub = $sub.Substring(4)
        if ($sub.Length -eq 2) { $sub += '\' }
      }
      if (-not (Test-TmStrictReparseSegments $sub $false)) { return '' }
      return (ConvertTo-TmCleanWinDir $sub)
    }
    if ($tag -eq 0xA0000003) {
      if ($BytesRet -lt 16) { return '' }
      $subOff = [int][BitConverter]::ToUInt16($Buf, 8)
      $subLen = [int][BitConverter]::ToUInt16($Buf, 10)
      if ($subLen -le 0 -or ($subLen % 2) -ne 0 -or (16 + $subOff + $subLen) -gt [int]$BytesRet) { return '' }
      $sub = [Text.Encoding]::Unicode.GetString($Buf, 16 + $subOff, $subLen)
      if ($sub -match '^(\\\?\?\\|\\\\\?\\)[A-Za-z]:(\\|$)') {
        $sub = $sub.Substring(4)
        if ($sub.Length -eq 2) { $sub += '\' }
      }
      if (-not (Test-TmStrictReparseSegments $sub $false)) { return '' }
      return (ConvertTo-TmCleanWinDir $sub)
    }
    return ''
  }
  function Resolve-TmDriveStep([string]$CurPath) {
    if (-not $CurPath -or $CurPath -notmatch '^[A-Za-z]:\\') { return @{ Ok = $false; Subst = '' } }
    $qbuf = [char[]]::new(4096)
    $ql = [TmKernel32Path]::QueryDosDeviceW($CurPath.Substring(0, 2), $qbuf, [uint32]$qbuf.Length)
    if ($ql -eq 0 -or $ql -gt [uint32]$qbuf.Length) { return @{ Ok = $false; Subst = '' } }
    $qs = [string]::new($qbuf, 0, [int]$ql).Split([char]0)[0]
    if (-not $qs) { return @{ Ok = $false; Subst = '' } }
    if ($qs.StartsWith('\??\')) {
      if ($qs -notmatch '^\\\?\?\\[A-Za-z]:(\\|$)') { return @{ Ok = $false; Subst = '' } }
      $base = $qs.Substring(4)
      if ($base.Length -eq 2) { $base += '\' }
      if (-not (Test-TmStrictReparseSegments $base $false)) { return @{ Ok = $false; Subst = '' } }
      $rest = $CurPath.Substring(3)
      $comb = $(if ($rest) { $base.TrimEnd('\'[0]) + '\' + $rest } else { $base })
      $cleanComb = ConvertTo-TmCleanWinDir $comb
      if (-not $cleanComb) { return @{ Ok = $false; Subst = '' } }
      return @{ Ok = $true; Subst = $cleanComb }
    }
    if ($qs -notmatch '^\\Device\\' -or $qs -match '^\\Device\\(LanmanRedirector|Mup|WebDavRedirector|MRxNfs|RdpDr|P9Rdr)') {
      return @{ Ok = $false; Subst = '' }
    }
    $dt = [TmKernel32Path]::GetDriveTypeW($CurPath.Substring(0, 3))
    if ($dt -le [uint32]1 -or $dt -eq [uint32]4) {
      return @{ Ok = $false; Subst = '' }
    }
    return @{ Ok = $true; Subst = '' }
  }
  function Inspect-TmLocalPath([string]$Target, [bool]$RequireFile = $false, [bool]$DistinguishMissing = $false) {
    $cur = ConvertTo-TmCleanWinDir $Target
    if (-not $cur) { return @{ State = 'unsafe'; Path = '' } }
    $infoBuf = [byte[]]::new(52)
    $repBuf = [byte[]]::new(16384)
    for ($hop = 0; $hop -le 40; $hop++) {
      if (-not $cur -or $cur.Length -gt 4096) { return @{ State = 'unsafe'; Path = '' } }
      $dStep = Resolve-TmDriveStep $cur
      if (-not $dStep.Ok) { return @{ State = 'unsafe'; Path = '' } }
      if ($dStep.Subst) { $cur = $dStep.Subst; continue }
      $root = $cur.Substring(0, 3)
      [string[]]$parts = @(if ($cur.Length -gt 3) { $cur.Substring(3).Split('\'[0]) })
      $relinked = $false
      $at = $root
      for ($idx = 0; $idx -le $parts.Length; $idx++) {
        $isLast = ($idx -eq $parts.Length)
        $parentAt = $(if ($idx -le 1) { $root } else { $at })
        $at = $(if ($idx -eq 0) { $root } elseif ($idx -eq 1) { $root + $parts[0] } else { $at + '\' + $parts[$idx - 1] })
        $h = [TmKernel32Path]::CreateFileW('\\?\' + $at, [uint32]0, [uint32]7, [IntPtr]::Zero, [uint32]3, [uint32]0x02200000, [IntPtr]::Zero)
        if ($h -eq [IntPtr]::Zero -or $h -eq [IntPtr](-1)) {
          if ($DistinguishMissing -and $idx -gt 0) {
            try {
              $found = [IO.Directory]::GetFileSystemEntries($parentAt, $parts[$idx - 1])
              if ($found -and $found.Length -gt 0) { return @{ State = 'unsafe'; Path = '' } }
              return @{ State = 'missing'; Path = '' }
            } catch {
              return @{ State = 'unsafe'; Path = '' }
            }
          }
          return @{ State = 'unsafe'; Path = '' }
        }
        try {
          if (-not [TmKernel32Path]::GetFileInformationByHandle($h, $infoBuf)) { return @{ State = 'unsafe'; Path = '' } }
          $attr = [BitConverter]::ToUInt32($infoBuf, 0)
          if (($attr -band 0x400) -ne 0) {
            [uint32]$bytesRet = 0
            if (-not [TmKernel32Path]::DeviceIoControl($h, [uint32]0x000900A8, [IntPtr]::Zero, [uint32]0, $repBuf, [uint32]$repBuf.Length, [ref]$bytesRet, [IntPtr]::Zero)) {
              return @{ State = 'unsafe'; Path = '' }
            }
            $tag = $(if ($bytesRet -ge 4) { [BitConverter]::ToInt32($repBuf, 0) } else { 0 })
            $isInPlaceCloudDir = (($attr -band 0x10) -ne 0) -and (($tag -band 0xFFFF0FFF) -eq 0x9000001A)
            if (-not $isInPlaceCloudDir) {
              $repTarget = Read-TmReparseTarget $repBuf $bytesRet $parentAt
              if (-not $repTarget) { return @{ State = 'unsafe'; Path = '' } }
              if (-not $isLast) {
                $remList = [System.Collections.Generic.List[string]]::new()
                for ($r = $idx; $r -lt $parts.Length; $r++) { $remList.Add($parts[$r]) }
                $cur = ConvertTo-TmCleanWinDir ($repTarget.TrimEnd('\'[0]) + '\' + [string]::Join('\', $remList))
              } else {
                $cur = $repTarget
              }
              if (-not $cur) { return @{ State = 'unsafe'; Path = '' } }
              $relinked = $true
              break
            }
          }
          if (-not $isLast) {
            if (($attr -band 0x10) -eq 0) { return @{ State = 'unsafe'; Path = '' } }
          } else {
            if ($RequireFile) {
              if (($attr -band 0x10) -ne 0) { return @{ State = 'unsafe'; Path = '' } }
            } else {
              if (($attr -band 0x10) -eq 0) { return @{ State = 'unsafe'; Path = '' } }
            }
            $sb = [Text.StringBuilder]::new(1024)
            $len = [TmKernel32Path]::GetFinalPathNameByHandleW($h, $sb, [uint32]$sb.Capacity, [uint32]0)
            if ($len -ge $sb.Capacity) {
              $sb = [Text.StringBuilder]::new([int]($len + 4))
              $len = [TmKernel32Path]::GetFinalPathNameByHandleW($h, $sb, [uint32]$sb.Capacity, [uint32]0)
            }
            if ($len -eq 0) { return @{ State = 'unsafe'; Path = '' } }
            $fp = $sb.ToString()
            if ($fp -notmatch '^\\\\\?\\[A-Za-z]:\\') { return @{ State = 'unsafe'; Path = '' } }
            $plain = $fp.Substring(4)
            $finalDrv = Resolve-TmDriveStep ($(if ($plain.Length -eq 2) { $plain + '\' } else { $plain }))
            if (-not $finalDrv.Ok -or $finalDrv.Subst) { return @{ State = 'unsafe'; Path = '' } }
            $finalNorm = $(if ($plain.Length -gt 3) { $plain.TrimEnd('\'[0]) } else { $plain })
            return @{ State = 'ok'; Path = $finalNorm }
          }
        } finally {
          [void][TmKernel32Path]::CloseHandle($h)
        }
      }
      if (-not $relinked) { return @{ State = 'unsafe'; Path = '' } }
    }
    return @{ State = 'unsafe'; Path = '' }
  }
  function Get-TmReleaseEntryState([string]$EntryPath, [bool]$ExpectDir) {
    $cleanEntry = ConvertTo-TmCleanWinDir $EntryPath
    if (-not $cleanEntry) { return 'unsafe' }
    $h = [TmKernel32Path]::CreateFileW('\\?\' + $cleanEntry, [uint32]0, [uint32]7, [IntPtr]::Zero, [uint32]3, [uint32]0x02200000, [IntPtr]::Zero)
    if ($h -eq [IntPtr]::Zero -or $h -eq [IntPtr](-1)) { return 'missing' }
    try {
      $ib = [byte[]]::new(52)
      if (-not [TmKernel32Path]::GetFileInformationByHandle($h, $ib)) { return 'unsafe' }
      $attr = [BitConverter]::ToUInt32($ib, 0)
      $isDir = (($attr -band 0x10) -ne 0)
      if ($ExpectDir -ne $isDir) { return 'unsafe' }
      if (($attr -band 0x400) -ne 0) {
        $rb = [byte[]]::new(16384)
        [uint32]$br = 0
        if (-not [TmKernel32Path]::DeviceIoControl($h, [uint32]0x000900A8, [IntPtr]::Zero, [uint32]0, $rb, [uint32]$rb.Length, [ref]$br, [IntPtr]::Zero)) { return 'unsafe' }
        $tag = $(if ($br -ge 4) { [BitConverter]::ToInt32($rb, 0) } else { 0 })
        # Allow hydrated OneDrive IO_REPARSE_TAG_CLOUD* (0x9000*01A) entries; refuse symlinks, junctions and unhydrated placeholders.
        if (($tag -band 0xFFFF0FFF) -ne 0x9000001A) { return 'unsafe' }
        if (-not $isDir -and (($attr -band 0x00401000) -ne 0)) { return 'unsafe' }
      }
      return 'ok'
    } finally {
      [void][TmKernel32Path]::CloseHandle($h)
    }
  }
  function Resolve-TmFinalLocal([string]$Target, [bool]$RequireFile = $false) {
    $res = Inspect-TmLocalPath $Target $RequireFile $false
    if ($res.State -eq 'ok') { return $res.Path }
    return ''
  }
}
if ($FindNode) {
  if (-not $tmIsWin) { exit 1 }
  $ErrorActionPreference = 'Stop'
  try {
    $hereClean = ConvertTo-TmCleanWinDir ([IO.Path]::GetDirectoryName($MyInvocation.MyCommand.Path))
    $hereFinal = $(if ($hereClean) { Resolve-TmFinalLocal $hereClean $false } else { '' })
    if (-not $hereClean -or -not $hereFinal) { exit 1 }
    if ((Get-TmReleaseEntryState ($hereFinal.TrimEnd('\'[0]) + '\install.ps1') $false) -ne 'ok') { exit 1 }
    $tmCmdState = Get-TmReleaseEntryState ($hereFinal.TrimEnd('\'[0]) + '\trailmark.cmd') $false
    if ($tmCmdState -eq 'unsafe') { exit 1 }
    if ($tmCmdState -eq 'ok') {
      $tmToolsDir = $hereFinal.TrimEnd('\'[0]) + '\tools'
      $tmCliFile = $tmToolsDir + '\trailmark-cli.js'
      if ((Get-TmReleaseEntryState $tmToolsDir $true) -ne 'ok' -or (Get-TmReleaseEntryState $tmCliFile $false) -ne 'ok') {
        [Console]::Out.WriteLine('TM_REL_MISSING:1')
        exit 1
      }
    }
    $cwdClean = ConvertTo-TmCleanWinDir ([Environment]::CurrentDirectory)
    $cwdFinal = $(if ($cwdClean) { Resolve-TmFinalLocal $cwdClean $false } else { '' })
    if (-not $cwdClean -or -not $cwdFinal) { exit 1 }
    $hereKeys = [System.Collections.Generic.List[string]]::new()
    foreach ($hk in @($hereClean, $hereFinal)) { if ($hk) { $lo = $hk.ToLowerInvariant(); if (-not $hereKeys.Contains($lo)) { $hereKeys.Add($lo) } } }
    $cwdKeys = [System.Collections.Generic.List[string]]::new()
    foreach ($ck in @($cwdClean, $cwdFinal)) { if ($ck) { $lo = $ck.ToLowerInvariant(); if (-not $cwdKeys.Contains($lo)) { $cwdKeys.Add($lo) } } }
    $rawPath = [string][Environment]::GetEnvironmentVariable('PATH', 'Process')
    foreach ($part in ($rawPath -split ';')) {
      $t = $part.Trim()
      if ($t.StartsWith('"'[0]) -and $t.EndsWith('"'[0]) -and $t.Length -ge 2) { $t = $t.Substring(1, $t.Length - 2).Trim() }
      if (-not $t -or $t.Contains('"'[0])) { continue }
      $dirClean = ConvertTo-TmCleanWinDir $t
      if (-not $dirClean) { continue }
      $dirFinal = Resolve-TmFinalLocal $dirClean $false
      if (-not $dirFinal) { continue }
      $dks = @($dirClean.ToLowerInvariant(), $dirFinal.ToLowerInvariant())
      $skipDir = $false
      foreach ($dk in $dks) {
        foreach ($hk in $hereKeys) {
          $hp = $hk.TrimEnd('\'[0]) + '\'
          if ($dk -eq $hk -or $dk.StartsWith($hp)) { $skipDir = $true }
        }
        foreach ($ck in $cwdKeys) {
          if ($dk -eq $ck) { $skipDir = $true }
        }
      }
      if ($skipDir) { continue }
      $cand = [IO.Path]::Combine($dirFinal, 'node.exe')
      $candFinal = Resolve-TmFinalLocal $cand $true
      if (-not $candFinal) { continue }
      $candParent = [IO.Path]::GetDirectoryName($candFinal).ToLowerInvariant()
      $badTarget = $false
      foreach ($hk in $hereKeys) {
        $hp = $hk.TrimEnd('\'[0]) + '\'
        if ($candParent -eq $hk -or $candParent.StartsWith($hp)) { $badTarget = $true }
      }
      foreach ($ck in $cwdKeys) {
        if ($candParent -eq $ck) { $badTarget = $true }
      }
      if ($badTarget) { continue }
      [Console]::Out.WriteLine('TM_NODE_OK:' + $candFinal)
      exit 0
    }
  } catch {
    exit 1
  }
  exit 1
}
if ($Doctor) { $Check = [switch]$true }
if ($Uninstall -and ($Check -or $Preflight)) {
  Write-Host '  FAIL  -Uninstall cannot be combined with -Check, -Doctor or -Preflight.' -ForegroundColor Red
  exit 2
}
# Windows PowerShell 5.1 started from PowerShell 7 inherits its PSModulePath,
# finds PowerShell 7's copies of its own modules first, and then fails to load
# Get-Acl, ConvertFrom-Json and the like. PowerShell 7's entries are dropped.
if ($PSVersionTable.PSVersion.Major -lt 6 -and $env:PSModulePath) {
  # PowerShell 7's folders, wherever it was installed from (installer, Store,
  # Scoop), are dropped, and Windows PowerShell's own modules come first.
  # Built with language features only: cmdlets from those modules can't load yet.
  $tmPsPaths = [System.Collections.Generic.List[string]]::new()
  foreach ($e in (@("$PSHOME\Modules") + @($env:PSModulePath -split ';'))) {
    if ($e -and $e -notmatch '(^|\\)PowerShell\\|\\WindowsApps\\Microsoft\.PowerShell|\\pwsh\\' -and -not $tmPsPaths.Contains($e)) { $tmPsPaths.Add($e) }
  }
  $env:PSModulePath = $tmPsPaths -join ';'
}

# Programs are run by name (node, claude, codex, agy, git), and the claude and
# codex .cmd shims start node by name: PATH keeps only absolute local folders for
# this run, so "." or a relative entry can't find one in the current folder and a
# UNC folder or link to a network share is skipped before Resolve-TmCommand or a child touches it.
$ErrorActionPreference = 'Continue'
$tmPathKeep = [System.Collections.Generic.List[string]]::new()
$tmPathDropped = ''
$tmBadPathChars = [IO.Path]::GetInvalidPathChars()
foreach ($p in ([string]$env:PATH).Split([IO.Path]::PathSeparator)) {
  $t = $p.Trim()
  if ($t.StartsWith('"'[0]) -and $t.EndsWith('"'[0]) -and $t.Length -ge 2) { $t = $t.Substring(1, $t.Length - 2).Trim() }
  if ($t -eq '') { continue }
  if ($t.Contains('"'[0]) -or $t.IndexOfAny($tmBadPathChars) -ge 0) { continue }
  # Drive-relative forms (C:, C:x) and a rooted path without a drive (\x) count as relative.
  if (-not [IO.Path]::IsPathRooted($t) -or $t -match '^[A-Za-z]:([^\\/]|$)' -or ($t -match '^[\\/][^\\/]' -and [IO.Path]::DirectorySeparatorChar -eq '\')) { if (-not $tmPathDropped) { $tmPathDropped = $t }; continue }
  if ($tmIsWin) {
    $tmCleanDir = ConvertTo-TmCleanWinDir $t
    if (-not $tmCleanDir) { continue }
    $tmFinalDir = Resolve-TmFinalLocal $tmCleanDir $false
    if (-not $tmFinalDir) { continue }
    $tmPathKeep.Add($tmFinalDir)
  } else {
    $tmPathKeep.Add($p)
  }
}
$env:PATH = $tmPathKeep -join [IO.Path]::PathSeparator

# cmd.exe, which runs the claude and codex .cmd shims, would otherwise look
# for node.exe in the current folder (a repo) before PATH. For this run only.
$env:NoDefaultCurrentDirectoryInExePath = '1'
# UTF-8 both ways with node and claude, so paths outside ASCII survive.
$OutputEncoding = New-Object System.Text.UTF8Encoding $false
try { [Console]::OutputEncoding = New-Object System.Text.UTF8Encoding $false } catch { }
$tmRawHere = [IO.Path]::GetDirectoryName($MyInvocation.MyCommand.Path)
if ($tmIsWin) {
  $here = Resolve-TmFinalLocal $tmRawHere $false
  if (-not $here) { Write-Host '  FAIL  this release folder path could not be verified as local.' -ForegroundColor Red; exit 1 }
} else {
  $here = (Resolve-Path -LiteralPath $tmRawHere).ProviderPath.TrimEnd('\')
  if ($here -match '^[A-Za-z]:$') { $here += '\' }
}
$mkt    = 'trailmark-claude'
$plugin = 'trailmark'
# The marketplace name up to 0.6.3: trailmark@trailmark is moved to the new id.
$oldMkt = 'trailmark'
$agyPlugin = 'trailmark-antigravity'

$tmPathext = [System.Collections.Generic.List[string]]::new()
foreach ($pe in (([string]$(if ($env:PATHEXT) { $env:PATHEXT } else { '.COM;.EXE;.BAT;.CMD' })) -split ';')) {
  $peTrim = $pe.Trim()
  if ($peTrim -match '^\.[A-Za-z0-9]+$' -and -not $tmPathext.Contains($peTrim.ToUpperInvariant())) {
    $tmPathext.Add($peTrim.ToUpperInvariant())
  }
}
if ($tmPathext.Count -eq 0) { foreach ($pe in @('.COM', '.EXE', '.BAT', '.CMD')) { $tmPathext.Add($pe) } }
if ($tmIsWin) { $env:PATHEXT = ($tmPathext -join ';') }
$tmSearchExts = [System.Collections.Generic.List[string]]::new()
foreach ($pe in $tmPathext) { $tmSearchExts.Add($pe) }
if (-not $tmSearchExts.Contains('.PS1')) { $tmSearchExts.Add('.PS1') }

function Resolve-TmCommand([string]$Name) {
  if (-not $Name) { return '' }
  if (-not $tmIsWin) {
    $cmdInfo = Get-Command $Name -CommandType Application -ErrorAction SilentlyContinue | Select-Object -First 1
    return $(if ($cmdInfo) { [string]$cmdInfo.Source } else { '' })
  }
  foreach ($dir in $tmPathKeep) {
    foreach ($ext in $tmSearchExts) {
      $cand = [IO.Path]::Combine($dir, ($Name + $ext))
      $insp = Inspect-TmLocalPath $cand $true $true
      if ($insp.State -eq 'unsafe') { return '' }
      if ($insp.State -eq 'ok') {
        # PowerShell resolves .ps1 scripts on PATH ahead of later PATH folders even
        # when .PS1 is omitted from PATHEXT; node must never resolve to a .ps1 shim.
        if ($ext -eq '.PS1' -and $Name -ieq 'node') { return '' }
        return $insp.Path
      }
    }
  }
  return ''
}

function Step([string]$t) { Write-Host ''; Write-Host "=== $t" }
function Ok([string]$t) { Write-Host ('  ok    ' + $t) }
function Warn([string]$t) { Write-Host ('  WARN  ' + $t) -ForegroundColor Yellow }
function Fail([string]$t) { Write-Host ('  FAIL  ' + $t) -ForegroundColor Red; exit 1 }
function Have([string]$n) { return [bool](Resolve-TmCommand $n) }
# Runs a verified local command and returns its output as one string; $LASTEXITCODE is kept.
function Run([string]$Exe, [string[]]$A) {
  $runExe = $(if ($tmIsWin -and -not [IO.Path]::IsPathRooted($Exe)) { Resolve-TmCommand $Exe } else { $Exe })
  if (-not $runExe) { $global:LASTEXITCODE = 1; return '' }
  $global:LASTEXITCODE = 0
  $o = & $runExe @A 2>&1 | ForEach-Object { [string]$_ }
  return ($o -join "`n")
}
# Standard output only, for output that is parsed: a notice the command
# prints on stderr (an update is available, say) must not end up in the JSON.
function RunOut([string]$Exe, [string[]]$A) {
  $runExe = $(if ($tmIsWin -and -not [IO.Path]::IsPathRooted($Exe)) { Resolve-TmCommand $Exe } else { $Exe })
  if (-not $runExe) { $global:LASTEXITCODE = 1; return '' }
  $global:LASTEXITCODE = 0
  $o = & $runExe @A 2>$null | ForEach-Object { [string]$_ }
  return ($o -join "`n")
}
# The checks that parse JSON run tools\install-check.js, never JavaScript on
# the command line: Windows PowerShell 5.1 drops the quotes inside a native
# argument, which made such code fail silently. Returns the printed value, or
# $null when the input wasn't the list expected (exit code 3) or node failed.
$checkJs = Join-Path $here 'tools\install-check.js'
function NodeCheck([string]$What, [string]$In, [string]$Arg = '') {
  # Without node the call below fails and leaves an older exit code in
  # $LASTEXITCODE, so a missing node is a failure of its own.
  $nodeExe = $(if ($tmIsWin) { Resolve-TmCommand 'node' } else { 'node' })
  if (-not $nodeExe -or (-not $tmIsWin -and -not (Have 'node'))) { return $null }
  if ($tmIsWin -and $nodeExe.StartsWith($here.TrimEnd('\') + '\', [StringComparison]::OrdinalIgnoreCase)) { return $null }
  $a = @($checkJs, $What); if ($Arg) { $a += $Arg }
  $global:LASTEXITCODE = 0
  $o = $In | & $nodeExe @a 2>$null
  if ($LASTEXITCODE -ne 0) { return $null }
  return ([string]($o -join "`n")).Trim()
}

# The migration's preflight is about the Claude Code plugin only.
$pfDefault = $false
if ($Preflight -and -not ($Claude -or $Codex -or $Antigravity)) { $Claude = [switch]$true; $pfDefault = $true }
# No tool named: each one whose command is on PATH. For -Uninstall, Codex
# also counts when its config.toml is there (the ChatGPT app without the CLI).
$tmRawCodexEnv = ([string]$env:CODEX_HOME).Trim()
$tmRawUserEnv = ([string]$env:USERPROFILE).Trim()
$codexHomeUnset = (-not $tmRawCodexEnv -and -not $tmRawUserEnv)
$codexHome = $(if ($tmRawCodexEnv) { $tmRawCodexEnv } elseif ($tmRawUserEnv) { $tmRawUserEnv.TrimEnd('\'[0], '/'[0]) + '\.codex' } else { '' })
$codexCfgPath = $(if ($codexHome) { $codexHome.TrimEnd('\'[0], '/'[0]) + '\config.toml' } else { '' })
$codexCfgCheck = $(if ($codexHomeUnset) { @{ State = 'missing'; Path = '' } } elseif ($tmIsWin) { Inspect-TmLocalPath $codexCfgPath $true $true } elseif ([IO.File]::Exists($codexCfgPath)) { @{ State = 'ok'; Path = $codexCfgPath } } else { @{ State = 'missing'; Path = '' } })
$picked = 'named'
if (-not ($Claude -or $Codex -or $Antigravity)) {
  $picked = 'found'
  if (Have 'claude') { $Claude = [switch]$true }
  if ((Have 'codex') -or ($Uninstall -and $codexCfgCheck.State -ne 'missing')) { $Codex = [switch]$true }
  if (Have 'agy') { $Antigravity = [switch]$true }
  if (-not ($Claude -or $Codex -or $Antigravity)) { Fail 'none of claude (Claude Code), codex (Codex) or agy (Antigravity) is on PATH. Install one, open a new terminal and run this again, or name the tool: -Claude, -Codex or -Antigravity.' }
}
$names = @()
if ($Claude) { $names += 'Claude Code' }
if ($Codex) { $names += 'Codex' }
if ($Antigravity) { $names += 'Antigravity' }
$names = $names -join ', '

if ($Uninstall) {
  Step "Uninstall ($names)"
  # Exit 2 when a step failed for a reason other than "already gone".
  $rc = 0
  if ($Claude) {
    if (-not (Have 'claude')) { Warn 'claude is not on PATH, so the Claude Code plugin was left as it is.'; $rc = 2 }
    else {
      # The new id, then the old one (trailmark@trailmark, up to 0.6.3).
      foreach ($m in @($mkt, $oldMkt)) {
        $o = Run 'claude' @('plugin', 'uninstall', "$plugin@$m", '--json')
        if ($LASTEXITCODE -eq 0) { Ok "uninstalled $plugin@$m" }
        elseif ($o -match '"failureCode"\s*:\s*"not_installed"') { Ok "$plugin@$m was not installed" }
        else { Warn "claude plugin uninstall $plugin@$m failed: $o"; $rc = 2 }
        $o = Run 'claude' @('plugin', 'marketplace', 'remove', $m, '--json')
        if ($LASTEXITCODE -eq 0) { Ok "removed the marketplace $m" }
        elseif ($o -match '"failureCode"\s*:\s*"not_configured"') { Ok "the marketplace $m was not configured" }
        else { Warn "claude plugin marketplace remove $m failed: $o"; $rc = 2 }
      }
    }
  }
  if ($Codex) {
    # The ChatGPT app lists an installed plugin only through its marketplace,
    # so the marketplace stays until trailmark-codex is uninstalled there.
    # A config.toml that is there but can't be read keeps it too.
    $codexCfg = ''
    $cfgUnread = $false
    if ($codexCfgCheck.State -eq 'ok') {
      try { $codexCfg = [IO.File]::ReadAllText($codexCfgCheck.Path) } catch { $cfgUnread = $true }
    }
    if ($codexHomeUnset) {
      Warn 'USERPROFILE and CODEX_HOME are both unset, so config.toml could not be checked and the trailmark-codex marketplace was kept.'
      $rc = 2
    } elseif ($codexCfgCheck.State -eq 'unsafe') {
      Warn "$codexCfgPath could not be verified as a local plain file, so the trailmark-codex marketplace was kept: if trailmark-codex is installed, the ChatGPT app shows it only through that marketplace."
      $rc = 2
    } elseif ($cfgUnread) {
      Warn "$codexCfgPath can't be read, so the trailmark-codex marketplace was kept: if trailmark-codex is installed, the ChatGPT app shows it only through that marketplace."
      $rc = 2
    } elseif ($codexCfg -match '(?m)^\s*\[\s*plugins\s*\.\s*"trailmark-codex@') {
      Warn 'trailmark-codex is still installed in the ChatGPT app. Uninstall it there first (Plugins), then run this again to remove its marketplace: the app shows it only through that marketplace.'
      $rc = 2
    } elseif (Have 'codex') {
      $o = Run 'codex' @('plugin', 'marketplace', 'remove', 'trailmark-codex')
      if ($LASTEXITCODE -eq 0) { Ok 'removed the trailmark-codex marketplace from Codex' }
      elseif ($o -match 'not configured|not found|no such marketplace') { Ok 'the trailmark-codex marketplace was not added in Codex' }
      else { Warn "codex plugin marketplace remove trailmark-codex failed: $o"; $rc = 2 }
    } else {
      Warn 'codex is not on PATH. Remove the trailmark-codex marketplace in the ChatGPT app (Plugins).'
    }
  }
  if ($Antigravity) {
    $uninstNode = $(if ($tmIsWin) { Resolve-TmCommand 'node' } else { $(if (Have 'node') { 'node' } else { '' }) })
    if (-not (Have 'agy')) { Warn 'agy is not on PATH, so the Antigravity plugin was left as it is.'; $rc = 2 }
    elseif (-not $uninstNode) { Warn 'node is not on PATH, so the Antigravity plugin was left as it is.'; $rc = 2 }
    elseif ($tmIsWin -and $uninstNode.StartsWith($here.TrimEnd('\') + '\', [StringComparison]::OrdinalIgnoreCase)) { Warn 'the node on PATH is inside this folder, so the Antigravity plugin was left as it is.'; $rc = 2 }
    else {
      $al = RunOut 'agy' @('plugin', 'list', '--json')
      $aw = $(if ($LASTEXITCODE -eq 0) { NodeCheck 'agy-installed' $al } else { $null })
      if ($null -eq $aw) { Warn 'agy plugin list --json could not be read, so the Antigravity plugin was left as it is.'; $rc = 2 }
      elseif (-not $aw) { Ok "$agyPlugin was not installed in Antigravity" }
      else {
        $o = Run 'agy' @('plugin', 'uninstall', $agyPlugin)
        if ($LASTEXITCODE -eq 0) { Ok "uninstalled $agyPlugin from Antigravity" }
        else { Warn "agy plugin uninstall $agyPlugin failed: $o"; $rc = 2 }
      }
    }
  }
  Write-Host ''
  Write-Host 'Done. The memory folders (%USERPROFILE%\.claude\projects\<repo>\memory) were kept.'
  Write-Host 'trailmark-watchdog, if installed, stays: remove it with'
  Write-Host ('  powershell.exe -NoProfile -ExecutionPolicy Bypass -File "' + (Join-Path $here 'tools\windows\install-trailmark-watchdog.ps1') + '" -Uninstall')
  exit $rc
}

if ($pfDefault) { Step "Check the tools (for $names; the -Preflight default)" }
else { Step "Check the tools (for $names; tools $picked)" }
if (-not (Have 'node')) { Fail 'node is not on PATH. Install the Node.js LTS (24.22.1 or later), open a new terminal and run this again.' }
$nodePath = Resolve-TmCommand 'node'
if ($nodePath.StartsWith($here.TrimEnd('\') + '\', [StringComparison]::OrdinalIgnoreCase)) { Fail 'the node on PATH is inside this folder. Use the installed Node.' }
$nodeVer = (Run 'node' @('-p', 'process.version')).Trim()
if (-not (Test-Path -LiteralPath $checkJs -PathType Leaf)) { Fail 'tools\install-check.js is missing; run install.ps1 from the release folder.' }
$advice = NodeCheck 'node-advice' ''
if ($null -eq $advice) { Fail 'node could not run tools\install-check.js.' }
if ($advice) {
  if ($AllowOldNode) { Warn ($advice + ' (continuing: -AllowOldNode)') } else { Fail ($advice + ' Or run again with -AllowOldNode.') }
} else { Ok ('node ' + $nodeVer + ' (' + $nodePath + ')') }
if (Have 'git') { Ok (Run 'git' @('--version')) } else { Warn 'git is not on PATH. trailmark works, but logs no commits and shows no branch until it is.' }
if ($Claude) {
  if (-not (Have 'claude')) { Fail 'claude is not on PATH. Install Claude Code first, or leave out -Claude.' }
  $cv = ((Run 'claude' @('--version')) -split "`n")[0]
  Ok ('claude ' + $cv)
  if ($cv -match '(\d+)\.(\d+)\.(\d+)') {
    $v = [version]('{0}.{1}.{2}' -f $Matches[1], $Matches[2], $Matches[3])
    if ($v -lt [version]'2.1.304') { Warn 'this Claude Code is older than 2.1.304, the oldest version tested. Hooks need command hooks with args and if; update Claude Code if the [trailmark] line never appears.' }
  }
}
if ($Codex) {
  if (Have 'codex') { Ok ('codex ' + ((Run 'codex' @('--version')) -split "`n")[0]) }
  else { Warn 'codex is not on PATH. The checks still run; add the marketplace from the ChatGPT app (MANUAL.md, "Codex").' }
}
if ($Antigravity) {
  if (-not (Have 'agy')) { Fail 'agy is not on PATH. Install Antigravity and its agy command first, or leave out -Antigravity.' }
  Ok ('agy (' + (Resolve-TmCommand 'agy') + ')')
}
if ($tmPathDropped) { Warn ('PATH holds a relative entry ("' + $tmPathDropped + '"), which is looked up from the current folder. This run left it out; remove it from PATH, since every hook starts node by name.') }

Step 'Check this folder'
Write-Host ('  ' + $here)
if ($Claude -and -not (Test-Path -LiteralPath (Join-Path $here '.claude-plugin\marketplace.json') -PathType Leaf)) { Fail 'no .claude-plugin\marketplace.json here; run install.ps1 from the release folder.' }
if ($Codex -and -not (Test-Path -LiteralPath (Join-Path $here '.agents\plugins\marketplace.json') -PathType Leaf)) { Fail 'no .agents\plugins\marketplace.json here; run install.ps1 from the release folder.' }
if ($Antigravity -and -not (Test-Path -LiteralPath (Join-Path $here "plugins\$agyPlugin\.antigravity-plugin\plugin.json") -PathType Leaf)) { Fail "no plugins\$agyPlugin\.antigravity-plugin\plugin.json here; run install.ps1 from the release folder." }
# Who may change what the hooks run: you, Administrators, SYSTEM,
# TrustedInstaller and CREATOR OWNER (which stands for whoever creates a
# file). A right to write for anyone else, a group or another user, is refused.
# WriteData, AppendData, WriteExtendedAttributes, DeleteSubdirectoriesAndFiles,
# WriteAttributes, Delete, ChangePermissions, TakeOwnership, GenericAll, GenericWrite.
$writeMask = [int64](0x2 -bor 0x4 -bor 0x10 -bor 0x40 -bor 0x100 -bor 0x10000 -bor 0x40000 -bor 0x80000 -bor 0x10000000 -bor 0x40000000)
# Above the release, what lets someone remove, rename or take over a folder on the way.
$parentMask = [int64](0x40 -bor 0x10000 -bor 0x40000 -bor 0x80000 -bor 0x10000000)
$me = [Security.Principal.WindowsIdentity]::GetCurrent().User.Value
$okOwners = @($me, 'S-1-5-32-544', 'S-1-5-18', 'S-1-5-80-956008885-3418522649-1831038044-1853292631-2271478464')
$okWriters = @($okOwners) + @('S-1-3-0')
# The owner and access rules of a file or folder: Get-Acl, or .NET directly
# when Get-Acl can't load (Windows PowerShell 5.1 only; the result is the same).
function Read-Acl([string]$Item) {
  $first = ''
  try { $a = Get-Acl -LiteralPath $Item -ErrorAction Stop; return @{ Owner = $a.GetOwner([Security.Principal.SecurityIdentifier]).Value; Access = @($a.GetAccessRules($true, $true, [Security.Principal.SecurityIdentifier])) } } catch { $first = $_.Exception.Message }
  try {
    if ([IO.Directory]::Exists($Item)) { $s = [IO.Directory]::GetAccessControl($Item) } else { $s = [IO.File]::GetAccessControl($Item) }
    return @{ Owner = $s.GetOwner([Security.Principal.SecurityIdentifier]).Value; Access = @($s.GetAccessRules($true, $true, [Security.Principal.SecurityIdentifier])) }
  } catch { throw ($first + '; ' + $_.Exception.Message) }
}
function Get-Bad([string]$Item, [bool]$ParentOnly) {
  $out = @()
  try { $acl = Read-Acl $Item } catch { return @('could not read the permissions of ' + $Item + ' (' + $_.Exception.Message + ')') }
  if ($true) {
    $own = ''
    # An owner given as a SID is used as it is. One that can't be named or
    # translated is refused: it can't be shown to be you.
    if ([string]$acl.Owner -match '^S-1-[0-9-]+$') { $own = [string]$acl.Owner }
    else { try { $own = (New-Object Security.Principal.NTAccount $acl.Owner).Translate([Security.Principal.SecurityIdentifier]).Value } catch { $own = '' } }
    if (-not $own) { $out += ($Item + ': its owner (' + $acl.Owner + ') could not be identified') }
    elseif ($okOwners -notcontains $own) { $out += ($Item + ': owned by ' + $acl.Owner) }
  }
  foreach ($r in $acl.Access) {
    if ($r.AccessControlType -ne 'Allow') { continue }
    if (([int]$r.PropagationFlags -band 2) -ne 0) { continue } # inherit-only: not on this item
    $sid = ''
    try { $sid = $r.IdentityReference.Translate([Security.Principal.SecurityIdentifier]).Value } catch { $out += ($Item + ': an access rule for ' + $r.IdentityReference.Value + ' could not be identified'); continue }
    if ($okWriters -contains $sid) { continue }
    $bits = [int64]([int]$r.FileSystemRights) -band 0xFFFFFFFF
    $mask = $(if ($ParentOnly) { $parentMask } else { $writeMask })
    if (($bits -band $mask) -ne 0) { $out += ($Item + ': ' + $r.IdentityReference.Value + ' ' + $r.FileSystemRights) }
  }
  return $out
}
$bad = @()
if ([Environment]::OSVersion.Platform -ne [PlatformID]::Win32NT) {
  Warn 'not Windows: the permission check is skipped. On macOS and Linux, install.sh checks permissions.'
  $items = @()
} else {
  $items = @($here) + @(Get-ChildItem -LiteralPath $here -Recurse -Force -ErrorAction SilentlyContinue | Where-Object { $_.FullName -notmatch '\\tools\\windows\\[^\\]+\.log$' } | ForEach-Object { $_.FullName })
}
# The release ships no links. A symbolic link or junction inside it could point
# at a folder others can write to, and the permission check above would never
# see it (Windows PowerShell 5.1 recurses into some of them, PowerShell 7 into none).
# OneDrive's cloud placeholders are reparse points too, but not links, so they pass.
if ($items.Count) {
  $lk = @(Get-ChildItem -LiteralPath $here -Recurse -Force -ErrorAction SilentlyContinue | Where-Object { $_.LinkType -eq 'SymbolicLink' -or $_.LinkType -eq 'Junction' } | Select-Object -First 1)
  if ($lk.Count) { Fail ($lk[0].FullName + ' is a ' + $lk[0].LinkType + '. The release has none; replace it with the real file or folder.') }
}
foreach ($it in $items) { $bad += Get-Bad $it $false; if ($bad.Count -ge 5) { break } }
$par = $(if ($items.Count) { Split-Path -Parent $here } else { '' })
while ($par -and $bad.Count -lt 5) { $bad += Get-Bad $par $true; $next = Split-Path -Parent $par; if ($next -eq $par) { break }; $par = $next }
if ($bad.Count) { Fail ('someone other than you could change what the hooks run: ' + ($bad -join '; ') + '. Move the folder under your user profile, or fix those permissions.') }
if ($items.Count) { Ok 'only you (and the system) can change this folder' }

Step 'Working-folder lookup'
$nd = [Environment]::GetEnvironmentVariable('NoDefaultCurrentDirectoryInExePath', 'User')
$ndm = [Environment]::GetEnvironmentVariable('NoDefaultCurrentDirectoryInExePath', 'Machine')
if ($nd) { Ok ('NoDefaultCurrentDirectoryInExePath is set for your user (' + $nd + ')') }
elseif ($ndm) { Ok ('NoDefaultCurrentDirectoryInExePath is set for this PC (' + $ndm + ')') }
elseif ($SetNoCwdLookup -and -not ($Check -or $Preflight)) {
  [Environment]::SetEnvironmentVariable('NoDefaultCurrentDirectoryInExePath', '1', 'User')
  Ok 'set NoDefaultCurrentDirectoryInExePath=1 for your user. Restart Claude Code, the ChatGPT app and Antigravity so they see it.'
  Write-Host '        To undo: [Environment]::SetEnvironmentVariable(''NoDefaultCurrentDirectoryInExePath'', $null, ''User'')'
} else {
  Warn 'NoDefaultCurrentDirectoryInExePath is not set. Without it, cmd.exe and Node look for node.exe in the current folder (a repo) before PATH. Run again with -SetNoCwdLookup, or see MANUAL.md, "Windows: the working-folder lookup".'
}

Step 'Sandbox check'
# Each tool's own copy. They share these files word for word, so a failure
# names the copy whose files to look at.
function Test-Sandbox([string]$Copy) {
  Push-Location -LiteralPath $here
  $sc = Run 'node' @([IO.Path]::Combine($here, 'plugins', $Copy, 'scripts', 'trailmark.js'), '--sandbox-check')
  $scCode = $LASTEXITCODE
  Pop-Location
  foreach ($l in ($sc -split "`n")) { Write-Host ('  [' + $Copy + '] ' + $l) }
  if ($scCode -ne 0 -or $sc -notmatch '(?m)^SANDBOX OK') { Fail ('the sandbox check of plugins\' + $Copy + ' did not pass. See MANUAL.md, "Sandbox check failed".') }
}
if ($Claude) { Test-Sandbox 'trailmark' }
if ($Codex) { Test-Sandbox 'trailmark-codex' }
if ($Antigravity) { Test-Sandbox $agyPlugin }

if ($Claude) {
  Step 'Claude Code: check for other copies'
  $list = RunOut 'claude' @('plugin', 'list', '--json')
  if ($LASTEXITCODE -ne 0) { Fail 'claude plugin list --json failed, so other installs could not be checked.' }
  $other = NodeCheck $(if ($Preflight) { 'others-new' } else { 'others' }) $list
  if ($null -eq $other) { Fail 'could not read the output of claude plugin list --json.' }
  if ($other) { Fail ('another copy is already installed as ' + $other + ' (jb-memory is Trailmark''s old name). Two copies would each run every hook. Uninstall it first, at each scope listed: claude plugin uninstall <id> --scope <scope> (in that folder for a project or local scope)') }
  $mlist = RunOut 'claude' @('plugin', 'marketplace', 'list', '--json')
  if ($LASTEXITCODE -ne 0) { Fail 'claude plugin marketplace list --json failed, so other marketplaces could not be checked.' }
  $where = NodeCheck 'marketplace' $mlist
  if ($null -eq $where) { Fail 'could not read the output of claude plugin marketplace list --json.' }
  $global:LASTEXITCODE = 0
  $hereReal = [string]$(if ($tmIsWin) { & $nodePath $checkJs real $here } else { & node $checkJs real $here })
  if ($where -and -not ($where.TrimEnd('\') -ieq $here) -and -not ($where.TrimEnd('\') -ieq $hereReal.TrimEnd('\'))) {
    if ($Repoint) { Warn ('the ' + $mkt + ' marketplace pointed at ' + $where + '; it will point here (-Repoint).') }
    else { Fail ('a marketplace named ' + $mkt + ' already points at ' + $where + '. Run again with -Repoint to point it here, or install from that folder.') }
  }
  Ok 'no other Trailmark or jb-memory install'
  # trailmark@trailmark (the id up to 0.6.3) at user scope:
  # "on|off|none<TAB>keep<TAB>path", the path last as it can be empty.
  $oldLine = NodeCheck 'old-install' $list
  if ($null -eq $oldLine) { Fail 'could not read the output of claude plugin list --json.' }
  $oldParts = @(([string]$oldLine) -split "`t", 3) + @('', '', '')
  $oldState = $oldParts[0]; $oldKeep = $oldParts[1]; $oldPath = $oldParts[2]
  $old = ($oldState -eq 'on' -or $oldState -eq 'off')
  if ($old) { Ok "$plugin@$oldMkt (user scope, $oldState) will be moved to $plugin@$mkt" }
  # A marketplace still named trailmark that points here would take this
  # folder's place: claude plugin marketplace add finds the folder already
  # added and keeps the old name. It is removed first unless another installed
  # plugin comes from it.
  $oldWhere = NodeCheck 'marketplace' $mlist $oldMkt
  if ($null -eq $oldWhere) { Fail 'could not read the output of claude plugin marketplace list --json.' }
  $removeOldMkt = [bool]($oldWhere -and $oldKeep -ne '1')
  # Moving an install from another folder (or GitHub) to this one changes where
  # the plugin comes from, so it needs -Repoint, as for trailmark-claude above.
  if ($oldWhere -and ($old -or $removeOldMkt) -and -not ($oldWhere.TrimEnd('\') -ieq $here) -and -not ($oldWhere.TrimEnd('\') -ieq $hereReal.TrimEnd('\'))) {
    if ($Repoint) { Warn ('the ' + $oldMkt + ' marketplace (the name up to 0.6.3) pointed at ' + $oldWhere + '; ' + $plugin + '@' + $mkt + ' will come from here (-Repoint).') }
    else { Fail ('a marketplace named ' + $oldMkt + ' (the name up to 0.6.3) points at ' + $oldWhere + '. Run again with -Repoint to move to ' + $plugin + '@' + $mkt + ' from this folder, or install from that folder.') }
  }
  if ($removeOldMkt) { Ok "the marketplace $oldMkt ($oldWhere) will be removed" }
  # Read-only, so part of the checks: the migration runs them before it
  # removes anything.
  $null = Run 'claude' @('plugin', 'validate', $here)
  if ($LASTEXITCODE -ne 0) { Fail ('claude plugin validate failed; run it by hand to see why: claude plugin validate "' + $here + '"') }
  Ok 'claude plugin validate passes'
}

if ($Antigravity) {
  Step 'Antigravity: check the plugin'
  $agyDir = Join-Path $here "plugins\$agyPlugin"
  # Any of these is a stop when -Antigravity was named. With agy only found
  # on PATH, Antigravity is left out with a warning and the other tools go
  # on. An installed copy is never replaced here: updating it is left to the
  # user (MANUAL.md, section 12).
  $agyWhy = ''
  $null = Run 'agy' @('plugin', 'validate', '--strict', $agyDir)
  if ($LASTEXITCODE -ne 0) { $agyWhy = 'agy plugin validate --strict failed; run it by hand to see why: agy plugin validate --strict "' + $agyDir + '".' }
  else {
    Ok 'agy plugin validate --strict passes'
    $al = RunOut 'agy' @('plugin', 'list', '--json')
    if ($LASTEXITCODE -ne 0) { $agyWhy = 'agy plugin list --json failed, so an earlier install could not be checked.' }
    else {
      $aw = NodeCheck 'agy-installed' $al
      if ($null -eq $aw) { $agyWhy = 'could not read the output of agy plugin list --json.' }
      elseif ($aw) {
        if ($Doctor) { Ok "$agyPlugin is installed in Antigravity ($aw)" }
        else { $agyWhy = $agyPlugin + ' is already installed in Antigravity (' + $aw + '). To update it to this release, run: agy plugin install "' + $agyDir + '" (MANUAL.md, section 12).' }
      }
      else { Ok "$agyPlugin is not installed yet" }
    }
  }
  if ($agyWhy) {
    if ($picked -eq 'named') { Fail $agyWhy }
    Warn ($agyWhy + ' Antigravity is left as it is.')
    $Antigravity = [switch]$false
  }
}

# Only reached when every tool found was left out above.
if (-not ($Claude -or $Codex -or $Antigravity)) { Fail 'nothing to install: each tool found was left out (the WARN lines above say why).' }

if ($Check -or $Preflight) { Write-Host ''; Write-Host 'Checks done: nothing was changed.'; exit 0 }

if ($Claude) {
  Step 'Install for Claude Code'
  $again = $(if ($old -or $removeOldMkt) { " Run this installer again to finish: it installs $plugin@$mkt from this folder." } else { '' })
  # The run again no longer sees the old id, so it says here what that run skips.
  if ($oldState -eq 'off') { $again += " Then turn it off, as $plugin@$oldMkt was: claude plugin disable $plugin@$mkt --scope user" }
  if ($old) {
    $o = Run 'claude' @('plugin', 'uninstall', "$plugin@$oldMkt", '--scope', 'user', '--json')
    if ($LASTEXITCODE -ne 0) { Fail "claude plugin uninstall $plugin@$oldMkt failed, so nothing was changed: $o" }
    Ok "uninstalled $plugin@$oldMkt"
  }
  if ($removeOldMkt) {
    $o = Run 'claude' @('plugin', 'marketplace', 'remove', $oldMkt, '--json')
    if ($LASTEXITCODE -ne 0) { Fail ("claude plugin marketplace remove $oldMkt failed: $o." + $again) }
    Ok "removed the marketplace $oldMkt"
  }
  $claudeExe = $(if ($tmIsWin) { Resolve-TmCommand 'claude' } else { 'claude' })
  if (-not $claudeExe) { Fail ('claude is not on PATH.' + $again) }
  $global:LASTEXITCODE = 0
  & $claudeExe plugin marketplace add $here
  if ($LASTEXITCODE -ne 0) { Fail ('claude plugin marketplace add failed.' + $again) }
  $global:LASTEXITCODE = 0
  & $claudeExe plugin install "$plugin@$mkt"
  if ($LASTEXITCODE -ne 0) { Fail ('claude plugin install failed.' + $again) }
  if ($old) {
    if ($oldState -eq 'off') {
      $null = Run 'claude' @('plugin', 'disable', "$plugin@$mkt", '--scope', 'user')
      if ($LASTEXITCODE -eq 0) { Ok "turned $plugin@$mkt off, as $plugin@$oldMkt was" }
      else { Warn "$plugin@$oldMkt was turned off, and turning $plugin@$mkt off failed. To turn it off: claude plugin disable $plugin@$mkt --scope user" }
    }
    if ($oldPath) {
      $global:LASTEXITCODE = 0
      $cl = $(if ($tmIsWin) { & $nodePath $checkJs clear-cache $oldPath 2>&1 } else { & node $checkJs clear-cache $oldPath 2>&1 }) | ForEach-Object { [string]$_ }
      $clCode = $LASTEXITCODE
      foreach ($l in @($cl)) { if ($l) { Write-Host ('  ' + $l) } }
      if ($clCode -ne 0) { Warn 'an old copy was kept in the plugin cache (above), so Trailmark reports another copy until it is gone. Remove that folder by hand.' }
    }
  }
}

$codexAdded = $false
if ($Codex) {
  Step 'Codex'
  if (Have 'codex') {
    $codexExe = $(if ($tmIsWin) { Resolve-TmCommand 'codex' } else { 'codex' })
    if (-not $codexExe) { $global:LASTEXITCODE = 1 } else { $global:LASTEXITCODE = 0; & $codexExe plugin marketplace add $here }
    if ($LASTEXITCODE -ne 0) { Warn 'codex plugin marketplace add failed.' } else { $codexAdded = $true }
    Write-Host '  Next, in the ChatGPT desktop app: restart it, open Plugins, choose the'
    Write-Host '  trailmark-codex marketplace, install trailmark-codex, then review and trust'
    Write-Host '  its hooks. MANUAL.md, "Codex", has the rest.'
  } else { Warn ('codex is not on PATH. In the ChatGPT app, add ' + $here + ' as a plugin marketplace, or install the Codex CLI and run this again; see MANUAL.md, "Codex".') }
}

if ($Antigravity) {
  Step 'Install for Antigravity'
  $agyExe = $(if ($tmIsWin) { Resolve-TmCommand 'agy' } else { 'agy' })
  if (-not $agyExe) { $global:LASTEXITCODE = 1 } else { $global:LASTEXITCODE = 0; & $agyExe plugin install (Join-Path $here "plugins\$agyPlugin") }
  if ($LASTEXITCODE -ne 0) {
    # Name only what worked: a Claude Code failure stops before this, a
    # Codex one only warns.
    $doneBefore = ''
    if ($Claude) { $doneBefore = ' Claude Code is installed.' }
    if ($codexAdded) { $doneBefore += ' The trailmark-codex marketplace is added to Codex.' }
    Fail ('agy plugin install failed.' + $doneBefore + ' plugins\' + $agyPlugin + '\README.md covers an "Access is denied" stop.')
  }
}

if ($Watchdog) {
  Step 'trailmark-watchdog'
  $wi = Join-Path $here 'tools\windows\install-trailmark-watchdog.ps1'
  $tmWatchdogCwd = $(if ($tmIsWin) { Resolve-TmFinalLocal ([Environment]::CurrentDirectory) $false } else { '' })
  $tmRawWindir = ([string]$env:windir).Trim().Trim('"'[0]).TrimEnd('\'[0], '/'[0])
  $tmRawPs51 = $(if ($tmRawWindir) { $tmRawWindir + '\System32\WindowsPowerShell\v1.0\powershell.exe' } else { '' })
  $ps51 = $(if ($tmRawPs51 -and $tmIsWin) { Resolve-TmFinalLocal $tmRawPs51 $true } elseif ($tmRawPs51) { $tmRawPs51 } else { '' })
  $tmBadPs51 = (-not $ps51) -or ($tmIsWin -and -not $tmWatchdogCwd) -or ($ps51 -ieq $here) -or $ps51.StartsWith($here.TrimEnd('\'[0]) + '\', [StringComparison]::OrdinalIgnoreCase) -or ($tmWatchdogCwd -and (($ps51 -ieq $tmWatchdogCwd) -or $ps51.StartsWith($tmWatchdogCwd.TrimEnd('\'[0]) + '\', [StringComparison]::OrdinalIgnoreCase)))
  if ($tmBadPs51) {
    $watchdogFailed = $true
    Warn 'WindowsPowerShell under windir could not be verified as local; trailmark-watchdog was not installed. Trailmark itself is installed.'
  } else {
    & $ps51 -NoProfile -ExecutionPolicy Bypass -File $wi -Root $here
    if ($LASTEXITCODE -ne 0) { $watchdogFailed = $true; Warn ('trailmark-watchdog was not installed (exit ' + $LASTEXITCODE + '); its messages are above. Trailmark itself is installed.') }
  }
}

Step 'Done'
Write-Host '  Next, in each repo you want Trailmark in:'
if ($Claude) {
  Write-Host '    Claude Code: start it there and run /trailmark:memory-setup, then start a'
  Write-Host '      new session and look for the [trailmark] status line ("sandbox on").'
}
if ($Codex -or $Antigravity) {
  if ($Claude) { Write-Host '    Codex and Antigravity read the same note, so that setup covers them too.' }
  else {
    Write-Host '    Set the repo up once, in PowerShell outside the agent, from its top folder:'
    Write-Host ('      & "' + (Join-Path $here 'trailmark.cmd') + '" init')
    Write-Host '      (it asks you to type the repo folder name; or run one of the lines below)'
    if ($Codex) { Write-Host ('      $env:JBMEM_CODEX_INIT = ''1''; node "' + (Join-Path $here 'plugins\trailmark-codex\scripts\trailmark.js') + '" init --force; Remove-Item Env:\JBMEM_CODEX_INIT') }
    if ($Antigravity) { Write-Host ('      $env:JBMEM_ANTIGRAVITY_INIT = ''1''; node "' + (Join-Path $here "plugins\$agyPlugin\scripts\trailmark.js") + '" init --force; Remove-Item Env:\JBMEM_ANTIGRAVITY_INIT') }
    Write-Host '      (add --public for a public repo; one line is enough, since the tools'
    Write-Host '      share the note)'
  }
  if ($Antigravity) { Write-Host '    Antigravity: start a new conversation there and run /tm-memory-setup.' }
}
Write-Host ('  MANUAL.md in this folder covers the rest, and & "' + (Join-Path $here 'trailmark.cmd') + '" doctor (run inside a repo) checks the setup.')
if ($Claude -and $Codex) { Write-Host '  Keep this folder where it is: Claude Code loads the plugin from it, and the Codex marketplace points at it.' }
elseif ($Claude) { Write-Host '  Keep this folder where it is: Claude Code loads the plugin from it.' }
elseif ($Codex) { Write-Host '  Keep this folder where it is: the Codex marketplace points at it.' }
# 3: installed, but the watchdog asked for wasn't.
if ($watchdogFailed) { exit 3 }
exit 0

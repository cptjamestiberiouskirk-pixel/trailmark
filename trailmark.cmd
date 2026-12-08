@echo off
rem trailmark.cmd -- release-folder CLI wrapper for Windows.
rem Resolves node.exe from absolute local PATH folders only (skipping ".",
rem relative, network, junction/short-name aliases, release-folder and
rem working-folder entries) via install.ps1 -FindNode with PSModulePath cleared,
rem then invokes node.exe directly so all arguments reach Node unmangled.
setlocal EnableExtensions DisableDelayedExpansion
set "ERRORLEVEL="
set "NoDefaultCurrentDirectoryInExePath=1"
if not defined SystemRoot (
  echo trailmark: SystemRoot is invalid. 1>&2
  exit /b 1
)
set "TM_SR="
set "TM_SR=%SystemRoot:"=X%"
if not defined TM_SR (
  echo trailmark: SystemRoot is invalid. 1>&2
  exit /b 1
)
if not "%TM_SR:~240%"=="" (
  echo trailmark: SystemRoot is invalid. 1>&2
  exit /b 1
)
if not "%SystemRoot:"=Y%"=="%TM_SR%" (
  echo trailmark: SystemRoot is invalid. 1>&2
  exit /b 1
)
if not "%TM_SR:/=%"=="%TM_SR%" (
  echo trailmark: SystemRoot is invalid. 1>&2
  exit /b 1
)
if not "%TM_SR:\..\=%"=="%TM_SR%" (
  echo trailmark: SystemRoot is invalid. 1>&2
  exit /b 1
)
if "%TM_SR:~-3%"=="\.." (
  echo trailmark: SystemRoot is invalid. 1>&2
  exit /b 1
)
set "TM_DRV="
for %%D in (A B C D E F G H I J K L M N O P Q R S T U V W X Y Z) do (
  if /i "%TM_SR:~0,3%"=="%%D:\" set "TM_DRV=1"
)
if not defined TM_DRV (
  echo trailmark: SystemRoot is invalid. 1>&2
  exit /b 1
)
set "TM_SR_CLEAN="
call :tm_verify_sysroot_cmd
if errorlevel 1 (
  echo trailmark: SystemRoot is invalid. 1>&2
  exit /b 1
)
call :tm_verify_sysroot_ps
if errorlevel 1 (
  echo trailmark: WindowsPowerShell is missing under SystemRoot. 1>&2
  exit /b 1
)
set "TM_CMD=%TM_SR_CLEAN%\System32\cmd.exe"
set "TM_PS=%TM_SR_CLEAN%\System32\WindowsPowerShell\v1.0\powershell.exe"
set "TM_SELF="
set "TM_PS1="
set "TM_CLI="
call :tm_resolve_here
if not defined TM_SELF (
  echo trailmark: trailmark.cmd is missing from this release folder. 1>&2
  exit /b 1
)
set "TM_W_TARGET=%TM_SELF%"
set "TM_W_EXP=-"
call :tm_check_exists_type
if errorlevel 1 (
  echo trailmark: trailmark.cmd is missing from this release folder. 1>&2
  exit /b 1
)
set "TM_W_TARGET=%TM_PS1%"
set "TM_W_EXP=-"
call :tm_check_exists_type
if errorlevel 1 (
  echo trailmark: install.ps1 is missing from this release folder. 1>&2
  exit /b 1
)
set "ComSpec=%TM_CMD%"
set "PSModulePath="
set "TM_RAW="
set "TM_RC="
set "TM_NODE="
for /f "usebackq delims=" %%I in (`^""%%TM_PS%%" -NoLogo -NoProfile -NonInteractive -ExecutionPolicy Bypass -File "%%TM_PS1%%" -FindNode^"`) do set "TM_RAW=%%I"
if not defined TM_RAW (
  echo trailmark: node.exe is not on PATH ^(through an absolute local folder^). Install Node.js LTS ^(24.22.1 or later^) and open a new terminal. 1>&2
  exit /b 1
)
set "TM_RC=%TM_RAW:"=X%"
if not defined TM_RC (
  echo trailmark: could not verify resolved node.exe path. 1>&2
  exit /b 1
)
if not "%TM_RC:~1024%"=="" (
  echo trailmark: could not verify resolved node.exe path. 1>&2
  exit /b 1
)
if not "%TM_RAW:"=Y%"=="%TM_RC%" (
  echo trailmark: could not verify resolved node.exe path. 1>&2
  exit /b 1
)
if "%TM_RAW:~0,15%"=="TM_REL_MISSING:" (
  echo trailmark: tools\trailmark-cli.js is missing from this release folder. 1>&2
  exit /b 1
)
if not "%TM_RAW:~0,11%"=="TM_NODE_OK:" (
  echo trailmark: node.exe is not on PATH ^(through an absolute local folder^). Install Node.js LTS ^(24.22.1 or later^) and open a new terminal. 1>&2
  exit /b 1
)
set "TM_NODE=%TM_RAW:~11%"
if not defined TM_NODE (
  echo trailmark: could not verify resolved node.exe path. 1>&2
  exit /b 1
)
if not "%TM_NODE:/=%"=="%TM_NODE%" (
  echo trailmark: could not verify resolved node.exe path. 1>&2
  exit /b 1
)
if not "%TM_NODE:\..\=%"=="%TM_NODE%" (
  echo trailmark: could not verify resolved node.exe path. 1>&2
  exit /b 1
)
if "%TM_NODE:~-3%"=="\.." (
  echo trailmark: could not verify resolved node.exe path. 1>&2
  exit /b 1
)
set "TM_NDRV="
for %%D in (A B C D E F G H I J K L M N O P Q R S T U V W X Y Z) do (
  if /i "%TM_NODE:~0,3%"=="%%D:\" set "TM_NDRV=1"
)
if not defined TM_NDRV (
  echo trailmark: could not verify resolved node.exe path. 1>&2
  exit /b 1
)
if /i not "%TM_NODE:~-4%"==".exe" (
  echo trailmark: could not verify resolved node.exe path. 1>&2
  exit /b 1
)
if not exist "%TM_NODE%" (
  echo trailmark: could not verify resolved node.exe path. 1>&2
  exit /b 1
)
"%TM_NODE%" "%TM_CLI%" %*
exit /b %ERRORLEVEL%

:tm_resolve_here
set "TM_SELF=%~dp0trailmark.cmd"
set "TM_PS1=%~dp0install.ps1"
set "TM_CLI=%~dp0tools\trailmark-cli.js"
exit /b 0

:tm_verify_sysroot_cmd
set "TM_W_TARGET=%SystemRoot:~0,3%"
set "TM_W_EXP=d"
call :tm_check_attr
if errorlevel 1 exit /b 1
set "TM_W_ACC=%SystemRoot:~0,2%"
set "TM_W_REST=%SystemRoot:~3%"
set "TM_W_SEG="
:tm_sr_ch
if not defined TM_W_REST goto :tm_sr_end
set "TM_W_C=%TM_W_REST:~0,1%"
set "TM_W_REST=%TM_W_REST:~1%"
if "%TM_W_C%"=="*" exit /b 1
if "%TM_W_C%"=="?" exit /b 1
if "%TM_W_C%"==":" exit /b 1
if "%TM_W_C%"=="\" (
  if defined TM_W_SEG (
    call :tm_sr_step
    if errorlevel 1 exit /b 1
  )
  goto :tm_sr_ch
)
set "TM_W_SEG=%TM_W_SEG%%TM_W_C%"
goto :tm_sr_ch
:tm_sr_end
if defined TM_W_SEG (
  call :tm_sr_step
  if errorlevel 1 exit /b 1
)
if /i "%TM_W_ACC%"=="%SystemRoot:~0,2%" exit /b 1
set "TM_SR_CLEAN=%TM_W_ACC%"
set "TM_W_TARGET=%TM_SR_CLEAN%\System32"
set "TM_W_EXP=d"
call :tm_check_attr
if errorlevel 1 exit /b 1
set "TM_W_TARGET=%TM_SR_CLEAN%\System32\cmd.exe"
set "TM_W_EXP=-"
call :tm_check_attr
if errorlevel 1 exit /b 1
exit /b 0

:tm_verify_sysroot_ps
set "TM_W_TARGET=%TM_SR_CLEAN%\System32\WindowsPowerShell"
set "TM_W_EXP=d"
call :tm_check_attr
if errorlevel 1 exit /b 1
set "TM_W_TARGET=%TM_SR_CLEAN%\System32\WindowsPowerShell\v1.0"
set "TM_W_EXP=d"
call :tm_check_attr
if errorlevel 1 exit /b 1
set "TM_W_TARGET=%TM_SR_CLEAN%\System32\WindowsPowerShell\v1.0\powershell.exe"
set "TM_W_EXP=-"
call :tm_check_attr
if errorlevel 1 exit /b 1
exit /b 0

:tm_sr_step
if "%TM_W_SEG%"=="." exit /b 1
if "%TM_W_SEG%"==".." exit /b 1
if "%TM_W_SEG:~-1%"=="." exit /b 1
if "%TM_W_SEG:~-1%"==" " exit /b 1
set "TM_W_ACC=%TM_W_ACC%\%TM_W_SEG%"
set "TM_W_SEG="
set "TM_W_TARGET=%TM_W_ACC%"
set "TM_W_EXP=d"
call :tm_check_attr
if errorlevel 1 exit /b 1
exit /b 0

:tm_check_attr
set "TM_W_QC=%TM_W_TARGET:"=X%"
if not defined TM_W_QC exit /b 1
if not "%TM_W_TARGET:"=Y%"=="%TM_W_QC%" exit /b 1
if not "%TM_W_TARGET:?=%"=="%TM_W_TARGET%" exit /b 1
set "TM_W_AT="
for %%A in ("%TM_W_TARGET%") do set "TM_W_AT=%%~aA"
if not defined TM_W_AT exit /b 1
if /i "%TM_W_AT:~8,1%"=="l" exit /b 1
if /i not "%TM_W_AT:~0,1%"=="%TM_W_EXP%" exit /b 1
exit /b 0

:tm_check_exists_type
set "TM_W_QC=%TM_W_TARGET:"=X%"
if not defined TM_W_QC exit /b 1
if not "%TM_W_TARGET:"=Y%"=="%TM_W_QC%" exit /b 1
if not "%TM_W_TARGET:?=%"=="%TM_W_TARGET%" exit /b 1
set "TM_W_AT="
for %%A in ("%TM_W_TARGET%") do set "TM_W_AT=%%~aA"
if not defined TM_W_AT exit /b 1
if /i not "%TM_W_AT:~0,1%"=="%TM_W_EXP%" exit /b 1
exit /b 0

@echo off
setlocal DisableDelayedExpansion
set "RN=%RELAY_NODE%"
if not defined RN if defined RELAY_DSH for %%F in ("%RELAY_DSH%") do set "RN=%%~dpFresources\runtime\primary-runtime\dependencies\node\bin\node.exe"
if not defined RN set "RN=%LOCALAPPDATA%\Programs\DeepSeek Harness\resources\runtime\primary-runtime\dependencies\node\bin\node.exe"
if not exist "%RN%" set "RN=%ProgramFiles%\nodejs\node.exe"
if not exist "%RN%" (
  echo DesktopRelay requires Node.js with Zstandard. Set RELAY_NODE to the full node.exe path.
  exit /b 1
)
"%RN%" "%~dp0relay.cjs" %*
exit /b %ERRORLEVEL%

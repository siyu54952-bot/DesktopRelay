@echo off
setlocal
cd /d "%~dp0"
chcp 65001 >nul
call relay.cmd doctor
call relay.cmd test
echo.
echo Open this folder as a local project in Codex. See README.md.
pause

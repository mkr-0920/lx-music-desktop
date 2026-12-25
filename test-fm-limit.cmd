@echo off
setlocal
chcp 65001 >nul
node "%~dp0test-fm-limit.mjs"
pause

@echo off
title BEST - Excel vs Web parity demo
cd /d "%~dp0"
set "PAGE=%~dp0Excel vs Web.html"
if exist "%ProgramFiles%\Google\Chrome\Application\chrome.exe" (
  start "" "%ProgramFiles%\Google\Chrome\Application\chrome.exe" "%PAGE%"
) else (
  start "" msedge "%PAGE%"
)
echo Running every test scenario in Excel. Keep this window open.
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0files\run-excel.ps1"

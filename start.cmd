@echo off
rem Startar Månadsrapporten: dubbelklicka på den här filen.
rem Webbläsaren öppnas på http://localhost:5174. Stäng det här fönstret för att stoppa.
chcp 65001 >nul
cd /d "%~dp0"
where node >nul 2>nul
if errorlevel 1 (
  echo Node.js saknas. Installera det från https://nodejs.org och prova igen.
  pause
  exit /b 1
)
node server.js
pause

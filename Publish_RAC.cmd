@echo off
cd /d "%~dp0"
node publish.mjs
if errorlevel 1 echo Publishing did not finish. Read the message above before retrying.
pause


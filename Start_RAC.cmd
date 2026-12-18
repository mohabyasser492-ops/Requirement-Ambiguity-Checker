@echo off
cd /d "%~dp0"
node -e "process.exit(Number(process.versions.node.split('.')[0])>=24?0:1)" 2>nul
if errorlevel 1 (
 echo Install Node.js 24 or newer from https://nodejs.org/ and try again.
 pause
 exit /b 1
)
echo Starting RAC. Keep this window open while using the website.
echo Visit http://127.0.0.1:4173/ or http://127.0.0.1:4173/demo
set "RAC_OPEN=1"
node server.js
if errorlevel 1 pause


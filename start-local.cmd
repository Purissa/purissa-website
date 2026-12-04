@echo off
cd /d "%~dp0"
where node >nul 2>nul
if errorlevel 1 (
 echo Node.js 22.13+ or 24 LTS is required. Install it from https://nodejs.org then reopen this launcher.
 pause
 exit /b 1
)
if not exist node_modules (
 call npm ci
 if errorlevel 1 goto failed
)
call npm run build:admin
if errorlevel 1 goto failed
call npm run admin
pause
exit /b
:failed
echo Setup failed. See the error above.
pause
exit /b 1

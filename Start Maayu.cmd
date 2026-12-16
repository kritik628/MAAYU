@echo off
rem Double-click to start Maayu. It opens in its own Chrome app window.
rem Only this laptop can reach it directly (127.0.0.1); your phone gets in through Tailscale (see README).
title Maayu
cd /d "%~dp0"
if "%~1"==":open" goto :open

rem Already running? Just open the window.
netstat -ano | findstr /r /c:"127.0.0.1:3000 .*LISTENING" >nul && (
  call :open
  goto :eof
)

if not exist node_modules (
  echo Installing for the first time, a couple of minutes...
  call npm install --no-audit --no-fund || goto :fail
)

rem Rebuild only when the code changed since the last build.
set "HEAD="
set "BUILT="
for /f %%h in ('git rev-parse HEAD 2^>nul') do set "HEAD=%%h"
if exist .next\maayu-head set /p BUILT=<.next\maayu-head
if not exist .next\BUILD_ID set "BUILT="
if not "%HEAD%"=="%BUILT%" (
  echo Building Maayu, about a minute...
  call npm run build || goto :fail
  >.next\maayu-head echo %HEAD%
)

call npx prisma migrate deploy >nul || goto :fail
if not defined MAAYU_NO_BROWSER start "" /b cmd /c "timeout /t 6 >nul & call "%~f0" :open"
echo.
echo Maayu is running at http://localhost:3000
echo Keep this window open (minimise it). Close it to stop Maayu.
echo.
call npx next start -H 127.0.0.1 -p 3000
goto :eof

:open
set "CHROME=%ProgramFiles%\Google\Chrome\Application\chrome.exe"
if not exist "%CHROME%" set "CHROME=%ProgramFiles(x86)%\Google\Chrome\Application\chrome.exe"
if not exist "%CHROME%" set "CHROME=%LocalAppData%\Google\Chrome\Application\chrome.exe"
if exist "%CHROME%" (
  start "" "%CHROME%" --app=http://localhost:3000 --window-size=1280,860
) else (
  start http://localhost:3000
)
goto :eof

:fail
echo.
echo Something went wrong above. Take a screenshot of this window and show it to Claude.
pause

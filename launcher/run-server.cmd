@echo off
rem Maayu's engine, with no window. Started at Windows sign-in (engine.vbs) and by the Maayu icon.
rem Restarts itself if it ever stops, unless you used "Stop Maayu". Output: logs\maayu.log
cd /d "%~dp0.."
if not exist logs mkdir logs
netstat -ano | findstr /r /c:"127.0.0.1:3000 .*LISTENING" >nul && exit /b 0
if exist logs\maayu.log move /y logs\maayu.log logs\maayu.previous.log >nul
if exist logs\stop.flag del logs\stop.flag
set NEXT_TELEMETRY_DISABLED=1
call :main >> logs\maayu.log 2>&1
goto :eof

:main
echo [%date% %time%] starting Maayu
if not exist node_modules (
  echo Installing...
  call npm install --no-audit --no-fund || exit /b 1
)
rem Rebuild only when the app's own code changed (not for README or launcher edits).
set "HEAD="
set "BUILT="
for /f %%h in ('git log -1 --format^=%%H -- src prisma public package.json package-lock.json next.config.ts 2^>nul') do set "HEAD=%%h"
if exist .next\maayu-head set /p BUILT=<.next\maayu-head
if not exist .next\BUILD_ID set "BUILT="
if not "%HEAD%"=="%BUILT%" (
  echo Building...
  call npm run build || exit /b 1
  >.next\maayu-head echo %HEAD%
)
call npx prisma migrate deploy || exit /b 1

:loop
echo [%date% %time%] engine up
call npx next start -H 127.0.0.1 -p 3000
if exist logs\stop.flag (
  del logs\stop.flag
  echo [%date% %time%] stopped by you
  exit /b 0
)
echo [%date% %time%] engine stopped unexpectedly, restarting in 10 seconds
ping -n 11 127.0.0.1 >nul
netstat -ano | findstr /r /c:"127.0.0.1:3000 .*LISTENING" >nul && exit /b 0
goto loop

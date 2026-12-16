@echo off
rem Double-click to start Maayu. Only this laptop can reach it directly (127.0.0.1);
rem your phone gets in through Tailscale (see README: "Use it from your phone").
title Maayu
cd /d "%~dp0"

if not exist node_modules (
  echo Installing for the first time...
  call npm install || goto :fail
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
if not defined MAAYU_NO_BROWSER start "" cmd /c "timeout /t 5 >nul & start http://localhost:3000"
echo.
echo Maayu is running at http://localhost:3000  (close this window to stop it)
echo.
call npx next start -H 127.0.0.1 -p 3000
goto :eof

:fail
echo.
echo Something went wrong above. Take a screenshot of this window and show it to Maayu's builder.
pause

@echo off
setlocal
pushd "%~dp0" || exit /b 1
call npm run linky -- %*
set "buildExit=%ERRORLEVEL%"
popd
if not "%buildExit%"=="0" if "%~1"=="" pause
exit /b %buildExit%

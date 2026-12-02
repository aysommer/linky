@echo off
setlocal
pushd "%~dp0" || exit /b 1
node linky.mjs %*
set "buildExit=%ERRORLEVEL%"
popd
if not "%buildExit%"=="0" if "%~1"=="" pause
exit /b %buildExit%

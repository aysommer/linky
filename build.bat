@echo off
setlocal
powershell.exe -NoLogo -NoProfile -ExecutionPolicy Bypass -File "%~dp0scripts\build.ps1" %*
set "buildExit=%ERRORLEVEL%"
if not "%buildExit%"=="0" if "%~1"=="" pause
exit /b %buildExit%

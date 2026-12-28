@echo off
setlocal
if "%~1"=="" (
  echo Drag an image folder onto this file.
  pause
  exit /b 1
)
pushd "%~dp0..\.."
node scripts/annotate/build.mjs "%~f1"
if errorlevel 1 pause
popd

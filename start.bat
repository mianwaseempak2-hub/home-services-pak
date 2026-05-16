@echo off
echo ========================================================
echo Starting ServicePak App Setup
echo ========================================================
echo.

set NODE_EXEC="C:\Program Files\nodejs\node.exe"
set NPM_EXEC="C:\Program Files\nodejs\npm.cmd"

if not exist %NPM_EXEC% (
  echo Could not find npm at %NPM_EXEC%. Trying global npm...
  set NPM_EXEC=npm
)

echo Installing dependencies...
call %NPM_EXEC% install

echo.
echo Starting the application...
echo You can view the app in your browser after the server starts.
call %NPM_EXEC% run dev

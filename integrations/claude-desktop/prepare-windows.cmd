@echo off
setlocal
cd /d "%~dp0"
if "%~1"=="" (
  echo Missing Sales profile identifier. Ask Omid for your prepared installer.
  pause
  exit /b 1
)
where node >nul 2>&1
if errorlevel 1 (
  echo Install Node.js LTS from https://nodejs.org then run this file again.
  pause
  exit /b 1
)
node --input-type=module -e "const [major,minor]=process.versions.node.split('.').map(Number);process.exit(major>22 || major===22 && minor>=13 ? 0 : 1)"
if errorlevel 1 (
  echo Node.js 22.13 or newer is required. Install the current LTS version.
  pause
  exit /b 1
)
where npm >nul 2>&1
if errorlevel 1 (
  echo npm is missing. Reinstall Node.js LTS from https://nodejs.org
  pause
  exit /b 1
)
call npm install --ignore-scripts --no-fund --no-audit
if errorlevel 1 (
  echo Installation failed. No connection was activated. Ask Omid for help.
  pause
  exit /b 1
)
node prepare-access.mjs "%~1"
if errorlevel 1 (
  echo Setup stopped. Do not delete an existing private-access folder or share its secret.
  echo Ask Omid for help; your previous files have not been overwritten.
  pause
  exit /b 1
)
echo.
echo Send ONLY private-access\activation.sql to Omid.
echo NEVER share private-access\connection.env.
echo The connection is not active yet. Follow START-HERE.txt for Claude Desktop setup.
pause

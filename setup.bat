@echo off
setlocal EnableExtensions EnableDelayedExpansion

echo ============================================================
echo   ProjectVault - Windows 10/11 Setup Script
echo ============================================================
echo.

REM 1. Detect Node.js on PATH or common Windows install paths
set "NODE_EXE="
where node >nul 2>nul
if not errorlevel 1 (
  for /f "delims=" %%p in ('where node') do if not defined NODE_EXE set "NODE_EXE=%%p"
)
if not defined NODE_EXE if exist "%LOCALAPPDATA%\Programs\nodejs\node.exe" (
  set "PATH=%LOCALAPPDATA%\Programs\nodejs;%PATH%"
  set "NODE_EXE=%LOCALAPPDATA%\Programs\nodejs\node.exe"
)
if not defined NODE_EXE if exist "C:\Program Files\nodejs\node.exe" (
  set "PATH=C:\Program Files\nodejs;%PATH%"
  set "NODE_EXE=C:\Program Files\nodejs\node.exe"
)
if not defined NODE_EXE (
  echo [ERROR] Node.js 20.9+ was not found on this machine.
  echo         Download Node.js LTS from https://nodejs.org/ and re-run setup.bat.
  exit /b 1
)

for /f "tokens=*" %%v in ('node -v') do set "NODE_VER=%%v"
echo [OK] Node.js detected: %NODE_VER%

node -e "const [maj,min]=process.versions.node.split('.').map(Number); process.exit(maj>20||(maj===20&&min>=9)?0:1)"
if errorlevel 1 (
  echo [ERROR] Node.js %NODE_VER% is too old. ProjectVault requires Node.js ^>= 20.9.
  exit /b 1
)
echo [OK] Node.js version satisfies ^>= 20.9 requirement.

REM Note: Python is NOT required to run or build ProjectVault.

REM 2. Ensure .env.local exists (non-destructive)
if not exist ".env.local" (
  if exist ".env.example" (
    copy /Y ".env.example" ".env.local" >nul
    echo [CREATED] .env.local copied from .env.example
  ) else (
    echo [ERROR] .env.example is missing from this directory.
    exit /b 1
  )
) else (
  echo [OK] Existing .env.local preserved.
)

REM 3. Check required environment variables in .env.local without printing secrets
echo.
echo Checking required keys in .env.local...
node -e "const fs=require('fs');const raw=fs.readFileSync('.env.local','utf8');const map={};for(const l of raw.split(/\r?\n/)){const m=l.match(/^\s*([A-Z0-9_]+)\s*=(.*)$/);if(m)map[m[1]]=m[2].trim();}const req=['NEXT_PUBLIC_SUPABASE_URL','NEXT_PUBLIC_SUPABASE_ANON_KEY','NEXT_PUBLIC_SITE_URL','SUPABASE_SERVICE_ROLE_KEY','CRON_SECRET'];const miss=req.filter(k=>!map[k]);if(miss.length){console.log('[WARN] Still empty in .env.local: '+miss.join(', '));}else{console.log('[OK] All 5 required environment keys are populated.');}"

REM 4. Install npm dependencies cleanly
echo.
echo Installing dependencies with npm.cmd ci...
call npm.cmd ci
if errorlevel 1 (
  echo [ERROR] Dependency installation failed. Verify internet access and retry.
  exit /b 1
)

echo.
echo ============================================================
echo   ProjectVault setup complete!
echo ============================================================
echo   Next manual steps before starting:
echo   1. Fill in any missing Supabase values in .env.local
echo   2. Apply all 38 SQL migrations in supabase\migrations\ (001 to 038)
echo      See SUPABASE_SETUP.md for CLI or SQL Editor steps.
echo   3. Create your first admin account:
echo        node --env-file=.env.local scripts\bootstrap-admin.mjs admin@university.edu "Admin Name"
echo   4. Start the local server:
echo        npm.cmd run dev
echo   5. Open http://localhost:3000 in your browser.
echo ============================================================
endlocal

@echo off
setlocal
cd /d "%~dp0"

set "BACKEND=%~dp0backend"
set "FRONTEND=%~dp0frontend"

where npm.cmd >nul 2>&1
if errorlevel 1 (
  echo [ERROR] Node.js / npm not found.
  pause
  exit /b 1
)

if not exist "%BACKEND%\.venv\Scripts\python.exe" (
  echo [Backend] Creating virtual environment...
  pushd "%BACKEND%"
  python -m venv .venv
  if errorlevel 1 goto :fail
  .venv\Scripts\python.exe -m pip install -r requirements.txt
  if errorlevel 1 goto :fail
  popd
)

if not exist "%BACKEND%\.env" if exist "%BACKEND%\.env.example" (
  copy /Y "%BACKEND%\.env.example" "%BACKEND%\.env" >nul
)

if not exist "%FRONTEND%\node_modules" (
  echo [Frontend] Installing dependencies...
  pushd "%FRONTEND%"
  call npm.cmd install
  if errorlevel 1 goto :fail
  popd
)

echo [Backend] Starting FastAPI on http://localhost:8000 ...
start "Agent Constructor - Backend" /D "%BACKEND%" cmd /k ".venv\Scripts\python.exe -m uvicorn app.main:app --reload"

echo [Frontend] Starting Vite on http://localhost:5173 ...
start "Agent Constructor - Frontend" /D "%FRONTEND%" cmd /k "npm.cmd run dev"

echo Waiting for servers...
timeout /t 3 /nobreak >nul
start "" "http://localhost:5173"

echo Done: frontend http://localhost:5173, API docs http://localhost:8000/docs
endlocal
exit /b 0

:fail
echo [ERROR] Failed to install dependencies.
popd
pause
endlocal
exit /b 1

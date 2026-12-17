@echo off
setlocal
cd /d "%~dp0"
if not exist ".venv\Scripts\python.exe" (
  python -m venv .venv || goto problem
)
".venv\Scripts\python.exe" -c "import src.main" >nul 2>&1
if errorlevel 1 (
  ".venv\Scripts\python.exe" -m pip install -r requirements.txt || goto problem
)
if not exist "dist\index.html" (
  call npm ci || goto problem
  call npm run build || goto problem
)
echo Open http://127.0.0.1:8721 in a browser. Press Ctrl+C here to stop.
".venv\Scripts\python.exe" -m uvicorn src.main:app --host 127.0.0.1 --port 8721
if errorlevel 1 goto problem
exit /b 0
:problem
echo Could not start Antar. Check the message above and the README.
pause
exit /b 1

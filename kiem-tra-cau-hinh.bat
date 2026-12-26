@echo off
rem Kiem tra database, giao dien, ma bi mat, gui thu va AI da san sang chua.
cd /d "%~dp0"
set PYTHONIOENCODING=utf-8
chcp 65001 >nul
if not exist .venv\Scripts\python.exe (echo Hay chay chay.bat mot lan truoc. & goto :end)
docker compose up -d --wait
.venv\Scripts\python -m app.check
:end
pause

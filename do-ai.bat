@echo off
rem Do xem AI cham tu luan lech bao nhieu so voi diem chuan. Ket qua ghi vao docs\danh-gia-cham-ai.md.
cd /d "%~dp0"
set PYTHONIOENCODING=utf-8
chcp 65001 >nul
if not exist .venv\Scripts\python.exe (echo Hay chay chay.bat mot lan truoc. & goto :end)
.venv\Scripts\python -m app.ai_eval
:end
pause

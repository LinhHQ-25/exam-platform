@echo off
rem Bat AI cham tu luan va goi y cau hoi. Hoi khoa Gemini, tu chon mo hinh, cham thu hai bai mau roi moi luu vao .env.
cd /d "%~dp0"
set PYTHONIOENCODING=utf-8
chcp 65001 >nul
if not exist .venv\Scripts\python.exe (echo Hay chay chay.bat mot lan truoc. & goto :end)
.venv\Scripts\python -m app.ai_setup
:end
pause

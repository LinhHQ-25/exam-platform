@echo off
rem Bat gui ma dang ky va ma quen mat khau qua email. Hoi dia chi Gmail va mat khau ung dung, thu gui roi moi luu vao .env.
cd /d "%~dp0"
set PYTHONIOENCODING=utf-8
chcp 65001 >nul
if not exist .venv\Scripts\python.exe (echo Hay chay chay.bat mot lan truoc. & goto :end)
.venv\Scripts\python -m app.mail_setup
:end
pause

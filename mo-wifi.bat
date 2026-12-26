@echo off
rem Mo web cho cac may cung mang Wi-Fi, de dien thoai cua hoc sinh quet ma QR vao phong kiem tra nhanh.
cd /d "%~dp0"
set PYTHONIOENCODING=utf-8
chcp 65001 >nul
if not exist .venv\Scripts\python.exe (echo Hay chay chay.bat mot lan truoc. & goto :end)
docker compose up -d --wait || goto :end
.venv\Scripts\python init_db.py || goto :end
.venv\Scripts\python -m app.wifi
:end
pause

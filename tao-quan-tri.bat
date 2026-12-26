@echo off
rem Tao tai khoan quan tri vien de duyet giang vien. In ra duong dan de tu dat mat khau, dung mot lan trong 30 phut.
cd /d "%~dp0"
set PYTHONIOENCODING=utf-8
chcp 65001 >nul
if not exist .venv\Scripts\python.exe (echo Hay chay chay.bat mot lan truoc. & goto :end)
docker compose up -d --wait || goto :fail
.venv\Scripts\python -m app.account quan-tri || goto :fail
goto :end
:fail
echo.
echo LOI - chup man hinh cua so nay gui lai.
:end
pause

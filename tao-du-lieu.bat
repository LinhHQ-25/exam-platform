@echo off
rem Tao mot khoa gia lap (4 giang vien, hon 400 sinh vien, gan het mot hoc ky) de dung thu.
rem Chi them hoac thay du lieu mau, khong dung toi tai khoan va lop that. Xoa: tao-du-lieu.bat --xoa
cd /d "%~dp0"
set PYTHONIOENCODING=utf-8
chcp 65001 >nul
if not exist .venv\Scripts\python.exe (echo Hay chay chay.bat mot lan truoc. & goto :end)
docker compose up -d --wait || goto :fail
.venv\Scripts\python -m app.demo %* || goto :fail
goto :end
:fail
echo.
echo LOI - chup man hinh cua so nay gui lai.
:end
pause

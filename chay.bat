@echo off
cd /d "%~dp0"
docker info >nul 2>nul || (echo Hay mo Docker Desktop, doi "Engine running" roi chay lai. & goto :end)
if not exist .venv\Scripts\python.exe (py -m venv .venv || goto :fail)
.venv\Scripts\python -m pip install -q "fastapi[standard]" sqlalchemy "psycopg[binary]" || goto :fail
.venv\Scripts\python -m pip freeze > requirements.txt
docker compose up -d --wait || goto :fail
.venv\Scripts\python init_db.py || goto :fail
git check-ignore -q .env || (echo DUNG LAI: .env chua duoc bo qua & goto :fail)
git add app docker-compose.yml .env.example init_db.py chay.bat requirements.txt .gitignore README.md
git diff --cached --quiet || git commit -q -m "Them database PostgreSQL va cac bang giai doan 1" || goto :fail
git push || goto :fail
echo.
echo XONG. Mo http://127.0.0.1:8000/health/db de kiem tra. Bam Ctrl+C de dung server.
.venv\Scripts\fastapi dev app\main.py
goto :end
:fail
echo.
echo LOI - chup man hinh cua so nay gui lai.
:end
pause

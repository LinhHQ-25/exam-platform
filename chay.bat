@echo off
cd /d "%~dp0"
docker info >nul 2>nul || (echo Hay mo Docker Desktop, doi "Engine running" roi chay lai. & goto :end)
if not exist .venv\Scripts\python.exe (py -m venv .venv || goto :fail)
.venv\Scripts\python -m pip install -q "fastapi[standard]" sqlalchemy "psycopg[binary]" "pwdlib[argon2]" pyjwt pytest || goto :fail
.venv\Scripts\python -m pip freeze > requirements.txt
call :frontend || goto :fail
docker compose up -d --wait || goto :fail
.venv\Scripts\python init_db.py || goto :fail
.venv\Scripts\python -m pytest -q || goto :fail
git check-ignore -q .env || (echo DUNG LAI: .env chua duoc bo qua & goto :fail)
git add app docker-compose.yml .env.example init_db.py tests frontend chay.bat requirements.txt .gitignore README.md
git diff --cached --quiet || git commit -q -m "Them lop hoc, lam moi giao dien va trang chu co hoat anh" || goto :fail
git push || goto :fail
echo.
echo XONG. Mo http://127.0.0.1:8000 de dung thu. Bam Ctrl+C de dung server.
.venv\Scripts\fastapi dev app\main.py
goto :end

:frontend
where npm >nul 2>nul || (echo Khong co Node.js, dung ban giao dien da build san. & exit /b 0)
pushd frontend
if not exist node_modules call npm install
if errorlevel 1 (popd & exit /b 1)
call npm run build
if errorlevel 1 (popd & exit /b 1)
popd
exit /b 0

:fail
echo.
echo LOI - chup man hinh cua so nay gui lai.
:end
pause

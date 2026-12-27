@echo off
cd /d "%~dp0"
docker info >nul 2>nul || (echo Hay mo Docker Desktop, doi "Engine running" roi chay lai. & goto :end)
powershell -NoProfile -Command "$venv = (Get-Location).Path + '\.venv\*'; $old = Get-CimInstance Win32_Process | Where-Object { $_.ExecutablePath -like $venv -and $_.CommandLine -match 'fastapi|uvicorn' }; if ($old) { 'Tat ban web dang chay...'; $old | ForEach-Object { taskkill /F /T /PID $_.ProcessId 2>&1 | Out-Null }; Start-Sleep 1 }"
call :mot-cua-so || goto :end
rem Web cu dang chay thi tat, vi Windows khoa tep..............................
if not exist .venv\Scripts\python.exe (py -m venv .venv || goto :fail)
.venv\Scripts\python -m pip install -q --require-hashes -r requirements.lock || goto :fail
if exist mo-hinh-giam-sat.zip (tar -xf mo-hinh-giam-sat.zip -C frontend\public\mo-hinh || goto :fail)
call :frontend || goto :fail
docker compose up -d --wait || goto :fail
.venv\Scripts\python init_db.py || goto :fail
.venv\Scripts\python -m pytest -q || goto :fail
git check-ignore -q .env || (echo DUNG LAI: .env chua duoc bo qua & goto :fail)
git add app alembic.ini pytest.ini e2e bat-ai.bat bat-gui-thu.bat mo-wifi.bat kiem-tra-cau-hinh.bat tao-du-lieu.bat tao-quan-tri.bat sao-luu.bat khoi-phuc.bat docker-compose.yml .env.example init_db.py tests scripts ml frontend chay.bat requirements.txt requirements.lock .gitignore README.md Dockerfile .dockerignore .github docs
git diff --cached --quiet || git commit -q -m "Khu lam viec: chu lon hon, moi trang mot viec chinh, bo khoi lap lai; bat AI bang bat-ai.bat" || goto :fail
git push || goto :fail
echo.
echo XONG. Mo http://127.0.0.1:8000 de dung thu. Bam Ctrl+C de dung server.
.venv\Scripts\python -m uvicorn app.main:app --host 127.0.0.1 --port 8000
goto :end

:frontend
where npm >nul 2>nul || (echo Khong co Node.js, dung ban giao dien da build san. & exit /b 0)
pushd frontend
call npm install --no-fund --no-audit
if errorlevel 1 (popd & exit /b 1)
call npm run anh
call npm run build
if errorlevel 1 (popd & exit /b 1)
popd
exit /b 0

:fail
echo.
echo LOI - chup man hinh cua so nay gui lai.
:end
pause
exit /b

rem Bam chay.bat hai lan thi hai cua so tranh nhau build. Cua so mo sau se dung lai.
:mot-cua-so
powershell -NoProfile -Command "$all = Get-CimInstance Win32_Process; $me = $all | Where-Object { $_.ProcessId -eq $PID }; $mine = $all | Where-Object { $_.ProcessId -eq $me.ParentProcessId }; $bat = '*' + (Get-Location).Path + '\chay.bat*'; $other = $all | Where-Object { $_.Name -eq 'cmd.exe' -and $_.ProcessId -ne $mine.ProcessId -and $_.CommandLine -like $bat -and $_.CreationDate -lt $mine.CreationDate }; $busy = $all | Where-Object { $_.Name -ne 'conhost.exe' -and $other.ProcessId -contains $_.ParentProcessId }; if ($busy) { exit 7 }"
if not errorlevel 7 exit /b 0
echo chay.bat dang chay o mot cua so den khac. Dong cua so nay va doi cua so kia hien XONG.
echo Neu khong thay cua so kia, dong het cua so den roi chay lai chay.bat.
exit /b 1

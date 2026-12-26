@echo off
rem Khoi phuc database tu mot tep sao luu: khoi-phuc.bat sao-luu\exam-....dump (hoac keo tha tep vao day)
cd /d "%~dp0"
if "%~1"=="" (echo Keo tha tep .dump trong thu muc sao-luu vao khoi-phuc.bat & goto :end)
if not exist "%~1" (echo Khong thay tep %~1 & goto :end)
echo Du lieu hien tai se bi thay bang ban sao luu: %~nx1
set /p DONGY=Go CO roi Enter de tiep tuc: 
if /i not "%DONGY%"=="CO" goto :end
docker compose cp "%~1" db:/tmp/exam.dump || goto :fail
docker compose exec -T db pg_restore -U exam -d exam_platform --clean --if-exists --no-owner --single-transaction /tmp/exam.dump || goto :fail
docker compose exec -T db rm /tmp/exam.dump
echo Da khoi phuc xong.
goto :end
:fail
echo LOI - database giu nguyen nhu truoc khi khoi phuc. Chup man hinh cua so nay gui lai.
:end
pause

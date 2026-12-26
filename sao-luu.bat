@echo off
rem Luu toan bo database thanh mot tep trong thu muc sao-luu.
cd /d "%~dp0"
if not exist sao-luu mkdir sao-luu
for /f %%i in ('powershell -NoProfile -Command "Get-Date -Format yyyyMMdd-HHmmss"') do set TEN=exam-%%i.dump
docker compose exec -T db pg_dump -U exam -d exam_platform -Fc -f /tmp/exam.dump || goto :fail
docker compose cp db:/tmp/exam.dump sao-luu\%TEN% || goto :fail
docker compose exec -T db rm /tmp/exam.dump
echo Da luu vao sao-luu\%TEN%
goto :end
:fail
echo LOI - chup man hinh cua so nay gui lai.
:end
pause

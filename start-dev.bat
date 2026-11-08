@echo off
title PetCare+ Dev Launcher
set ROOT=%~dp0

echo ==========================================
echo   PetCare+ Dev Launcher
echo ==========================================
echo.

rem 1. Laravel API — host 0.0.0.0 so the phone on the same Wi-Fi can reach it
start "PetCare API :8000" cmd /k "cd /d %ROOT%Pet_Care-backend && php artisan serve --host=0.0.0.0 --port=8000"

rem 2. Queue worker — push notifications + queued jobs (QUEUE_CONNECTION=database)
start "PetCare Queue" cmd /k "cd /d %ROOT%Pet_Care-backend && php artisan queue:listen --tries=1 --timeout=0"

rem 3. Scheduler — petcare:send-reminders every minute + daily/weekly jobs
start "PetCare Scheduler" cmd /k "cd /d %ROOT%Pet_Care-backend && php artisan schedule:work"

rem 4. Expo / Metro bundler — mobile app
start "PetCare Metro :8081" cmd /k "cd /d %ROOT%petcare-mobile && npm start"

echo Started in 4 separate windows:
echo   [API]       http://localhost:8000   (docs: /docs, health: /api/health)
echo   [Queue]     push notification jobs
echo   [Scheduler] task reminders every minute
echo   [Metro]     http://localhost:8081   (Expo Go QR)
echo.
echo Isara lang ang bawat window para mag-stop.
pause

@echo off
rem Prepara lo que falte y levanta Caudal Negocios en este equipo. Para detenerlo: Ctrl+C o cerrar la ventana.
chcp 65001 >nul
title Caudal Negocios
cd /d "%~dp0"
set "PATH=%ProgramFiles%\nodejs;%PATH%"
where node >nul 2>nul || (echo Falta Node.js 24 o superior: https://nodejs.org & pause & exit /b 1)
if not exist node_modules (call npm ci || goto error)
if not exist dist\index.html (call npm run build || goto error)
call npm start
if errorlevel 1 goto error
exit /b 0
:error
echo.
echo Caudal Negocios no pudo iniciar. Revise el mensaje de arriba.
pause
exit /b 1

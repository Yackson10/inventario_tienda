@echo off
setlocal
cd /d "%~dp0"
echo.
echo === Restaurar un respaldo de Inventario y Caja ===
echo.
echo Usa esto si se dano el PC, si cambiaste de computador o si necesitas
echo volver a los datos de un dia anterior.
echo Para usar una copia de una USB: arrastra el archivo .sqlite sobre este icono.
echo.

where node >nul 2>nul
if errorlevel 1 (
  echo [X] Falta Node.js. Instalalo desde https://nodejs.org/ ^(version LTS^) y vuelve a intentar.
  pause
  exit /b 1
)

node server\restore.js %*
set "CODE=%errorlevel%"

rem 0 = restaurado, 1 = error, 2 = no se hizo nada
if "%CODE%"=="0" (
  echo.
  echo Abriendo la aplicacion...
  start "" wscript "%~dp0iniciar-oculto.vbs"
)
echo.
pause
exit /b %CODE%

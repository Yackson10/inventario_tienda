@echo off
setlocal
cd /d "%~dp0"
echo.
echo === Instalacion de Inventario + Caja ===
echo.

where node >nul 2>nul
if errorlevel 1 (
  echo [X] Falta Node.js.
  echo     1. Abre https://nodejs.org/ y descarga la version "LTS" ^(24 o superior^).
  echo     2. Instalala con todas las opciones por defecto.
  echo     3. Vuelve a ejecutar este archivo.
  echo.
  pause
  exit /b 1
)

node -e "process.exit(Number(process.versions.node.split('.')[0]) >= 24 ? 0 : 1)"
if errorlevel 1 (
  echo [X] Tu Node.js es muy viejo. Instala la version 24 o superior desde https://nodejs.org/
  pause
  exit /b 1
)
echo [OK] Node.js instalado.

if defined OneDrive (
  echo [OK] OneDrive configurado: los respaldos iran a "%OneDrive%\App-inventario\backups"
) else (
  echo [!] OneDrive no esta configurado en esta cuenta de Windows. La app funciona,
  echo     pero NO habra respaldos automaticos. Inicia sesion en OneDrive y repite,
  echo     o descarga copias desde Administracion ^(boton de descarga, arriba^).
)

rem Los accesos directos abren la app sin ventana negra (iniciar-oculto.vbs).
powershell -NoProfile -ExecutionPolicy Bypass -Command ^
  "$shell = New-Object -ComObject WScript.Shell;" ^
  "$folder = '%~dp0';" ^
  "$q = [char]34;" ^
  "foreach ($dir in @([Environment]::GetFolderPath('Startup'), [Environment]::GetFolderPath('Desktop'))) {" ^
  "  $link = $shell.CreateShortcut((Join-Path $dir 'Inventario y Caja.lnk'));" ^
  "  $link.TargetPath = Join-Path $env:SystemRoot 'System32\wscript.exe';" ^
  "  $link.Arguments = $q + (Join-Path $folder 'iniciar-oculto.vbs') + $q;" ^
  "  $link.WorkingDirectory = $folder;" ^
  "  $link.IconLocation = 'shell32.dll,43';" ^
  "  $link.Save();" ^
  "}"
if errorlevel 1 (
  echo [X] No se pudieron crear los accesos directos.
  pause
  exit /b 1
)
echo [OK] Acceso directo "Inventario y Caja" en el Escritorio.
echo [OK] La aplicacion arrancara sola ^(sin ventana^) al prender el computador.
echo.

rem En un PC nuevo, ofrece recuperar el inventario desde los respaldos de OneDrive.
node server\restore.js --if-empty
set "RESTORE=%errorlevel%"

rem 0 = se restauro, 3 = este PC ya tenia datos: abrir sin ventana.
if "%RESTORE%"=="0" goto :open_hidden
if "%RESTORE%"=="3" goto :open_hidden

echo.
echo Ahora se abrira la aplicacion por primera vez.
echo Copia el "Codigo inicial de configuracion" que aparece en la ventana negra
echo para crear la cuenta de administrador. Despues puedes cerrar esa ventana:
echo la proxima vez la app se abrira sin ella.
echo.
pause
start "Inventario y Caja" "%~dp0iniciar-inventario.cmd"
exit /b 0

:open_hidden
echo.
echo Abriendo la aplicacion...
start "" wscript "%~dp0iniciar-oculto.vbs"
echo.
echo Para cerrarla usa cerrar-inventario.cmd; para recuperar datos, restaurar-respaldo.cmd.
pause

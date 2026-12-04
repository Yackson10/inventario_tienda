@echo off
setlocal
powershell -NoProfile -ExecutionPolicy Bypass -Command ^
  "Remove-Item -LiteralPath (Join-Path ([Environment]::GetFolderPath('Startup')) 'Inventario y Caja.lnk') -ErrorAction SilentlyContinue"
echo La aplicacion ya no arrancara sola con Windows.
echo Tus datos NO se borraron (siguen en "%LOCALAPPDATA%\App-inventario").
pause

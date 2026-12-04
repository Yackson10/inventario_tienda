@echo off
setlocal
rem Cierra la aplicacion de forma ordenada (guarda el respaldo pendiente antes de salir).
set "TOKEN_FILE=%LOCALAPPDATA%\App-inventario\control.token"
set "WAIT=%SystemRoot%\System32\timeout.exe"
if not exist "%TOKEN_FILE%" (
  echo La aplicacion no esta abierta.
  "%WAIT%" /t 3 >nul
  exit /b 0
)
powershell -NoProfile -ExecutionPolicy Bypass -Command ^
  "$token = Get-Content -Raw -LiteralPath $env:TOKEN_FILE;" ^
  "try { Invoke-RestMethod -Method Post -Uri 'http://127.0.0.1:5173/api/system/shutdown' -Headers @{ 'X-Control-Token' = $token } | Out-Null; exit 0 } catch { exit 1 }"
if errorlevel 1 (
  echo La aplicacion no estaba abierta.
) else (
  echo La aplicacion se cerro correctamente.
)
"%WAIT%" /t 3 >nul

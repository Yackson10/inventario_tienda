' Abre Inventario y Caja sin la ventana negra.
' Lo usan el acceso directo del Escritorio y el inicio automatico con Windows.
' Lo que pasa queda registrado en %LOCALAPPDATA%\App-inventario\app.log
' Para ver la ventana (diagnostico), usa iniciar-inventario.cmd.
Option Explicit

Dim shell, fso, folder
Set shell = CreateObject("WScript.Shell")
Set fso = CreateObject("Scripting.FileSystemObject")
folder = fso.GetParentFolderName(WScript.ScriptFullName)
shell.CurrentDirectory = folder

If shell.Run("cmd /c where node >nul 2>nul", 0, True) <> 0 Then
  MsgBox "Falta Node.js. Instala la version LTS (24 o superior) desde https://nodejs.org/ y vuelve a abrir la aplicacion.", vbExclamation, "Inventario y Caja"
  WScript.Quit 1
End If

' 0 = sin ventana; False = no esperar. Si ya estaba abierta, solo se abre la caja en el navegador.
shell.Run "node server\server.js", 0, False

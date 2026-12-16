' Starts Maayu's engine in the background (no window). Put in Windows Startup so Maayu is always on.
Set fs = CreateObject("Scripting.FileSystemObject")
root = fs.GetParentFolderName(fs.GetParentFolderName(WScript.ScriptFullName))
CreateObject("WScript.Shell").Run "cmd /c """ & root & "\launcher\run-server.cmd""", 0, False

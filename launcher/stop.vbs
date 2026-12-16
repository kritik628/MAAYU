' Stops Maayu's background engine (it starts again at your next sign-in, or when you open Maayu).
Set fs = CreateObject("Scripting.FileSystemObject")
root = fs.GetParentFolderName(fs.GetParentFolderName(WScript.ScriptFullName))
If Not fs.FolderExists(root & "\logs") Then fs.CreateFolder(root & "\logs")
fs.CreateTextFile(root & "\logs\stop.flag", True).Close
CreateObject("WScript.Shell").Run "powershell -NoProfile -WindowStyle Hidden -Command ""Get-NetTCPConnection -LocalPort 3000 -State Listen -ErrorAction SilentlyContinue | ForEach-Object { taskkill /PID $_.OwningProcess /T /F }""", 0, True
MsgBox "Maayu has stopped. Your progress is saved.", 64, "Maayu"

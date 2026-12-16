' Opens Maayu like an app: its own Chrome window, no console. Starts the engine in the background if needed.
Option Explicit
Dim sh, fs, root, chrome, c, url, running, http
Set sh = CreateObject("WScript.Shell")
Set fs = CreateObject("Scripting.FileSystemObject")
root = fs.GetParentFolderName(fs.GetParentFolderName(WScript.ScriptFullName))

running = False
On Error Resume Next
Set http = CreateObject("MSXML2.ServerXMLHTTP.6.0")
http.setTimeouts 1500, 1500, 1500, 1500
http.open "GET", "http://127.0.0.1:3000/icon.svg", False
http.send
If Err.Number = 0 Then If http.status = 200 Then running = True
Err.Clear
On Error GoTo 0

If running Then
  url = "http://localhost:3000"
Else
  sh.Run "cmd /c """ & root & "\launcher\run-server.cmd""", 0, False
  url = "file:///" & Replace(Replace(root & "\launcher\splash.html", "\", "/"), " ", "%20")
End If

chrome = ""
For Each c In Array(sh.ExpandEnvironmentStrings("%ProgramFiles%\Google\Chrome\Application\chrome.exe"), _
                    sh.ExpandEnvironmentStrings("%ProgramFiles(x86)%\Google\Chrome\Application\chrome.exe"), _
                    sh.ExpandEnvironmentStrings("%LocalAppData%\Google\Chrome\Application\chrome.exe"))
  If chrome = "" And fs.FileExists(c) Then chrome = c
Next
If chrome <> "" Then
  sh.Run """" & chrome & """ --app=" & url & " --window-size=1280,860", 1, False
Else
  sh.Run url
End If

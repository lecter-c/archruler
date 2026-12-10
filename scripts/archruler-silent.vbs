Set sh = CreateObject("WScript.Shell")
Set fso = CreateObject("Scripting.FileSystemObject")
sh.CurrentDirectory = fso.GetParentFolderName(fso.GetParentFolderName(WScript.ScriptFullName))
If sh.Run("cmd /c where node >nul 2>&1", 0, True) <> 0 Then
  MsgBox "Node.js bulunamad" & ChrW(305) & ". L" & ChrW(252) & "tfen Node.js kurun ve PATH'e ekleyin.", 48, "ArchRuler"
Else
  sh.Run "node ""scripts\launch.mjs""", 0, False
End If

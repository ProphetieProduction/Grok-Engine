' Lanceur unique du Workshop, sans console : appelle Ouvrir-Workshop.ps1 cache (bascule si deja ouvert, sinon ouvre).
Set sh = CreateObject("WScript.Shell")
ici = CreateObject("Scripting.FileSystemObject").GetParentFolderName(WScript.ScriptFullName)
sh.Run "powershell.exe -NoProfile -ExecutionPolicy Bypass -WindowStyle Hidden -File """ & ici & "\Ouvrir-Workshop.ps1""", 0, False

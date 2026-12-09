# Installe (ou retire avec -Retirer) la tache planifiee " Workshop - Accueil " : a chaque ouverture de session de
# l'utilisateur courant, lance garde-accueil.ps1 cache. Sans droits administrateur. Fichier ASCII seulement.
param([switch]$Retirer)
$nom = 'Workshop - Accueil'
$ici = Split-Path -Parent $MyInvocation.MyCommand.Path
if ($Retirer) { Unregister-ScheduledTask -TaskName $nom -Confirm:$false -ErrorAction SilentlyContinue; "Tache '$nom' retiree."; exit 0 }
$garde = Join-Path $ici 'garde-accueil.ps1'
$action = New-ScheduledTaskAction -Execute 'powershell.exe' -Argument "-NoProfile -ExecutionPolicy Bypass -WindowStyle Hidden -File `"$garde`"" -WorkingDirectory $ici
$declencheur = New-ScheduledTaskTrigger -AtLogOn -User "$env:USERDOMAIN\$env:USERNAME"
$reglages = New-ScheduledTaskSettingsSet -AllowStartIfOnBatteries -DontStopIfGoingOnBatteries -StartWhenAvailable -ExecutionTimeLimit ([TimeSpan]::Zero) -RestartCount 999 -RestartInterval (New-TimeSpan -Minutes 1) -MultipleInstances IgnoreNew
$qui = New-ScheduledTaskPrincipal -UserId "$env:USERDOMAIN\$env:USERNAME" -LogonType Interactive -RunLevel Limited
Register-ScheduledTask -TaskName $nom -Action $action -Trigger $declencheur -Settings $reglages -Principal $qui -Description "Garde de l'Accueil du Workshop (port 48000) : demarre a l'ouverture de session et relance le serveur s'il tombe." -Force | Out-Null
"Tache '$nom' installee."

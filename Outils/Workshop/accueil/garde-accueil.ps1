# Garde de l'Accueil (port 48000) : demarre a l'ouverture de session (tache planifiee " Workshop - Accueil ") et relance
# le serveur s'il tombe. Toutes les 15 s : si rien n'ecoute sur 48000, lance " node serveur.js " cache avec WORKSHOP_PORT=48000
# (jamais de glissement vers 48001 : si le port est pris, le serveur sort). Une seule garde a la fois (mutex).
# Journal : %LOCALAPPDATA%\Workshop\garde-accueil.log (garde ~200 Ko). Fichier ASCII seulement (PowerShell 5.1).
# Installer : powershell -ExecutionPolicy Bypass -File installer-garde.ps1   Retirer : ... installer-garde.ps1 -Retirer
param([int]$Port = 48000, [int]$Intervalle = 15, [switch]$UneFois)
$ici = Split-Path -Parent $MyInvocation.MyCommand.Path
$dossierLog = Join-Path $env:LOCALAPPDATA 'Workshop'
New-Item -ItemType Directory -Force -Path $dossierLog | Out-Null
$log = Join-Path $dossierLog 'garde-accueil.log'
function Ecrire($m) {
  try {
    if ((Test-Path $log) -and (Get-Item $log).Length -gt 200KB) { Move-Item -Force $log "$log.1" }
    Add-Content -Path $log -Value ("{0}  {1}" -f (Get-Date -Format 'yyyy-MM-dd HH:mm:ss'), $m)
  } catch { }
}
$cree = $false
$mutex = New-Object System.Threading.Mutex($true, 'Local\WorkshopGardeAccueil', [ref]$cree)
if (-not $cree -and -not $UneFois) { Ecrire 'garde deja active : sortie'; exit 0 }
function Ecoute { [bool](Get-NetTCPConnection -LocalPort $Port -State Listen -ErrorAction SilentlyContinue) }
function Lancer {
  $node = (Get-Command node -ErrorAction SilentlyContinue).Source
  if (-not $node) { $node = 'C:\Program Files\nodejs\node.exe' }
  $psi = New-Object System.Diagnostics.ProcessStartInfo
  $psi.FileName = $node; $psi.Arguments = 'serveur.js'; $psi.WorkingDirectory = $ici
  $psi.UseShellExecute = $false; $psi.CreateNoWindow = $true
  $psi.EnvironmentVariables['WORKSHOP_PORT'] = "$Port"
  $p = [System.Diagnostics.Process]::Start($psi)
  Ecrire "serveur absent : relance (pid $($p.Id))"
}
Ecrire "garde demarree (port $Port, toutes les $Intervalle s)"
do {
  if (-not (Ecoute)) {
    Lancer
    for ($i = 0; $i -lt 15 -and -not (Ecoute); $i++) { Start-Sleep -Seconds 1 }
    if (Ecoute) { Ecrire 'serveur de retour' } else { Ecrire 'le serveur ne repond toujours pas' }
  }
  if ($UneFois) { break }
  Start-Sleep -Seconds $Intervalle
} while ($true)

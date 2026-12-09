# Inscrit un nouvel ouvrier dans Genie.
# Usage, depuis n'importe où sur Prophète :  .\Outils\Workshop\noyau\inscrire-ouvrier.ps1 <nom>
param([Parameter(Mandatory = $true)][string]$Nom)

$Nom = $Nom.ToLower()
$racine = Resolve-Path (Join-Path $PSScriptRoot '..\..\..')
$dossier = Join-Path $racine '.keys\webhooks'
$fichier = Join-Path $dossier "$Nom.json"

if (Test-Path $fichier) { Write-Host "Un fichier existe deja pour $Nom. Rien n'est change."; exit 1 }

$url = Read-Host "Adresse du webhook de $Nom (copiee du panneau)"
if ($url -notmatch '^https://[^/]+/automations/webhook/[^/]+$') { Write-Host "Ce n'est pas une adresse de webhook. Rien n'est change."; exit 1 }

$cleCachee = Read-Host "Cle du webhook de $Nom" -AsSecureString
$cle = [Runtime.InteropServices.Marshal]::PtrToStringBSTR([Runtime.InteropServices.Marshal]::SecureStringToBSTR($cleCachee))
if (-not $cle) { Write-Host "Cle vide. Rien n'est change."; exit 1 }

New-Item -ItemType Directory -Force $dossier | Out-Null
$json = @{ url = $url; cle = $cle } | ConvertTo-Json
[IO.File]::WriteAllText($fichier, $json, (New-Object Text.UTF8Encoding $false))

Push-Location $racine
node (Join-Path $PSScriptRoot 'genie.js') bot $Nom
node (Join-Path $PSScriptRoot 'genie.js') bots
Pop-Location

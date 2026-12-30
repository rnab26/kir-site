# Long-lived sign-in of Claude Code for the PC reader (scripts/crm/agent.mjs: paper quotes and supplier invoices).
# Why: the normal Claude Code login of the PC expires ("this login reached its time limit"), then nothing is read any more.
# `claude setup-token` makes a token that lasts a year; this script saves it in ~/.secrets/claude-oauth-token (never in the repo)
# and checks that Claude answers with it.
# Easier, from the phone: poste de commande > Reglages > Claude > "Creer le jeton" (same token file, nothing to paste).
# This script is the fallback on the PC. Run it in a normal PowerShell window (not inside the Claude app):
#   powershell -ExecutionPolicy Bypass -File C:\Users\Raphael\claude-taches\kir-site\scripts\crm\jeton-claude.ps1
$ErrorActionPreference = 'Stop'

function Find-ClaudeExe {
  if ($env:CLAUDE_EXE -and (Test-Path $env:CLAUDE_EXE)) { return $env:CLAUDE_EXE }
  $base = Join-Path $env:LOCALAPPDATA 'Claude-Data'
  $all = @(Get-ChildItem -Path $base -Filter 'claude.exe' -Recurse -ErrorAction SilentlyContinue | Where-Object { $_.FullName -match '\\claude-code\\' })
  if ($all.Count -gt 0) {
    $best = $all | Sort-Object { try { [version](($_.FullName -split '\\claude-code\\')[1].Split('\')[0]) } catch { [version]'0.0' } } | Select-Object -Last 1
    return $best.FullName
  }
  $cmd = Get-Command claude -ErrorAction SilentlyContinue
  if ($cmd) { return $cmd.Source }
  throw 'Claude Code introuvable sur ce PC.'
}

$exe = Find-ClaudeExe
Write-Host "Claude Code : $exe"
Write-Host ''
Write-Host '1) Une page de connexion Claude va s ouvrir dans le navigateur : valide-la avec ton compte.'
Write-Host '2) Copie le jeton affiche ensuite ici (il commence par sk-ant-oat).'
Write-Host ''
& $exe setup-token
Write-Host ''
$sec = Read-Host -AsSecureString 'Colle le jeton puis Entree'
$tok = [Runtime.InteropServices.Marshal]::PtrToStringAuto([Runtime.InteropServices.Marshal]::SecureStringToBSTR($sec)).Trim()
if ($tok -notmatch '^sk-ant-oat') { Write-Host 'Ce n est pas un jeton Claude (il doit commencer par sk-ant-oat). Rien n a ete enregistre.' -ForegroundColor Red; exit 1 }

$dir = Join-Path $HOME '.secrets'
if (-not (Test-Path $dir)) { New-Item -ItemType Directory -Path $dir | Out-Null }
$file = Join-Path $dir 'claude-oauth-token'
[IO.File]::WriteAllText($file, $tok)
Write-Host "Jeton enregistre dans $file"

$env:CLAUDE_CODE_OAUTH_TOKEN = $tok
$out = & $exe -p 'Reponds seulement : OK' --output-format text 2>&1 | Out-String
Remove-Item Env:CLAUDE_CODE_OAUTH_TOKEN
if ($out -match 'OK') { Write-Host 'Verifie : Claude repond avec ce jeton. Le lecteur des devis et des factures peut repartir.' -ForegroundColor Green }
else { Write-Host ('Claude ne repond pas avec ce jeton : ' + $out.Trim()) -ForegroundColor Red; exit 1 }

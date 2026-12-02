# Double-click Start-Faecherbuendel.cmd. No manual config edits required.
param([switch]$NoBrowser, [switch]$PrepareOnly, [ValidateRange(1024,65535)][int]$Port = 8765)
$ErrorActionPreference = 'Stop'
$here = Split-Path -Parent $MyInvocation.MyCommand.Path
$root = Split-Path -Parent $here
$python = Join-Path $here '.venv\Scripts\python.exe'
function Run-Checked([string]$exe, [string[]]$arguments) {
    & $exe @arguments
    if ($LASTEXITCODE -ne 0) { throw "$exe exited with code $LASTEXITCODE. Check the output above." }
}
if (-not (Test-Path -LiteralPath $python)) {
    $base = Join-Path $env:LOCALAPPDATA 'Programs\Python\Python312\python.exe'
    if (-not (Test-Path -LiteralPath $base)) {
        $launcher = Get-Command py.exe -ErrorAction SilentlyContinue
        if ($launcher) {
            $candidate = & $launcher.Source -3.12 -c 'import sys; print(sys.executable)' 2>$null
            if ($LASTEXITCODE -eq 0 -and $candidate) { $base = $candidate.Trim() }
        }
    }
    if (-not (Test-Path -LiteralPath $base)) {
        if (-not (Get-Command winget.exe -ErrorAction SilentlyContinue)) {
            throw 'Windows App Installer (winget) is missing. Install it from Microsoft Store, then double-click Start again.'
        }
        Write-Host 'Installing Python 3.12 for your user account...'
        Run-Checked 'winget.exe' @('install', '--id', 'Python.Python.3.12', '-e', '--scope', 'user', '--accept-source-agreements', '--accept-package-agreements')
        $base = Join-Path $env:LOCALAPPDATA 'Programs\Python\Python312\python.exe'
        if (-not (Test-Path -LiteralPath $base)) { throw 'Python was installed in a nonstandard location. Restart this launcher after installation completes.' }
    }
    Run-Checked $base @('-m', 'venv', (Join-Path $here '.venv'))
}
if ($PrepareOnly) {
$marker = Join-Path $here '.venv\public-requirements.sha256'
$hash = (Get-FileHash -LiteralPath (Join-Path $here 'requirements.txt') -Algorithm SHA256).Hash
if (-not (Test-Path -LiteralPath $marker) -or (Get-Content -LiteralPath $marker -Raw).Trim() -ne $hash) {
    Write-Host 'Installing local speech recognition and document readers...'
    Run-Checked $python @('-m', 'pip', 'install', '--upgrade', 'pip')
    Run-Checked $python @('-m', 'pip', 'install', '-r', (Join-Path $here 'requirements.txt'))
    Set-Content -LiteralPath $marker -Value $hash
}
Write-Host 'Preparing Whisper Large v3 (~3 GB on first launch). GPU is chosen automatically when usable; otherwise CPU.'
Run-Checked $python @((Join-Path $here 'prepare.py'))
Write-Host 'Preparation verified.'; exit 0
}
try {
    $response = Invoke-WebRequest -UseBasicParsing -Uri "http://127.0.0.1:$Port/api/state" -TimeoutSec 2
    $state = $response.Content | ConvertFrom-Json
    if ($state.token -and $state.data_dir) {
        if (-not $NoBrowser) { Start-Process "http://127.0.0.1:$Port" }
        exit 0
    }
} catch { }
$logRoot = Join-Path $env:USERPROFILE '.faecherbuendel'
New-Item -ItemType Directory -Path $logRoot -Force | Out-Null
$serverArgs = @("`"$(Join-Path $here 'local_app.py')`"")
$serverArgs += @('--port', "$Port")
if ($NoBrowser) { $serverArgs += '--no-browser' }
Start-Process -FilePath $python -ArgumentList $serverArgs -WorkingDirectory $root -WindowStyle Hidden -RedirectStandardOutput (Join-Path $logRoot 'server.log') -RedirectStandardError (Join-Path $logRoot 'server-error.log')
Write-Host 'Opening the local app. Personal files remain in your user data folder.'
Write-Host 'Use Settings (gear) to connect AI and explicitly download/check Whisper and ffmpeg.'

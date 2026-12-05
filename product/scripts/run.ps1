<#
    Start the independent Accio SignSync build.

    Fails loudly and early if a prerequisite is missing, instead of starting a
    server that cannot recognise anything. Builds the frontend only when the
    bundle is absent or -Rebuild is passed.
#>
[CmdletBinding()]
param(
    [int]$Port = 8110,
    [string]$BindHost = "127.0.0.1",
    [switch]$Rebuild
)

$ErrorActionPreference = "Stop"

$product = Split-Path -Parent $PSScriptRoot
$root = Split-Path -Parent $product
$python = Join-Path $root ".venv\Scripts\python.exe"
$backend = Join-Path $product "backend"
$frontend = Join-Path $product "frontend"
$dist = Join-Path $frontend "dist\index.html"
$model = Join-Path $backend "models\hand_landmarker.task"

function Stop-With($message, $hint) {
    Write-Host "error: $message" -ForegroundColor Red
    if ($hint) { Write-Host "  $hint" -ForegroundColor Yellow }
    exit 1
}

if (-not (Test-Path $python)) {
    Stop-With "no virtual environment at $python" "python -m venv `"$root\.venv`" then pip install -r `"$backend\requirements.txt`""
}
if (-not (Test-Path $model)) {
    Stop-With "the landmark model is missing" "& `"$python`" `"$backend\tools\fetch_model.py`""
}

if ($Rebuild -or -not (Test-Path $dist)) {
    Write-Host "building frontend..." -ForegroundColor Cyan
    Push-Location $frontend
    try {
        if (-not (Test-Path (Join-Path $frontend "node_modules"))) {
            npm ci
            if ($LASTEXITCODE -ne 0) { Stop-With "npm ci failed" }
        }
        npm run build
        if ($LASTEXITCODE -ne 0) { Stop-With "frontend build failed" }
    }
    finally {
        Pop-Location
    }
}

$env:ACCSYN_PORT = "$Port"
$env:ACCSYN_HOST = $BindHost

Write-Host ""
Write-Host "  Accio SignSync" -ForegroundColor Green
Write-Host "  http://${BindHost}:$Port"
Write-Host "  api  http://${BindHost}:$Port/api/v2/health"
Write-Host ""

Push-Location $backend
try {
    & $python -m uvicorn accsyn.app:create_app --factory --host $BindHost --port $Port
}
finally {
    Pop-Location
}

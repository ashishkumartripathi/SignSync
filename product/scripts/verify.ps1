<#
    One-command verification for the independent build.

    Runs, in order: backend suite, frontend unit tests, production build,
    evaluation harness, then a live server probe on a spare port. Any failure
    stops the script with a non-zero exit code.
#>
[CmdletBinding()]
param(
    [int]$Port = 8119
)

$ErrorActionPreference = "Stop"

$product = Split-Path -Parent $PSScriptRoot
$root = Split-Path -Parent $product
$python = Join-Path $root ".venv\Scripts\python.exe"
$backend = Join-Path $product "backend"
$frontend = Join-Path $product "frontend"
$junit = Join-Path $env:TEMP "accsyn-verify.xml"

$failures = @()

function Step($name, [scriptblock]$action) {
    Write-Host ""
    Write-Host "== $name" -ForegroundColor Cyan
    & $action
    if ($LASTEXITCODE -ne 0 -and $null -ne $LASTEXITCODE) {
        throw "$name failed (exit $LASTEXITCODE)"
    }
}

try {
    Push-Location $backend
    try {
        Step "backend tests" { & $python -m pytest --junitxml=$junit }
        [xml]$xml = Get-Content $junit
        $suite = $xml.testsuites.testsuite
        if (-not $suite) { $suite = $xml.testsuite }
        Write-Host ("   {0} tests, {1} failures, {2} errors, {3} skipped" -f $suite.tests, $suite.failures, $suite.errors, $suite.skipped)
    }
    finally { Pop-Location }

    Push-Location $frontend
    try {
        Step "frontend tests" { node --test }
        Step "frontend build" { node build.mjs }
    }
    finally { Pop-Location }

    Step "evaluation" { & $python "$backend\tools\evaluate.py" }

    Write-Host ""
    Write-Host "== live probe on port $Port" -ForegroundColor Cyan
    $env:ACCSYN_PORT = "$Port"
    $server = Start-Process -FilePath $python `
        -ArgumentList "-m", "uvicorn", "accsyn.app:create_app", "--factory", "--host", "127.0.0.1", "--port", "$Port", "--log-level", "warning" `
        -WorkingDirectory $backend -PassThru -WindowStyle Hidden

    try {
        $ready = $false
        for ($i = 0; $i -lt 40; $i++) {
            Start-Sleep -Milliseconds 500
            try {
                $null = Invoke-RestMethod "http://127.0.0.1:$Port/api/v2/health" -TimeoutSec 2
                $ready = $true
                break
            }
            catch { }
        }
        if (-not $ready) { throw "the server did not become ready on port $Port" }

        & $python "$PSScriptRoot\probe.py" --base "http://127.0.0.1:$Port"
        if ($LASTEXITCODE -ne 0) { throw "live probe failed" }
    }
    finally {
        if ($server -and -not $server.HasExited) { Stop-Process -Id $server.Id -Force }
    }

    Write-Host ""
    Write-Host "ALL CHECKS PASSED" -ForegroundColor Green
    exit 0
}
catch {
    Write-Host ""
    Write-Host "VERIFICATION FAILED: $($_.Exception.Message)" -ForegroundColor Red
    exit 1
}

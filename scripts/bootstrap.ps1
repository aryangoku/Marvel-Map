[CmdletBinding()]
param([switch]$EnvOnly)
$ErrorActionPreference = 'Stop'

function New-CanonPassword {
    $bytes = New-Object byte[] 24
    $rng = [Security.Cryptography.RandomNumberGenerator]::Create()
    try { $rng.GetBytes($bytes) } finally { $rng.Dispose() }
    return [BitConverter]::ToString($bytes).Replace('-', '').ToLowerInvariant()
}

Push-Location (Split-Path -Parent $PSScriptRoot)
try {
    if (-not (Test-Path -LiteralPath '.env')) {
        $settings = @("CANON_GRAPH_PASSWORD=$(New-CanonPassword)", "CANON_SQL_PASSWORD=$(New-CanonPassword)")
        $settings | Out-File -FilePath .env -Encoding ascii -NoClobber
        Write-Host 'Created .env with independent local credentials.'
    } else {
        Write-Host 'Preserved existing .env.'
    }
    if ($EnvOnly) { return }
    if (-not (Test-Path '.venv/Scripts/python.exe')) {
        python -m venv .venv
        if ($LASTEXITCODE) { throw 'Could not create virtual environment.' }
    }
    & ./.venv/Scripts/python.exe -m pip install --disable-pip-version-check -r requirements-dev.txt
    if ($LASTEXITCODE) { throw 'Dependency installation failed.' }
    & ./.venv/Scripts/python.exe -m pytest -q tests
    if ($LASTEXITCODE) { throw 'Configuration checks failed.' }
} finally { Pop-Location }

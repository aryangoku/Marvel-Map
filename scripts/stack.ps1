[CmdletBinding()]
param([ValidateSet('up','check','stop','status')][string]$Action = 'up')
$ErrorActionPreference = 'Stop'

function Invoke-CanonCompose {
    & docker compose @args
    if ($LASTEXITCODE) { throw "Compose failed during $Action. Check Docker Desktop, ports and service logs." }
}

Push-Location (Split-Path -Parent $PSScriptRoot)
try {
    if (-not (Get-Command docker -ErrorAction SilentlyContinue)) {
        throw 'Docker CLI missing. Install Docker Desktop with Linux containers and reopen PowerShell.'
    }
    if (-not (Test-Path .env)) { throw 'Run scripts/bootstrap.ps1 first.' }
    Invoke-CanonCompose config --quiet
    switch ($Action) {
        'stop' { Invoke-CanonCompose stop; return }
        'status' { Invoke-CanonCompose ps; return }
        'up' { Invoke-CanonCompose up -d --wait --wait-timeout 240 }
    }
    $graph = Invoke-CanonCompose exec -T graph sh -ec 'export NEO4J_USERNAME=neo4j NEO4J_PASSWORD="${NEO4J_AUTH#*/}"; cypher-shell --format plain -a bolt://localhost:7687 "RETURN 6 * 7 AS result;"'
    if ($graph -notcontains '42') { throw 'Unexpected graph query result.' }
    $sql = Invoke-CanonCompose exec -T postgres sh -ec 'export PGPASSWORD="$POSTGRES_PASSWORD"; psql -h 127.0.0.1 -U canon -d canon -At -v ON_ERROR_STOP=1 -c "SELECT ARRAY[0,0]::vector <-> ARRAY[3,4]::vector;"'
    if ($sql -notcontains '5') { throw 'Unexpected vector distance.' }
    Write-Host 'PASS  Neo4j returned 42 and pgvector returned distance 5.'
} finally { Pop-Location }

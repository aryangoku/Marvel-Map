# MARVEL CANON MAP

CanonVerse • Local FastAPI service and first 2D explorer • Unofficial fan project

Explore connections across Marvel stories with inspectable sources, separate continuities and time-aware answers. Start with the Windows setup below, then follow the [Milestone 2 guide](docs/milestone-2.md) to import and inspect the graph. The [evidence register](docs/iron-man-evidence.md) lists the source checks. The [review log](docs/iron-man-review.md) records project owner approval of all 77 items.

![CanonVerse showing the live Tony Stark neighborhood](docs/canonverse.png)

## Run CanonVerse on Windows

Prerequisites are PowerShell 7.3+, Python 3.13, Node 22.14+ with npm, Docker Desktop running Linux containers, and Microsoft Edge for browser tests. See the detailed Windows setup below. Run commands from the repository root. On first use, install dependencies and initialize the database. Later startups can skip bootstrap, npm ci and the seed apply if the same edition is already running.

**Terminal 1 — databases and API**

```powershell
.\scripts\bootstrap.ps1
.\scripts\stack.ps1 up
.\.venv\Scripts\python.exe -m backend.graph apply
.\.venv\Scripts\python.exe -m uvicorn backend.api:app --host 127.0.0.1 --port 8000
```

**Terminal 2 — frontend**

```powershell
Set-Location frontend
npm.cmd ci
npm.cmd run dev
```

Open [CanonVerse](http://127.0.0.1:5173/), [API documentation](http://127.0.0.1:8000/docs) or [health](http://127.0.0.1:8000/api/health). The API serves 52 domain entities, 76 relationships and four source records. The physical Neo4j graph also contains approval and evidence infrastructure. The API validates the live approved edition on each request. For a 503 check the database and run `python -m backend.graph check` with the virtual environment interpreter. No Neo4j secret belongs in Vite configuration.

- Open **Focus** for a one-hop neighborhood or **Full graph** for the entire edition. Select a node or connection to expand around it. Drag a node to move it, drag empty space to pan, and zoom to reveal more labels. Use the bottom controls to fit or reset.
- Press Ctrl+K to search. Character denotes a film individual and Concept denotes the abstract identity. On small screens use the upper corner buttons to open the filters and inspector.
- Select **Evidence** to read claims and open their cited sources. Try **Find path** from Tony Stark to Gwyneth Paltrow. The timeline is intentionally disconnected where no factual edges exist.
- Stop Vite and Uvicorn with Ctrl+C in each terminal. Stop the database containers using `.\scripts\stack.ps1 stop` from the project root.

**Verification — separate root terminal**

```powershell
$env:CANON_LIVE = '1'
try { .\.venv\Scripts\python.exe -m pytest -q tests } finally { Remove-Item Env:CANON_LIVE }
Push-Location frontend
try {
    npm.cmd run build
    npm.cmd test
} finally { Pop-Location }
```

Expect 30 Python tests with live mode, including eight database-backed checks, and five Playwright journeys. Playwright reuses local servers or starts them on the ports above. The database must be running and seeded. Windows uses Edge. Linux CI installs Playwright Chromium. The production build goes to frontend/dist and requires a same-origin /api reverse proxy when hosted.

See the [endpoint and UI guide](docs/explorer.md) and [multi-film identity review](docs/edition-identity.md). This version stays on the approved 2008 film. No AI retrieval or new story data is included.

## Read in order

1. [System architecture](docs/architecture.md) covers requirements, component diagram, technology choices, query and ingestion flows, trust boundaries and evaluation.
2. [Database design](docs/database.md) describes the graph vocabulary, temporal model, relational keys, index strategy and recovery protocol.
3. Review the roadmap and directory layout below, then run the setup.

**Interview rationale.** Neo4j can traverse several hops of a path while preserving relationship identity. PostgreSQL can commit an editorial decision and its pending publication together. pgvector lets permitted evidence share those SQL access rules. The trade-off is publication lag, so reads require a common revision. A claim ID separates the evidence for an assertion from a convenient edge used to traverse it. As a result, two sources can disagree without deleting the history. A character's identity, the time something happened and when a viewer learned it are three separate concerns.

## Development roadmap

| Milestone | Deliverable and exit check |
|---|---|
| 1 | Architecture, local credentials, Compose, tests. Run both authenticated queries on clean startup and restart. |
| 2 | Neo4j constraints, predicate validation, manual source register and reviewed Iron Man (2008) seed. Reimport twice with identical IDs, no duplicate facts and evidence for every assertion. |
| 3 | FastAPI reads, OpenAPI, graph access, application migrations, structured errors and quotas. Test bounds, bad inputs and DB failures. |
| 4 | Landing and interactive 2D/3D explorer, search, filters, clusters, layouts and bookmarks. Verify keyboard, touch and reduced motion with Playwright. |
| 5 | Profiles, comparison, paths, timeline, works, artifacts and watch order. Test release versus story order and spoiler-safe snapshots. |
| 6 | Incremental import, source management, review dashboard and all 23 Infinity Saga films. Audit rights, provenance and duplicate rate before marking coverage complete. |
| 7 | Local hybrid GraphRAG with citations and linked paths. Measure retrieval, faithfulness and abstention against frozen questions. |
| 8 | Multiverse explorer, branch inheritance and time travel. Test identity isolation and two-universe comparisons. |
| 9 | Continuity rules, assisted review and explanations. Require human sign-off and test false positives. |
| 10 | Isolated what-if comparisons, performance evaluation, deployment and restore rehearsal. Prove simulations cannot mutate canon. |

Coverage grows independently of feature delivery. After the Infinity Saga, expand to Multiverse Saga films, series, specials, shorts and animation. Then review connected Fox, Sony, Netflix, Fantastic Four and alternate realities separately. Finally add comics, animation and game continuities with explicit comparison links. No automatic cross-universe merges.

## Repository map

```text
.
├── README.md
├── backend/ (api.py, explorer.py, graph.py, seed.py, review.py)
├── frontend/ (src/, tests/, package.json, package-lock.json)
├── tests/test_api.py
├── tests/integration/test_http.py
├── docs/explorer.md
├── docs/edition-identity.md
├── data/verified/iron-man-2008/seed.yaml
├── infra/neo4j/migrations/001-schema.cypher
├── tests/test_seed.py
├── tests/integration/test_graph.py
├── docs/milestone-2.md
├── docs/iron-man-evidence.md
├── docs/
│   ├── architecture.md
│   └── database.md
├── compose.yaml
├── infra/postgres/001-vector.sql
├── scripts/
│   ├── bootstrap.ps1
│   └── stack.ps1
├── tests/test_foundation.py
├── requirements-dev.txt
├── .env.example
├── .gitignore
├── .gitattributes
└── .github/workflows/foundation.yaml
```

Create these directories as their first implementations land. Keep the frontend independent of database schemas through generated OpenAPI types.

| Planned path | Responsibility |
|---|---|
| infra/neo4j/migrations/, data/verified/iron-man-2008/ | Versioned Cypher and reviewed, redistributable records |
| backend/src/canon/domain/, backend/src/canon/storage/ | Identity, scope, claim validation and database adapters |
| backend/src/canon/api/, backend/migrations/ | HTTP interface and Alembic history |
| frontend/src/features/, frontend/src/api/ | Feature views and typed client |
| backend/src/canon/ingestion/, backend/src/canon/jobs/ | Import adapters and recoverable publishing |
| backend/src/canon/retrieval/, backend/src/canon/reasoning/ | Evidence selection, analysis and simulations |
| tests/integration/, tests/e2e/, evaluations/ | Storage contracts, browser journeys and labeled evaluation sets |

## Windows setup from scratch

Use PowerShell 7.3 or newer for native argument quoting. Use Git, Python 3.13 with pip, and Docker Desktop with a running Linux engine and Compose v2 or later supporting up --wait. Install Node.js 22.14 or later with npm for CanonVerse. No paid API, GPU, Redis or local Postgres installation is required.

### 1. Check prerequisites

```powershell
$PSVersionTable.PSVersion
git --version
python --version
docker compose version
docker info --format '{{.OSType}}'
```

Expected Docker engine type is linux. Install only missing tools. For a fresh Windows machine use the relevant lines below, follow the [Docker Desktop Windows prerequisites](https://docs.docker.com/desktop/setup/install/windows-install/), launch Docker Desktop and reopen PowerShell 7. Review the Docker Desktop license for your use.

```powershell
winget install --exact --id Microsoft.PowerShell
winget install --exact --id Git.Git
winget install --exact --id Python.Python.3.13
winget install --exact --id Docker.DockerDesktop
```

### 2. Bootstrap in this checkout

This part runs without Docker.

```powershell
# From the root of the cloned repository
.\scripts\bootstrap.ps1
git check-ignore .env .venv
```

Expected output includes **22 passed, 8 skipped** and both ignored paths. The script creates a virtual environment, installs pinned test dependencies and generates independent random local passwords on first use. It preserves an existing .env. The blank .env.example documents keys only. Keep .env private. A synced folder can copy it even when Git ignores it. Use only disposable local credentials here. Do not post expanded Compose configuration or use these credentials in production.

### 3. Start and validate

```powershell
.\scripts\stack.ps1 up
.\scripts\stack.ps1 status
.\scripts\stack.ps1 check
```

The first run downloads pinned images and waits for authenticated probes. Expect two healthy services and this line from up and check.

```text
PASS  Neo4j returned 42 and pgvector returned distance 5.
```

The tests perform arithmetic in Cypher and compute Euclidean distance from (0,0) to (3,4) in PostgreSQL. They create no story records. Open [Neo4j Browser](http://127.0.0.1:7474), use bolt://127.0.0.1:7687, username neo4j and CANON_GRAPH_PASSWORD from .env. PostgreSQL listens on 127.0.0.1 port 5432 by default. If 5432 is occupied, set `CANON_SQL_PORT=15432` in .env. Run `docker compose port postgres 5432` to see the active host binding. Use database and username canon, password CANON_SQL_PASSWORD.

### 4. Restart and regression checks

```powershell
.\scripts\stack.ps1 stop
.\scripts\stack.ps1 up
.\.venv\Scripts\python.exe -m pytest -q tests
.\scripts\stack.ps1 stop
```

Expect the same query results and 22 offline tests passing and eight live tests skipped. Stop preserves the named volumes. GitHub Actions runs the configuration tests and a start/stop/start cycle on Linux when pushed. A passing local configuration suite alone does not prove image startup.

### Troubleshooting

- Missing docker or daemon unavailable — start Docker Desktop, select Linux containers and retry docker info in a new shell.
- Port conflict — run `Get-NetTCPConnection -State Listen -LocalPort 5432,7474,7687` and inspect the owning process before changing anything. For a PostgreSQL conflict, set CANON_SQL_PORT to a free host port in .env and run the up command again. The container still uses port 5432.
- Unhealthy services — run `docker compose ps -a` and `docker compose logs --tail 60 graph postgres` locally. Remove sensitive information before sharing logs.
- Authentication failures after editing .env — restore the original credentials or rotate inside the database. [Neo4j initialization](https://neo4j.com/docs/operations-manual/current/docker/introduction/) only sets the first password. PostgreSQL initialization also runs on an empty data directory. Avoid deleting volumes to troubleshoot.
- Missing vector extension on an existing database — run `docker compose exec -T postgres psql -U canon -d canon -v ON_ERROR_STOP=1 -f /docker-entrypoint-initdb.d/001-vector.sql`, then run the checks again. See [pgvector installation and operators](https://github.com/pgvector/pgvector).

Keep credentials outside commits, review input licenses before collecting material and never report unmeasured benchmark results.

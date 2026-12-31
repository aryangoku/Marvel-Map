# MARVEL CANON MAP

Unofficial fan project • Milestone 2 • Iron Man (2008) evidence graph

Explore connections across Marvel stories with inspectable sources, separate continuities and time-aware answers. Start with the Windows setup below, then follow the [Milestone 2 guide](docs/milestone-2.md) to import and inspect the graph. The [evidence register](docs/iron-man-evidence.md) lists the source checks. The [review log](docs/iron-man-review.md) records project owner approval of all 77 items.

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
├── backend/ (graph.py, seed.py, review.py)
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

Use PowerShell 7.3 or newer for native argument quoting. Use Git, Python 3.13 with pip, and Docker Desktop with a running Linux engine and Compose v2 or later supporting up --wait. Node and npm can wait until milestone 4. No paid API, GPU, Redis or local Postgres installation is required.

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

For a different checkout substitute its root path. This part runs without Docker.

```powershell
# From the root of the cloned repository
.\scripts\bootstrap.ps1
git check-ignore .env .venv
```

Expected output includes **16 passed, 7 skipped** and both ignored paths. The script creates a virtual environment, installs pinned test dependencies and generates independent random local passwords on first use. It preserves an existing .env. The blank .env.example documents keys only. Keep .env private. A synced folder can copy it even when Git ignores it. Use only disposable local credentials here. Do not post expanded Compose configuration or use these credentials in production.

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

The tests perform arithmetic in Cypher and compute Euclidean distance from (0,0) to (3,4) in PostgreSQL. They create no story records. Open [Neo4j Browser](http://127.0.0.1:7474), use bolt://127.0.0.1:7687, username neo4j and CANON_GRAPH_PASSWORD from .env. PostgreSQL listens on 127.0.0.1 port 5432 by default. This Windows checkout uses `CANON_SQL_PORT=15432` in .env because port 5432 was occupied. Run `docker compose port postgres 5432` to see the active host binding. Use database and username canon, password CANON_SQL_PASSWORD.

### 4. Restart and regression checks

```powershell
.\scripts\stack.ps1 stop
.\scripts\stack.ps1 up
.\.venv\Scripts\python.exe -m pytest -q tests
.\scripts\stack.ps1 stop
```

Expect the same query results and 16 offline tests passing and seven live tests skipped. Stop preserves the named volumes. GitHub Actions runs the configuration tests and a start/stop/start cycle on Linux when pushed. A passing local configuration suite alone does not prove image startup.

### Troubleshooting

- Missing docker or daemon unavailable — start Docker Desktop, select Linux containers and retry docker info in a new shell.
- Port conflict — run `Get-NetTCPConnection -State Listen -LocalPort 5432,7474,7687` and inspect the owning process before changing anything. For a PostgreSQL conflict, set CANON_SQL_PORT to a free host port in .env and run the up command again. The container still uses port 5432.
- Unhealthy services — run `docker compose ps -a` and `docker compose logs --tail 60 graph postgres` locally. Remove sensitive information before sharing logs.
- Authentication failures after editing .env — restore the original credentials or rotate inside the database. [Neo4j initialization](https://neo4j.com/docs/operations-manual/current/docker/introduction/) only sets the first password. PostgreSQL initialization also runs on an empty data directory. Avoid deleting volumes to troubleshoot.
- Missing vector extension on an existing database — run `docker compose exec -T postgres psql -U canon -d canon -v ON_ERROR_STOP=1 -f /docker-entrypoint-initdb.d/001-vector.sql`, then run the checks again. See [pgvector installation and operators](https://github.com/pgvector/pgvector).

Keep credentials outside commits, review input licenses before collecting material and never report unmeasured benchmark results.

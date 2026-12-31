# MARVEL CANON MAP | System design

Unofficial fan research project. Milestone 1 establishes the environment and design. All application components below are planned. A reader must be able to inspect why a connection appears, when it holds and which continuity supports it. An unknown answer is a valid result.

## System boundaries

```mermaid
flowchart LR
  U[Browser] -->|HTTPS /api/v1| A[FastAPI]
  A --> Q[Explorer and snapshot queries]
  Q -->|bounded reads| N[(Neo4j)]
  A --> P[(PostgreSQL + pgvector)]
  A --> R[Retrieval and citation checks]
  R --> Q
  R --> P
  R --> L[Ollama or opt-in provider]
  S[Permitted inputs] --> I[Python importer]
  I --> P
  A -->|review decision and outbox| P
  P -->|approved revisions| W[Publisher]
  W -->|idempotent writes| N
  W -->|checkpoint| P
  A -. optional cache .-> C[(Redis)]
```

Start with a modular monolith. One Python package shares domain types, query policy and source checks between HTTP handlers and separate CLI/worker processes. Long imports and model inference need independent resource limits. Splitting every module into a service now would introduce network retries and deployment coordination before we know where contention exists.

### Reader experience

- Landing opens a graph-first workspace. Global search, universe, mode and assistant sit above it. Navigation, filters and layouts live on the left. The right inspector lists facts, paths and evidence. The bottom scrubber selects story time. On phones, use dismissible sheets and an accessible list view. Preserve keyboard focus, text labels, reduced motion and high contrast over a restrained navy, crimson and starfield theme.
- React and TypeScript own components and checked API models. Vite builds them. Tailwind encodes design tokens and Framer Motion handles transitions. TanStack Query caches server pages keyed by scope, cursor and revision. Zustand stores ephemeral selection, camera and filters. Save bookmarks and layouts per user in SQL.
- React Force Graph handles node interaction, drag, focus, expand, zoom, rotate and 2D/3D switching. Use Three.js for 3D, adding React Three Fiber only for custom scenes with their own rendering surface. D3 scales and zoom drive parallel timelines and alternate layouts. Use the same IDs across views. Color by entity class with redundant shapes and text.
- Request neighborhoods on demand. Initial policy limits depth to 2 and each page to 100 nodes and 300 edges. Use stable ID cursors bound to a revision, aggregate high-degree clusters and hide distant labels. Apply universe, branch, type, work, predicate, year and watched-work restrictions **before** path search, counts, clustering, ranking and summaries. Timeouts return an explicit incomplete result. Never claim a truncated path is globally shortest.
- Profiles, comparisons, film/series and artifact catalogs, watch orders, timeline and multiverse use the same scoped query service. Compare by explicit identity links and shared events. Separate release, narrative and prerequisite order. Branches expose departure and arrival events. A watch history controls spoilers independently of story date.

### API and data flows

1. FastAPI validates Pydantic requests and generates OpenAPI. Planned reads include GET /api/v1/entities, /entities/{id}, /neighbors, /paths, /timeline and /compare. POST /api/v1/questions and /simulations take structured requests. Return stable IDs, revision, scope, provenance, uncertainty and pagination. Use 422 for invalid filters, 409 for stale revisions, 429 for quotas and 503 for unavailable dependencies.
2. SQLAlchemy and Alembic handle relational transactions and migrations. The official Neo4j driver pools sessions and binds values to reviewed Cypher templates. The API has no general query endpoint. Restrict labels, sort keys, direction and predicates by allowlist. Enforce time, size and traversal budgets. Use separate read credentials where supported. Keep the writer private. Local Compose admin credentials are for development only.
3. Ingest licensed JSON, CSV, Markdown or approved APIs. Record rights, URL, retrieval time and content digest before cleaning and chunking with offsets. Recognize entities, extract typed claims, resolve aliases within scope, deduplicate, normalize time, validate with Pydantic and embed permitted chunks. Keep drafts private. Human review promotes revisions via the [publication protocol](database.md). Reimport only changed versions. Source management and verification screens expose decisions and conflicts.
4. Classify questions, resolve mentions or ask for disambiguation. Combine bounded graph paths, PostgreSQL full-text hits and Sentence Transformers cosine neighbors by reciprocal rank fusion. Rerank candidates with a cross-encoder. Use deterministic counts and paths where possible. LangGraph becomes useful if retries and clarification require resumable state. Default to Ollama, with explicitly enabled Gemini or OpenAI adapters. Never transmit restricted evidence to hosted models.
5. Treat retrieved text as untrusted data. The model can select a typed intent, never execute Cypher. Validate structured answers sentence by sentence against returned claim IDs, paths, source locators, scope and permissions. Reject unsupported assertions. Show supporting subgraph, confidence and canon labels or state that the answer cannot be verified. A model outage should leave evidence browsing usable.
6. Continuity jobs compare overlapping exclusive ownership, status, origin, date and universe claims, post-death appearances, changed accounts and unresolved scenes. Check branch ancestry, variants, flashbacks, travel and resurrection first. Similarity and LLM explanations propose candidates. Reviewers alone confirm contradictions. A simulation removes or changes an assumption in an isolated overlay, follows scoped causal edges with cycle detection, and shows potentially affected events side by side. Label every outcome speculative. No publication route accepts overlays.

## Operations and acceptance

Require authentication for private state and role checks for reviewers and publishers. Enforce rate limits by account and IP, restrict origins and outbound import hosts, redact credentials and source bodies from structured logs. Track request ID, latency, timeout, model and revision. Redis becomes useful for shared quotas, revision-keyed caches and jobs across replicas. SQL remains the durable job ledger. Production needs TLS, managed secrets, private networks, backups, restore drills and a license review before distribution.

Use Pytest for invariants and database integration, Playwright for keyboard, responsive and spoiler flows, GitHub Actions for clean builds. Freeze human-labeled test questions with hard negatives, withheld works and ambiguous names. Split by work to reduce leakage. Record corpus revision, hardware, model, concurrency, warmup and sample size alongside results.

| Measure | Calculation |
|---|---|
| Entity precision, recall | Correct scoped extractions divided by predicted and gold counts respectively |
| Relationship F1 | Harmonic mean of precision and recall on directed, scoped facts |
| Recall@K, MRR | Mean fraction of relevant evidence in top K and mean reciprocal rank of first relevant result, zero for misses |
| Citation accuracy, faithfulness | Fraction of citations supporting their statement and fraction of factual statements fully supported, independently reviewed |
| Hallucinations | Unsupported answers on unanswerable prompts, report abstentions separately |
| Graph and API latency | p50/p95/p99 separately for database and end-to-end requests, with timeout rate |
| Duplicate rate | Redundant entity records divided by all records after replay |

No benchmark results yet. Reject releases that leak spoilers, publish unreviewed facts or silently merge continuities. Establish performance targets after measuring a reproducible baseline.

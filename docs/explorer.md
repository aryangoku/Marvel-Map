# CanonVerse | Milestone 3 and first Milestone 4 explorer

React and Zustand manage the explorer state. Vite proxies /api to FastAPI on loopback. React Force Graph 2D renders a deterministic radial layout with pinned, draggable nodes. Selecting a node expands its immediate neighborhood and recenters the view. The full graph includes isolated entities. The web app uses live API values for names, colors by type, relationships, counts and source links. No film records are bundled into the UI.

## API contract

See [interactive OpenAPI](http://127.0.0.1:8000/docs) when running. All routes use GET. Collections accept offset 0–10000 and limit 1–100. Search defaults to 15, graph and neighbors to 100, other lists to 50. Graph documents contain nodes, links, total and offset. Other lists contain items, total and offset.

| Route | Semantics |
|---|---|
| /api/health | Checks live database access and the exact approved projection |
| /api/graph | Stable node page and induced links. Total counts domain entities |
| /api/entities | Optional exact type, e.g. CharacterVariant |
| /api/entities/{id} | UUID, name, type, incident relationship count and optional release |
| /api/entities/{id}/neighbors | Root plus one page of distinct neighbors and induced links. Total excludes the root |
| /api/entities/{id}/evidence | Incident claims with approval status and citations, plus the reviewed release field for the movie |
| /api/search?q=stark | Literal case-insensitive substring, 1–80 characters. Prefix matches first, then highest degree |
| /api/paths?source=UUID&target=UUID | Breadth-first search, max_hops 1–10, default 8. Nodes are ordered by traversal. Parallel links and original directions are preserved |
| /api/statistics | Edition-wide entities, relationships, source count and type counts |

Bad query parameters return 422. Unknown or hidden IDs and disconnected paths return 404. An unreachable database or changed edition returns a generic 503. Credentials and raw driver errors never form part of the response.

## Scope and trade-offs

The Neo4j driver uses one application pool with read sessions and a fixed parameterized query. Each request reads the approved batch in a bounded snapshot, capped at the expected counts plus one to detect overflow. The expected projection is compiled only to validate equality. A missing or stale database cannot trigger a fallback to the seed. Filtering, pagination, sorting and shortest path run in Python over these small validated records. The HTTP limits constrain output, not database scan cost. This approach prioritizes auditability for a single 132-node edition. Review [identity and scale](edition-identity.md) before expansion.

Visible graph counts exclude claims, sources and their structural links. The footer totals describe the entire edition. Type filters apply to the current view. Selecting a new focus clears filters. Path mode searches the whole approved graph and shows only the selected route. Its endpoints are not constrained by the previous view. Evidence shows the inspected entity's full set of supported connections. Relationship arrows preserve stored direction, including the canonical storage direction of symmetric pairs.

The service is for local use. Compose credentials have administrative access. The HTTP layer exposes no writes, uses read routing and receives no Cypher from callers. Read routing alone does not restrict account privileges. Before network deployment, provision least-privilege credentials, authentication, quotas, TLS and same-origin routing. The Vite proxy is for local development only.

# Milestone 2 | Iron Man (2008)

This local edition contains spoilers through the post-credit scene. The project owner approved all 77 review items. It is a small editorial graph, separate from the future production review system. No SQL application tables, model calls, generic extraction pipeline or API are involved.

## Reproduce from the repository root in PowerShell 7

```powershell
.\scripts\bootstrap.ps1
.\scripts\stack.ps1 up
$python = '.\.venv\Scripts\python.exe'
& $python -m backend.graph validate
& $python -m backend.graph apply
& $python -m backend.graph apply
& $python -m backend.graph check
$env:CANON_LIVE = '1'
try { & $python -m pytest -q tests } finally { Remove-Item Env:CANON_LIVE }
.\scripts\stack.ps1 check
```

The local driver uses bolt://127.0.0.1:7687, the neo4j database and CANON_GRAPH_PASSWORD from the environment or ignored .env. Validate works offline. Apply runs the [migration](../infra/neo4j/migrations/001-schema.cypher) and then writes the seed in one managed transaction. Check is read-only. An empty database should gain 132 nodes and 316 relationships. A replay should create (0, 0). The original milestone had 23 tests. See the root README for the current suite totals.

## Evidence and verification

Follow the [human review log](iron-man-review.md) for batches A through K, source links, revision IDs and dated decisions. The log is separate from the generated evidence table.

Read the [claim-by-claim register](iron-man-evidence.md) alongside the [seed](../data/verified/iron-man-2008/seed.yaml). The register covers 76 graph assertions and one film release field. It can be rebuilt with `& $python -X utf8 -m backend.review | Set-Content -Encoding utf8 docs/iron-man-evidence.md`.

- [American Film Institute](https://catalog.afi.com/Film/55497-IRON-MAN) provides narrative evidence in Synopsis and the closing scene in History. The descriptive locators identify passages, not exact headings or timestamps.
- [Disney D23](https://d23.com/our-15-favorite-iron-man-quotes-from-the-mcu/) connects the film to the MCU and corroborates Tony's casting.
- [Rotten Tomatoes credits](https://www.rottentomatoes.com/m/iron_man/cast-and-crew) identify roles. Jim and James refer to the film's Rhodey. Fury's credit is supported separately by AFI.
- [Film listing](https://www.rottentomatoes.com/m/iron_man) supplies the US wide release. No in-universe year was assigned.

The register was curated through published source inspection. No film playback was performed. No bulk source text was copied. The label source_checked describes that evidence check. The project owner approved A through C separately and the remaining 58 items in one decision. Approval is bound to the compiled edition by a SHA-256 fingerprint. Apply upgrades the original draft review flags and audits the result in one transaction. Changes to the projection require a new review. Keep review decisions separate from generated reports. The uniform 0.95 is an editorial weight for directly supported facts, not a measured probability. Source reliability categories describe provenance. Canon is scoped to this film, with production used for credit and classification records.

## Why these choices

- Neo4j is schema-flexible. Two uniqueness constraints protect entity IDs and claim revisions. Five additional indexes support name, time, scope and source lookup. The [compiler](../backend/seed.py) recognizes the 27 planned labels and accepts only the predicate signatures needed in this edition. Unused types have no dummy nodes. Application checks complement database uniqueness, which alone cannot require evidence or prevent invalid endpoints.
- A cast row expands into appearance, portrayal and concept membership. Concept and variant may share a display name. Stable UUIDs derive from curated keys, never display names. Reuse existing IDs explicitly when adding films. The MCU and main timeline are project scope keys, with no Earth number or implied multiverse equivalence.
- Each claim yields one direct edge plus SUBJECT, OBJECT and at least one SUPPORTED_BY edge. Follow claim_id for metadata and sources. A symmetric pair has one canonical direction, so traverse it undirected. CREATED_BY normalizes to CREATED. A release date is a sourced Movie property. Relative ordering is acyclic and independent of editing order. Event anchors describe where evidence applies. Unknown validity is never a lifetime assertion.
- [The writer](../backend/graph.py) uses parameters, stable IDs and create-only merges. Exact comparison before commit rejects drift, including duplicate or missing evidence. The batch audit is deliberately exhaustive for this small dataset. Never edit an applied revision in place. Corrections require a new revision and reviewed migration. Schema operations commit separately and can be repeated safely.

## Explore in [Neo4j Browser](http://127.0.0.1:7474/browser/)

Tony's neighborhood, excluding structural evidence links

```cypher
MATCH p=(t:CharacterVariant {key:'tony'})-[r]-(other)
WHERE r.batch='iron-man-2008/v1' AND NOT other:Claim
RETURN p LIMIT 40;
```

Inspect the evidence for the cave armor's creators

```cypher
MATCH (v)-[r:CREATED]->(:Technology {key:'armor'})
MATCH (c:Claim)-[e:SUPPORTED_BY]->(s:Source)
WHERE c.id=r.claim_id
RETURN v.display_name, c.description, e.locator, s.url;
```

Expect Tony Stark and Ho Yinsen. Their collaboration is recorded separately so one credit cannot overwrite the other.

```cypher
MATCH p=(:Event {key:'attack'})-[:OCCURRED_BEFORE*8]->(:Event {key:'reveal'})
RETURN p;
```

Expect a nine-event path. This is a selected sequence, not an exhaustive scene list.

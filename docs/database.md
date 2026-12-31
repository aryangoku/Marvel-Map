# Database contract

See [Milestone 2](milestone-2.md) for the implemented Neo4j subset and data integrity checks. Remaining fields, predicates, SQL tables and production publication workflow below describe the target design.

## Identity and evidence

```mermaid
flowchart LR
  V[CharacterVariant] -->|VARIANT_OF| C[Character]
  V -->|PARTICIPATED_IN| E[Event]
  E -->|LOCATED_IN| L[Location]
  K[Claim] -->|SUBJECT| V
  K -->|OBJECT| E
  K -->|SUPPORTED_BY| S[Source]
  K -->|CONTRADICTS| J[Claim]
  B[TimelineBranch] -->|BRANCHED_FROM| T[Timeline]
```

Every node has Entity plus a concrete label, immutable application UUID id and display_name. A Character is a shared concept. Each individual including the main portrayal is a CharacterVariant with its own UUID. Only explicit evidence permits VARIANT_OF. Same name, actor or costume never implies identity. Actor and work records are independent of story scope. A Universe has a stable ID separate from its designation claims (official, unofficial, disputed or fan). A TimelineBranch also carries Timeline, a parent ID and a divergence event. Reject ancestry cycles.

| Group | Concrete labels |
|---|---|
| People and groups | Character, CharacterVariant, Actor, Organization, Team, Species |
| Works | Movie, Series, Episode, PostCreditScene, StoryArc, ComicIssue |
| Space and time | Event, Universe, Timeline, TimelineBranch, Location, Planet, Dimension |
| Objects and traits | Weapon, Artifact, InfinityStone, Technology, Power, Ability |
| Provenance | Source, Claim |

### Directed predicate registry

| Direction | Allowed vocabulary |
|---|---|
| Subject to work, performer or group | APPEARS_IN, REFERENCED_IN, PLAYED_BY, BELONGS_TO, MEMBER_OF, LEADER_OF |
| Person to person or faction | ALLY_OF, ENEMY_OF, PARENT_OF, CHILD_OF, SIBLING_OF, PARTNER_OF, MENTOR_OF |
| Agent to affected party or object | CREATED, KILLED, SACRIFICED_FOR, SAVED, BETRAYED, FOUGHT, DEFEATED, POSSESSES, WIELDED, DESTROYED, RESTORED |
| Object to creator, subject to place or concept | CREATED_BY, LOCATED_IN, ORIGINATES_FROM, VARIANT_OF, TRAVELLED_TO |
| Participant to event, event to event, branch to parent | PARTICIPATED_IN, CAUSED, INDIRECTLY_CAUSED, OCCURRED_BEFORE, OCCURRED_AFTER, BRANCHED_FROM |
| Explicit association, competing claim, evidence | CONNECTED_TO, CONTRADICTS, SUPPORTED_BY |

Store one direction for inverse pairs and derive the reverse on reads. Canonicalize symmetric pairs by ID. PARTICIPATED_IN does not imply that all participants met. Add typed scalar predicates for status, dates and designations. Represent travel, intervention, incursion, convergence, resurrection and destruction as events with explicit participants and endpoints.

A Claim reifies one assertion so that multiple sources and dissent can attach to it. SUBJECT and OBJECT link to entities, with a typed scalar instead of OBJECT for literal values. SUPPORTED_BY points to a versioned Source with a locator and reliability. Direct traversal edges materialize approved entity claims, keyed by claim revision ID. Metadata edges are structural. Resolve all factual edge metadata through claim_id. Avoid overwriting a relationship by merging on its endpoints alone.

| Claim properties | Invariant |
|---|---|
| id, logical_id, revision, description, predicate, subject_id, object_id or literal | Immutable revision, exactly one target |
| universe_id, timeline_id, scope_kind | Required for story facts. Explicit global scope for production facts. Crossings include destination scope |
| earliest, latest, precision, date_text, calendar, event_id | Inclusive possible occurrence bounds, exact/day/year/range/relative/unknown. Preserve original expression and unknown bounds |
| valid_from, valid_until, start_event_id, end_event_id | Half-open story validity. Distinguish open-ended from unknown using boundary flags |
| recorded_at, superseded_at, publication_seq | Knowledge history independent of story dates and release_at |
| canon_status, confidence, verification_status, evidence links | Canon/disputed/noncanon/unknown, score in [0,1], reviewed decision and at least one traceable source |

Use signed day ordinals within an identified calendar for comparable dates. Keep relative ordering as event links. Never force unknown dates into a year. At a snapshot, select the published revision and watched evidence first. Follow ancestors only up to each fork, then apply branch-local changes. A later parent event cannot leak into a child. Separate definite matches from possible overlaps. Return competing evidence without selecting a winner by confidence alone. Death closes a life interval. Revival opens another. Release date controls disclosure, never life status.

Plan unique constraints on Entity.id and Claim.logical_id plus revision as a composite key (unique pair). Index normalized aliases, event scope and lower bound, claim scope and predicate, edge claim_id and source digest. Validate endpoint labels, mandatory fields, intervals, evidence counts and uniqueness across relationship types in the importer and integrity tests.

## PostgreSQL

UUID primary keys unless a composite key is listed. Times are UTC timestamptz. SQL foreign keys apply inside PostgreSQL. External graph UUIDs are reconciled by the publisher.

| Table | Essential columns and constraints |
|---|---|
| source_version | url, retrieved_at, rights, digest, reliability, unique(url,digest) |
| chunk | source_version_id FK, ordinal, locator, permitted_text, search_vector tsvector, unique(version,ordinal) |
| embedding | chunk_id FK, model_revision, vector(d), primary key(chunk_id,model_revision). One partition/table per fixed model dimension |
| import_run | input_digest, pipeline_version, status, started_at, finished_at, error summary |
| entity_registry | id shared with graph, kind, namespace, external_key, unique(namespace,external_key) |
| claim_revision | logical_id, revision, run_id FK, subject_id FK, predicate, object_id FK or literal jsonb, scope and time fields above, fingerprint unique, unique(logical_id,revision) |
| evidence | claim_revision_id FK, source_version_id FK, locator, excerpt or digest, stance, unique(claim,version,locator) |
| review | revision_id FK, reviewer_id FK, decision, reason, decided_at, append only |
| outbox | seq bigint primary key, revision_id FK, operation, attempts, lease_until, delivered_at, unique(revision_id,operation) |
| account, watched, bookmark | account has unique login subject. Watched key(user_id,work_id). Bookmark stores owner FK, versioned filters, camera and node IDs |
| finding, finding_evidence | rule, classification, reviewer, decision time, linked revision IDs. Human decision required for confirmed contradiction |
| simulation | owner FK, base revision, assumptions and speculative changes in isolated JSONB, expiry |

Index evidence by source, bookmarks by owner, pending outbox rows by sequence and chunks via GIN. Begin with exact cosine search. Add HNSW only after measuring recall and latency. Re-embed into a separate model version before switching. Findings distinguish potential and confirmed contradictions, explained inconsistencies, retcons, alternate timelines and insufficient evidence.

### Publication and recovery

PostgreSQL owns the editorial history. Neo4j is the primary graph for published relationships and traversal. A normalized fingerprint includes scoped endpoints, predicate, literal and time bounds. Repeated inputs reuse IDs and attach new evidence independently. Approval and an outbox entry commit together. A single ordered publisher merges by immutable IDs in one graph transaction, updates a graph watermark, then acknowledges SQL. Replaying after a crash is safe. Retractions close revisions and remove active traversal edges while retaining audit history. Serve the common published watermark across graph and retrieval, invalidate revision-keyed caches and fail closed on unresolved retractions. Monitor lag and reconcile counts and IDs. Restore SQL and permitted source archives first, then rebuild graph projections and embeddings. Test replay, interrupted writes and rollback before expanding imports.

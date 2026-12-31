# Before adding a second film

## Audit of the current edition

The signed-off seed and importer are unchanged. The API reads one edition through the BATCH constant in backend/seed.py and never calls the writer. It validates the entire stored projection before selecting public fields. The following constraints are intentional limits for this milestone.

| Current behavior | Failure if reused for another film | Migration |
|---|---|---|
| uid() uses continuity/ for mcu and main and iron-man-2008/ for every other key | Reusing film or tony keys overwrites identity, changing the namespace duplicates recurring people | Preserve each existing UUID as an external alias in a reviewed identity registry |
| actor/ keys use the role key, and concept/ keys use a short name | Recasting, multiple roles by one performer and homonyms become ambiguous | Assign independent IDs to people, roles, concepts and story individuals |
| BATCH is iron-man-2008/v1 and each node stores one batch | A shared actor cannot belong to multiple editions through one property | Replace node ownership by membership records per work and edition |
| Claim logical keys include film:iron-man-2008 and revision 1 | Replays, corrections and corroborating films cannot be distinguished by editing a string | Separate a scoped assertion from each work's evidence and immutable revision |
| One SHA-256 checks the serialized pending projection including record order | Reordering a list or adding one fact affects the whole approval | Preserve the v1 serializer and digest. Give each new edition a canonical manifest and explicit approval |
| The current exact audit counts a whole batch and expects the original properties | Global changes to shared nodes invalidate prior approvals | Audit frozen local projections, then resolve immutable local IDs to shared IDs in a separate read model |

## Identity contract

1. Allocate persistent registry UUIDs for works, performers, character concepts, continuity-specific individuals and objects. Use an authoritative namespace plus external identifier when available. A name, face or similar embedding may suggest a match. Require evidence and an explicit decision to merge. Maintain a unique lookup from (edition, legacy UUID) to registry UUID with decision history.
2. Keep Tony Stark the concept distinct from the MCU individual. Multiple appearances can resolve to the same individual. A new continuity needs its own individual ID and an evidenced concept link. Casting is scoped to a work and role, so changing performers cannot rewrite the earlier PLAYED_BY credit.
3. Leave scene IDs local to the work unless a reviewer establishes that two depictions refer to one historical event. A work membership is different from an assertion about story chronology. Keep branch and universe scope on story assertions.
4. Use a manifest of work ID, edition ID, schema version, normalized local records, evidence versions and identity decisions. Deterministically order records and citations before hashing. Keep the content fingerprint separate from dated reviewer decisions. A digest checks stability. It cannot establish accuracy or confer approval by itself.
5. Stage an edition in isolation. Review collisions, unresolved IDs and changes, then publish approved membership and claim revisions atomically. Preserve prior approvals and links. A retraction removes only the affected edition's support. Do not bulk-update pending flags across editions.
6. Replace the single-edition snapshot with indexed, bounded neighborhood and search queries against a published revision. Filter by work, continuity, timeline and watched evidence before traversal. Cache by revision and scope. Retain explicit handling of disconnected paths and partial results.

## Required migration checks

Replay the original fixture byte-for-byte with the same IDs and review fingerprint. Test two appearances of one individual, a recast, one actor in two roles, identical names in different universes, contradictory credits and withdrawal of one of two sources. Confirm scoped paths cannot traverse a hidden edition. Compare graph counts by edition, verify every evidence locator and demonstrate rollback before expanding coverage.

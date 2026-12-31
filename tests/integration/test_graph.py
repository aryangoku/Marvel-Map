"""Opt in with CANON_LIVE=1 after applying the edition."""
import os

import pytest
from neo4j.exceptions import ConstraintError

from backend.graph import audit, migrate, publish, session
from backend.seed import BATCH, compile_seed, load, uid

pytestmark = pytest.mark.skipif(os.getenv("CANON_LIVE") != "1", reason="requires local Neo4j")


@pytest.fixture(scope="module")
def db():
    with session() as connection:
        yield connection


def test_migration_and_replay(db):
    migrate(db)
    rows = compile_seed(load())
    db.execute_read(audit, *rows)
    assert db.execute_write(publish, *rows) == (0, 0)
    indexes = {r["name"] for r in db.run("SHOW INDEXES") if r["state"] == "ONLINE"}
    assert {"entity_id", "claim_revision", "entity_name", "event_scope", "event_date",
            "claim_scope", "source_lookup"} <= indexes


@pytest.mark.parametrize("query", [
    "CREATE (:Entity {id:$id})",
    """MATCH (c:Claim {batch:$batch}) WITH c LIMIT 1
       CREATE (:Claim {logical_id:c.logical_id,revision:c.revision})""",
])
def test_uniqueness_enforced(db, query):
    with pytest.raises(ConstraintError):
        with db.begin_transaction() as tx:
            tx.run(query, id=uid("tony"), batch=BATCH).consume()
            tx.rollback()


def test_evidence_and_projection(db):
    rows = db.run("""
        MATCH (c:Claim {batch:$batch})
        RETURN c.id AS id, c.confidence AS score, c.verification_status AS status,
          COUNT { (c)-[:SUBJECT]->(:Entity) } AS subjects,
          COUNT { (c)-[:OBJECT]->(:Entity) } AS objects,
          COUNT { (c)-[s:SUPPORTED_BY]->(src:Source)
                  WHERE s.locator IS NOT NULL AND s.reliability=src.reliability
                    AND src.url STARTS WITH 'https://' AND src.retrieved_at IS NOT NULL } AS refs,
          COUNT { (a:Entity)-[r]->(b:Entity)
                  WHERE r.claim_id=c.id AND type(r)=c.predicate
                    AND a.id=c.subject_id AND b.id=c.object_id } AS projected
    """, batch=BATCH).data()
    assert len(rows) == len({r["id"] for r in rows}) == 76
    for r in rows:
        assert r["subjects"] == r["objects"] == r["projected"] == 1
        assert r["refs"] >= 1 and 0 <= r["score"] <= 1 and r["status"] == "source_checked"


def test_scope_and_story_order(db):
    assert db.run("""
        MATCH (c:Claim {batch:$batch, scope_kind:'story'})
        WHERE coalesce(c.timeline_id,'') <> $timeline OR coalesce(c.universe_id,'') <> $universe
        RETURN count(c) AS errors
    """, batch=BATCH, timeline=uid("main"), universe=uid("mcu")).single()["errors"] == 0
    row = db.run("""
        MATCH p=(:Event {id:$first})-[:OCCURRED_BEFORE*8]->(:Event {id:$last})
        WHERE all(e IN nodes(p) WHERE e.earliest IS NULL AND e.precision='relative')
        RETURN [e IN nodes(p) | e.key] AS events
    """, first=uid("attack"), last=uid("reveal")).single(strict=True)
    assert row["events"] == "attack build escape rescue shutdown intervention discovery battle reveal".split()


def test_film_specific_portrayals(db):
    rows = db.run("""
        MATCH (v:CharacterVariant)-[:VARIANT_OF]->(c:Character),
              (v)-[:APPEARS_IN]->(f:Movie {id:$film}),
              (v)-[:PLAYED_BY {batch:$batch}]->(a:Actor)
        WHERE c.id <> v.id AND f.release_at = '2008-05-02'
        RETURN v.key AS role, a.display_name AS actor
    """, film=uid("film"), batch=BATCH).data()
    cast = {r["role"]: r["actor"] for r in rows}
    assert len(rows) == len(cast) == 10
    assert cast["rhodes"] == "Terrence Howard"
    assert cast["tony"] == "Robert Downey Jr."


def test_conflict_rolls_back(db):
    nodes, edges = compile_seed(load())
    # Include a new record so a failed audit must undo a real write.
    probe = uid("rollback-probe")
    nodes.append({"labels": ["Entity", "Location"],
                  "props": {"id": probe, "batch": BATCH, "display_name": "Rollback probe"}})
    nodes[0]["props"]["display_name"] = "Conflicting revision"
    with pytest.raises(ValueError, match="Conflicting node"):
        db.execute_write(publish, nodes, edges)
    db.execute_read(audit, *compile_seed(load()))

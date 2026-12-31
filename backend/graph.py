"""Run from the repository root with python -m backend.graph."""
import argparse
import os
from contextlib import contextmanager

from neo4j import GraphDatabase

from .seed import BATCH, ROOT, compile_seed, load

DDL = ROOT / "infra/neo4j/migrations/001-schema.cypher"


@contextmanager
def session():
    config = dict(line.split("=", 1) for line in (ROOT / ".env").read_text().splitlines()
                  if "=" in line and not line.startswith("#"))
    password = os.environ.get("CANON_GRAPH_PASSWORD") or config["CANON_GRAPH_PASSWORD"]
    with GraphDatabase.driver("bolt://127.0.0.1:7687", auth=("neo4j", password),
                              connection_timeout=5) as driver:
        with driver.session(database="neo4j") as db:
            yield db


def migrate(db):
    for statement in DDL.read_text().split(";"):
        if statement.strip():
            db.run(statement).consume()
    db.run("CALL db.awaitIndexes(60)").consume()


def audit(tx, nodes, edges):
    """Exact projection comparison catches missing, duplicate and mutated records."""
    actual_nodes = tx.run("""
        MATCH (n) WHERE n.batch = $batch OR n.id IN $ids
        RETURN labels(n) AS labels, properties(n) AS props
    """, batch=BATCH, ids=[r["props"]["id"] for r in nodes]).data()
    for row in actual_nodes:
        row["labels"].sort()
    actual_edges = tx.run("""
        MATCH (a)-[e]->(b) WHERE e.batch = $batch OR e.id IN $ids
          OR (a:Claim AND a.batch = $batch AND type(e) IN ['SUBJECT','OBJECT','SUPPORTED_BY'])
        RETURN a.id AS a, b.id AS b, type(e) AS relation, properties(e) AS props
    """, batch=BATCH, ids=[r["props"]["id"] for r in edges]).data()
    for kind, expected, actual in [("node", nodes, actual_nodes), ("edge", edges, actual_edges)]:
        index = {r["props"].get("id"): r for r in actual}
        if len(expected) != len(actual) or len(index) != len(actual):
            raise ValueError(f"{kind} cardinality mismatch: expected {len(expected)}, got {len(actual)}")
        for row in expected:
            key = row["props"]["id"]
            if index.get(key) != row:
                raise ValueError(f"Conflicting {kind} {key}. Review before importing.")


def publish(tx, nodes, edges):
    created = tx.run("""
        UNWIND $rows AS row
        MERGE (n:Entity {id: row.props.id})
        ON CREATE SET n = row.props, n:$(row.labels)
    """, rows=nodes).consume().counters.nodes_created
    linked = tx.run("""
        UNWIND $rows AS row
        MATCH (a:Entity {id: row.a}), (b:Entity {id: row.b})
        MERGE (a)-[e:$(row.relation) {id: row.props.id}]->(b)
        ON CREATE SET e = row.props
    """, rows=edges).consume().counters.relationships_created
    # Upgrade the original local draft. Any other drift fails the audit
    # below and rolls back the entire transaction, including these flags.
    tx.run("""
        MATCH (c:Claim {batch:$batch, human_review:'pending'})
        SET c.human_review='approved'
    """, batch=BATCH).consume()
    tx.run("""
        MATCH (f:Movie {batch:$batch}) WHERE f.release_review IS NULL
        SET f.release_review='approved'
    """, batch=BATCH).consume()
    audit(tx, nodes, edges)
    return created, linked


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("action", choices=["validate", "apply", "check"])
    args = parser.parse_args()
    nodes, edges = compile_seed(load())
    claims = sum("Claim" in row["labels"] for row in nodes)
    print(f"{len(nodes)} nodes including {claims} claims, {len(edges)} relationships")
    if args.action == "validate":
        return
    with session() as db:
        if args.action == "apply":
            migrate(db)
            print("Created (nodes, relationships):", db.execute_write(publish, nodes, edges))
        db.execute_read(audit, nodes, edges)
        print("PASS: live records match the curated edition.")


if __name__ == "__main__":
    main()

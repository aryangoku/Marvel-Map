"""Bounded read model for the single signed-off edition."""
from collections import Counter, defaultdict, deque
from uuid import UUID

from neo4j import Query, READ_ACCESS
from pydantic import BaseModel, HttpUrl

from .seed import BATCH, compile_seed, load


class Entity(BaseModel):
    id: UUID
    name: str
    type: str
    degree: int
    release: str | None = None


class Link(BaseModel):
    id: UUID
    source: UUID
    target: UUID
    type: str


class Citation(BaseModel):
    name: str
    url: HttpUrl
    locator: str
    retrieved: str
    reliability: str


class Evidence(BaseModel):
    id: UUID
    description: str
    predicate: str
    review: str
    citations: list[Citation]


class Graph(BaseModel):
    nodes: list[Entity]
    links: list[Link]
    total: int
    offset: int = 0


class Statistics(BaseModel):
    entities: int
    relationships: int
    sources: int
    by_type: dict[str, int]


class Unavailable(Exception):
    """The live edition could not be matched to the approved projection."""


def indexed(rows):
    return {row["props"]["id"]: row for row in rows}


EXPECTED_NODES, EXPECTED_EDGES = map(indexed, compile_seed(load()))
# Keep the single-edition query bounded even if another writer floods this batch.
SNAPSHOT = Query("""
CALL () {
  MATCH (n:Entity {batch:$batch})
  WITH n LIMIT $node_cap
  RETURN collect({labels:labels(n),props:properties(n)}) AS nodes
}
CALL () {
  MATCH (a)-[r {batch:$batch}]->(b)
  WITH a,r,b LIMIT $edge_cap
  RETURN collect({a:a.id,b:b.id,relation:type(r),props:properties(r)}) AS edges
}
RETURN nodes,edges
""", timeout=4)


def read_graph(driver):
    with driver.session(database="neo4j", default_access_mode=READ_ACCESS) as session:
        record = session.run(SNAPSHOT, batch=BATCH, node_cap=len(EXPECTED_NODES)+1,
                             edge_cap=len(EXPECTED_EDGES)+1).single(strict=True)
    return Explorer(record["nodes"], record["edges"])


class Explorer:
    def __init__(self, nodes, edges):
        for node in nodes:
            node["labels"].sort()
        for actual, expected in ((nodes, EXPECTED_NODES), (edges, EXPECTED_EDGES)):
            if (len(actual) != len(expected) or
                    any("id" not in row["props"] for row in actual) or indexed(actual) != expected):
                raise Unavailable()

        props = {n["props"]["id"]: n["props"] for n in nodes}
        self.adj = defaultdict(list)
        self.links = []
        self.proofs = defaultdict(list)
        refs = defaultdict(list)

        def citation(key, locator):
            src = props[key]
            return Citation(name=src["display_name"], url=src["url"], locator=locator,
                            retrieved=src["retrieved_at"], reliability=src["reliability"])

        for edge in sorted(edges, key=lambda e: e["props"]["id"]):
            a, b, rel = edge["a"], edge["b"], edge["relation"]
            if rel == "SUPPORTED_BY":
                refs[a].append(citation(b, edge["props"]["locator"]))
            elif rel not in {"SUBJECT", "OBJECT"}:
                self.links.append(Link(id=edge["props"]["id"], source=a, target=b, type=rel))
                self.adj[a].append(b)
                self.adj[b].append(a)

        self.entities = {}
        for row in sorted(nodes, key=lambda r: (r["props"]["normalized_name"], r["props"]["id"])):
            p = row["props"]
            key = p["id"]
            kind, = set(row["labels"]) - {"Entity"}
            if kind == "Source":
                continue
            if kind == "Claim":
                proof = Evidence(id=key, description=p["description"], predicate=p["predicate"],
                                 review=p["human_review"], citations=refs[key])
                for endpoint in (p["subject_id"], p["object_id"]):
                    self.proofs[endpoint].append(proof)
                continue
            if kind == "Movie":
                self.proofs[key].append(Evidence(
                    id=key, predicate="US_WIDE_RELEASE", description=p["release_at"],
                    review=p["release_review"],
                    citations=[citation(p["release_source_id"], p["release_locator"])]))
            self.entities[key] = Entity(id=key, name=p["display_name"], type=kind,
                                        degree=len(self.adj[key]), release=p.get("release_at"))
        self.stats = Statistics(entities=len(self.entities), relationships=len(self.links),
                                sources=sum("Source" in n["labels"] for n in nodes),
                                by_type=Counter(n.type for n in self.entities.values()))

    def graph(self, keys, total=None, offset=0, path=False):
        selected = set(keys)
        pairs = {frozenset(pair) for pair in zip(keys, keys[1:])} if path else None
        links = [e for e in self.links if str(e.source) in selected and str(e.target) in selected
                 and (pairs is None or frozenset((str(e.source), str(e.target))) in pairs)]
        return Graph(nodes=[self.entities[k] for k in keys], links=links,
                     total=len(keys) if total is None else total, offset=offset)

    def shortest(self, start, end, hops):
        # Traverse only the validated domain adjacency, never provenance shortcuts.
        queue, seen = deque([[start]]), {start}
        while queue:
            path = queue.popleft()
            if path[-1] == end:
                return self.graph(path, path=True)
            if len(path) <= hops:
                for neighbor in self.adj[path[-1]]:
                    if neighbor not in seen:
                        seen.add(neighbor)
                        queue.append(path + [neighbor])
        return None

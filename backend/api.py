"""Read-only CanonVerse HTTP API."""
import os
from contextlib import asynccontextmanager
from typing import Annotated, Generic, TypeVar
from uuid import UUID

from fastapi import Depends, FastAPI, HTTPException, Query, Request
from neo4j import GraphDatabase
from neo4j.exceptions import DriverError, Neo4jError
from pydantic import BaseModel

from .explorer import Entity, Evidence, Explorer, Graph, Statistics, Unavailable, read_graph
from .seed import ROOT


@asynccontextmanager
async def lifespan(app: FastAPI):
    env = ROOT / ".env"
    settings = dict(line.split("=", 1) for line in env.read_text().splitlines()
                    if "=" in line and not line.startswith("#")) if env.exists() else {}
    password = os.getenv("CANON_GRAPH_PASSWORD") or settings.get("CANON_GRAPH_PASSWORD")
    if not password:
        raise RuntimeError("Set CANON_GRAPH_PASSWORD or run scripts/bootstrap.ps1")
    with GraphDatabase.driver("bolt://127.0.0.1:7687", auth=("neo4j", password),
                              connection_timeout=3, connection_acquisition_timeout=5,
                              max_connection_pool_size=12) as driver:
        app.state.driver = driver
        yield


app = FastAPI(title="CanonVerse", version="0.4.0", lifespan=lifespan)
T = TypeVar("T")


class Page(BaseModel, Generic[T]):
    items: list[T]
    total: int
    offset: int


class Health(BaseModel):
    status: str


def snapshot(request: Request) -> Explorer:
    try:
        return read_graph(request.app.state.driver)
    except (DriverError, Neo4jError, Unavailable, OSError):
        raise HTTPException(503, "Approved graph unavailable. Check Neo4j and the seed audit.") from None


DB = Annotated[Explorer, Depends(snapshot)]
Limit = Annotated[int, Query(ge=1, le=100)]
Offset = Annotated[int, Query(ge=0, le=10000)]


def require(db, identifier):
    if str(identifier) not in db.entities:
        raise HTTPException(404, "Entity not found")
    return str(identifier)


@app.get("/api/health")
def health(db: DB) -> Health:
    return Health(status="ok")


@app.get("/api/graph")
def graph(db: DB, offset: Offset = 0, limit: Limit = 100) -> Graph:
    """Induced graph on a page of entities. Only links with both endpoints present."""
    return db.graph(list(db.entities)[offset:offset+limit], len(db.entities), offset)


@app.get("/api/entities")
def entities(db: DB, offset: Offset = 0, limit: Limit = 50,
             type: Annotated[str | None, Query(max_length=40)] = None) -> Page[Entity]:
    items = [n for n in db.entities.values() if not type or n.type == type]
    return Page(items=items[offset:offset+limit], total=len(items), offset=offset)


@app.get("/api/entities/{id}")
def entity(id: UUID, db: DB) -> Entity:
    return db.entities[require(db, id)]


@app.get("/api/entities/{id}/neighbors")
def neighbors(id: UUID, db: DB, offset: Offset = 0, limit: Limit = 100) -> Graph:
    """One-hop induced graph including the root. Total counts distinct neighbors."""
    root = require(db, id)
    keys = sorted(set(db.adj[root]))
    return db.graph([root, *keys[offset:offset+limit]], len(keys), offset)


@app.get("/api/entities/{id}/evidence")
def evidence(id: UUID, db: DB, offset: Offset = 0, limit: Limit = 50) -> Page[Evidence]:
    items = db.proofs[require(db, id)]
    return Page(items=items[offset:offset+limit], total=len(items), offset=offset)


@app.get("/api/search")
def search(q: Annotated[str, Query(min_length=1, max_length=80, pattern=r"\S")],
           db: DB, offset: Offset = 0, limit: Limit = 15) -> Page[Entity]:
    term = q.strip().casefold()
    items = [n for n in db.entities.values() if term in n.name.casefold()]
    items.sort(key=lambda n: (not n.name.casefold().startswith(term), -n.degree))
    return Page(items=items[offset:offset+limit], total=len(items), offset=offset)


@app.get("/api/paths")
def paths(source: UUID, target: UUID, db: DB,
          max_hops: Annotated[int, Query(ge=1, le=10)] = 8) -> Graph:
    """Shortest undirected path in traversal order. Links retain stored direction."""
    path = db.shortest(require(db, source), require(db, target), max_hops)
    if path is None:
        raise HTTPException(404, "No connection within the hop limit")
    return path


@app.get("/api/statistics")
def statistics(db: DB) -> Statistics:
    return db.stats

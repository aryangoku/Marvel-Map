from copy import deepcopy
from uuid import uuid4

import pytest
from fastapi.testclient import TestClient

from backend.api import app, snapshot
from backend.explorer import Explorer, Unavailable
from backend.seed import compile_seed, load, uid


@pytest.fixture
def client():
    db = Explorer(*compile_seed(load()))
    app.dependency_overrides[snapshot] = lambda: db
    try:
        yield TestClient(app)
    finally:
        app.dependency_overrides.clear()


def test_domain_graph(client):
    graph = client.get("/api/graph").json()
    stats = client.get("/api/statistics").json()
    assert stats["entities"] == len(graph["nodes"]) == 52
    assert stats["relationships"] == len(graph["links"]) == 76
    assert not {"Claim", "Source"} & set(stats["by_type"])
    assert not {"SUBJECT", "OBJECT", "SUPPORTED_BY"} & {e["type"] for e in graph["links"]}
    page = client.get("/api/graph?offset=2&limit=8").json()
    assert page["nodes"] == graph["nodes"][2:10]
    assert page["total"] == 52
    ids = {n["id"] for n in page["nodes"]}
    assert all({e["source"], e["target"]} <= ids for e in page["links"])


def test_neighbors_and_credits(client):
    root = "/api/entities/" + uid("tony")
    assert client.get(root).json()["degree"] == 20
    page = client.get(root + "/neighbors?limit=1").json()
    assert len(page["nodes"]) == 2 and page["total"] == 17
    assert client.get("/api/entities?type=Event&limit=1").json()["total"] == 9
    assert client.get("/api/search?q=TONY").json()["items"][0]["id"] == uid("tony")
    proofs = client.get(root + "/evidence").json()
    assert proofs["total"] == 20
    assert all(p["review"] == "approved" and p["citations"] for p in proofs["items"])
    release = client.get("/api/entities/" + uid("film") + "/evidence").json()
    assert any(p["predicate"] == "US_WIDE_RELEASE" for p in release["items"])


def test_paths(client):
    params = dict(source=uid("actor/tony"), target=uid("armor"))
    path = client.get("/api/paths", params=params).json()
    assert [n["id"] for n in path["nodes"]] == [uid("actor/tony"), uid("tony"), uid("armor")]
    assert client.get("/api/paths", params={**params, "max_hops": 1}).status_code == 404
    assert client.get("/api/paths", params={**params, "target": uid("main")}).status_code == 404


def test_invalid_requests(client):
    for url in ["graph?limit=101", "entities?offset=-1", "entities/not-a-uuid",
                "paths", "search?q=%20", "search?q=" + "a"*81]:
        assert client.get("/api/" + url).status_code == 422
    for key in [str(uuid4()), uid("afi")]:
        assert client.get("/api/entities/" + key).status_code == 404
    assert client.get("/api/search", params={"q": "' MATCH (n) DETACH DELETE n"}).json()["total"] == 0


def test_rejects_drift():
    nodes, edges = deepcopy(compile_seed(load()))
    next(n for n in nodes if "Claim" in n["labels"])["props"]["human_review"] = "pending"
    with pytest.raises(Unavailable):
        Explorer(nodes, edges)


def test_redacted_error(monkeypatch):
    def unavailable(_):
        raise Unavailable("sensitive internal details")

    monkeypatch.setattr("backend.api.read_graph", unavailable)
    monkeypatch.setattr(app.state, "driver", None, raising=False)
    response = TestClient(app).get("/api/graph")
    assert response.status_code == 503 and "sensitive" not in response.text

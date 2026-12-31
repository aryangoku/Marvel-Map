import os

import pytest
from fastapi.testclient import TestClient

from backend.api import app
from backend.seed import uid


@pytest.mark.skipif(os.getenv("CANON_LIVE") != "1", reason="requires local Neo4j")
def test_live_routes():
    root = "entities/" + uid("tony")
    with TestClient(app) as client:
        for route in ("health", "statistics", "graph", "entities", "search?q=stark", root,
                      root + "/neighbors", root + "/evidence",
                      f"paths?source={uid('tony')}&target={uid('fury')}"):
            response = client.get("/api/" + route)
            assert response.status_code == 200, response.text
            assert "CANON_GRAPH_PASSWORD" not in response.text

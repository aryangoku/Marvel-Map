import re
import shutil
import subprocess
from pathlib import Path

import yaml

ROOT = Path(__file__).resolve().parents[1]
STACK = yaml.safe_load((ROOT / "compose.yaml").read_text())
SERVICES = STACK["services"]


def test_stack_is_reproducible():
    assert set(SERVICES) == {"postgres", "graph"}
    for service in SERVICES.values():
        assert re.fullmatch(r".+:[^@]+@sha256:[a-f0-9]{64}", service["image"])


def test_loopback_only():
    ports = [port for service in SERVICES.values() for port in service["ports"]]
    assert sorted(ports) == [
        "127.0.0.1:${CANON_SQL_PORT:-5432}:5432",
        "127.0.0.1:7474:7474",
        "127.0.0.1:7687:7687",
    ]


def test_persistence():
    assert set(STACK["volumes"]) == {"graph-data", "sql-data"}
    assert "graph-data:/data" in SERVICES["graph"]["volumes"]
    assert "sql-data:/var/lib/postgresql/data" in SERVICES["postgres"]["volumes"]


def test_extension_init():
    mount = "./infra/postgres/001-vector.sql"
    assert mount + ":/docker-entrypoint-initdb.d/001-vector.sql:ro" in SERVICES["postgres"]["volumes"]
    assert (ROOT / mount).read_text().strip() == "CREATE EXTENSION IF NOT EXISTS vector;"


def test_authenticated_probes():
    graph = SERVICES["graph"]["healthcheck"]["test"][1]
    sql = SERVICES["postgres"]["healthcheck"]["test"][1]
    assert "$${NEO4J_AUTH#*/}" in graph and "RETURN 1" in graph
    assert "$$POSTGRES_PASSWORD" in sql and "::vector" in sql


def test_required_credentials():
    keys = {"CANON_GRAPH_PASSWORD", "CANON_SQL_PASSWORD"}
    assert set((ROOT / ".env.example").read_text().splitlines()) == {k + "=" for k in keys}
    assert ".env" in (ROOT / ".gitignore").read_text().splitlines()
    assert SERVICES["graph"]["environment"]["NEO4J_AUTH"].startswith("neo4j/${CANON_GRAPH_PASSWORD:?")
    assert SERVICES["postgres"]["environment"]["POSTGRES_PASSWORD"].startswith("${CANON_SQL_PASSWORD:?")


def test_first_run_and_replay(tmp_path):
    folder = tmp_path / "scripts"
    folder.mkdir()
    script = folder / "bootstrap.ps1"
    shutil.copyfile(ROOT / "scripts/bootstrap.ps1", script)
    command = ["pwsh", "-NoProfile", "-File", str(script), "-EnvOnly"]
    subprocess.run(command, check=True)
    env = tmp_path / ".env"
    first = env.read_bytes()
    values = re.findall(rb"^CANON_(?:GRAPH|SQL)_PASSWORD=([0-9a-f]{48})\r?$", first, re.M)
    assert len(set(values)) == 2
    subprocess.run(command, check=True)
    assert env.read_bytes() == first

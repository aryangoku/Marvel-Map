from collections import Counter
from uuid import UUID

import pytest

from backend.seed import compile_seed, load


def test_edition():
    nodes, edges = compile_seed(load())
    assert (nodes, edges) == compile_seed(load())
    ids = [UUID(row["props"]["id"]) for row in nodes + edges]
    assert len(ids) == len(set(ids))
    counts = Counter(label for n in nodes for label in n["labels"])
    assert counts["Character"] == counts["CharacterVariant"] == counts["Actor"] == 10
    assert counts["Movie"] == 1 and counts["Event"] == 9
    assert counts["Source"] == 4 and counts["Claim"] == 76
    assert len(edges) == 316
    assert all(n["props"]["human_review"] == "approved" for n in nodes if "Claim" in n["labels"])
    assert next(n for n in nodes if "Movie" in n["labels"])["props"]["release_review"] == "approved"
    changed = load()
    changed["cast"]["tony"][1] = "Changed credit"
    with pytest.raises(ValueError, match="new review"):
        compile_seed(changed)


@pytest.mark.parametrize("case", ["bad_actor", "unsupported", "duplicate", "cycle",
                                  "citation", "scope", "anchor", "self"])
def test_rejects_invalid_input(case):
    data = load()
    match case:
        case "bad_actor":
            data["facts"][1][2] = "actor/tony"
        case "unsupported":
            data["facts"][1][1] = "UNSAFE"
        case "duplicate":
            data["facts"].append(data["facts"][1])
        case "cycle":
            data["before"].append(["reveal", "attack"])
        case "citation":
            data["facts"][1][4] = "missing: introduction"
        case "scope":
            del data["entities"]["main"]
        case "anchor":
            data["facts"][3][-1] = "film"
        case "self":
            data["facts"][1][2] = "howard"
    with pytest.raises(ValueError):
        compile_seed(data)

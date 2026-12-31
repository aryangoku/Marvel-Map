"""Print a reviewable evidence table from the exact edition used by the importer."""
from collections import defaultdict

from .seed import compile_seed, load


def report():
    nodes, edges = compile_seed(load())
    by_id = {n["props"]["id"]: n["props"] for n in nodes}
    refs = defaultdict(list)
    for edge in edges:
        if edge["relation"] == "SUPPORTED_BY":
            source = by_id[edge["b"]]
            refs[edge["a"]].append(f"[{edge['props']['locator']}]({source['url']})")
    yield "# Iron Man (2008) | Evidence register"
    yield ""
    yield "All 77 items approved by the project owner. See the [decision history](iron-man-review.md)."
    yield ""
    yield "| Subject key | Predicate | Object key | Evidence summary | Locator |"
    yield "|---|---|---|---|---|"
    for row in nodes:
        p = row["props"]
        if "Movie" in row["labels"]:
            url = by_id[p["release_source_id"]]["url"]
            yield f"| film | US wide release | {p['release_at']} | Production metadata | [{p['release_locator']}]({url}) |"
        if "Claim" in row["labels"]:
            a, b = by_id[p["subject_id"]]["key"], by_id[p["object_id"]]["key"]
            yield f"| {a} | {p['predicate']} | {b} | {p['description']} | {' · '.join(refs[p['id']])} |"


if __name__ == "__main__":
    print("\n".join(report()))

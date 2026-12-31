"""Compile the curated film register into deterministic Neo4j records."""
import json
from hashlib import sha256
from datetime import date
from pathlib import Path
from uuid import NAMESPACE_URL, uuid5

import yaml

ROOT = Path(__file__).resolve().parents[1]
DATA = ROOT / "data/verified/iron-man-2008/seed.yaml"
BATCH = "iron-man-2008/v1"
LABELS = set("""
Character CharacterVariant Actor Movie Series Episode Event Universe Timeline TimelineBranch
Location Planet Dimension Organization Team Species Weapon Artifact InfinityStone Technology
Power Ability PostCreditScene StoryArc ComicIssue Source Claim
""".split())
# Only enable endpoint signatures exercised by this edition.
V = "CharacterVariant"
RULES = {
    "APPEARS_IN": ({V}, {"Movie", "PostCreditScene"}),
    "PLAYED_BY": ({V}, {"Actor"}),
    "VARIANT_OF": ({V}, {"Character"}),
    "PARTICIPATED_IN": ({V}, {"Event"}),
    "OCCURRED_BEFORE": ({"Event"}, {"Event"}),
    "LOCATED_IN": ({"Event", "Location"}, {"Location"}),
    "ORIGINATES_FROM": ({V}, {"Location"}),
    "CREATED": ({V, "Organization"}, {"Technology", "Weapon"}),
    "WIELDED": ({V}, {"Technology", "Weapon"}),
    "MEMBER_OF": ({V}, {"Organization"}),
    "LEADER_OF": ({V}, {"Organization"}),
}
for predicate in ("FOUGHT", "PARENT_OF", "PARTNER_OF", "SACRIFICED_FOR", "BETRAYED"):
    RULES[predicate] = ({V}, {V})
GLOBAL = {"APPEARS_IN", "PLAYED_BY", "VARIANT_OF", "BELONGS_TO"}
BELONGS = {("Movie", "Universe"), ("PostCreditScene", "Movie")}


def uid(key: str) -> str:
    namespace = "continuity/" if key in {"mcu", "main"} else "iron-man-2008/"
    return str(uuid5(NAMESPACE_URL, "urn:marvel-canon-map:" + namespace + key))


def load():
    return yaml.safe_load(DATA.read_text(encoding="utf-8"))


def compile_seed(data):
    nodes, edges, kinds = {}, {}, {}
    scope = {"universe_id": uid("mcu"), "timeline_id": uid("main")}
    retrieved = date.fromisoformat(data["retrieved"]).isoformat()

    def node(key, kind, name, **extra):
        if key in nodes or kind not in LABELS or not name.strip():
            raise ValueError(f"Invalid or duplicate node {key}")
        kinds[key] = kind
        props = dict(id=uid(key), key=key, display_name=name, normalized_name=name.casefold(),
                     batch=BATCH, **extra)
        nodes[key] = dict(labels=sorted({"Entity", kind}), props=props)

    def link(a, relation, b, claim, **extra):
        key = uid(f"{claim}/{relation}/{b}")
        edges[key] = dict(a=uid(a), b=uid(b), relation=relation,
                          props=dict(id=key, batch=BATCH, claim_id=uid(claim), **extra))

    def evidence(ref):
        key, locator = ref.split(": ", 1)
        if kinds.get(key) != "Source" or not locator.strip():
            raise ValueError(f"Missing source or locator: {ref}")
        return key, locator

    def fact(a, rel, b, description, refs, anchor=None):
        if rel == "CREATED_BY":
            a, rel, b = b, "CREATED", a
        if rel in {"PARTNER_OF", "FOUGHT"} and uid(a) > uid(b):
            a, b = b, a
        left, right = kinds.get(a), kinds.get(b)
        valid = (left, right) in BELONGS if rel == "BELONGS_TO" else (
            rel in RULES and left in RULES[rel][0] and right in RULES[rel][1])
        if not valid or a == b or not description.strip() or not refs:
            raise ValueError(f"Invalid claim {a} {rel} {b}")
        if anchor is not None and kinds.get(anchor) != "Event":
            raise ValueError("Invalid event anchor")
        story = rel not in GLOBAL
        fields = dict(scope) if story else {}
        if anchor:
            fields["event_id"] = uid(anchor)
        logical = f"film:iron-man-2008/{a}/{rel}/{b}/{anchor or '-'}"
        claim = logical + "/1"
        node(claim, "Claim", description, logical_id=uid(logical), revision=1,
             description=description, predicate=rel, subject_id=uid(a), object_id=uid(b),
             work_id=uid("film"), scope_kind="story" if story else "global",
             precision="relative" if anchor else "unknown" if story else "not_applicable",
             validity="event_only" if anchor else "unknown" if story else "not_applicable",
             canon_status="canon" if story else "production", confidence=0.95,
             verification_status="source_checked", human_review="pending", **fields)
        link(claim, "SUBJECT", a, claim)
        link(claim, "OBJECT", b, claim)
        link(a, rel, b, claim, **fields)
        for ref in refs:
            source, locator = evidence(ref)
            link(claim, "SUPPORTED_BY", source, claim, locator=locator,
                 reliability=nodes[source]["props"]["reliability"])

    for key, (name, url, reliability) in data["sources"].items():
        if not url.startswith("https://") or not reliability:
            raise ValueError("Invalid source")
        node(key, "Source", name, url=url, reliability=reliability, retrieved_at=retrieved)
    title, release, ref = data["film"]
    src, where = evidence(ref)
    node("film", "Movie", title, release_at=date.fromisoformat(release).isoformat(),
         release_source_id=uid(src), release_locator=where)
    for key, (label, name) in data["entities"].items():
        node(key, label, name, **({} if label == "Universe" else scope))
    if kinds.get("mcu") != "Universe" or kinds.get("main") != "Timeline":
        raise ValueError("Missing continuity")
    for person, (name, actor, *refs) in data["cast"].items():
        concept, performer = "concept/" + person, "actor/" + person
        node(concept, "Character", name)
        node(person, V, name, **scope)
        node(performer, "Actor", actor)
        fact(person, "VARIANT_OF", concept, f"{name} in {title} (2008).", refs)
        fact(person, "PLAYED_BY", performer, f"{actor} portrays {name} in this film.", refs)
        fact(person, "APPEARS_IN", "film", f"{name} appears in {title}.", refs)
    scenes = {}
    for key, (name, section, participants) in data["events"].items():
        node(key, "Event", name, precision="relative", work_id=uid("film"), **scope)
        scenes[key] = "afi: Synopsis / " + section
        for person in participants:
            fact(person, "PARTICIPATED_IN", key,
                 nodes[person]["props"]["display_name"] + " — " + name, [scenes[key]], key)
    from graphlib import TopologicalSorter
    order = TopologicalSorter()
    for a, b in data["before"]:
        order.add(b, a)
        fact(a, "OCCURRED_BEFORE", b,
             data["events"][a][0] + " precedes " + data["events"][b][0] + ".",
             [scenes[a] + " → " + scenes[b].split(" / ", 1)[1]], a)
    order.prepare()
    for a, rel, b, description, ref, *anchor in data["facts"]:
        fact(a, rel, b, description, [ref], *anchor)
    result = list(nodes.values()), list(edges.values())
    # Pin the pre-approval projection reviewed in docs/iron-man-review.md.
    fingerprint = sha256(json.dumps(result, sort_keys=True).encode()).hexdigest()
    if fingerprint != "6260ff2b88172a660c79e326bb90dbd217d8456a8a65b6817cf825260cbcef42":
        raise ValueError("Changed edition requires a new review before publication")
    for row in result[0]:
        if "Claim" in row["labels"]:
            row["props"]["human_review"] = "approved"
        elif "Movie" in row["labels"]:
            row["props"]["release_review"] = "approved"
    return result

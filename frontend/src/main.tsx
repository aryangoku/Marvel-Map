import { Suspense, lazy, useEffect, useState, useRef, useMemo } from "react";
import { createRoot } from "react-dom/client";
import "@fontsource-variable/inter";
import "@fontsource/space-grotesk/700.css";
import {
  Search,
  Route,
  PanelLeftClose,
  PanelLeftOpen,
  PanelRightOpen,
  X,
  RotateCcw,
  ChevronRight,
  ExternalLink,
  Check,
  Network,
  GitFork,
  BookOpen,
  Scan,
  Plus,
  Minus,
  SlidersHorizontal,
  ArrowRight,
  ArrowLeftRight,
  Focus,
  Orbit,
  Layers,
  ArrowUpRight,
  ArrowDownLeft,
} from "lucide-react";
import {
  api,
  style,
  title,
  words,
  small,
  useUI,
  type Entity,
  type Graph,
  type Stats,
  type Proof,
} from "./model";
import type { Camera } from "./Sky";
const Sky = lazy(() => import("./Sky"));
import "./style.css";

function Badge({ n }: { n: Entity }) {
  const [, color, Icon] = style(n.type);
  return (
    <span
      className="badge"
      style={{ color, background: color + "14", borderColor: color + "38" }}
    >
      <Icon size={17} />
    </span>
  );
}

function Finder({ choose }: { choose: (n: Entity) => void }) {
  const [q, query] = useState(""),
    [results, show] = useState<Entity[]>([]),
    [msg, message] = useState("");
  const input = useRef<HTMLInputElement>(null);
  useEffect(() => {
    const keys = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key === "k") {
        e.preventDefault();
        input.current?.focus();
      }
      if (e.key === "Escape") query("");
    };
    window.addEventListener("keydown", keys);
    return () => window.removeEventListener("keydown", keys);
  }, []);
  useEffect(() => {
    show([]);
    message("Searching…");
    if (!q.trim()) return;
    const abort = new AbortController();
    const timer = setTimeout(
      () =>
        api<{ items: Entity[] }>(
          "search?limit=100&q=" + encodeURIComponent(q.trim()),
          abort.signal,
        )
          .then((data) => {
            show(data.items);
            message("No matching entities");
          })
          .catch((e) => {
            if (!abort.signal.aborted) message(e.message);
          }),
      130,
    );
    return () => {
      clearTimeout(timer);
      abort.abort();
    };
  }, [q]);
  function pick(n: Entity) {
    choose(n);
    query("");
    input.current?.blur();
  }
  return (
    <div
      className="finder"
      onBlur={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget)) query("");
      }}
    >
      <Search size={18} />
      <input
        type="search"
        ref={input}
        aria-label="Search entities"
        placeholder="Search entities…"
        maxLength={80}
        value={q}
        onChange={(e) => query(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === "Enter" && results[0]) pick(results[0]);
        }}
      />
      {!q && <kbd>Ctrl K</kbd>}
      {q.trim() && (
        <div className="results glass">
          {!results.length && <p>{msg}</p>}
          {results.map((n) => (
            <button key={n.id} onClick={() => pick(n)}>
              <Badge n={n} />
              {title(n)}
              <small>{style(n.type)[0]}</small>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

function PathDialog({
  nodes,
  selected,
  close,
}: {
  nodes: Entity[];
  selected: Entity;
  close: () => void;
}) {
  const [a, from] = useState(selected.id),
    [b, to] = useState(""),
    [err, error] = useState("");
  const dialog = useRef<HTMLDialogElement>(null);
  const { set } = useUI();
  useEffect(() => {
    dialog.current?.showModal();
  }, []);
  const options = nodes.map((n) => (
    <option value={n.id} key={n.id}>
      {title(n)} · {style(n.type)[0]}
    </option>
  ));
  return (
    <dialog
      ref={dialog}
      onCancel={close}
      aria-label="Find shortest path"
      className="glass"
    >
      <form
        onSubmit={async (e) => {
          e.preventDefault();
          try {
            const path = await api<Graph>("paths?source=" + a + "&target=" + b);
            set({
              path,
              mode: "path",
              selected: a,
              hidden: [],
              left: !small() && useUI.getState().left,
              right: false,
              tab: "Connections",
            });
            close();
          } catch (e) {
            error((e as Error).message);
          }
        }}
      >
        <div className="row">
          <Route className="accent" />
          <h2>Find shortest path</h2>
          <button
            type="button"
            className="icon ml-auto"
            aria-label="Close path finder"
            onClick={close}
          >
            <X />
          </button>
        </div>
        <p>
          Trace the fewest connections between two entities in either direction.
        </p>
        <label>
          From
          <select value={a} onChange={(e) => from(e.target.value)}>
            {options}
          </select>
        </label>
        <button
          className="icon swap"
          type="button"
          title="Swap endpoints"
          disabled={!b}
          onClick={() => {
            from(b);
            to(a);
          }}
        >
          <ArrowLeftRight size={16} />
        </button>
        <label>
          To
          <select required value={b} onChange={(e) => to(e.target.value)}>
            <option value="">Choose destination</option>
            {options}
          </select>
        </label>
        {err && <p role="alert">{err}</p>}
        <button className="primary w-full" disabled={!b || a === b}>
          Trace path <ArrowRight size={16} />
        </button>
      </form>
    </dialog>
  );
}

function Filters({ stats }: { stats: Stats }) {
  const { set, hidden, labels, mode } = useUI();
  return (
    <aside className="filters glass" aria-label="Filters">
      <div className="row panelhead">
        <SlidersHorizontal size={17} />
        <h2>Filters</h2>
        <button
          className="icon ml-auto"
          title="Collapse filters"
          onClick={() => set({ left: false })}
        >
          <PanelLeftClose />
        </button>
      </div>
      <div className="scroll">
        <div className="row section">
          <h3>Entity types</h3>
          <button onClick={() => set({ hidden: [] })}>Show all</button>
        </div>
        {Object.entries(stats.by_type)
          .sort((a, b) => b[1] - a[1])
          .map(([type, count]) => {
            const [name, color, Icon] = style(type),
              on = !hidden.includes(type);
            return (
              <button
                className="type row"
                role="checkbox"
                aria-checked={on}
                key={type}
                disabled={mode === "path"}
                onClick={() =>
                  set({
                    hidden: on
                      ? [...hidden, type]
                      : hidden.filter((t) => t !== type),
                  })
                }
              >
                <Icon size={16} style={{ color }} />
                {name}
                <span className="ml-auto">{count}</span>
                <i
                  style={
                    on
                      ? {
                          background: color + "24",
                          borderColor: color + "98",
                          color,
                        }
                      : {}
                  }
                >
                  {on && <Check size={11} strokeWidth={3} />}
                </i>
              </button>
            );
          })}
      </div>
      <div className="options">
        <button
          className="row"
          role="switch"
          aria-checked={labels}
          onClick={() => set({ labels: !labels })}
        >
          Relationship labels <span className="toggle ml-auto" />
        </button>
      </div>
    </aside>
  );
}

function Info({
  selected,
  full,
  choose,
}: {
  selected: Entity;
  full: Graph;
  choose: (n: Entity) => void;
}) {
  const { set, tab } = useUI();
  const [proofs, update] = useState<Proof[] | null>(null),
    [err, error] = useState("");
  useEffect(() => {
    const ac = new AbortController();
    api<{ items: Proof[] }>(
      "entities/" + selected.id + "/evidence?limit=100",
      ac.signal,
    )
      .then((p) => update(p.items))
      .catch((e) => {
        if (!ac.signal.aborted) error(e.message);
      });
    return () => ac.abort();
  }, [selected.id]);
  const connections = full.links
    .filter((e) => [e.source, e.target].includes(selected.id))
    .map((e) => ({
      e,
      out: e.source === selected.id,
      n: full.nodes.find(
        (n) => n.id === (e.source === selected.id ? e.target : e.source),
      )!,
    }))
    .sort((a, b) => b.n.degree - a.n.degree);
  const [kind, color, Icon] = style(selected.type);
  return (
    <aside className="info glass" aria-label="Entity details">
      <div className="row panelhead">
        <h3>Entity details</h3>
        <button
          title="Collapse details"
          onClick={() => set({ right: false })}
          className="icon ml-auto"
        >
          <X />
        </button>
      </div>
      <div
        className="profile"
        style={{ "--color": color } as React.CSSProperties}
      >
        <div className="portrait">
          <Icon size={32} strokeWidth={1.45} />
        </div>
        <h1>{title(selected)}</h1>
        <span>{kind}</span>
      </div>
      <div className="tabs">
        {(["Connections", "Evidence"] as const).map((t) => (
          <button
            key={t}
            aria-pressed={tab === t}
            onClick={() => set({ tab: t })}
          >
            {t}
            {t === "Connections" && <small>{connections.length}</small>}
          </button>
        ))}
      </div>
      <div className="scroll" key={tab}>
        {tab === "Connections" ? (
          connections.length ? (
            connections.map(({ e, out, n }) => (
              <button
                key={e.id}
                className="connection row"
                onClick={() => choose(n)}
              >
                <Badge n={n} />
                <div>
                  {title(n)}
                  <small>
                    {["FOUGHT", "PARTNER_OF"].includes(e.type) ? (
                      <ArrowLeftRight />
                    ) : out ? (
                      <ArrowUpRight />
                    ) : (
                      <ArrowDownLeft />
                    )}
                    {words(e.type)}
                  </small>
                </div>
                <ChevronRight className="ml-auto" size={15} />
              </button>
            ))
          ) : (
            <p>No direct connections in this edition.</p>
          )
        ) : err ? (
          <p>{err}</p>
        ) : !proofs ? (
          <p>Loading sources…</p>
        ) : !proofs.length ? (
          <p>No supporting records to display.</p>
        ) : (
          proofs.map((p) => (
            <article key={p.id}>
              <small>
                <Check size={14} />
                {p.review} · {words(p.predicate)}
              </small>
              <p>{p.description}</p>
              {p.citations.map((c) => (
                <a target="_blank" rel="noreferrer" key={c.url} href={c.url}>
                  {c.name} <ExternalLink size={12} />
                  <span>{c.locator}</span>
                </a>
              ))}
            </article>
          ))
        )}
      </div>
    </aside>
  );
}

function Explorer({ full, stats }: { full: Graph; stats: Stats }) {
  const { set, left, right, hidden, mode, selected, path, revision } = useUI();
  const [modal, open] = useState(false),
    [err, error] = useState(""),
    [zoom, scale] = useState(100);
  const camera = useRef<Camera>(null);
  const initial = useMemo(
    () => full.nodes.reduce((a, b) => (a.degree > b.degree ? a : b)),
    [full],
  );
  const focus = full.nodes.find((n) => n.id === selected) ?? initial;
  const [local, change] = useState<Graph | null>(null);
  useEffect(() => {
    const ac = new AbortController();
    change(null);
    error("");
    if (mode === "focus")
      api<Graph>("entities/" + focus.id + "/neighbors", ac.signal)
        .then(change)
        .catch((e) => {
          if (!ac.signal.aborted) error(e.message);
        });
    return () => ac.abort();
  }, [focus.id, mode, revision]);
  function choose(n: Entity) {
    set({
      mode: "focus",
      selected: n.id,
      path: null,
      tab: "Connections",
      hidden: [],
      right: !small(),
      left: small() ? false : left,
      revision: revision + 1,
    });
  }
  const data = mode === "all" ? full : mode === "path" ? path : local;
  const visible = useMemo(() => {
    if (!data) return null;
    const nodes = data.nodes.filter((n) => !hidden.includes(n.type)),
      ids = new Set(nodes.map((n) => n.id));
    return {
      ...data,
      nodes,
      links: data.links.filter((e) => ids.has(e.source) && ids.has(e.target)),
    };
  }, [data, hidden]);
  const reset = () =>
    set({
      mode: "focus",
      selected: initial.id,
      hidden: [],
      labels: true,
      path: null,
      revision: revision + 1,
      left: !small(),
      right: !small(),
      tab: "Connections",
    });
  useEffect(() => {
    const keys = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !modal && small())
        set({ left: false, right: false });
    };
    const media = matchMedia("(max-width:999px)");
    const adapt = () => set({ left: !small(), right: !small() });
    media.addEventListener("change", adapt);
    window.addEventListener("keydown", keys);
    return () => {
      media.removeEventListener("change", adapt);
      window.removeEventListener("keydown", keys);
    };
  }, [modal]);
  return (
    <>
      <header>
        <div className="brand">
          <div className="logo">
            <Orbit size={30} strokeWidth={2.4} />
          </div>
          <b>
            Canon<span>Verse</span>
          </b>
        </div>
        <Finder choose={choose} />
        <button
          className="primary ml-auto"
          aria-label="Find path"
          onClick={() => open(true)}
        >
          <Route size={17} />
          <span>Find path</span>
        </button>
      </header>
      <main>
        {left ? (
          <Filters stats={stats} />
        ) : (
          <button
            className="glass icon opener"
            title="Open filters"
            onClick={() => set({ left: true, right: small() ? false : right })}
          >
            <PanelLeftOpen />
          </button>
        )}
        <section className="space" aria-label="Interactive graph">
          <div className="topbar">
            {mode === "path" && path ? (
              <button className="glass mode" onClick={() => choose(focus)}>
                <Route size={16} />
                {path.nodes.length - 1}{" "}
                {path.nodes.length === 2 ? "hop" : "hops"} · Exit path{" "}
                <X size={15} />
              </button>
            ) : (
              <div className="modes glass">
                {(["focus", "all"] as const).map((m) => (
                  <button
                    aria-pressed={mode === m}
                    key={m}
                    onClick={() =>
                      set({ mode: m, revision: revision + 1, hidden: [] })
                    }
                  >
                    {m === "focus" ? <Focus size={15} /> : <Layers size={15} />}
                    {m === "focus" ? "Focus" : "Full graph"}
                  </button>
                ))}
              </div>
            )}
          </div>
          {err ? (
            <div className="notice">
              {err}
              <button onClick={reset}>Retry</button>
            </div>
          ) : !visible ? (
            <div className="notice">Loading graph…</div>
          ) : !visible.nodes.length ? (
            <div className="notice">
              All visible types hidden
              <button onClick={() => set({ hidden: [] })}>Clear filters</button>
            </div>
          ) : (
            <Suspense fallback={<div className="notice">Drawing graph…</div>}>
              <Sky
                key={revision}
                data={visible}
                selected={focus.id}
                camera={camera}
                choose={choose}
                scale={scale}
              />
            </Suspense>
          )}
          <div className="controls glass">
            <button
              className="icon"
              title="Zoom out"
              onClick={() => camera.current?.zoom(0.8)}
            >
              <Minus />
            </button>
            <span>{zoom}%</span>
            <button
              className="icon"
              title="Zoom in"
              onClick={() => camera.current?.zoom(1.25)}
            >
              <Plus />
            </button>
            <i />
            <button
              className="icon"
              title="Fit to screen"
              onClick={() => camera.current?.fit()}
            >
              <Scan />
            </button>
            <button className="icon" title="Reset graph" onClick={reset}>
              <RotateCcw />
            </button>
          </div>
          {mode === "path" && path && (
            <div className="pathlist glass">
              {path.nodes.map((n) => (
                <button key={n.id} onClick={() => choose(n)}>
                  {n.name}
                </button>
              ))}
            </div>
          )}
        </section>
        {right ? (
          <Info key={focus.id} full={full} selected={focus} choose={choose} />
        ) : (
          <button
            title="Open details"
            className="icon glass opener details"
            onClick={() => set({ right: true, left: small() ? false : left })}
          >
            <PanelRightOpen />
          </button>
        )}
      </main>
      <footer>
        <span className="live" /> <b>Graph online</b>
        <i />
        <Network />
        {stats.entities} entities <GitFork />
        {stats.relationships} relationships <BookOpen />
        {stats.sources} sources{" "}
        <span className="ml-auto">{visible?.nodes.length ?? 0} in view</span>
      </footer>
      {modal && (
        <PathDialog
          selected={focus}
          nodes={full.nodes}
          close={() => open(false)}
        />
      )}
    </>
  );
}
function App() {
  const [data, ready] = useState<[Graph, Stats] | null>(null),
    [err, error] = useState("");
  useEffect(() => {
    Promise.all([api<Graph>("graph?limit=100"), api<Stats>("statistics")])
      .then(ready)
      .catch((e) => error(e.message));
  }, []);
  return data ? (
    <Explorer full={data[0]} stats={data[1]} />
  ) : (
    <div className="notice">
      {err || "Connecting to CanonVerse…"}
      {err && <button onClick={() => location.reload()}>Retry</button>}
    </div>
  );
}
createRoot(document.getElementById("root")!).render(<App />);

import {
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  useImperativeHandle,
  type Ref,
} from "react";
import { renderToStaticMarkup } from "react-dom/server";
import ForceGraph, {
  type ForceGraphMethods,
  type NodeObject,
} from "react-force-graph-2d";
import { style, title, useUI, words, type Entity, type Graph } from "./model";

type Point = Entity & {
  x: number;
  y: number;
  fx: number;
  fy: number;
  r: number;
};
type Wire = { id: string; type: string; parallel: number };
export type Camera = { fit: () => void; zoom: (factor: number) => void };
const icons = new Map<string, HTMLImageElement>();
function icon(type: string) {
  if (!icons.has(type)) {
    const Icon = style(type)[2],
      img = new Image();
    img.src =
      "data:image/svg+xml;charset=utf-8," +
      encodeURIComponent(
        renderToStaticMarkup(
          <Icon color="#fff" size={80} strokeWidth={1.75} />,
        ),
      );
    icons.set(type, img);
  }
  return icons.get(type)!;
}
const tau = Math.PI * 2;
function position(
  data: Graph,
  selected: string,
  path: boolean,
  w: number,
  h: number,
) {
  const list = path
    ? data.nodes
    : [...data.nodes].sort(
        (a, b) =>
          Number(b.id === selected) - Number(a.id === selected) ||
          b.degree - a.degree ||
          a.name.localeCompare(b.name),
      );
  const many = list.length > 26;
  const width = Math.max(w, many ? 1060 : 568),
    height = Math.max(h, many ? 940 : 590, w < 550 ? h * 1.25 : 0);
  const cx = (width - 132) / 2,
    cy = (height - 208) / 2;
  const nodes: Point[] = [];
  function put(n: Entity, x: number, y: number, r: number) {
    nodes.push({ ...n, x, y, fx: x, fy: y, r });
    icon(n.type);
  }
  if (path) {
    const vertical = w < h;
    list.forEach((n, i) =>
      put(
        n,
        vertical ? 0 : (i - (list.length - 1) / 2) * 185,
        vertical ? (i - (list.length - 1) / 2) * 125 : 0,
        23,
      ),
    );
  } else {
    put(list[0], 0, 0, 35);
    const rest = list.slice(1);
    const rings = many
      ? [7, 12, 15, rest.length - 34]
      : rest.length > 10
        ? [
            Math.round(rest.length * 0.385),
            rest.length - Math.round(rest.length * 0.385),
          ]
        : [rest.length];
    rings.forEach((count, k) => {
      const group = rest.splice(0, count),
        factor = (k + 1) / rings.length;
      // Stagger the high-degree nodes to spread secondary connections.
      const ordered = [
        ...group.filter((_, i) => !(i % 2)),
        ...group.filter((_, i) => i % 2).reverse(),
      ];
      ordered.forEach((n, i) => {
        const angle = (tau * i) / count - Math.PI / 2 + (k % 2 ? 0.21 : -0.13);
        const dist = factor * (1 + 0.048 * Math.sin(3 * i + 1));
        put(
          n,
          Math.cos(angle) * cx * dist,
          Math.sin(angle) * cy * dist,
          many ? 14 : k === 0 ? 22 : 17,
        );
      });
    });
  }
  const pairs = new Map<string, number>();
  const links = data.links.map((e) => {
    const key = [e.source, e.target].sort().join("/");
    const parallel = pairs.get(key) ?? 0;
    pairs.set(key, parallel + 1);
    return { ...e, parallel };
  });
  return { nodes, links };
}

function starfield(canvas: HTMLCanvasElement, w: number, h: number) {
  const dpr = Math.min(2, devicePixelRatio);
  canvas.width = w * dpr;
  canvas.height = h * dpr;
  const c = canvas.getContext("2d")!;
  c.scale(dpr, dpr);
  let seed = 41;
  function rand() {
    seed = (seed * 16807) % 2147483647;
    return seed / 2147483647;
  }
  for (let i = 0; i < (w * h) / 420; i++) {
    const x = rand() * w,
      y = rand() * h,
      r = rand() ** 6;
    c.fillStyle = "rgba(175,205,255," + (0.15 + rand() * 0.57) + ")";
    c.beginPath();
    c.arc(x, y, 0.27 + r * 0.85, 0, tau);
    c.fill();
    if (r > 0.95) {
      c.fillStyle = "#729ffe30";
      c.fillRect(x - 4, y, 8, 0.6);
      c.fillRect(x, y - 4, 0.6, 8);
    }
  }
  c.translate(w / 2, h / 2);
  for (let i = 1; i <= 4; i++) {
    const r = Math.min(w, h) * (0.145 * i);
    c.strokeStyle = "#92aee519";
    c.setLineDash(i % 2 ? [2, 6] : []);
    c.beginPath();
    c.arc(0, 0, r, 0, tau);
    c.stroke();
  }
}
export default function Sky({
  data,
  selected,
  camera,
  choose,
  scale,
}: {
  data: Graph;
  selected: string;
  camera: Ref<Camera>;
  choose: (n: Entity) => void;
  scale: (n: number) => void;
}) {
  const el = useRef<HTMLDivElement>(null),
    stars = useRef<HTMLCanvasElement>(null);
  const fg = useRef<ForceGraphMethods<NodeObject<Point>, Wire> | undefined>(
    undefined,
  );
  const [[w, h], size] = useState([0, 0]);
  const { mode, labels } = useUI(),
    path = mode === "path";
  const [hover, over] = useState("");
  const [, refresh] = useState(0);
  useEffect(() => {
    let live = true;
    Promise.all([...icons.values()].map((image) => image.decode()))
      .then(() => {
        if (live) refresh((x) => x + 1);
      })
      .catch(() => {});
    return () => {
      live = false;
    };
  }, [data]);
  const graph = useMemo(
    () => position(data, selected, path, w, h),
    [data, selected, path, w, h],
  );
  const duration = matchMedia("(prefers-reduced-motion: reduce)").matches
    ? 0
    : 320;
  useLayoutEffect(() => {
    const obs = new ResizeObserver(([entry]) => {
      const { width, height } = entry.contentRect;
      size([Math.round(width), Math.round(height)]);
    });
    obs.observe(el.current!);
    return () => obs.disconnect();
  }, []);
  function fit(ms = duration) {
    if (!w || !h) return;
    const xs = graph.nodes.map((n) => n.x),
      ys = graph.nodes.map((n) => n.y);
    const l = Math.min(...xs),
      r = Math.max(...xs),
      t = Math.min(...ys),
      b = Math.max(...ys);
    const z = Math.min(
      1.28,
      (w - 16) / (r - l + 138),
      (h - 140) / (b - t + 112),
    );
    fg.current?.centerAt((l + r) / 2, (t + b) / 2 + 8, ms);
    fg.current?.zoom(Math.max(0.18, z), ms);
  }
  useEffect(() => {
    if (!w) return;
    starfield(stars.current!, w, h);
    const frame = requestAnimationFrame(() => fit(0));
    return () => cancelAnimationFrame(frame);
  }, [graph]);
  useImperativeHandle(camera, () => ({
    fit: () => fit(),
    zoom: (f) => {
      const m = fg.current;
      if (m) m.zoom(Math.min(5, Math.max(0.15, m.zoom() * f)), duration);
    },
  }));

  function paint(n: Point, c: CanvasRenderingContext2D, z: number) {
    const [, color] = style(n.type),
      active = n.id === selected,
      hot = n.id === hover,
      r = n.r + (hot ? 3 : 0);
    c.save();
    c.translate(n.x, n.y);
    function circle(radius: number) {
      c.beginPath();
      c.arc(0, 0, radius, 0, tau);
    }
    const glow = c.createRadialGradient(0, 0, r * 0.5, 0, 0, r * 2.45);
    glow.addColorStop(0, color + (active ? "88" : "56"));
    glow.addColorStop(1, color + "00");
    circle(r * 2.45);
    c.fillStyle = glow;
    c.fill();
    circle(r + 4);
    c.strokeStyle = color + (hot ? "ff" : "67");
    c.lineWidth = 0.85;
    c.stroke();
    if (active) {
      c.strokeStyle = color;
      c.lineWidth = 2;
      for (let j = 0; j < 3; j++) {
        c.beginPath();
        c.arc(0, 0, r + 9, (j * tau) / 3 + 0.2, (j * tau) / 3 + 1.42);
        c.stroke();
      }
    }
    circle(r);
    c.fillStyle = "#090d1a";
    c.fill();
    const fill = c.createLinearGradient(0, -r, 0, r);
    fill.addColorStop(0, color + (active ? "ff" : "96"));
    fill.addColorStop(1, color + (active ? "88" : "24"));
    c.fillStyle = fill;
    c.fill();
    c.strokeStyle = color;
    c.lineWidth = 1.8;
    c.shadowColor = color;
    c.shadowBlur = 9;
    c.stroke();
    c.shadowBlur = 0;
    const img = icon(n.type),
      s = r * 1.13;
    if (img.naturalWidth) c.drawImage(img, -s / 2, -s / 2, s, s);
    if (z > 0.36 || hot || active) {
      const font =
        (active ? 17 : hot ? 15 : 12.5) / Math.max(0.78, Math.min(1.15, z));
      c.font = "600 " + font + "px Inter Variable, sans-serif";
      c.textAlign = "center";
      c.textBaseline = "middle";
      const lines: string[] = [];
      for (const word of title(n).split(" ")) {
        if (
          !lines.length ||
          c.measureText(lines.at(-1) + " " + word).width >
            (hot ? 205 : 127) / Math.max(0.8, z)
        )
          lines.push(word);
        else lines[lines.length - 1] += " " + word;
      }
      if (n.type === "Character") lines.push("· Concept ·");
      const half =
        Math.max(...lines.map((line) => c.measureText(line).width)) / 2 + 3;
      const sy = n.y + r + (active ? 25 : 16) - font * 0.6,
        ey = sy + lines.length * (font + 2);
      const occupied = names.some(
        ([x, y, right, bottom]) =>
          n.x + half > x && n.x - half < right && ey > y && sy < bottom,
      );
      const blocked = graph.nodes.some(
        (o) =>
          o !== n &&
          Math.abs(o.x - n.x) < half + o.r &&
          o.y + o.r > sy &&
          o.y - o.r < ey,
      );
      if (!hot && !active && (blocked || occupied)) {
        c.restore();
        return;
      }
      names.push([n.x - half, sy, n.x + half, ey]);
      lines.forEach((line, i) => {
        const y = r + (active ? 25 : 16) + i * (font + 2);
        c.lineWidth = 5;
        c.lineJoin = "round";
        c.strokeStyle = "#050811";
        c.strokeText(line, 0, y);
        c.fillStyle = hot ? "white" : "#f0f3ff";
        c.fillText(line, 0, y);
      });
    }
    c.restore();
  }
  const boxes: number[][] = [],
    names: number[][] = [];
  function wire(
    edge: Wire & { source?: unknown; target?: unknown },
    c: CanvasRenderingContext2D,
    z: number,
  ) {
    const a = edge.source as Point,
      b = edge.target as Point;
    if (!a || !b || a.x === undefined || b.x === undefined) return;
    const hot = !!hover && (a.id === hover || b.id === hover);
    const primary = a.id === selected || b.id === selected;
    const dx = b.x - a.x,
      dy = b.y - a.y,
      len = Math.hypot(dx, dy) || 1;
    const bend = edge.parallel ? (edge.parallel % 2 ? 44 : -44) : 0;
    const x = (a.x + b.x) / 2 - (dy / len) * bend,
      y = (a.y + b.y) / 2 + (dx / len) * bend;
    const tint = style((a.id === selected ? b : a).type)[1];
    c.save();
    c.strokeStyle = path
      ? "#ff5366"
      : hot
        ? "#edf4ff"
        : primary
          ? tint + "99"
          : "#7488b05c";
    c.lineWidth = (hot || path ? 2 : primary ? 1.15 : 0.82) / z;
    c.beginPath();
    c.moveTo(a.x, a.y);
    c.quadraticCurveTo(x, y, b.x, b.y);
    c.stroke();
    const angle = Math.atan2(b.y - y, b.x - x),
      d = b.r + 7;
    c.save();
    c.translate(b.x - Math.cos(angle) * d, b.y - Math.sin(angle) * d);
    c.rotate(angle);
    c.fillStyle = c.strokeStyle;
    c.beginPath();
    c.moveTo(0, 0);
    c.lineTo(-6, -3);
    c.lineTo(-6, 3);
    c.fill();
    c.restore();
    if (labels && (hot || path || (z > 0.74 && (primary || z > 1.4)))) {
      const t = words(edge.type);
      let mx = (x + (a.x + b.x) / 2) / 2,
        my = (y + (a.y + b.y) / 2) / 2;
      c.font = "500 " + 10.5 / z + "px Inter Variable,sans-serif";
      const half = c.measureText(t).width / 2 + 6 / z,
        v = 10 / z;
      const free = () =>
        !boxes.some(
          ([px, py, pw]) =>
            Math.abs(px - mx) < pw + half + 4 && Math.abs(py - my) < v * 2 + 5,
        ) &&
        !graph.nodes.some(
          (n) =>
            Math.abs(n.x - mx) < half + n.r + 7 &&
            my > n.y - n.r - v - 6 &&
            my < n.y + n.r + v + 30,
        );
      if (!free() && !hot && !path) {
        const mid = [mx, my];
        for (const delta of [-0.12, 0.12, -0.23, 0.23]) {
          mx = mid[0] + delta * dx;
          my = mid[1] + delta * dy;
          if (free()) break;
        }
      }
      if (free() || hot || path) {
        boxes.push([mx, my, half]);
        c.fillStyle = "#0c1121";
        c.strokeStyle = hot ? "#8490ab" : "#293449";
        c.lineWidth = 0.8 / z;
        c.beginPath();
        c.roundRect(mx - half, my - v, 2 * half, 2 * v, 5 / z);
        c.fill();
        c.stroke();
        c.fillStyle = hot ? "white" : "#c2cce1";
        c.textBaseline = "middle";
        c.textAlign = "center";
        c.fillText(t, mx, my);
      }
    }
    c.restore();
  }
  // Resolve taps against the current transform. The library's hover hit map
  // can be a frame behind after dragging, and touch has no prior hover.
  const press = useRef<{ x: number; y: number; id: number } | null>(null);
  return (
    <div
      className="viewport"
      ref={el}
      onPointerDownCapture={(e) => {
        press.current =
          e.button === 0 && e.isPrimary
            ? { x: e.clientX, y: e.clientY, id: e.pointerId }
            : null;
      }}
      onPointerCancel={() => {
        press.current = null;
      }}
      onPointerMoveCapture={(e) => {
        const p = press.current;
        if (p && Math.hypot(p.x - e.clientX, p.y - e.clientY) > 6)
          press.current = null;
      }}
      onPointerUpCapture={(e) => {
        const p = press.current,
          api = fg.current;
        press.current = null;
        if (
          !api ||
          !p ||
          p.id !== e.pointerId ||
          Math.hypot(p.x - e.clientX, p.y - e.clientY) > 6
        )
          return;
        const rect = e.currentTarget.getBoundingClientRect();
        const hit = api.screen2GraphCoords(
          e.clientX - rect.left,
          e.clientY - rect.top,
        );
        const target = graph.nodes.find(
          (n) =>
            Math.hypot(hit.x - n.x, hit.y - n.y) <=
            n.r + Math.max(6, 5 / api.zoom()),
        );
        if (target) requestAnimationFrame(() => choose(target));
      }}
    >
      <canvas ref={stars} aria-hidden className="stars" />
      {w > 0 && (
        <ForceGraph<Point, Wire>
          ref={fg}
          graphData={graph}
          width={w}
          height={h}
          minZoom={0.15}
          maxZoom={5}
          cooldownTicks={1}
          autoPauseRedraw={true}
          onRenderFramePre={() => {
            boxes.length = 0;
            names.length = 0;
          }}
          nodeLabel={() => ""}
          nodeCanvasObject={paint}
          linkCanvasObject={wire}
          nodePointerAreaPaint={(n, color, c) => {
            c.fillStyle = color;
            c.beginPath();
            c.arc(n.x, n.y, n.r + 6, 0, tau);
            c.fill();
          }}
          onNodeHover={(n) => over(n?.id ?? "")}

          onNodeDragEnd={(n) => {
            n.fx = n.x;
            n.fy = n.y;
          }}
          onZoom={(t) => scale(Math.round(t.k * 100))}
        />
      )}
    </div>
  );
}

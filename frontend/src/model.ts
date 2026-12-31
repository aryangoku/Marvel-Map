import { create } from "zustand";
import {
  UserRound,
  CircleUserRound,
  Drama,
  Film,
  Sparkles,
  Zap,
  Orbit,
  Building2,
  MapPin,
  Cpu,
  Crosshair,
  Clock3,
  Hexagon,
  type LucideIcon,
} from "lucide-react";

export type Entity = {
  id: string;
  name: string;
  type: string;
  degree: number;
  release: string | null;
};
export type Edge = { source: string; target: string; type: string; id: string };
export type Graph = { nodes: Entity[]; links: Edge[]; total: number };
export type Stats = {
  entities: number;
  relationships: number;
  sources: number;
  by_type: Record<string, number>;
};
export type Proof = {
  id: string;
  description: string;
  predicate: string;
  review: string;
  citations: {
    url: string;
    name: string;
    locator: string;
    retrieved: string;
    reliability: string;
  }[];
};

type Style = [string, string, LucideIcon];
const styles: Record<string, Style> = {
  CharacterVariant: ["Character", "#ff485c", UserRound],
  Character: ["Concept", "#e587ff", CircleUserRound],
  Actor: ["Actor", "#a088ff", Drama],
  Movie: ["Film", "#529aff", Film],
  Event: ["Event", "#ff9e44", Zap],
  Technology: ["Technology", "#45dfd2", Cpu],
  Organization: ["Organization", "#46cef9", Building2],
  Location: ["Location", "#53dc90", MapPin],
  Weapon: ["Weapon", "#ffd465", Crosshair],
  PostCreditScene: ["Post-credit scene", "#ff70be", Sparkles],
  Universe: ["Universe", "#818bff", Orbit],
  Timeline: ["Timeline", "#d3deef", Clock3],
};
export const style = (type: string): Style =>
  styles[type] ?? [type, "#aaccee", Hexagon];
export const words = (s: string) =>
  s.charAt(0) + s.slice(1).replaceAll("_", " ").toLowerCase();
export const title = (n: Entity) =>
  n.name + (n.release ? " (" + n.release.slice(0, 4) + ")" : "");
export async function api<T>(route: string, signal?: AbortSignal): Promise<T> {
  const r = await fetch("/api/" + route, { signal });
  if (!r.ok) {
    const body = await r.json().catch(() => ({}));
    throw Error(
      typeof body.detail === "string"
        ? body.detail
        : "Cannot reach the explorer API. Check the server.",
    );
  }
  return r.json();
}
export const small = () => window.innerWidth < 1000;
type State = {
  left: boolean;
  right: boolean;
  labels: boolean;
  hidden: string[];
  selected: string;
  mode: "focus" | "all" | "path";
  path: Graph | null;
  revision: number;
  tab: "Connections" | "Evidence";
  set: (s: Partial<State>) => void;
};
export const useUI = create<State>((set) => ({
  left: !small(),
  right: !small(),
  labels: true,
  hidden: [],
  mode: "focus",
  selected: "",
  path: null,
  revision: 0,
  tab: "Connections",
  set,
}));

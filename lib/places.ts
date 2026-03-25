import { readFileSync } from "node:fs";
import { join } from "node:path";
import type { Place } from "./types";

let seedCache: Place[] | null = null;

export function loadSeedPlaces(): Place[] {
  if (seedCache) return seedCache;
  const filePath = join(process.cwd(), "data", "dummy-nearby.json");
  const raw = readFileSync(filePath, "utf8");
  seedCache = JSON.parse(raw) as Place[];
  return seedCache;
}

export function mergePlaceLists(seed: Place[], google: Place[]): Place[] {
  const key = (p: Place) =>
    `${(p.name || "").toLowerCase().slice(0, 40)}:${p.lat?.toFixed(4)}:${p.lon?.toFixed(4)}`;
  const seen = new Map<string, Place>();
  for (const p of seed) seen.set(key(p), p);
  for (const p of google) {
    const k = key(p);
    if (!seen.has(k)) seen.set(k, p);
  }
  return [...seen.values()];
}

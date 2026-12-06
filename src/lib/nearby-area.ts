/**
 * The shopper's Nearby search area — a small, serialisable value object
 * shared by the feed, the location picker, localStorage persistence
 * and the backend /users/me/nearby-preference endpoint.
 *
 * Two modes:
 *  - 'radius': a centre point + radius in km (city-level through to
 *    wider distance searches).
 *  - 'states': an explicit list of states — state-level search plus
 *    any neighbouring states the shopper chose themselves.
 *
 * `source` distinguishes a deliberately-picked ('manual') area from a
 * geolocation suggestion ('auto'). A saved manual pick is never
 * overwritten by an auto suggestion — enforced client-side here and
 * again server-side for authenticated users.
 */

export interface NearbyAreaBase {
  /** Human-readable area label shown in the UI ("Warri · 25 km"). */
  label: string;
  source: "manual" | "auto";
}

export interface RadiusArea extends NearbyAreaBase {
  mode: "radius";
  lat: number;
  lng: number;
  radiusKm: number;
}

export interface StatesArea extends NearbyAreaBase {
  mode: "states";
  states: string[];
}

export type NearbyArea = RadiusArea | StatesArea;

export const NEARBY_AREA_KEY = "fynd:nearby-area";

/** Query params the unified feed expects for a given area. */
export function areaToFeedQuery(
  area: NearbyArea | null,
): { lat?: number; lng?: number; radiusKm?: number; states?: string } {
  if (!area) return {};
  if (area.mode === "radius") {
    return { lat: area.lat, lng: area.lng, radiusKm: area.radiusKm };
  }
  return { states: area.states.join(",") };
}

/** Short display label for the active-area chip. */
export function areaLabel(area: NearbyArea | null): string {
  if (!area) return "Everywhere";
  if (area.mode === "states") {
    return area.states.length === 1 ? area.states[0] : area.label;
  }
  return area.label;
}

/**
 * Shape check for stored/loaded values — guards localStorage and API
 * payloads against partial or malformed data (invalid selection must
 * never silently filter the feed).
 */
export function isNearbyArea(v: unknown): v is NearbyArea {
  if (typeof v !== "object" || v === null) return false;
  const o = v as Record<string, unknown>;
  if (typeof o.label !== "string" || !o.label) return false;
  if (o.source !== "manual" && o.source !== "auto") return false;
  if (o.mode === "radius") {
    return (
      typeof o.lat === "number" &&
      Number.isFinite(o.lat) &&
      typeof o.lng === "number" &&
      Number.isFinite(o.lng) &&
      typeof o.radiusKm === "number" &&
      o.radiusKm > 0
    );
  }
  if (o.mode === "states") {
    return (
      Array.isArray(o.states) &&
      o.states.length > 0 &&
      o.states.every((s) => typeof s === "string" && s.trim() !== "")
    );
  }
  return false;
}

/** localStorage persistence for anonymous + as a fast hydrate for all. */
export function loadLocalArea(): NearbyArea | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.localStorage.getItem(NEARBY_AREA_KEY);
    if (!raw) return null;
    const parsed: unknown = JSON.parse(raw);
    return isNearbyArea(parsed) ? parsed : null;
  } catch {
    return null;
  }
}

export function saveLocalArea(area: NearbyArea | null): void {
  if (typeof window === "undefined") return;
  try {
    if (area) {
      window.localStorage.setItem(NEARBY_AREA_KEY, JSON.stringify(area));
    } else {
      window.localStorage.removeItem(NEARBY_AREA_KEY);
    }
  } catch {
    /* storage unavailable — preference is session-only */
  }
}

/**
 * Merge rule used when hydrating: a saved manual pick always wins over
 * an automatic suggestion, regardless of where it was stored.
 */
export function manualWins(
  saved: NearbyArea | null,
  suggestion: NearbyArea | null,
): NearbyArea | null {
  if (saved?.source === "manual") return saved;
  return suggestion ?? saved;
}

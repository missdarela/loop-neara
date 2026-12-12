"use client";

/**
 * "Set location" dialog — opened from the header's More menu and the
 * Nearby tab's area chip.
 *
 * Two search-area modes:
 *  - Around a place: browser geolocation or a Nominatim place pick plus
 *    a radius (city-level through to a wider distance search).
 *  - States: an explicit list of states — state-level plus any
 *    neighbouring states the shopper adds themselves (never
 *    auto-added).
 *
 * The choice persists to localStorage; for signed-in shoppers the
 * feed additionally syncs it to their account. When `onApply` is
 * supplied the picker reports the choice there; otherwise it falls
 * back to the legacy ?lat&lng&radiusKm navigation on `/`.
 */

import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import {
  Crosshair,
  MagnifyingGlass,
  MapPin,
  Warning,
  X,
} from "@phosphor-icons/react";
import { reverseGeocode, searchLocations, type GeoSearchResult } from "@/lib/geocoding";
import {
  saveLocalArea,
  type NearbyArea,
} from "@/lib/nearby-area";

const CITY_RADIUS_OPTIONS = [5, 10, 25] as const;
const WIDER_RADIUS_OPTIONS = [50, 150, 300] as const;
const DEFAULT_RADIUS = 25;

type PickedLocation = {
  latitude: number;
  longitude: number;
  label: string | null;
  state: string | null;
};

type Mode = "radius" | "states";

export function LocationPickerDialog({
  open,
  onClose,
  initial,
  onApply,
}: {
  open: boolean;
  onClose: () => void;
  /** Current area — pre-fills the dialog so repeat visits edit it. */
  initial?: NearbyArea | null;
  /** New-style consumer — receives the chosen area instead of a URL push. */
  onApply?: (area: NearbyArea | null) => void;
}) {
  const router = useRouter();
  const dialogRef = useRef<HTMLDivElement>(null);
  const [mode, setMode] = useState<Mode>("radius");
  const [picked, setPicked] = useState<PickedLocation | null>(null);
  const [states, setStates] = useState<string[]>([]);
  const [radiusKm, setRadiusKm] = useState<number>(DEFAULT_RADIUS);
  const [locating, setLocating] = useState(false);
  const [geoError, setGeoError] = useState<string | null>(null);
  const [placeQuery, setPlaceQuery] = useState("");
  const [placeResults, setPlaceResults] = useState<GeoSearchResult[]>([]);
  const [searchingPlaces, setSearchingPlaces] = useState(false);

  // Reset transient state each time the dialog opens — adjust-during-
  // render pattern (react-hooks/set-state-in-effect forbids the effect).
  const [wasOpen, setWasOpen] = useState(open);
  if (open !== wasOpen) {
    setWasOpen(open);
    if (open) {
      setGeoError(null);
      setPlaceQuery("");
      setPlaceResults([]);
      if (initial?.mode === "states") {
        setMode("states");
        setStates([...initial.states]);
        setPicked(null);
      } else {
        setMode("radius");
        setStates([]);
        setPicked(
          initial
            ? {
                latitude: initial.lat,
                longitude: initial.lng,
                label: initial.label,
                state: null,
              }
            : null,
        );
        if (initial?.mode === "radius") setRadiusKm(initial.radiusKm);
      }
    }
  }

  // Escape closes; keep focus inside while open.
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [open, onClose]);

  const addState = (state: string) => {
    setStates((prev) =>
      prev.some((s) => s.toLowerCase() === state.toLowerCase())
        ? prev
        : [...prev, state].slice(0, 10),
    );
  };

  const removeState = (state: string) => {
    setStates((prev) => prev.filter((s) => s !== state));
  };

  const useCurrentLocation = useCallback(() => {
    if (!navigator.geolocation) {
      setGeoError("Location isn't supported by this browser.");
      return;
    }
    setLocating(true);
    setGeoError(null);
    navigator.geolocation.getCurrentPosition(
      async (pos) => {
        const { latitude, longitude } = pos.coords;
        const address = await reverseGeocode(latitude, longitude);
        setLocating(false);
        if (mode === "states") {
          if (!address.state) {
            setGeoError(
              "Couldn't identify your state. Search for a place instead.",
            );
            return;
          }
          addState(address.state);
          return;
        }
        setPicked({
          latitude,
          longitude,
          label:
            [address.city, address.state].filter(Boolean).join(", ") ||
            address.addressLine ||
            "Current location",
          state: address.state,
        });
      },
      () => {
        setLocating(false);
        setGeoError(
          "Couldn't get your location. Check browser permissions or search for a place instead.",
        );
      },
      { timeout: 10000 },
    );
  }, [mode]);

  const searchPlaces = useCallback(async (q: string) => {
    setPlaceQuery(q);
    if (q.trim().length < 2) {
      setPlaceResults([]);
      return;
    }
    setSearchingPlaces(true);
    setPlaceResults(await searchLocations(q));
    setSearchingPlaces(false);
  }, []);

  const selectPlace = (r: GeoSearchResult) => {
    if (mode === "states") {
      if (!r.state) {
        setGeoError(
          "That result doesn't map to a state. Pick a city or state result.",
        );
      } else {
        addState(r.state);
      }
    } else {
      setPicked({
        latitude: r.lat,
        longitude: r.lon,
        label: r.city ?? r.displayName.split(",")[0] ?? null,
        state: r.state,
      });
    }
    setPlaceQuery("");
    setPlaceResults([]);
  };

  const apply = () => {
    if (mode === "radius") {
      if (!picked) return;
      const area: NearbyArea = {
        mode: "radius",
        lat: picked.latitude,
        lng: picked.longitude,
        radiusKm,
        label:
          `${picked.label ?? "Selected place"} · ${radiusKm} km`,
        source: "manual",
      };
      saveLocalArea(area);
      onClose();
      if (onApply) {
        onApply(area);
        return;
      }
      const qs = new URLSearchParams({
        lat: picked.latitude.toFixed(6),
        lng: picked.longitude.toFixed(6),
        radiusKm: String(radiusKm),
      });
      router.push(`/?${qs.toString()}`);
      return;
    }

    if (states.length === 0) return;
    const area: NearbyArea = {
      mode: "states",
      states,
      label:
        states.length === 1
          ? states[0]
          : `${states[0]} + ${states.length - 1} more`,
      source: "manual",
    };
    saveLocalArea(area);
    onClose();
    if (onApply) {
      onApply(area);
      return;
    }
    const qs = new URLSearchParams({ states: states.join(",") });
    router.push(`/?${qs.toString()}`);
  };

  const clear = () => {
    saveLocalArea(null);
    onClose();
    if (onApply) {
      onApply(null);
      return;
    }
    router.push("/");
  };

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/60 p-4 backdrop-blur-sm sm:items-center"
      onClick={(e) => {
        // Backdrop tap closes; clicks inside the panel must not.
        if (e.target === e.currentTarget) onClose();
      }}
      role="presentation"
    >
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="location-dialog-title"
        className="w-full max-w-md rounded-2xl border border-border bg-surface p-5 shadow-xl"
      >
        <div className="flex items-center justify-between">
          <h2
            id="location-dialog-title"
            className="text-base font-semibold text-foreground"
          >
            Set location
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="flex h-8 w-8 items-center justify-center rounded-full text-muted transition-colors hover:bg-surface-muted hover:text-foreground"
          >
            <X size={18} aria-hidden="true" />
          </button>
        </div>

        <p className="mt-1 text-xs text-muted">
          Search around a city, expand to a state and neighbouring
          states, or explore a wider area. Your location is saved on this
          device and synced to your account when you sign in.
        </p>

        {/* Area mode — a place + radius, or explicit states. */}
        <div className="mt-4 flex gap-2" role="tablist" aria-label="Area type">
          {(
            [
              { id: "radius", label: "Around a place" },
              { id: "states", label: "States" },
            ] as const
          ).map((m) => (
            <button
              key={m.id}
              type="button"
              role="tab"
              aria-selected={mode === m.id}
              onClick={() => setMode(m.id)}
              className={`flex-1 rounded-full px-3 py-1.5 text-xs font-semibold transition-colors ${
                mode === m.id
                  ? "bg-accent text-accent-foreground"
                  : "bg-surface-muted text-muted hover:text-foreground"
              }`}
            >
              {m.label}
            </button>
          ))}
        </div>

        <div className="mt-3 flex flex-col gap-3">
          <button
            type="button"
            onClick={useCurrentLocation}
            disabled={locating}
            className="flex items-center gap-3 rounded-xl border border-border bg-surface-muted px-4 py-3 text-left text-sm font-medium text-foreground transition-colors hover:border-border-strong disabled:opacity-60"
          >
            <Crosshair size={20} className="shrink-0 text-accent" aria-hidden="true" />
            {locating
              ? "Detecting your location…"
              : mode === "states"
                ? "Add my current state"
                : "Use my current location"}
          </button>

          <div className="relative">
            <MagnifyingGlass
              size={18}
              className="absolute left-3.5 top-1/2 -translate-y-1/2 text-muted"
              aria-hidden="true"
            />
            <input
              type="text"
              value={placeQuery}
              onChange={(e) => void searchPlaces(e.target.value)}
              placeholder="Or search for a city or area"
              aria-label="Search for a location"
              className="h-11 w-full rounded-xl border border-border bg-surface-muted pl-10 pr-4 text-sm text-foreground placeholder:text-muted focus:border-accent focus:outline-none"
            />
            {searchingPlaces && (
              <div className="absolute right-3.5 top-1/2 h-4 w-4 -translate-y-1/2 animate-spin rounded-full border-2 border-accent border-t-transparent" />
            )}
          </div>

          {placeResults.length > 0 && (
            <ul className="max-h-44 overflow-y-auto rounded-xl border border-border">
              {placeResults.map((r) => (
                <li key={`${r.lat},${r.lon}`}>
                  <button
                    type="button"
                    onClick={() => selectPlace(r)}
                    className="flex w-full items-start gap-3 px-3 py-2.5 text-left transition-colors hover:bg-surface-muted"
                  >
                    <MapPin size={16} className="mt-0.5 shrink-0 text-muted" aria-hidden="true" />
                    <span className="line-clamp-2 text-sm text-foreground">
                      {r.displayName}
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          )}

          {geoError && (
            <p className="flex items-start gap-2 rounded-lg border border-border bg-surface-muted px-3 py-2 text-xs text-muted">
              <Warning size={14} className="mt-0.5 shrink-0 text-danger" aria-hidden="true" />
              {geoError}
            </p>
          )}

          {mode === "states" ? (
            <>
              {states.length > 0 && (
                <ul className="flex flex-wrap gap-2" aria-label="Selected states">
                  {states.map((s) => (
                    <li
                      key={s}
                      className="inline-flex items-center gap-1.5 rounded-full border border-accent/30 bg-accent-soft px-3 py-1 text-xs font-medium text-foreground"
                    >
                      {s}
                      <button
                        type="button"
                        onClick={() => removeState(s)}
                        aria-label={`Remove ${s}`}
                        className="text-muted transition-colors hover:text-foreground"
                      >
                        <X size={12} weight="bold" aria-hidden="true" />
                      </button>
                    </li>
                  ))}
                </ul>
              )}
              <p className="text-xs text-muted">
                Search a city or state above to add it. Add neighbouring
                states the same way to widen the search. Only states you
                pick are included; nothing is added automatically.
              </p>
            </>
          ) : (
            <>
              {picked && (
                <>
                  <p className="flex items-center gap-2 rounded-lg border border-accent/30 bg-accent-soft px-3 py-2 text-sm text-foreground">
                    <MapPin size={16} weight="fill" className="shrink-0 text-accent" aria-hidden="true" />
                    {picked.label ?? "Location selected"}
                    {picked.state && (
                      <span className="text-muted">· {picked.state}</span>
                    )}
                  </p>
                  {picked.state && (
                    <button
                      type="button"
                      onClick={() => {
                        const s = picked.state;
                        if (s) addState(s);
                        setMode("states");
                      }}
                      className="self-start rounded-full border border-border px-3 py-1.5 text-xs font-medium text-muted transition-colors hover:border-border-strong hover:text-foreground"
                    >
                      Search all of {picked.state}
                    </button>
                  )}
                </>
              )}

              <fieldset>
                <legend className="text-xs font-semibold text-foreground">
                  Distance around this place
                </legend>
                <div className="mt-2 flex flex-wrap gap-2">
                  {CITY_RADIUS_OPTIONS.map((km) => (
                    <button
                      key={km}
                      type="button"
                      onClick={() => setRadiusKm(km)}
                      className={`rounded-full border px-3 py-1.5 text-xs font-semibold transition-colors ${
                        radiusKm === km
                          ? "border-accent bg-accent text-accent-foreground"
                          : "border-border bg-surface-muted text-muted hover:text-foreground"
                      }`}
                    >
                      {km} km
                    </button>
                  ))}
                </div>
                <p className="mt-1.5 text-[11px] font-medium text-muted">
                  City distance, covering approximately the size of a
                  city.
                </p>
                <div className="mt-2 flex flex-wrap gap-2">
                  {WIDER_RADIUS_OPTIONS.map((km) => (
                    <button
                      key={km}
                      type="button"
                      onClick={() => setRadiusKm(km)}
                      className={`rounded-full border px-3 py-1.5 text-xs font-semibold transition-colors ${
                        radiusKm === km
                          ? "border-accent bg-accent text-accent-foreground"
                          : "border-border bg-surface-muted text-muted hover:text-foreground"
                      }`}
                    >
                      {km} km
                    </button>
                  ))}
                </div>
                <p className="mt-1.5 text-[11px] font-medium text-muted">
                  Choose a wider distance to search a larger area around
                  your selected place.
                </p>
                <p className="mt-1.5 text-[11px] text-muted">
                  Results come from within the chosen distance of the
                  place you picked, not from exact city boundaries.
                </p>
              </fieldset>
            </>
          )}

          {(picked || states.length > 0) && (
            <p className="flex items-center gap-2 text-xs font-medium text-foreground">
              <MagnifyingGlass size={14} className="shrink-0 text-accent" aria-hidden="true" />
              {mode === "radius"
                ? `Searching within ${radiusKm} km of ${picked?.label ?? "your place"}${picked?.state ? `, ${picked.state}` : ""}`
                : `Searching in ${states.join(" + ")}`}
            </p>
          )}

          <div className="mt-1 flex items-center justify-between gap-3">
            <button
              type="button"
              onClick={clear}
              className="text-xs font-medium text-muted transition-colors hover:text-foreground"
            >
              Clear location
            </button>
            <button
              type="button"
              onClick={apply}
              disabled={mode === "radius" ? !picked : states.length === 0}
              className="rounded-md bg-accent px-4 py-2 text-sm font-semibold text-accent-foreground transition-colors hover:bg-accent-hover disabled:cursor-not-allowed disabled:opacity-60"
            >
              Show nearby
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

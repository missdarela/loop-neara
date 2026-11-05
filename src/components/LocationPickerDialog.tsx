"use client";

/**
 * "Set location" dialog — opened from the header's More menu.
 *
 * Lets the shopper pick a browsing location (browser geolocation or a
 * Nominatim place search) plus a radius, then writes
 * ?lat&lng&radiusKm onto `/` — the Window Shop reads those params and
 * opens on the Nearby tab already filtered.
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

const RADIUS_OPTIONS = [5, 10, 25, 50] as const;
const DEFAULT_RADIUS = 25;

type PickedLocation = {
  latitude: number;
  longitude: number;
  label: string | null;
};

export function LocationPickerDialog({
  open,
  onClose,
}: {
  open: boolean;
  onClose: () => void;
}) {
  const router = useRouter();
  const dialogRef = useRef<HTMLDivElement>(null);
  const [picked, setPicked] = useState<PickedLocation | null>(null);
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
      setPicked(null);
      setGeoError(null);
      setPlaceQuery("");
      setPlaceResults([]);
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
        setPicked({
          latitude,
          longitude,
          label:
            [address.city, address.state].filter(Boolean).join(", ") ||
            address.addressLine ||
            "Current location",
        });
        setLocating(false);
      },
      () => {
        setLocating(false);
        setGeoError(
          "Couldn't get your location — check browser permissions or search for a place instead.",
        );
      },
      { timeout: 10000 },
    );
  }, []);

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
    setPicked({
      latitude: r.lat,
      longitude: r.lon,
      label: r.city ?? r.displayName.split(",")[0] ?? null,
    });
    setPlaceQuery("");
    setPlaceResults([]);
  };

  const apply = () => {
    if (!picked) return;
    const qs = new URLSearchParams({
      lat: picked.latitude.toFixed(6),
      lng: picked.longitude.toFixed(6),
      radiusKm: String(radiusKm),
    });
    onClose();
    router.push(`/?${qs.toString()}`);
  };

  const clear = () => {
    onClose();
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
          Used by the Nearby tab and search filters — only for browsing,
          never stored.
        </p>

        <div className="mt-4 flex flex-col gap-3">
          <button
            type="button"
            onClick={useCurrentLocation}
            disabled={locating}
            className="flex items-center gap-3 rounded-xl border border-border bg-surface-muted px-4 py-3 text-left text-sm font-medium text-foreground transition-colors hover:border-border-strong disabled:opacity-60"
          >
            <Crosshair size={20} className="shrink-0 text-accent" aria-hidden="true" />
            {locating ? "Detecting your location…" : "Use my current location"}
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

          {picked && (
            <p className="flex items-center gap-2 rounded-lg border border-accent/30 bg-accent-soft px-3 py-2 text-sm text-foreground">
              <MapPin size={16} weight="fill" className="shrink-0 text-accent" aria-hidden="true" />
              {picked.label ?? "Location selected"}
            </p>
          )}

          <fieldset>
            <legend className="text-xs font-semibold text-foreground">
              Radius
            </legend>
            <div className="mt-2 flex gap-2">
              {RADIUS_OPTIONS.map((km) => (
                <button
                  key={km}
                  type="button"
                  onClick={() => setRadiusKm(km)}
                  className={`flex-1 rounded-full border px-2 py-1.5 text-xs font-semibold transition-colors ${
                    radiusKm === km
                      ? "border-accent bg-accent text-accent-foreground"
                      : "border-border bg-surface-muted text-muted hover:text-foreground"
                  }`}
                >
                  {km} km
                </button>
              ))}
            </div>
          </fieldset>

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
              disabled={!picked}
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

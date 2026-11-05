"use client";

/**
 * Create Listing — Screen 6: "Where can shoppers find you?"
 *
 * Location selection with two methods:
 * 1. Use current location (browser geolocation)
 * 2. Choose manually (search input)
 *
 * Plus discovery radius selection.
 */

import {
  Crosshair,
  MagnifyingGlass,
  MapPin,
  Warning,
  CheckCircle,
} from "@phosphor-icons/react";
import { useRouter } from "next/navigation";
import { useState, useEffect, useCallback, type ChangeEvent } from "react";
import type {
  DiscoveryRadiusKm,
  ListingLocationDraft,
  LocationMethod,
} from "@/types/listing";
import { reverseGeocode, searchLocations } from "@/lib/geocoding";
import { useCreateListing } from "./CreateListingContext";
import { ListingWizardShell } from "./ListingWizardShell";

const STEP = 6;

const RADIUS_OPTIONS: { value: DiscoveryRadiusKm; label: string }[] = [
  { value: 1, label: "1 km" },
  { value: 5, label: "5 km" },
  { value: 10, label: "10 km" },
  { value: 25, label: "25 km" },
  { value: 50, label: "50 km" },
  { value: null, label: "Anywhere" },
];

type GeolocationState =
  | { status: "idle" }
  | { status: "requesting" }
  | { status: "success"; coords: { latitude: number; longitude: number } }
  | { status: "error"; message: string };

export function ListingLocationStep() {
  const router = useRouter();
  const { draft, setLocation } = useCreateListing();

  // Local state
  const [locationMethod, setLocationMethod] = useState<LocationMethod>(
    draft.locationMethod,
  );
  const [location, setLocalLocation] = useState<ListingLocationDraft | null>(
    draft.location,
  );
  const [discoveryRadiusKm, setDiscoveryRadiusKm] = useState<DiscoveryRadiusKm>(
    draft.discoveryRadiusKm,
  );

  // Geolocation state
  const [geoState, setGeoState] = useState<GeolocationState>({ status: "idle" });

  // Manual search state
  const [searchQuery, setSearchQuery] = useState("");
  const [searchResults, setSearchResults] = useState<
    Awaited<ReturnType<typeof searchLocations>>
  >([]);
  const [isSearching, setIsSearching] = useState(false);

  // Validation
  const [touched, setTouched] = useState({
    location: false,
    radius: false,
  });

  // Sync to context on change
  useEffect(() => {
    setLocation({
      locationMethod,
      location,
      discoveryRadiusKm,
    });
  }, [locationMethod, location, discoveryRadiusKm, setLocation]);

  // Request geolocation
  const requestGeolocation = useCallback(async () => {
    if (!navigator.geolocation) {
      setGeoState({
        status: "error",
        message: "Geolocation is not supported by your browser.",
      });
      return;
    }

    setGeoState({ status: "requesting" });

    navigator.geolocation.getCurrentPosition(
      async (position) => {
        const { latitude, longitude } = position.coords;
        setGeoState({
          status: "success",
          coords: { latitude, longitude },
        });

        // Reverse geocode to get address
        const addressInfo = await reverseGeocode(latitude, longitude);
        setLocalLocation({
          latitude,
          longitude,
          addressLine: addressInfo.addressLine || null,
          city: addressInfo.city || null,
          state: addressInfo.state || null,
          country: addressInfo.country || null,
        });
        setTouched((t) => ({ ...t, location: true }));
      },
      (error) => {
        let message = "Unable to retrieve your location.";
        switch (error.code) {
          case error.PERMISSION_DENIED:
            message =
              "Location permission denied. Please enable location access or choose manually.";
            break;
          case error.POSITION_UNAVAILABLE:
            message = "Location information is unavailable.";
            break;
          case error.TIMEOUT:
            message = "Location request timed out.";
            break;
        }
        setGeoState({ status: "error", message });
      },
      {
        enableHighAccuracy: true,
        timeout: 10000,
        maximumAge: 0,
      },
    );
  }, []);

  // Handle method selection
  const handleMethodSelect = (method: LocationMethod) => {
    setLocationMethod(method);
    if (method === "current") {
      requestGeolocation();
    } else if (method === "manual") {
      // Clear current location data when switching to manual
      if (locationMethod === "current") {
        setLocalLocation(null);
        setGeoState({ status: "idle" });
      }
    }
  };

  // Handle search
  const handleSearch = useCallback(async (query: string) => {
    setSearchQuery(query);
    if (query.trim().length < 2) {
      setSearchResults([]);
      return;
    }

    setIsSearching(true);
    const results = await searchLocations(query);
    setSearchResults(results);
    setIsSearching(false);
  }, []);

  // Handle search result selection
  const handleSelectSearchResult = (result: (typeof searchResults)[0]) => {
    setLocalLocation({
      latitude: result.lat,
      longitude: result.lon,
      addressLine: result.displayName.split(",").slice(0, 2).join(","),
      city: result.city,
      state: result.state,
      country: result.country,
    });
    setSearchQuery("");
    setSearchResults([]);
    setTouched((t) => ({ ...t, location: true }));
  };

  // Validation
  const hasValidLocation =
    location !== null &&
    location.latitude !== null &&
    location.longitude !== null;

  const locationError =
    touched.location && !hasValidLocation
      ? "Please select a location for your listing."
      : null;

  const radiusError =
    touched.radius && discoveryRadiusKm === undefined
      ? "Please select a discovery radius."
      : null;

  const isValid = hasValidLocation;

  function handleNext() {
    setTouched({ location: true, radius: true });
    if (!isValid) return;
    router.push("/listings/new/preview");
  }

  // Format location display
  const locationDisplay = location
    ? [location.city, location.state, location.country]
        .filter(Boolean)
        .join(", ") || location.addressLine
    : null;

  return (
    <ListingWizardShell
      step={STEP}
      title="Where can shoppers find you?"
      subtitle="Help nearby shoppers discover your listing."
      backHref="/listings/new/price"
      backLabel="Back to price"
      onNext={handleNext}
      nextDisabled={!isValid}
      nextDisabledHint="Select a location and discovery radius to continue."
    >
      <div className="mt-8 flex flex-col gap-8">
        {/* Set location section */}
        <div>
          <label className="block text-sm font-semibold text-foreground">
            Set location
          </label>
          <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2">
            {/* Use current location */}
            <button
              type="button"
              onClick={() => handleMethodSelect("current")}
              className={`flex items-start gap-3 rounded-2xl border-2 p-4 text-left transition-colors ${
                locationMethod === "current"
                  ? "border-accent bg-accent/5"
                  : "border-border bg-surface hover:border-border-strong"
              }`}
            >
              <span
                className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-full ${
                  locationMethod === "current"
                    ? "bg-accent/10"
                    : "bg-muted/10"
                }`}
              >
                <Crosshair
                  size={20}
                  weight={locationMethod === "current" ? "fill" : "regular"}
                  className={
                    locationMethod === "current" ? "text-accent" : "text-muted"
                  }
                  aria-hidden="true"
                />
              </span>
              <div className="flex-1">
                <span className="block text-sm font-bold text-foreground">
                  Use my current location
                </span>
                <span className="mt-0.5 block text-xs text-muted">
                  Detect my current location.
                </span>
              </div>
              {locationMethod === "current" && (
                <CheckCircle
                  size={20}
                  weight="fill"
                  className="shrink-0 text-accent"
                  aria-hidden="true"
                />
              )}
            </button>

            {/* Choose manually */}
            <button
              type="button"
              onClick={() => handleMethodSelect("manual")}
              className={`flex items-start gap-3 rounded-2xl border-2 p-4 text-left transition-colors ${
                locationMethod === "manual"
                  ? "border-accent bg-accent/5"
                  : "border-border bg-surface hover:border-border-strong"
              }`}
            >
              <span
                className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-full ${
                  locationMethod === "manual" ? "bg-accent/10" : "bg-muted/10"
                }`}
              >
                <MagnifyingGlass
                  size={20}
                  weight={locationMethod === "manual" ? "bold" : "regular"}
                  className={
                    locationMethod === "manual" ? "text-accent" : "text-muted"
                  }
                  aria-hidden="true"
                />
              </span>
              <div className="flex-1">
                <span className="block text-sm font-bold text-foreground">
                  Choose manually
                </span>
                <span className="mt-0.5 block text-xs text-muted">
                  Search for a city, area or address.
                </span>
              </div>
              {locationMethod === "manual" && (
                <CheckCircle
                  size={20}
                  weight="fill"
                  className="shrink-0 text-accent"
                  aria-hidden="true"
                />
              )}
            </button>
          </div>
        </div>

        {/* Current location status */}
        {locationMethod === "current" && (
          <div className="rounded-2xl border border-border bg-surface p-4">
            {geoState.status === "requesting" && (
              <div className="flex items-center gap-3">
                <div className="h-5 w-5 animate-spin rounded-full border-2 border-accent border-t-transparent" />
                <span className="text-sm text-muted">
                  Detecting your location...
                </span>
              </div>
            )}
            {geoState.status === "success" && location && (
              <div className="flex items-start gap-3">
                <MapPin
                  size={20}
                  weight="fill"
                  className="mt-0.5 shrink-0 text-accent"
                  aria-hidden="true"
                />
                <div>
                  <p className="text-sm font-medium text-foreground">
                    {locationDisplay || "Location detected"}
                  </p>
                  <p className="mt-0.5 text-xs text-muted">
                    We&apos;ll use your current location to show your listing to
                    nearby shoppers. You can change this anytime.
                  </p>
                </div>
              </div>
            )}
            {geoState.status === "error" && (
              <div className="flex items-start gap-3">
                <Warning
                  size={20}
                  weight="fill"
                  className="mt-0.5 shrink-0 text-danger"
                  aria-hidden="true"
                />
                <div>
                  <p className="text-sm font-medium text-danger">
                    {geoState.message}
                  </p>
                  <button
                    type="button"
                    onClick={() => handleMethodSelect("manual")}
                    className="mt-2 text-sm font-medium text-accent hover:underline"
                  >
                    Choose location manually instead
                  </button>
                </div>
              </div>
            )}
            {geoState.status === "idle" && (
              <p className="text-sm text-muted">
                Click &quot;Use my current location&quot; to detect your
                location.
              </p>
            )}
          </div>
        )}

        {/* Manual search */}
        {locationMethod === "manual" && (
          <div>
            <label
              htmlFor="location-search"
              className="block text-sm font-semibold text-foreground"
            >
              Search location
            </label>
            <div className="relative mt-2">
              <MagnifyingGlass
                size={18}
                className="absolute left-4 top-1/2 -translate-y-1/2 text-muted"
                aria-hidden="true"
              />
              <input
                id="location-search"
                type="text"
                placeholder="Search for a city, area or address"
                value={searchQuery}
                onChange={(e: ChangeEvent<HTMLInputElement>) =>
                  handleSearch(e.target.value)
                }
                className="h-12 w-full rounded-xl border border-border bg-surface pl-11 pr-4 text-sm text-foreground placeholder:text-muted transition-colors focus:border-accent focus:outline-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
              />
              {isSearching && (
                <div className="absolute right-4 top-1/2 -translate-y-1/2">
                  <div className="h-4 w-4 animate-spin rounded-full border-2 border-accent border-t-transparent" />
                </div>
              )}
            </div>

            {/* Search results */}
            {searchResults.length > 0 && (
              <ul className="mt-2 max-h-60 overflow-y-auto rounded-xl border border-border bg-surface">
                {searchResults.map((result, index) => (
                  <li key={index}>
                    <button
                      type="button"
                      onClick={() => handleSelectSearchResult(result)}
                      className="flex w-full items-start gap-3 px-4 py-3 text-left transition-colors hover:bg-muted/5 focus:bg-muted/5 focus:outline-none"
                    >
                      <MapPin
                        size={18}
                        className="mt-0.5 shrink-0 text-muted"
                        aria-hidden="true"
                      />
                      <span className="text-sm text-foreground line-clamp-2">
                        {result.displayName}
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            )}

            {/* Selected location display */}
            {location && !searchQuery && (
              <div className="mt-4 flex items-start gap-3 rounded-xl border border-accent/30 bg-accent/5 p-4">
                <MapPin
                  size={20}
                  weight="fill"
                  className="mt-0.5 shrink-0 text-accent"
                  aria-hidden="true"
                />
                <div>
                  <p className="text-sm font-medium text-foreground">
                    {locationDisplay}
                  </p>
                  <p className="mt-0.5 text-xs text-muted">
                    Your listing will appear to shoppers near this location.
                  </p>
                </div>
              </div>
            )}
          </div>
        )}

        {locationError && (
          <p className="text-xs font-medium text-danger">{locationError}</p>
        )}

        {/* Discovery radius */}
        <div>
          <label className="block text-sm font-semibold text-foreground">
            Discovery radius
          </label>
          <p className="mt-1 text-xs text-muted">
            Choose how far from this location your listing should appear.
          </p>
          <div className="mt-3 grid grid-cols-3 gap-2 sm:grid-cols-6">
            {RADIUS_OPTIONS.map((option) => (
              <button
                key={option.label}
                type="button"
                onClick={() => {
                  setDiscoveryRadiusKm(option.value);
                  setTouched((t) => ({ ...t, radius: true }));
                }}
                className={`rounded-full border-2 px-3 py-2.5 text-sm font-medium transition-colors ${
                  discoveryRadiusKm === option.value
                    ? "border-accent bg-accent text-accent-foreground"
                    : "border-border bg-surface text-foreground hover:border-border-strong"
                }`}
              >
                {option.label}
              </button>
            ))}
          </div>
          {radiusError && (
            <p className="mt-2 text-xs font-medium text-danger">{radiusError}</p>
          )}
        </div>
      </div>
    </ListingWizardShell>
  );
}

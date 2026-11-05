/**
 * Shared geocoding helpers — OpenStreetMap Nominatim.
 * Used by the listing-creation location step and the shopper's
 * "Set location" picker (Window Shop More menu / search filters).
 */

const NOMINATIM_BASE = "https://nominatim.openstreetmap.org";
const USER_AGENT = "LOOP-NEARA/1.0";

/** Public geocoded address fields — null when Nominatim has no value. */
export interface GeocodedAddress {
  addressLine: string | null;
  city: string | null;
  state: string | null;
  country: string | null;
}

export interface GeoSearchResult extends GeocodedAddress {
  displayName: string;
  lat: number;
  lon: number;
}

interface NominatimAddress {
  city?: string;
  town?: string;
  village?: string;
  municipality?: string;
  state?: string;
  country?: string;
}

/** Reverse geocode coordinates to address info. Empty object on failure. */
export async function reverseGeocode(
  lat: number,
  lng: number,
): Promise<GeocodedAddress> {
  try {
    const response = await fetch(
      `${NOMINATIM_BASE}/reverse?format=json&lat=${lat}&lon=${lng}&addressdetails=1`,
      { headers: { "User-Agent": USER_AGENT } },
    );
    if (!response.ok) {
      return { addressLine: null, city: null, state: null, country: null };
    }
    const data = (await response.json()) as {
      display_name?: string;
      address?: NominatimAddress;
    };
    const address = data.address ?? {};
    return {
      addressLine:
        data.display_name?.split(",").slice(0, 2).join(",") || null,
      city:
        address.city ||
        address.town ||
        address.village ||
        address.municipality ||
        null,
      state: address.state || null,
      country: address.country || null,
    };
  } catch {
    return { addressLine: null, city: null, state: null, country: null };
  }
}

/** Forward search for locations by query — top 5 matches. */
export async function searchLocations(query: string): Promise<GeoSearchResult[]> {
  if (!query.trim()) return [];
  try {
    const response = await fetch(
      `${NOMINATIM_BASE}/search?format=json&q=${encodeURIComponent(query)}&addressdetails=1&limit=5`,
      { headers: { "User-Agent": USER_AGENT } },
    );
    if (!response.ok) return [];
    const data = (await response.json()) as {
      display_name: string;
      lat: string;
      lon: string;
      address?: NominatimAddress;
    }[];
    return data.map((item) => ({
      displayName: item.display_name,
      lat: parseFloat(item.lat),
      lon: parseFloat(item.lon),
      addressLine: null,
      city:
        item.address?.city ||
        item.address?.town ||
        item.address?.village ||
        null,
      state: item.address?.state || null,
      country: item.address?.country || null,
    }));
  } catch {
    return [];
  }
}

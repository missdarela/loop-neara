import { WindowShopFeed } from "@/components/feed/WindowShopFeed";
import { getUnifiedFeed, type UnifiedFeedPage } from "@/lib/creators-api";

// The feed changes constantly — never serve a build-time snapshot.
export const dynamic = "force-dynamic";

/**
 * `/` is the Window Shop — the primary anonymous-safe discovery surface.
 * The first feed page is fetched server-side so video cards render
 * immediately; the client component continues cursor pagination.
 *
 * `?lat&lng&radiusKm` set a shopper location window (the More menu's
 * "Set location" writes them); when present the feed opens on the
 * Nearby tab already filtered.
 */
export default async function Home({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const params = await searchParams;

  const lat = Number(params.lat);
  const lng = Number(params.lng);
  const radiusKm = Number(params.radiusKm);
  const geo =
    params.lat !== undefined &&
    params.lng !== undefined &&
    params.radiusKm !== undefined &&
    Number.isFinite(lat) &&
    Number.isFinite(lng) &&
    Number.isFinite(radiusKm) &&
    radiusKm > 0
      ? { lat, lng, radiusKm }
      : null;

  let initialPage: UnifiedFeedPage | null = null;
  let initialError: string | null = null;
  try {
    initialPage = await getUnifiedFeed({ limit: 10, ...(geo ?? {}) });
  } catch {
    initialError =
      "We couldn't reach the shop right now. Check your connection and try again.";
  }

  return (
    <WindowShopFeed
      // A new location window means a different feed — remount so tab,
      // pagination and loaded cards reset instead of mixing states.
      key={geo ? `${geo.lat},${geo.lng},${geo.radiusKm}` : "all"}
      initialPage={initialPage}
      initialError={initialError}
      initialGeo={geo}
    />
  );
}

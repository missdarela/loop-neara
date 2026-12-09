import { WindowShopFeed } from "@/components/feed/WindowShopFeed";
import { getUnifiedFeed, type UnifiedFeedPage } from "@/lib/creators-api";

// The feed changes constantly — never serve a build-time snapshot.
export const dynamic = "force-dynamic";

/**
 * `/` is the Window Shop — the primary anonymous-safe discovery surface.
 * The first feed page is fetched server-side so video cards render
 * immediately; the client component continues cursor pagination.
 *
 * Window Shop is deliberately cross-location: the initial fetch never
 * carries geo. Legacy `?lat&lng&radiusKm` / `?states` links are parsed
 * into an initial Nearby area so shared links still land the shopper
 * on the Nearby tab — they never persist over a saved preference.
 *
 * `?tab=nearby` / `?tab=following` deep links (the More menu, shared
 * links) open the matching feed tab. Only the discovery tabs are
 * allowed — other values are ignored.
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
  const states = typeof params.states === "string" ? params.states : null;

  const tabParam =
    params.tab === "nearby" || params.tab === "following"
      ? params.tab
      : null;

  let initialPage: UnifiedFeedPage | null = null;
  let initialError: string | null = null;
  try {
    initialPage = await getUnifiedFeed({ limit: 10 });
  } catch {
    initialError =
      "We couldn't reach the shop right now. Check your connection and try again.";
  }

  return (
    <WindowShopFeed
      // A shared area or tab link means a different starting context —
      // remount so tab, pagination and loaded cards reset cleanly.
      key={`${geo ? `${geo.lat},${geo.lng},${geo.radiusKm}` : states ?? "all"}:${tabParam ?? ""}`}
      initialPage={initialPage}
      initialError={initialError}
      initialGeo={geo}
      initialStates={states}
      initialTab={tabParam}
    />
  );
}

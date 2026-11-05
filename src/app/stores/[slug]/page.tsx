import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { ApiError } from "@/lib/api";
import { getStore, getStoreListings } from "@/lib/stores-api";
import type { FeedPage } from "@/lib/discovery-api";
import { StorePage } from "@/components/stores/StorePage";

// Store content changes constantly — never serve a build-time snapshot.
export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Store",
  description: "Browse this store's products and services on LOOP NEARA.",
};

/**
 * `/stores/[slug]` — public store page, anonymous-safe.
 * The profile and first listings page arrive server-fetched; unknown
 * or non-public stores (inactive vendor) answer 404 via notFound().
 */
export default async function StoreRoute({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;

  let store;
  try {
    ({ store } = await getStore(slug));
  } catch (error) {
    if (error instanceof ApiError && error.status === 404) notFound();
    return (
      <StorePage slug={slug} initialStore={null} initialListings={null} />
    );
  }

  let initialListings: FeedPage | null = null;
  try {
    initialListings = await getStoreListings(slug, { limit: 12 });
  } catch {
    // The profile is the primary content — list fetch failures are
    // recoverable inside the page (store's own error/retry state).
  }

  return (
    <StorePage
      slug={slug}
      initialStore={store}
      initialListings={initialListings}
    />
  );
}

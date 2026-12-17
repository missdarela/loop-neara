"use client";

/**
 * "From This Store" panel tab (Phase 1B) — other listings from the
 * current item's store via the real GET /listings/:slug/related
 * endpoint. The viewed listing is excluded (the endpoint already does
 * this; we filter defensively too).
 *
 * - Lazy: fetches only while mounted, cached per store slug for the
 *   session so scrolling items from the same store doesn't refetch.
 * - Creator posts / non-listing items get a graceful empty state —
 *   the tab stays visible (the panel always shows all three tabs).
 * - Stale responses can't overwrite a newer item: results are keyed
 *   by slug and a cancelled flag drops out-of-order resolutions.
 */

import { useEffect, useRef, useState, type ReactNode } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ChatCircle, Storefront } from "@phosphor-icons/react";
import {
  getRelatedListings,
  type FeedCard,
} from "@/lib/discovery-api";
import {
  listingPriceText,
  relatedListingsSlug,
} from "@/lib/discovery-panel";
import type { UnifiedFeedItem } from "@/lib/creators-api";
import { getStoredToken } from "@/lib/token-storage";
import { AuthPromptSheet } from "@/components/auth/AuthPromptSheet";

type Result =
  | { slug: string; status: "loading" }
  | { slug: string; status: "error" }
  | { slug: string; status: "ready"; items: FeedCard[] };

const RELATED_LIMIT = 6;

export function FromThisStorePanel({
  item,
}: {
  item: UnifiedFeedItem | undefined;
}) {
  const router = useRouter();
  const [chatAuthTarget, setChatAuthTarget] = useState<string | null>(null);
  const target = relatedListingsSlug(item);
  const slug = target?.slug ?? null;
  const currentId = target?.listingId ?? null;

  // Session cache — store slug → related listings (already excludes the
  // viewed listing). Errors are never cached so a retry is possible.
  const cacheRef = useRef(new Map<string, FeedCard[]>());
  const [result, setResult] = useState<Result | null>(null);

  useEffect(() => {
    if (!slug) return;
    const cached = cacheRef.current.get(slug);
    if (cached) {
      queueMicrotask(() =>
        setResult({ slug, status: "ready", items: cached }),
      );
      return;
    }
    let cancelled = false;
    queueMicrotask(() => setResult({ slug, status: "loading" }));
    getRelatedListings(slug, { limit: RELATED_LIMIT })
      .then((page) => {
        // Defensive exclusion — the endpoint already omits the viewed
        // listing, but never trust a payload blindly.
        const items = page.items.filter((it) => it.id !== currentId);
        cacheRef.current.set(slug, items);
        if (!cancelled) setResult({ slug, status: "ready", items });
      })
      .catch(() => {
        if (!cancelled) setResult({ slug, status: "error" });
      });
    return () => {
      cancelled = true;
    };
    // currentId only matters for the defensive filter; slug drives fetches.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [slug]);

  // No associated store — creator posts and malformed items.
  if (!target) {
    return (
      <PanelEmpty
        icon={<Storefront size={28} weight="duotone" />}
        title="No store linked"
        body="This post isn't connected to a store, so there are no related listings to show."
      />
    );
  }

  // Only trust a result that belongs to the current slug — anything
  // else is a stale response still in flight.
  const current = result && result.slug === slug ? result : null;

  if (!current || current.status === "loading") {
    return (
      <div className="space-y-3 p-4" aria-busy="true" aria-label="Loading store listings">
        {Array.from({ length: 3 }).map((_, i) => (
          <div
            key={i}
            className="flex animate-pulse gap-3 rounded-xl border border-border p-2.5"
          >
            <div className="h-14 w-14 shrink-0 rounded-lg bg-surface-muted" />
            <div className="flex-1 space-y-2 py-1">
              <div className="h-3 w-3/4 rounded bg-surface-muted" />
              <div className="h-2.5 w-1/2 rounded bg-surface-muted" />
            </div>
          </div>
        ))}
      </div>
    );
  }

  if (current.status === "error") {
    return (
      <PanelEmpty
        icon={<Storefront size={28} weight="duotone" />}
        title="Couldn't load this store"
        body="Something went wrong fetching related listings. Try again in a moment."
      />
    );
  }

  const rows = current.items.filter((it) => it.id !== currentId);
  if (rows.length === 0) {
    return (
      <PanelEmpty
        icon={<Storefront size={28} weight="duotone" />}
        title="Nothing else from this store"
        body="This is the only listing right now. Check back as the store adds more."
      />
    );
  }

  return (
    <ul className="space-y-2 p-4">
      {rows.map((card) => {
        const price = listingPriceText(card);
        const thumb = card.video?.thumbnailUrl ?? card.images[0]?.url ?? card.store.logoUrl;
        return (
          <li key={card.id} className="rounded-xl border border-border p-2.5 transition-colors hover:bg-surface-muted">
            <Link
              href={`/listings/${card.slug}`}
              className="flex gap-3"
            >
              <span className="relative h-14 w-14 shrink-0 overflow-hidden rounded-lg bg-surface-muted">
                {thumb ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={thumb}
                    alt=""
                    className="h-full w-full object-cover"
                    loading="lazy"
                  />
                ) : (
                  <Storefront
                    size={20}
                    className="absolute inset-0 m-auto text-muted"
                  />
                )}
              </span>
              <span className="min-w-0 flex-1">
                <span className="block truncate text-sm font-semibold text-foreground">
                  {card.title}
                </span>
                <span className="mt-0.5 block truncate text-xs text-muted">
                  {card.store.name}
                  {price ? ` · ${price}` : ""}
                </span>
              </span>
            </Link>
            {/* Action row — Visit Store + Chat Vendor */}
            <div className="mt-2 flex items-center gap-1.5">
              <Link
                href={`/stores/${card.store.slug}`}
                className="inline-flex items-center gap-1 rounded-full bg-surface-muted px-2.5 py-1 text-[11px] font-semibold text-foreground transition-colors hover:bg-border"
              >
                <Storefront size={12} />
                Visit Store
              </Link>
              {card.store.canMessage && (
                <button
                  type="button"
                  onClick={() => {
                    const href = `/messages/new?storeId=${encodeURIComponent(card.store.id)}&listingId=${encodeURIComponent(card.id)}`;
                    if (!getStoredToken()) {
                      setChatAuthTarget(href);
                      return;
                    }
                    router.push(href);
                  }}
                  className="inline-flex items-center gap-1 rounded-full bg-accent/10 px-2.5 py-1 text-[11px] font-semibold text-accent transition-colors hover:bg-accent/20"
                >
                  <ChatCircle size={12} weight="fill" />
                  Chat
                </button>
              )}
            </div>
          </li>
        );
      })}
      <AuthPromptSheet
        open={chatAuthTarget !== null}
        onClose={() => setChatAuthTarget(null)}
        action="message this shop"
        next={chatAuthTarget ?? undefined}
      />
    </ul>
  );
}

function PanelEmpty({
  icon,
  title,
  body,
}: {
  icon: ReactNode;
  title: string;
  body: string;
}) {
  return (
    <div className="flex flex-col items-center gap-2 px-6 py-12 text-center">
      <span className="text-muted">{icon}</span>
      <p className="text-sm font-semibold text-foreground">{title}</p>
      <p className="text-xs text-muted">{body}</p>
    </div>
  );
}

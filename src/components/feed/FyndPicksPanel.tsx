"use client";

/**
 * Fynd Picks body (context-aware discovery) — renders the picks request
 * built by buildPicksRequest() for the active feed tab.
 *
 * - Fetches lazily per request key with a session cache, so paging
 *   back through already-seen categories/areas doesn't refetch.
 * - Stale protection: results are keyed by request.key and a cancelled
 *   flag drops out-of-order resolutions — a slow response for a
 *   previous item can never overwrite the current one.
 * - The current theatre item is excluded at render time (toPicks), so
 *   cache entries stay item-agnostic.
 * - Rows are plain links — picking one navigates away; playback is
 *   never touched by panel refreshes.
 */

import { useEffect, useRef, useState, type ReactNode } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ChatCircle, Sparkle, Storefront } from "@phosphor-icons/react";
import type { UnifiedFeedItem } from "@/lib/creators-api";
import type { StoreCard } from "@/lib/stores-api";
import { getUnifiedFeed, getFollowingFeed } from "@/lib/creators-api";
import { getStores } from "@/lib/stores-api";
import {
  feedItemStoreName,
  feedItemThumb,
  feedItemTitle,
  listingPriceText,
} from "@/lib/discovery-panel";
import {
  pickHref,
  storePickHref,
  toPicks,
  toStorePicks,
  type PicksRequest,
} from "@/lib/fynd-picks";
import { itemKey } from "@/lib/unified-feed";
import { getStoredToken } from "@/lib/token-storage";
import { AuthPromptSheet } from "@/components/auth/AuthPromptSheet";

type Cached =
  | { key: string; status: "loading" }
  | { key: string; status: "error" }
  | { key: string; status: "ready"; items: UnifiedFeedItem[] }
  | { key: string; status: "readyStores"; items: StoreCard[] };

export function FyndPicksPanel({ request }: { request: PicksRequest }) {
  const cacheRef = useRef(
    new Map<
      string,
      UnifiedFeedItem[] | StoreCard[]
    >(),
  );
  const [result, setResult] = useState<Cached | null>(null);

  useEffect(() => {
    if (request.type !== "fetch") return;
    const { key, source } = request;
    const cached = cacheRef.current.get(key);
    if (cached) {
      queueMicrotask(() =>
        setResult(
          source === "stores"
            ? { key, status: "readyStores", items: cached as StoreCard[] }
            : { key, status: "ready", items: cached as UnifiedFeedItem[] },
        ),
      );
      return;
    }
    let cancelled = false;
    queueMicrotask(() => setResult({ key, status: "loading" }));
    const promise =
      source === "stores"
        ? getStores(request.stores ?? {}).then((p) => p.items)
        : source === "following"
          ? getFollowingFeed(request.unified ?? {}).then((p) => p.items)
          : getUnifiedFeed(request.unified ?? {}).then((p) => p.items);
    promise
      .then((items) => {
        cacheRef.current.set(key, items);
        if (cancelled) return;
        setResult(
          source === "stores"
            ? { key, status: "readyStores", items: items as StoreCard[] }
            : { key, status: "ready", items: items as UnifiedFeedItem[] },
        );
      })
      .catch(() => {
        if (!cancelled) setResult({ key, status: "error" });
      });
    return () => {
      cancelled = true;
    };
    // request is rebuilt per render but `key` captures everything the
    // fetch depends on; params ride along inside the same key.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [request.type === "fetch" ? request.key : null]);

  if (request.type === "empty") {
    return <PicksEmpty icon={<Sparkle size={28} weight="duotone" />} title={request.title} body={request.body} />;
  }

  // Only trust a result belonging to the current request — anything
  // else is a stale response still in flight.
  const current = result && result.key === request.key ? result : null;

  return (
    <div className="p-4">
      <p className="mb-3 text-[11px] font-semibold uppercase tracking-[0.18em] text-muted">
        {request.reason}
      </p>
      {!current || current.status === "loading" ? (
        <div
          className="grid grid-cols-2 gap-2"
          aria-busy="true"
          aria-label="Loading picks"
        >
          {Array.from({ length: 4 }).map((_, i) => (
            <div
              key={i}
              className="animate-pulse overflow-hidden rounded-xl border border-border"
            >
              <div className="aspect-square w-full bg-surface-muted" />
              <div className="space-y-1.5 p-2">
                <div className="h-3 w-4/5 rounded bg-surface-muted" />
                <div className="h-2.5 w-3/5 rounded bg-surface-muted" />
              </div>
            </div>
          ))}
        </div>
      ) : current.status === "error" ? (
        <PicksEmpty
          icon={<Sparkle size={28} weight="duotone" />}
          title="Couldn't load picks"
          body="Something went wrong fetching suggestions. Try again in a moment."
        />
      ) : current.status === "readyStores" ? (
        <StoreRows stores={toStorePicks(current.items)} />
      ) : (
        <ItemRows
          items={toPicks(current.items, request.excludeKey)}
          emptyTitle={request.emptyTitle}
          emptyBody={request.emptyBody}
        />
      )}
    </div>
  );
}

function ItemRows({
  items,
  emptyTitle,
  emptyBody,
}: {
  items: UnifiedFeedItem[];
  emptyTitle: string;
  emptyBody: string;
}) {
  const router = useRouter();
  const [chatAuthTarget, setChatAuthTarget] = useState<string | null>(null);
  if (items.length === 0) {
    return <PicksEmpty icon={<Sparkle size={28} weight="duotone" />} title={emptyTitle} body={emptyBody} />;
  }
  return (
    <ul className="grid grid-cols-2 gap-2">
      {items.map((item) => {
        const thumb = feedItemThumb(item);
        const store = feedItemStoreName(item);
        const price =
          item.kind === "listing" ? listingPriceText(item.card) : null;
        const storeId = item.kind === "listing" ? item.card.store.id : null;
        const canMessage = item.kind === "listing" ? item.card.store.canMessage : false;
        const listingId = item.kind === "listing" ? item.card.id : null;
        const storeSlug = item.kind === "listing" ? item.card.store.slug : null;
        const messageHref =
          storeId && listingId
            ? `/messages/new?storeId=${encodeURIComponent(storeId)}&listingId=${encodeURIComponent(listingId)}`
            : null;
        const handleChat = () => {
          if (!messageHref) return;
          if (!getStoredToken()) {
            setChatAuthTarget(messageHref);
            return;
          }
          router.push(messageHref);
        };
        return (
          <li
            key={itemKey(item)}
            className="overflow-hidden rounded-xl border border-border transition-colors hover:bg-surface-muted"
          >
            <Link href={pickHref(item)} className="block">
              <span className="relative block aspect-square w-full bg-surface-muted">
                {thumb ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={thumb}
                    alt=""
                    className="h-full w-full object-cover"
                    loading="lazy"
                  />
                ) : (
                  <Sparkle
                    size={24}
                    className="absolute inset-0 m-auto text-muted"
                  />
                )}
              </span>
              <span className="block p-2">
                <span className="line-clamp-2 block text-xs font-semibold leading-snug text-foreground">
                  {feedItemTitle(item)}
                </span>
                <span className="mt-1 block truncate text-[11px] text-muted">
                  {[price, store].filter(Boolean).join(" · ")}
                </span>
              </span>
            </Link>
            {/* Action row — Visit Store + Chat Vendor (the tile itself
                already links to the listing detail). */}
            {item.kind === "listing" && (storeSlug || canMessage) && (
              <div className="flex items-center gap-1 px-2 pb-2">
                {storeSlug && (
                  <Link
                    href={`/stores/${storeSlug}`}
                    className="inline-flex items-center gap-1 rounded-full bg-surface-muted px-2 py-1 text-[10px] font-semibold text-foreground transition-colors hover:bg-border"
                  >
                    <Storefront size={11} />
                    Visit Store
                  </Link>
                )}
                {canMessage && (
                  <button
                    type="button"
                    onClick={handleChat}
                    className="inline-flex items-center gap-1 rounded-full bg-accent/10 px-2 py-1 text-[10px] font-semibold text-accent transition-colors hover:bg-accent/20"
                  >
                    <ChatCircle size={11} weight="fill" />
                    Chat
                  </button>
                )}
              </div>
            )}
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

function StoreRows({ stores }: { stores: StoreCard[] }) {
  if (stores.length === 0) {
    return (
      <PicksEmpty
        icon={<Storefront size={28} weight="duotone" />}
        title="No more stores to show"
        body="Check back as more stores join FYND."
      />
    );
  }
  return (
    <ul className="space-y-2">
      {stores.map((store) => {
        const meta = [
          store.location?.city ?? store.location?.state,
          store.listingCount > 0
            ? `${store.listingCount} listing${store.listingCount === 1 ? "" : "s"}`
            : null,
        ]
          .filter(Boolean)
          .join(" · ");
        return (
          <li key={store.id}>
            <Link
              href={storePickHref(store)}
              className="flex gap-3 rounded-xl border border-border p-2.5 transition-colors hover:bg-surface-muted"
            >
              <span className="relative h-14 w-14 shrink-0 overflow-hidden rounded-lg bg-surface-muted">
                {store.logoUrl ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={store.logoUrl}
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
                  {store.name}
                </span>
                {meta && (
                  <span className="mt-0.5 block truncate text-xs text-muted">
                    {meta}
                  </span>
                )}
              </span>
            </Link>
          </li>
        );
      })}
    </ul>
  );
}

function PicksEmpty({
  icon,
  title,
  body,
}: {
  icon: ReactNode;
  title: string;
  body: string;
}) {
  return (
    <div className="px-4 pb-4">
      <p className="mb-3 text-[11px] font-semibold uppercase tracking-[0.18em] text-muted">
        Fynd Picks
      </p>
      <div className="flex flex-col items-center gap-2 py-10 text-center">
        <span className="text-muted">{icon}</span>
        <p className="text-sm font-semibold text-foreground">{title}</p>
        <p className="text-xs text-muted">{body}</p>
      </div>
    </div>
  );
}

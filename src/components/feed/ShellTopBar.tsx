"use client";

/**
 * Window Shop shell top bar (desktop ≥lg) — replaces the global
 * SiteHeader inside the feed route. Contents, per the desktop design:
 *
 *   search field → submits to /search?q= (the existing search page;
 *                    no duplicated autocomplete)
 *   area chip    → LocationPickerDialog (place + radius = the
 *                  reference's location + distance controls)
 *   Create Post  → /creator/new (authenticated only)
 *   ThemeToggle · NotificationBell · SiteMenu (profile/account menu)
 *
 * Anonymous visitors get Log in / Sign up instead of the creator/auth
 * controls — the signup entry the hidden global chrome used to carry.
 */

import { useState, type FormEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { MagnifyingGlass, MapPin, Plus } from "@phosphor-icons/react";
import { useAuth } from "@/components/auth/AuthContext";
import { NotificationBell } from "@/components/notifications/NotificationBell";
import { SiteMenu } from "@/components/SiteMenu";
import { ThemeToggle } from "@/components/theme/ThemeToggle";
import { areaLabel, type NearbyArea } from "@/lib/nearby-area";
import { FOCUS_RING } from "@/components/ui/focus-ring";

export function ShellTopBar({
  area,
  onOpenLocation,
}: {
  /** Shopper's Nearby area — drives the location/distance chip. */
  area: NearbyArea | null;
  onOpenLocation: () => void;
}) {
  const router = useRouter();
  const { status } = useAuth();
  const isAuthed = status === "authenticated";
  const [query, setQuery] = useState("");

  const submitSearch = (e: FormEvent) => {
    e.preventDefault();
    const q = query.trim();
    router.push(q ? `/search?q=${encodeURIComponent(q)}` : "/search");
  };

  return (
    <div className="flex shrink-0 items-center gap-3 border-b border-border px-4 py-2.5 xl:px-6">
      {/* Search → dedicated /search page. */}
      <form
        onSubmit={submitSearch}
        role="search"
        className="relative min-w-0 flex-1 sm:max-w-md"
      >
        <MagnifyingGlass
          size={16}
          weight="bold"
          aria-hidden
          className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-muted"
        />
        <input
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Search products, stores, creators…"
          aria-label="Search"
          className="h-9 w-full rounded-full border border-border bg-surface-muted pl-10 pr-4 text-sm text-foreground placeholder:text-muted focus:border-border-strong focus:outline-none"
        />
      </form>

      {/* Location + distance — opens the shared Nearby area picker. */}
      <button
        type="button"
        onClick={onOpenLocation}
        aria-label={
          area ? `Search area: ${areaLabel(area)}` : "Set location"
        }
        aria-haspopup="dialog"
        className={`inline-flex max-w-52 shrink-0 items-center gap-1.5 rounded-full px-3.5 py-1.5 text-sm font-semibold transition-colors ${
          area
            ? "bg-accent text-accent-foreground"
            : "bg-surface-muted text-muted hover:text-foreground"
        }`}
      >
        <MapPin size={15} weight={area ? "fill" : "regular"} aria-hidden />
        <span className="truncate">{areaLabel(area)}</span>
      </button>

      <div className="ml-auto flex shrink-0 items-center gap-2">
        {isAuthed ? (
          <>
            <Link
              href="/creator/new"
              className={`inline-flex items-center gap-1.5 rounded-full bg-accent px-3.5 py-1.5 text-sm font-semibold text-accent-foreground transition-colors hover:bg-accent-hover ${FOCUS_RING}`}
            >
              <Plus size={15} weight="bold" aria-hidden />
              Create Post
            </Link>
            <ThemeToggle />
            <NotificationBell />
            <SiteMenu />
          </>
        ) : (
          <>
            <ThemeToggle />
            <SiteMenu />
            <Link
              href="/login"
              className="whitespace-nowrap text-sm text-foreground hover:text-accent"
            >
              Log in
            </Link>
            <Link
              href="/register"
              className={`whitespace-nowrap rounded-md bg-accent px-3 py-1.5 text-sm font-semibold text-accent-foreground transition-colors hover:bg-accent-hover ${FOCUS_RING}`}
            >
              Sign up
            </Link>
          </>
        )}
      </div>
    </div>
  );
}

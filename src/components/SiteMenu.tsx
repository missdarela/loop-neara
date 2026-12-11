"use client";

/**
 * Header "More" menu — three-dot button with a compact popover.
 *
 * Kept deliberately small: only items that do something real. There is
 * no feed-preferences persistence, no reporting backend and no About
 * page yet, so those items are omitted rather than faked.
 */

import { useEffect, useRef, useState, type KeyboardEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  BookmarkSimple,
  ChatCircle,
  Compass,
  DotsThreeVertical,
  FilmSlate,
  FlagBanner,
  MapPin,
  SignOut,
  Storefront,
  UserCircle,
  Users,
} from "@phosphor-icons/react";
import { ApiError } from "@/lib/api";
import { getMyCreatorProfile } from "@/lib/creators-api";
import { getMyVendor } from "@/lib/vendors";
import { getStoredToken } from "@/lib/token-storage";
import { useAuth } from "./auth/AuthContext";
import { LocationPickerDialog } from "./LocationPickerDialog";
import { useTheme } from "./theme/ThemeProvider";

const ITEM_CLASS =
  "flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-left text-sm text-foreground transition-colors hover:bg-surface-muted focus-visible:bg-surface-muted focus-visible:outline-none";

export function SiteMenu() {
  useTheme(); // keep ThemeProvider subscription alive (ThemeToggle uses it in the header)
  const { status, user, logout } = useAuth();
  const router = useRouter();
  const isAuthenticated = status === "authenticated" && user !== null;
  const [open, setOpen] = useState(false);
  const [locationOpen, setLocationOpen] = useState(false);
  const [isVendor, setIsVendor] = useState<boolean | null>(null);
  const [isCreator, setIsCreator] = useState<boolean | null>(null);
  const rootRef = useRef<HTMLDivElement>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);

  // Resolve vendor and creator capabilities lazily — only when the menu
  // opens, so shoppers never pay for the extra requests. A 404 means the
  // capability is absent; any other failure is treated as present (the
  // target route guards itself) so a flaky request can't hide access.
  useEffect(() => {
    if (!open || !isAuthenticated) return;
    const token = getStoredToken();
    if (!token) return;
    let cancelled = false;
    const not404 = (e: unknown) =>
      !(e instanceof ApiError && e.status === 404);
    getMyVendor(token)
      .then(() => {
        if (!cancelled) setIsVendor(true);
      })
      .catch((e) => {
        if (!cancelled) setIsVendor(not404(e));
      });
    getMyCreatorProfile()
      .then(() => {
        if (!cancelled) setIsCreator(true);
      })
      .catch((e) => {
        if (!cancelled) setIsCreator(not404(e));
      });
    return () => {
      cancelled = true;
    };
  }, [open, isAuthenticated]);

  // Close on outside pointer and Escape.
  useEffect(() => {
    if (!open) return;
    const onPointerDown = (e: PointerEvent) => {
      if (rootRef.current && !rootRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    const onKey = (e: globalThis.KeyboardEvent) => {
      if (e.key === "Escape") {
        setOpen(false);
        buttonRef.current?.focus();
      }
    };
    document.addEventListener("pointerdown", onPointerDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("pointerdown", onPointerDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  // Arrow keys move between menu items (roving focus, WAI menu pattern).
  const onMenuKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    if (e.key !== "ArrowDown" && e.key !== "ArrowUp") return;
    e.preventDefault();
    const items = Array.from(
      rootRef.current?.querySelectorAll<HTMLElement>('[role="menuitem"]') ?? [],
    );
    const index = items.indexOf(document.activeElement as HTMLElement);
    const next =
      e.key === "ArrowDown"
        ? (index + 1) % items.length
        : (index - 1 + items.length) % items.length;
    items[next]?.focus();
  };

  return (
    <div ref={rootRef} className="relative">
      <button
        ref={buttonRef}
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-label="More options"
        aria-haspopup="menu"
        aria-expanded={open}
        className="flex h-9 w-9 items-center justify-center rounded-full border border-transparent bg-surface-muted text-foreground transition-colors hover:border-border-strong hover:text-accent focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
      >
        <DotsThreeVertical size={18} weight="bold" aria-hidden="true" />
      </button>

      {open && (
        <div
          role="menu"
          aria-label="More options"
          onKeyDown={onMenuKeyDown}
          className="absolute right-0 top-11 z-50 w-60 rounded-xl border border-border bg-surface p-1.5 shadow-xl"
        >
          {/* ── Authenticated user section ─────────────────────── */}
          {isAuthenticated && (
            <>
              {/* Identity row — not interactive, just informational */}
              <div className="flex items-center gap-3 px-3 py-2.5">
                <UserCircle
                  size={18}
                  weight="duotone"
                  className="shrink-0 text-accent"
                  aria-hidden="true"
                />
                <span
                  className="truncate text-sm font-medium text-foreground"
                  title={user!.email}
                >
                  {user!.email}
                </span>
              </div>

              <Link
                href="/messages"
                role="menuitem"
                className={ITEM_CLASS}
                onClick={() => setOpen(false)}
              >
                <ChatCircle size={18} className="shrink-0 text-muted" aria-hidden="true" />
                Messages
              </Link>

              <Link
                href="/account/saved"
                role="menuitem"
                className={ITEM_CLASS}
                onClick={() => setOpen(false)}
              >
                <BookmarkSimple size={18} className="shrink-0 text-muted" aria-hidden="true" />
                Saved
              </Link>

              {isVendor === true && (
                <Link
                  href="/dashboard"
                  role="menuitem"
                  className={ITEM_CLASS}
                  onClick={() => setOpen(false)}
                >
                  <Storefront size={18} className="shrink-0 text-muted" aria-hidden="true" />
                  Vendor Dashboard
                </Link>
              )}

              {isCreator === true && (
                <Link
                  href="/creator"
                  role="menuitem"
                  className={ITEM_CLASS}
                  onClick={() => setOpen(false)}
                >
                  <FilmSlate size={18} className="shrink-0 text-muted" aria-hidden="true" />
                  Creator Studio
                </Link>
              )}

              <Link
                href="/account"
                role="menuitem"
                className={ITEM_CLASS}
                onClick={() => setOpen(false)}
              >
                <UserCircle size={18} className="shrink-0 text-muted" aria-hidden="true" />
                Account
              </Link>

              <button
                type="button"
                role="menuitem"
                className={ITEM_CLASS}
                onClick={() => {
                  setOpen(false);
                  logout();
                  router.replace("/");
                }}
              >
                <SignOut size={18} className="shrink-0 text-muted" aria-hidden="true" />
                Log out
              </button>

              <hr className="my-1 border-border" />
            </>
          )}

          {/* ── Shared items ────────────────────────────────────── */}

          {/* Discovery shortcuts — deep links into the Window Shop feed
              tabs; no standalone routes exist for these. */}
          <Link
            href="/?tab=nearby"
            role="menuitem"
            className={ITEM_CLASS}
            onClick={() => setOpen(false)}
          >
            <Compass size={18} className="shrink-0 text-muted" aria-hidden="true" />
            Nearby
          </Link>

          {isAuthenticated && (
            <Link
              href="/?tab=following"
              role="menuitem"
              className={ITEM_CLASS}
              onClick={() => setOpen(false)}
            >
              <Users size={18} className="shrink-0 text-muted" aria-hidden="true" />
              Following
            </Link>
          )}

          <button
            type="button"
            role="menuitem"
            className={ITEM_CLASS}
            onClick={() => {
              setOpen(false);
              setLocationOpen(true);
            }}
          >
            <MapPin size={18} className="shrink-0 text-muted" aria-hidden="true" />
            Set location
          </button>

          <Link
            href="/sell"
            role="menuitem"
            className={ITEM_CLASS}
            onClick={() => setOpen(false)}
          >
            <FlagBanner size={18} className="shrink-0 text-muted" aria-hidden="true" />
            Sell on FYND
          </Link>
        </div>
      )}

      <LocationPickerDialog
        open={locationOpen}
        onClose={() => setLocationOpen(false)}
      />
    </div>
  );
}

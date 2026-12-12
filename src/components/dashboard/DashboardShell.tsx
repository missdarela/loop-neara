"use client";

/**
 * Vendor dashboard chrome — top bar with store switcher + "Switch to
 * Shopping", and a nav that collapses to a horizontal strip on mobile.
 * All links stay inside the same authenticated session — switching
 * experiences is navigation only, never a logout.
 */

import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  ArrowLeft,
  ChatCircle,
  GearSix,
  House,
  Star,
  Storefront,
  Tag,
  UserCircle,
} from "@phosphor-icons/react";
import { FyndSymbol } from "../brand/FyndSymbol";
import { useVendorDashboard } from "./VendorDashboardContext";
import { VendorStatusBanner } from "./VendorStatusBanner";

const NAV_ITEMS = [
  { href: "/dashboard", label: "Overview", icon: House, exact: true },
  { href: "/dashboard/stores", label: "Stores", icon: Storefront },
  { href: "/dashboard/listings", label: "Listings", icon: Tag },
  { href: "/dashboard/reviews", label: "Reviews", icon: Star },
  { href: "/dashboard/messages", label: "Messages", icon: ChatCircle },
  { href: "/dashboard/profile", label: "Profile", icon: UserCircle },
  { href: "/dashboard/settings", label: "Settings", icon: GearSix },
] as const;

function isActive(pathname: string, href: string, exact?: boolean): boolean {
  if (exact) return pathname === href;
  return pathname === href || pathname.startsWith(`${href}/`);
}

export function DashboardShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const { stores, activeStoreId, setActiveStoreId, vendor } =
    useVendorDashboard();

  return (
    <div className="flex min-h-screen flex-col bg-background">
      {/* ── Top bar ─────────────────────────────────────────── */}
      <header className="sticky top-0 z-40 border-b border-border bg-surface">
        <div className="mx-auto flex h-14 w-full max-w-6xl items-center gap-3 px-4">
          <Link
            href="/"
            className="flex items-center gap-1.5 rounded-md px-2 py-1.5 text-sm font-medium text-muted transition-colors hover:text-foreground"
          >
            <ArrowLeft size={16} aria-hidden="true" />
            <span className="hidden sm:inline">Switch to Shopping</span>
            <span className="sm:hidden">Shopping</span>
          </Link>

          <div className="mx-auto flex items-center gap-2 sm:mx-0">
            <FyndSymbol size={22} />
            {/* Brand text drops below sm — the row (Shopping link +
                switcher) otherwise overflows narrow viewports. */}
            <span className="hidden text-sm font-bold text-foreground sm:inline">
              Vendor Dashboard
            </span>
          </div>

          {/* Store switcher — only meaningful with 2+ stores, but shown
              always so the active store is never ambiguous. */}
          {stores.length > 0 && (
            <label className="flex min-w-0 items-center gap-2">
              <span className="hidden text-xs text-muted md:inline">
                Store
              </span>
              <select
                value={activeStoreId ?? ""}
                onChange={(e) => setActiveStoreId(e.target.value)}
                className="min-w-0 max-w-[10rem] truncate rounded-md border border-border bg-background px-2 py-1.5 text-sm text-foreground focus:border-accent focus:outline-none"
                aria-label="Active store"
              >
                {stores.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                    {s.status !== "ACTIVE" ? ` (${s.status.toLowerCase()})` : ""}
                  </option>
                ))}
              </select>
            </label>
          )}
        </div>

        {/* Mobile nav — horizontal scroll strip */}
        <nav
          aria-label="Dashboard"
          className="flex gap-1 overflow-x-auto border-t border-border px-3 py-2 lg:hidden"
        >
          {NAV_ITEMS.map(({ href, label, icon: Icon }) => {
            const active = isActive(pathname, href, "exact" in NAV_ITEMS[0] && href === "/dashboard" ? true : undefined);
            return (
              <Link
                key={href}
                href={href}
                className={`flex shrink-0 items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-medium transition-colors ${
                  active
                    ? "bg-accent-soft text-accent"
                    : "text-muted hover:text-foreground"
                }`}
              >
                <Icon size={14} aria-hidden="true" />
                {label}
              </Link>
            );
          })}
        </nav>
      </header>

      {/* Vendor-level account restriction — persisted across every
          dashboard route; returns null while loading or when ACTIVE. */}
      {vendor && <VendorStatusBanner status={vendor.status} />}

      <div className="mx-auto flex w-full max-w-6xl flex-1 gap-6 px-4 py-6">
        {/* ── Sidebar (desktop) ──────────────────────────────── */}
        <aside className="hidden w-52 shrink-0 lg:block">
          <nav aria-label="Dashboard" className="sticky top-20 flex flex-col gap-1">
            {NAV_ITEMS.map(({ href, label, icon: Icon, ...rest }) => {
              const exact = "exact" in rest ? rest.exact : undefined;
              const active = isActive(pathname, href, exact);
              return (
                <Link
                  key={href}
                  href={href}
                  aria-current={active ? "page" : undefined}
                  className={`flex items-center gap-2.5 rounded-lg px-3 py-2 text-sm font-medium transition-colors ${
                    active
                      ? "bg-accent-soft text-accent"
                      : "text-muted hover:bg-surface-muted hover:text-foreground"
                  }`}
                >
                  <Icon size={17} aria-hidden="true" />
                  {label}
                </Link>
              );
            })}
          </nav>
        </aside>

        {/* ── Page content ───────────────────────────────────── */}
        <main className="min-w-0 flex-1">{children}</main>
      </div>
    </div>
  );
}

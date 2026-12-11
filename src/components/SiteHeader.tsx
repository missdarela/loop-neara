"use client";

/**
 * Minimal site header that reflects auth state:
 * logged-out visitors see Log in / Sign up, logged-in users see their
 * email, an Account link, and a Log out action.
 */

import Link from "next/link";
import { MagnifyingGlass } from "@phosphor-icons/react";
import { FyndLogo } from "./brand/FyndLogo";
import { useAuth } from "./auth/AuthContext";
import { SiteMenu } from "./SiteMenu";
import { ThemeToggle } from "./theme/ThemeToggle";
import { NotificationBell } from "./notifications/NotificationBell";

export function SiteHeader() {
  const { status } = useAuth();

  return (
    <header className="flex items-center justify-between gap-2 border-b border-border px-4 py-3 sm:px-6 sm:py-4">
      <Link
        href="/"
        aria-label="FYND home"
        className="shrink-0 rounded-md focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
      >
        <FyndLogo height={26} />
      </Link>
      <nav className="flex shrink-0 items-center gap-1.5 text-sm sm:gap-2">
        {/* Order: search → appearance → more. */}
        <Link
          href="/search"
          aria-label="Search listings"
          className="flex h-9 w-9 items-center justify-center rounded-full border border-transparent bg-surface-muted text-foreground transition-colors hover:border-border-strong hover:text-accent focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
        >
          <MagnifyingGlass size={18} weight="bold" aria-hidden="true" />
        </Link>
        <ThemeToggle />
        <NotificationBell />
        <SiteMenu />
        {/* Login / Sign-up only shown to unauthenticated visitors. */}
        {status === "unauthenticated" && (
          <>
            <Link
              href="/login"
              className="hidden whitespace-nowrap text-foreground hover:text-accent sm:inline"
            >
              Log in
            </Link>
            <Link
              href="/register"
              className="whitespace-nowrap rounded-md bg-accent px-3 py-1.5 font-semibold text-accent-foreground transition-colors hover:bg-accent-hover"
            >
              Sign up
            </Link>
          </>
        )}
      </nav>
    </header>
  );
}

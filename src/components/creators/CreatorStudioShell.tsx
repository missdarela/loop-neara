"use client";

/**
 * Creator Studio chrome — header with "Switch to Shopping" and a
 * compact nav (Overview, New post, Posts, Followers, Profile).
 * Same session as shopping/vendor — navigation only, never logout.
 */

import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  ArrowLeft,
  Eye,
  FilmSlate,
  PencilSimple,
  Plus,
  Users,
} from "@phosphor-icons/react";

const NAV_ITEMS = [
  { href: "/creator", label: "Overview", icon: Eye, exact: true },
  { href: "/creator/new", label: "New post", icon: Plus },
  { href: "/creator/posts", label: "Posts", icon: FilmSlate },
  { href: "/creator/followers", label: "Followers", icon: Users },
  { href: "/creator/profile", label: "Profile", icon: PencilSimple },
] as const;

function isActive(pathname: string, href: string, exact?: boolean): boolean {
  if (exact) return pathname === href;
  return pathname === href || pathname.startsWith(`${href}/`);
}

export function CreatorStudioShell({
  children,
}: {
  children: React.ReactNode;
}) {
  const pathname = usePathname();

  return (
    <div className="flex min-h-screen flex-col bg-background">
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
            <FilmSlate
              size={18}
              weight="duotone"
              className="text-accent"
              aria-hidden="true"
            />
            <span className="text-sm font-bold text-foreground">
              Creator Studio
            </span>
          </div>

          <Link
            href="/creator/new"
            className="flex items-center gap-1.5 rounded-full bg-accent px-3.5 py-1.5 text-xs font-bold text-accent-foreground transition-colors hover:bg-accent-hover"
          >
            <Plus size={13} weight="bold" aria-hidden="true" />
            <span className="hidden sm:inline">New post</span>
          </Link>
        </div>

        <nav
          aria-label="Creator Studio"
          className="flex gap-1 overflow-x-auto border-t border-border px-3 py-2"
        >
          {NAV_ITEMS.map(({ href, label, icon: Icon, ...rest }) => {
            const exact = "exact" in rest ? rest.exact : undefined;
            const active = isActive(pathname, href, exact);
            return (
              <Link
                key={href}
                href={href}
                aria-current={active ? "page" : undefined}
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

      <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-6">
        {children}
      </main>
    </div>
  );
}

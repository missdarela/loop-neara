"use client";

/**
 * Promotional card injected into the desktop listing grid every 6 cards
 * for anonymous users. Encourages sign-up with a sell CTA.
 */

import Link from "next/link";
import { Storefront } from "@phosphor-icons/react";

export function FeedCtaCard() {
  return (
    <div className="flex aspect-[3/4] flex-col items-center justify-center gap-4 rounded-xl border border-border bg-surface px-5 text-center">
      <div className="flex h-14 w-14 items-center justify-center rounded-full bg-accent/15">
        <Storefront size={28} className="text-accent" weight="duotone" />
      </div>
      <div>
        <p className="text-sm font-semibold text-foreground">
          Turn what you have into cash
        </p>
        <p className="mt-1 text-xs leading-relaxed text-muted">
          Set up your store in minutes. No fees to get started.
        </p>
      </div>
      <Link
        href="/register"
        className="rounded-md bg-accent px-4 py-2 text-xs font-semibold text-accent-foreground transition-colors hover:bg-accent-hover"
      >
        Start selling
      </Link>
    </div>
  );
}

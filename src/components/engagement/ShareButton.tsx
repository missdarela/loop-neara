"use client";

/**
 * Share button — Web Share API where available, clipboard fallback
 * with a "Copied" confirmation. Sharing is a pure client action; it
 * never creates a reaction or an order.
 */

import { useState } from "react";
import { Check, ShareFat } from "@phosphor-icons/react";

export function ShareButton({
  url,
  title,
  variant = "row",
}: {
  /** Canonical URL path (e.g. /listings/slug) — resolved against origin. */
  url: string;
  title: string;
  variant?: "row" | "rail";
}) {
  const [shared, setShared] = useState(false);

  const share = async () => {
    const absolute = `${window.location.origin}${url}`;
    try {
      if (navigator.share) {
        await navigator.share({ title, url: absolute });
        return;
      }
      await navigator.clipboard.writeText(absolute);
      setShared(true);
      setTimeout(() => setShared(false), 1600);
    } catch {
      /* user dismissed the share sheet */
    }
  };

  return (
    <button
      type="button"
      aria-label="Share"
      onClick={share}
      className={`flex flex-col items-center gap-1 transition-opacity hover:opacity-80 ${
        variant === "rail" ? "text-white" : "text-foreground"
      }`}
    >
      {shared ? <Check size={26} weight="bold" /> : <ShareFat size={26} />}
      <span className="text-[11px] font-medium">
        {shared ? "Copied" : "Share"}
      </span>
    </button>
  );
}

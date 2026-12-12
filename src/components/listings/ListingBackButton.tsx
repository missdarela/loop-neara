"use client";

/**
 * Back arrow for the public listing detail page — returns to the
 * previous surface (feed, search, store) via browser history. Lives
 * client-side because the detail page is a server component; falls
 * back to the Window Shop feed when there is no history entry.
 */

import { useRouter } from "next/navigation";
import { ArrowLeft } from "@phosphor-icons/react";

export function ListingBackButton() {
  const router = useRouter();
  return (
    <button
      type="button"
      onClick={() => router.back()}
      className="mb-4 flex items-center gap-1.5 self-start text-sm font-medium text-muted transition-colors hover:text-foreground"
      aria-label="Back"
    >
      <ArrowLeft size={16} aria-hidden="true" />
      Back
    </button>
  );
}

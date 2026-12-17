import type { HTMLAttributes } from "react";

/**
 * FYND badge primitives (design spec §10.3) — consistent sizes, status
 * variants and contrast for labels that sit on media or surfaces.
 *
 * Variants:
 *  - sponsored: always-visible paid-placement label on media
 *  - promo:     active Promo Deal offer label
 *  - status-*:  vendor/admin lifecycle states (pending/active/rejected/
 *               expired/needs-review)
 *  - count:     numeric unread pill
 *  - neutral:   bordered informational chip
 */

export type BadgeVariant =
  | "sponsored"
  | "promo"
  | "status-pending"
  | "status-active"
  | "status-rejected"
  | "status-expired"
  | "status-needs-review"
  | "count"
  | "neutral";

const VARIANT_CLASSES: Record<BadgeVariant, string> = {
  sponsored:
    "bg-black/60 text-white uppercase tracking-wide backdrop-blur",
  promo: "bg-accent-soft text-accent",
  "status-pending": "bg-surface-muted text-muted",
  "status-active": "bg-accent-soft text-accent",
  "status-rejected": "bg-surface-muted text-muted",
  "status-expired": "bg-surface-muted text-muted",
  "status-needs-review": "bg-accent-soft text-accent",
  count: "bg-accent text-accent-foreground",
  neutral: "border border-border bg-surface-muted text-muted",
};

const BASE =
  "inline-flex items-center justify-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-semibold leading-5";

export function Badge({
  variant = "neutral",
  className = "",
  ...props
}: HTMLAttributes<HTMLSpanElement> & { variant?: BadgeVariant }) {
  return (
    <span className={`${BASE} ${VARIANT_CLASSES[variant]} ${className}`} {...props} />
  );
}

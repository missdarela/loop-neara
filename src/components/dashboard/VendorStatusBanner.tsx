"use client";

import { WarningCircle } from "@phosphor-icons/react";
import { vendorStatusNotice } from "@/lib/vendor-status";
import type { VendorProfile } from "@/lib/vendors";

/**
 * Persistent dashboard-level notice for a non-ACTIVE vendor account —
 * mounted by DashboardShell so it stays visible across all
 * /dashboard/* routes. Intentionally has no dismiss control: the
 * restriction is server-side and a dismiss would imply it went away.
 * This is vendor-level status only — per-store suspension is surfaced
 * by the store switcher badges and store pages instead.
 */
export function VendorStatusBanner({
  status,
}: {
  status: VendorProfile["status"];
}) {
  const notice = vendorStatusNotice(status);
  if (!notice) return null;

  return (
    <div role="alert" className="border-b border-accent/40 bg-accent-soft">
      <div className="mx-auto flex w-full max-w-6xl items-start gap-3 px-4 py-3">
        <WarningCircle
          size={20}
          weight="fill"
          aria-hidden="true"
          className="mt-0.5 shrink-0 text-accent"
        />
        <div className="min-w-0">
          <p className="text-sm font-semibold text-foreground">
            {notice.title}
          </p>
          <p className="mt-0.5 text-sm leading-snug text-muted">
            {notice.description}
          </p>
        </div>
      </div>
    </div>
  );
}

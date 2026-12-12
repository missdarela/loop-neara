import type { VendorProfile } from "./vendors";

export interface VendorStatusNotice {
  title: string;
  description: string;
}

/**
 * Dashboard notice copy for a non-ACTIVE vendor account. The backend
 * already refuses listing publication for non-ACTIVE vendors (403 on
 * the →PUBLISHED transition) — this makes the restriction visible
 * before the vendor hits that wall.
 *
 * Vendor-level status only: individual STORE suspension is a separate
 * concept (badges in the switcher / store pages) and must not surface
 * this banner. Returns null for ACTIVE so callers can render
 * unconditionally.
 *
 * No support channel is configured in-app yet — the copy deliberately
 * stays neutral instead of inventing an email/URL.
 */
export function vendorStatusNotice(
  status: VendorProfile["status"] | undefined,
): VendorStatusNotice | null {
  switch (status) {
    case "SUSPENDED":
      return {
        title: "Your vendor account is suspended",
        description:
          "Publishing listings is unavailable while your account is suspended. Your stores and listings are preserved. If you believe this is a mistake, contact the FYND support team.",
      };
    case "PENDING_VERIFICATION":
      return {
        title: "Your vendor account is being reviewed",
        description:
          "Publishing listings is unavailable until your vendor account is activated.",
      };
    default:
      return null;
  }
}

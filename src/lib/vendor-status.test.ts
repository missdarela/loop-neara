/**
 * Vendor-suspension banner logic — the banner must appear only for a
 * non-ACTIVE VENDOR account. Store-level suspension is a separate
 * concept and must not trigger this notice.
 */

import { describe, expect, it } from "vitest";
import { vendorStatusNotice } from "./vendor-status";

describe("vendorStatusNotice", () => {
  it("returns null for ACTIVE vendors — no banner", () => {
    expect(vendorStatusNotice("ACTIVE")).toBeNull();
  });

  it("returns null while status is unknown/loading — no misleading state", () => {
    expect(vendorStatusNotice(undefined)).toBeNull();
  });

  it("returns a suspension notice for SUSPENDED vendors", () => {
    const notice = vendorStatusNotice("SUSPENDED");
    expect(notice).not.toBeNull();
    expect(notice?.title).toMatch(/suspended/i);
    // Must explain the practical effect — publication is blocked.
    expect(notice?.description).toMatch(/publish/i);
    // No invented contact channel — neutral support wording only.
    expect(notice?.description).not.toMatch(/@|http|\.com/i);
  });

  it("returns a review notice for PENDING_VERIFICATION vendors", () => {
    const notice = vendorStatusNotice("PENDING_VERIFICATION");
    expect(notice).not.toBeNull();
    expect(notice?.title).toMatch(/review/i);
    expect(notice?.description).toMatch(/publish/i);
  });

  it("never implies self-service recovery", () => {
    for (const status of ["SUSPENDED", "PENDING_VERIFICATION"] as const) {
      const notice = vendorStatusNotice(status);
      expect(notice?.description).not.toMatch(
        /reactivate|appeal.*link|verify now/i,
      );
    }
  });
});

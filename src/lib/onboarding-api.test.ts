import { describe, expect, it } from "vitest";
import { shouldResumeOnboarding, type DraftStatusInfo } from "./onboarding-api";

function info(
  draft: DraftStatusInfo["draft"],
  hasVendor = false,
): DraftStatusInfo {
  return { draft, hasVendor };
}

describe("shouldResumeOnboarding", () => {
  it("returns true for an IN_PROGRESS draft with no vendor", () => {
    expect(
      shouldResumeOnboarding(
        info({ status: "IN_PROGRESS", currentStep: 3 }),
      ),
    ).toBe(true);
  });

  it("returns false when there is no draft", () => {
    expect(shouldResumeOnboarding(info(null))).toBe(false);
    expect(shouldResumeOnboarding(null)).toBe(false);
  });

  it("returns false for COMPLETED drafts", () => {
    expect(
      shouldResumeOnboarding(
        info({ status: "COMPLETED", currentStep: 6 }),
      ),
    ).toBe(false);
  });

  it("returns false for ABANDONED drafts", () => {
    expect(
      shouldResumeOnboarding(
        info({ status: "ABANDONED", currentStep: 2 }),
      ),
    ).toBe(false);
  });

  it("returns false when the user already has a vendor profile", () => {
    expect(
      shouldResumeOnboarding(
        info({ status: "IN_PROGRESS", currentStep: 1 }, true),
      ),
    ).toBe(false);
  });
});

import { describe, expect, it } from "vitest";
import { phoneDigits, whatsappUrl } from "./public-contact";

describe("phoneDigits", () => {
  it("strips formatting characters", () => {
    expect(phoneDigits("+233 24 123 4567")).toBe("+233241234567");
    expect(phoneDigits("(233) 24-123-4567")).toBe("233241234567");
  });

  it("keeps digits only when no plus present", () => {
    expect(phoneDigits("024 123 4567")).toBe("0241234567");
  });
});

describe("whatsappUrl", () => {
  it("builds a wa.me link without the leading +", () => {
    expect(whatsappUrl("+233 24 123 4567")).toBe(
      "https://wa.me/233241234567",
    );
  });

  it("handles numbers without a plus prefix", () => {
    expect(whatsappUrl("233241234567")).toBe(
      "https://wa.me/233241234567",
    );
  });
});

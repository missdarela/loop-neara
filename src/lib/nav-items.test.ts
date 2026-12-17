import { describe, expect, it } from "vitest";
import { buildNavItems, type NavItemsOptions } from "./nav-items";

function keys(opts: Partial<NavItemsOptions>) {
  return buildNavItems({ isAuthenticated: false, ...opts }).flatMap((s) =>
    s.items.map((i) => i.key),
  );
}

describe("buildNavItems — anonymous", () => {
  it("shows only public discovery destinations plus Sell on FYND", () => {
    const result = keys({ pathname: "/" });
    expect(result).toEqual([
      "window-shop",
      "nearby",
      "products",
      "services",
      "stores",
      "sell",
    ]);
  });

  it("hides auth and capability destinations", () => {
    const result = keys({ pathname: "/" });
    for (const hidden of [
      "following",
      "saved",
      "messages",
      "notifications",
      "vendor-dashboard",
      "creator-studio",
    ]) {
      expect(result).not.toContain(hidden);
    }
  });
});

describe("buildNavItems — authenticated shopper", () => {
  const base = { isAuthenticated: true, pathname: "/" };

  it("adds Following between Nearby and Products", () => {
    const result = keys(base);
    expect(result.slice(0, 7)).toEqual([
      "window-shop",
      "nearby",
      "following",
      "products",
      "services",
      "stores",
      "saved",
    ]);
  });

  it("adds account destinations", () => {
    const result = keys(base);
    expect(result).toEqual(
      expect.arrayContaining(["saved", "messages", "notifications"]),
    );
  });

  it("still hides vendor/creator items when capabilities are false or unknown", () => {
    for (const caps of [
      { isVendor: false, isCreator: false },
      { isVendor: null, isCreator: null },
      {},
    ]) {
      const result = keys({ ...base, ...caps });
      expect(result).not.toContain("vendor-dashboard");
      expect(result).not.toContain("creator-studio");
    }
  });
});

describe("buildNavItems — capabilities", () => {
  it("shows Vendor Dashboard only when isVendor is true", () => {
    expect(
      keys({ isAuthenticated: true, isVendor: true, isCreator: false }),
    ).toContain("vendor-dashboard");
    expect(
      keys({ isAuthenticated: true, isVendor: null }),
    ).not.toContain("vendor-dashboard");
  });

  it("shows Creator Studio only when isCreator is true", () => {
    expect(
      keys({ isAuthenticated: true, isCreator: true, isVendor: false }),
    ).toContain("creator-studio");
    expect(
      keys({ isAuthenticated: true, isCreator: false }),
    ).not.toContain("creator-studio");
  });
});

describe("buildNavItems — active state", () => {
  it("marks the active feed tab", () => {
    const sections = buildNavItems({
      isAuthenticated: false,
      activeTab: "nearby",
      pathname: "/",
    });
    const items = sections.flatMap((s) => s.items);
    expect(items.find((i) => i.key === "nearby")?.active).toBe(true);
    expect(items.find((i) => i.key === "window-shop")?.active).toBe(false);
  });

  it("marks Window Shop active on the feed root with no tab override", () => {
    const sections = buildNavItems({
      isAuthenticated: false,
      pathname: "/",
    });
    const items = sections.flatMap((s) => s.items);
    expect(items.find((i) => i.key === "window-shop")?.active).toBe(true);
  });

  it("marks route items active by pathname", () => {
    const sections = buildNavItems({
      isAuthenticated: true,
      pathname: "/messages",
    });
    const items = sections.flatMap((s) => s.items);
    expect(items.find((i) => i.key === "messages")?.active).toBe(true);
    expect(items.find((i) => i.key === "saved")?.active).toBe(false);
  });
});

describe("buildNavItems — badges", () => {
  it("passes unread counts onto account items", () => {
    const sections = buildNavItems({
      isAuthenticated: true,
      pathname: "/",
      messagesUnread: 4,
      notificationsUnread: 12,
    });
    const items = sections.flatMap((s) => s.items);
    expect(items.find((i) => i.key === "messages")?.badge).toBe(4);
    expect(items.find((i) => i.key === "notifications")?.badge).toBe(12);
    expect(items.find((i) => i.key === "saved")?.badge).toBeUndefined();
  });
});

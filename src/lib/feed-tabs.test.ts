import { describe, expect, it } from "vitest";
import {
  FEED_TAB_IDS,
  parseFeedTab,
  type FeedTab,
} from "./feed-tabs";

describe("parseFeedTab", () => {
  it("accepts all six supported tabs", () => {
    const expected: FeedTab[] = [
      "foryou",
      "nearby",
      "following",
      "products",
      "services",
      "stores",
    ];
    for (const tab of expected) {
      expect(parseFeedTab(tab)).toBe(tab);
    }
    expect(FEED_TAB_IDS).toEqual(expected);
  });

  it("rejects unknown tab values", () => {
    for (const bad of [
      "foryou ",
      "FORYOU",
      "window-shop",
      "feed",
      "admin",
      "",
    ]) {
      expect(parseFeedTab(bad)).toBeNull();
    }
  });

  it("rejects non-string and repeated-param shapes", () => {
    expect(parseFeedTab(undefined)).toBeNull();
    expect(parseFeedTab(null)).toBeNull();
    expect(parseFeedTab(["nearby", "stores"])).toBeNull();
    expect(parseFeedTab(42 as unknown as string)).toBeNull();
  });
});

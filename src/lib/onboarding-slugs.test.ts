import { describe, expect, it } from "vitest";
import {
  SLUG_MAX_LENGTH,
  slugifyStoreName,
  validateSlug,
  validateSlugField,
} from "./onboarding-slugs";

describe("slugifyStoreName", () => {
  it("generates a URL-friendly slug from a store name", () => {
    expect(slugifyStoreName("Esther's Fashion House")).toBe(
      "esthers-fashion-house",
    );
  });

  it("lowercases and collapses unsupported characters into hyphens", () => {
    expect(slugifyStoreName("  Ada's   THRIFT  Corner!! ")).toBe(
      "adas-thrift-corner",
    );
  });

  it("strips diacritics", () => {
    expect(slugifyStoreName("Café René")).toBe("cafe-rene");
  });

  it("removes leading and trailing hyphens", () => {
    expect(slugifyStoreName("--Hello--")).toBe("hello");
  });

  it("returns an empty string for names with no usable characters", () => {
    expect(slugifyStoreName("!!!")).toBe("");
    expect(slugifyStoreName("")).toBe("");
  });

  it("caps the slug at the 70-character backend limit", () => {
    const long = "a".repeat(100);
    const slug = slugifyStoreName(long);
    expect(slug.length).toBeLessThanOrEqual(SLUG_MAX_LENGTH);
    expect(slug).toBe("a".repeat(SLUG_MAX_LENGTH));
  });

  it("does not end with a hyphen after truncation", () => {
    // 69 chars + hyphen + more → slice lands on the hyphen
    const name = `${"a".repeat(69)} b c`;
    const slug = slugifyStoreName(name);
    expect(slug.endsWith("-")).toBe(false);
    expect(slug.length).toBeLessThanOrEqual(SLUG_MAX_LENGTH);
  });
});

describe("validateSlug", () => {
  it("accepts valid slugs", () => {
    expect(validateSlug("esthers-fashion-house").ok).toBe(true);
    expect(validateSlug("shop24").ok).toBe(true);
    expect(validateSlug("a").ok).toBe(true);
  });

  it("rejects empty values", () => {
    const r = validateSlug("");
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.message).toMatch(/enter a store url/i);
  });

  it("rejects uppercase characters", () => {
    expect(validateSlug("MyStore").ok).toBe(false);
  });

  it("rejects spaces and special characters", () => {
    expect(validateSlug("my store").ok).toBe(false);
    expect(validateSlug("my_store").ok).toBe(false);
    expect(validateSlug("my.store").ok).toBe(false);
    expect(validateSlug("my@store").ok).toBe(false);
  });

  it("rejects leading, trailing and consecutive hyphens", () => {
    expect(validateSlug("-store").ok).toBe(false);
    expect(validateSlug("store-").ok).toBe(false);
    expect(validateSlug("my--store").ok).toBe(false);
  });

  it("rejects slugs over 70 characters", () => {
    expect(validateSlug("a".repeat(71)).ok).toBe(false);
    expect(validateSlug("a".repeat(70)).ok).toBe(true);
  });
});

describe("validateSlugField", () => {
  it("allows an empty slug (backend auto-generates)", () => {
    expect(validateSlugField("")).toEqual({});
    expect(validateSlugField("   ")).toEqual({});
  });

  it("returns an error for invalid non-empty slugs", () => {
    expect(validateSlugField("Bad Slug")).toHaveProperty("slug");
  });

  it("passes for valid slugs", () => {
    expect(validateSlugField("good-slug")).toEqual({});
  });
});

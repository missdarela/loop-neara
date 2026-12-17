import { describe, expect, it } from "vitest";
import {
  categoryOwnAllowsRent,
  findCategory,
  isLeaf,
  mergeCategoryTrees,
  type Category,
} from "./categories";

function cat(
  id: string,
  slug: string,
  children: Category[] = [],
  over: Partial<Category> = {},
): Category {
  return {
    id,
    name: slug,
    slug,
    description: null,
    type: "BOTH",
    children,
    ...over,
  };
}

const TREE: Category[] = [
  cat("r1", "electronics", [
    cat("l1", "phones", [cat("leaf1", "smartphones", [], { type: "PRODUCT" })]),
    cat("l2", "repairs", [cat("leaf2", "screen-repair", [], { type: "SERVICE" })]),
  ]),
  cat("r2", "fashion", [cat("leaf3", "clothing", [], { type: "PRODUCT" })]),
];

describe("findCategory", () => {
  it("finds nodes at any depth", () => {
    expect(findCategory(TREE, "leaf2")?.slug).toBe("screen-repair");
    expect(findCategory(TREE, "r1")?.name).toBe("electronics");
  });

  it("returns null for unknown ids", () => {
    expect(findCategory(TREE, "nope")).toBeNull();
  });
});

describe("isLeaf", () => {
  it("is true only for childless nodes", () => {
    expect(isLeaf(TREE[0].children[0].children[0])).toBe(true);
    expect(isLeaf(TREE[0])).toBe(false);
    expect(isLeaf(TREE[1].children[0])).toBe(true);
  });
});

describe("categoryOwnAllowsRent", () => {
  it("returns true for a PRODUCT leaf with allowsRent=true", () => {
    const node = cat("rent-leaf", "real-estate-rentals", [], {
      type: "PRODUCT",
      allowsRent: true,
    });
    expect(categoryOwnAllowsRent(node)).toBe(true);
  });

  it("returns false for a PRODUCT parent with allowsRent=false but rent modes in subtree (D1 regression)", () => {
    // fashion has type=PRODUCT, allowsRent=false, but subtree modes=["SALE","RENT"]
    const parent = cat("fashion", "fashion", [], {
      type: "PRODUCT",
      allowsRent: false,
      modes: ["SALE", "RENT"],
    });
    expect(categoryOwnAllowsRent(parent)).toBe(false);
  });

  it("returns false for a PRODUCT category without allowsRent set", () => {
    const node = cat("phones", "phones", [], { type: "PRODUCT" });
    expect(categoryOwnAllowsRent(node)).toBe(false);
  });

  it("returns false for a SERVICE category regardless of allowsRent", () => {
    const node = cat("cleaning", "cleaning", [], {
      type: "SERVICE",
      allowsRent: true as never, // should be ignored
    });
    expect(categoryOwnAllowsRent(node)).toBe(false);
  });

  it("returns false for null/undefined", () => {
    expect(categoryOwnAllowsRent(null)).toBe(false);
    expect(categoryOwnAllowsRent(undefined)).toBe(false);
  });
});

describe("mergeCategoryTrees", () => {
  it("unions overlapping BOTH branches by id", () => {
    const product = [
      cat("r1", "electronics", [
        cat("l1", "phones", [cat("leaf1", "smartphones", [], { type: "PRODUCT" })]),
      ]),
    ];
    const service = [
      cat("r1", "electronics", [
        cat("l1", "phones", [
          cat("leaf1", "smartphones", [], { type: "PRODUCT" }),
          cat("leaf2", "screen-repair", [], { type: "SERVICE" }),
        ]),
      ]),
    ];
    const merged = mergeCategoryTrees(product, service);
    const phones = merged[0].children[0];
    expect(phones.children).toHaveLength(2);
    expect(merged).toHaveLength(1);
  });
});

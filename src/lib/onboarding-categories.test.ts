import { describe, expect, it } from "vitest";
import {
  buildCategoryNameMap,
  flattenCategoryTree,
  resolveCategoryNames,
  searchCategoryTree,
  selectPrimaryCategory,
  toggleSecondaryCategory,
  validateCategorySelection,
  type CategoryNode,
} from "./onboarding-categories";

const cat = (
  id: string,
  name: string,
  children?: CategoryNode[],
): CategoryNode => ({
  id,
  name,
  slug: id,
  description: null,
  type: "BOTH",
  ...(children ? { children } : {}),
});

// A tree where leaf nodes have NO `children` property at all —
// matching the shape the API returns for level-3 nodes.
const TREE: CategoryNode[] = [
  cat("food", "Food & Beverages", [
    cat("produce", "Fruits & Vegetables", [
      cat("leaf-veg", "Fresh Vegetables"),
      cat("leaf-fruit", "Fresh Fruits"),
    ]),
    cat("leaf-grocery", "Groceries"),
  ]),
  cat("fashion", "Fashion", [cat("leaf-clothing", "Clothing")]),
  cat("leaf-root", "Root Leaf"),
];

describe("flattenCategoryTree", () => {
  it("flattens nested trees and tolerates missing children", () => {
    const flat = flattenCategoryTree(TREE);
    expect(flat.map((c) => c.id)).toEqual([
      "food",
      "produce",
      "leaf-veg",
      "leaf-fruit",
      "leaf-grocery",
      "fashion",
      "leaf-clothing",
      "leaf-root",
    ]);
  });

  it("dedupes nodes that appear more than once", () => {
    const dup: CategoryNode[] = [cat("a", "A"), cat("a", "A")];
    expect(flattenCategoryTree(dup)).toHaveLength(1);
  });
});

describe("searchCategoryTree", () => {
  it("finds matches at any depth without crashing on leaf nodes", () => {
    const hits = searchCategoryTree(TREE, "vegetables");
    expect(hits.map((c) => c.id)).toContain("leaf-veg");
    expect(hits.map((c) => c.id)).toContain("produce");
  });

  it("returns deduped results", () => {
    const hits = searchCategoryTree(
      [cat("x", "X", [cat("x", "X")])],
      "x",
    );
    expect(hits).toHaveLength(1);
  });

  it("returns an empty array when nothing matches", () => {
    expect(searchCategoryTree(TREE, "zzz")).toEqual([]);
  });
});

describe("buildCategoryNameMap / resolveCategoryNames", () => {
  it("resolves ids to names in order and skips unknown ids", () => {
    const map = buildCategoryNameMap(TREE);
    expect(resolveCategoryNames(["food", "missing", "leaf-clothing"], map)).toEqual([
      "Food & Beverages",
      "Clothing",
    ]);
  });
});

describe("validateCategorySelection", () => {
  it("requires a primary category", () => {
    expect(validateCategorySelection("")).toHaveProperty("primaryCategoryId");
  });

  it("passes when a primary category is selected", () => {
    expect(validateCategorySelection("food")).toEqual({});
  });
});

describe("secondary category selection", () => {
  it("allows zero or more secondary categories (optional)", () => {
    expect(toggleSecondaryCategory([], "a", "p")).toEqual(["a"]);
    expect(toggleSecondaryCategory(["a"], "b", "p")).toEqual(["a", "b"]);
  });

  it("removes a secondary category when toggled again", () => {
    expect(toggleSecondaryCategory(["a", "b"], "a", "p")).toEqual(["b"]);
  });

  it("never allows the primary category as secondary", () => {
    expect(toggleSecondaryCategory([], "p", "p")).toEqual([]);
    expect(toggleSecondaryCategory(["a"], "p", "p")).toEqual(["a"]);
  });

  it("changing the primary removes it from the secondary selection", () => {
    const next = selectPrimaryCategory("b", ["a", "b", "c"]);
    expect(next.primaryCategoryId).toBe("b");
    expect(next.secondaryCategoryIds).toEqual(["a", "c"]);
  });
});

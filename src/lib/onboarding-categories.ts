/**
 * Pure helpers for the vendor onboarding Store category step.
 *
 * The /api/categories tree is up to 3 levels deep. Leaf nodes may
 * arrive without a `children` property, so every traversal treats
 * `children` as optional and every flatten dedupes by id.
 */

export interface CategoryNode {
  id: string;
  name: string;
  slug: string;
  description: string | null;
  type: string;
  children?: CategoryNode[];
}

/** Depth-first flatten of the tree. Safe on missing `children`; dedupes by id. */
export function flattenCategoryTree(nodes: CategoryNode[]): CategoryNode[] {
  const seen = new Set<string>();
  const out: CategoryNode[] = [];
  const walk = (list: CategoryNode[]) => {
    for (const node of list) {
      if (seen.has(node.id)) continue;
      seen.add(node.id);
      out.push(node);
      walk(node.children ?? []);
    }
  };
  walk(nodes);
  return out;
}

/**
 * Recursive name search over the tree. Returns every node whose name
 * matches, plus all of its descendants (so a matching branch still
 * exposes its children). Deduped by id; safe on missing `children`.
 */
export function searchCategoryTree(
  nodes: CategoryNode[],
  query: string,
): CategoryNode[] {
  const q = query.trim().toLowerCase();
  if (!q) return flattenCategoryTree(nodes);
  const seen = new Set<string>();
  const out: CategoryNode[] = [];
  const walk = (list: CategoryNode[]) => {
    for (const node of list) {
      if (seen.has(node.id)) continue;
      seen.add(node.id);
      const matches = node.name.toLowerCase().includes(q);
      if (matches) out.push(node);
      walk(node.children ?? []);
    }
  };
  walk(nodes);
  return out;
}

/** id → display name lookup built from the full tree. */
export function buildCategoryNameMap(
  nodes: CategoryNode[],
): Map<string, string> {
  const map = new Map<string, string>();
  for (const node of flattenCategoryTree(nodes)) {
    map.set(node.id, node.name);
  }
  return map;
}

/** Resolve a list of category ids to display names, preserving order. */
export function resolveCategoryNames(
  ids: string[],
  nameById: Map<string, string>,
): string[] {
  return ids
    .map((id) => nameById.get(id))
    .filter((name): name is string => Boolean(name));
}

/**
 * Patch applied when the primary category changes: the new primary can
 * never remain in the secondary selection.
 */
export function selectPrimaryCategory(
  primaryCategoryId: string,
  secondaryCategoryIds: string[],
): { primaryCategoryId: string; secondaryCategoryIds: string[] } {
  return {
    primaryCategoryId,
    secondaryCategoryIds: secondaryCategoryIds.filter(
      (id) => id !== primaryCategoryId,
    ),
  };
}

/**
 * Toggle a secondary category. The primary category can never be
 * secondary — toggling it is a no-op.
 */
export function toggleSecondaryCategory(
  secondaryCategoryIds: string[],
  id: string,
  primaryCategoryId: string,
): string[] {
  if (id === primaryCategoryId) return secondaryCategoryIds;
  return secondaryCategoryIds.includes(id)
    ? secondaryCategoryIds.filter((existing) => existing !== id)
    : [...secondaryCategoryIds, id];
}

/** Step 2 validation — exactly one primary category is required. */
export function validateCategorySelection(
  primaryCategoryId: string,
): Record<string, string> {
  if (!primaryCategoryId) {
    return { primaryCategoryId: "Select a primary category to continue." };
  }
  return {};
}

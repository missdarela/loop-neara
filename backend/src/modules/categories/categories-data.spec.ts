import { CategoryType } from '@prisma/client';

// eslint-disable-next-line @typescript-eslint/no-require-imports
const { CATEGORIES, DEPRECATED_CATEGORY_SLUGS } = require('../../../prisma/categories.data.js');

interface SeedNode {
  name: string;
  slug: string;
  type: CategoryType;
  description?: string;
  allowsRent?: boolean;
  children?: SeedNode[];
}

const TYPE_VALUES = new Set(Object.values(CategoryType));

function walk(
  nodes: SeedNode[],
  depth: number,
  trail: string,
  out: { node: SeedNode; depth: number; trail: string }[] = [],
) {
  for (const n of nodes) {
    out.push({ node: n, depth, trail: trail ? `${trail} › ${n.name}` : n.name });
    if (n.children) walk(n.children, depth + 1, trail ? `${trail} › ${n.name}` : n.name, out);
  }
  return out;
}

const rows = walk(CATEGORIES as SeedNode[], 1, '');
const bySlug = new Map(rows.map((r) => [r.node.slug, r]));

describe('canonical category seed data', () => {
  it('has unique slugs across the whole tree', () => {
    expect(bySlug.size).toBe(rows.length);
  });

  it('never exceeds 3 levels', () => {
    expect(Math.max(...rows.map((r) => r.depth))).toBeLessThanOrEqual(3);
  });

  it('uses only valid CategoryType values', () => {
    for (const { node } of rows) {
      expect(TYPE_VALUES.has(node.type)).toBe(true);
    }
  });

  it('keeps BOTH as a branch marker — never a selectable leaf', () => {
    for (const { node } of rows) {
      const isLeaf = !node.children || node.children.length === 0;
      if (isLeaf) expect(node.type).not.toBe(CategoryType.BOTH);
    }
  });

  it('scopes allowsRent to PRODUCT nodes only', () => {
    for (const { node } of rows) {
      if (node.allowsRent) expect(node.type).toBe(CategoryType.PRODUCT);
    }
  });

  it('has no empty branches or unnamed nodes', () => {
    for (const { node } of rows) {
      expect(node.name.trim().length).toBeGreaterThan(0);
      expect(node.slug).toMatch(/^[a-z0-9-]+$/);
      if (node.children !== undefined) {
        expect(node.children.length).toBeGreaterThan(0);
      }
    }
  });

  it('keeps deprecated slugs disjoint from active slugs', () => {
    const active = new Set(rows.map((r) => r.node.slug));
    for (const slug of DEPRECATED_CATEGORY_SLUGS as string[]) {
      expect(active.has(slug)).toBe(false);
    }
    expect(new Set(DEPRECATED_CATEGORY_SLUGS).size).toBe(
      DEPRECATED_CATEGORY_SLUGS.length,
    );
  });

  it('exposes exactly 5 active root categories (fashion pivot)', () => {
    const roots = (CATEGORIES as SeedNode[]).filter(
      (n) => !(n as { deprecated?: boolean }).deprecated,
    );
    expect(roots.length).toBe(5);
    expect(roots.map((r) => r.slug).sort()).toEqual([
      'beauty-self-care',
      'fabrics',
      'fashion',
      'fashion-accessories',
      'fashion-services',
    ]);
  });
});

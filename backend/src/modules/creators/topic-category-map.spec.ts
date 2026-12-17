import { TOPIC_CATEGORY_MAP, topicTermsForSubtree } from './topic-category-map';

// eslint-disable-next-line @typescript-eslint/no-require-imports
const { CATEGORIES, DEPRECATED_CATEGORY_SLUGS } = require('../../../prisma/categories.data.js');

interface SeedNode {
  slug: string;
  children?: SeedNode[];
}

/** Every slug in the canonical seed tree. */
function allSlugs(nodes: SeedNode[] = CATEGORIES, out = new Set<string>()): Set<string> {
  for (const n of nodes) {
    out.add(n.slug);
    if (n.children) allSlugs(n.children, out);
  }
  return out;
}

describe('TOPIC_CATEGORY_MAP', () => {
  const validSlugs = allSlugs();
  const deprecated = new Set<string>(DEPRECATED_CATEGORY_SLUGS);

  it('only references slugs that exist in the canonical taxonomy', () => {
    const missing: string[] = [];
    for (const [topic, slugs] of Object.entries(TOPIC_CATEGORY_MAP)) {
      for (const slug of slugs) {
        if (!validSlugs.has(slug)) missing.push(`${topic} → ${slug}`);
      }
    }
    expect(missing).toEqual([]);
  });

  it('never maps topics to deprecated categories', () => {
    const bad: string[] = [];
    for (const [topic, slugs] of Object.entries(TOPIC_CATEGORY_MAP)) {
      for (const slug of slugs) {
        if (deprecated.has(slug)) bad.push(`${topic} → ${slug}`);
      }
    }
    expect(bad).toEqual([]);
  });

  it('has no duplicate topics and non-empty slug lists', () => {
    for (const [topic, slugs] of Object.entries(TOPIC_CATEGORY_MAP)) {
      expect(topic).toBe(topic.toLowerCase());
      expect(slugs.length).toBeGreaterThan(0);
      expect(new Set(slugs).size).toBe(slugs.length);
    }
  });
});

describe('topicTermsForSubtree', () => {
  it('includes a topic when ANY mapped slug is in the subtree', () => {
    // Selecting the ankara fabric leaf surfaces the ankara topic.
    const terms = topicTermsForSubtree(new Set(['ankara']));
    expect(terms).toContain('ankara');
  });

  it('excludes topics whose categories are all outside the subtree', () => {
    const terms = topicTermsForSubtree(new Set(['beauty-self-care']));
    expect(terms).not.toContain('ankara');
    expect(terms).toContain('skincareroutine');
  });

  it('returns an empty list for an unrelated subtree', () => {
    expect(topicTermsForSubtree(new Set(['agriculture-farming']))).toEqual([]);
  });
});

/**
 * Controlled Creator-topic → category mapping.
 *
 * WHY THIS EXISTS
 * Creator posts carry free-form `topics` (hashtags the creator typed),
 * not category ids. The unified feed applies a shopper's categoryId
 * filter to posts by matching topics — but only exact slug/name matches
 * worked, so a post tagged `sneakers` never surfaced under "Fashion"
 * even though shoppers clearly expect it to.
 *
 * HOW IT WORKS
 * This table is a curated one-way map: a topic string → the category
 * slugs it is an approved match for. At query time the feed resolves
 * the selected category to its subtree slugs (main → subcategory →
 * leaf, same 3-level shape ListingsService.categorySubtreeIds uses)
 * and adds every mapped topic whose category intersects the subtree to
 * the OR terms. Nothing else changes — matching is still exact
 * `array_contains` on the topic string. There is no substring, fuzzy,
 * or semantic matching.
 *
 * GUARANTEES
 * - A post with no topics, or topics that appear nowhere here, can only
 *   match a category filter if a topic literally equals the category's
 *   slug or name. Untagged posts never leak into unrelated categories.
 * - A topic maps to exactly the categories listed here — curated by a
 *   human, never inferred.
 *
 * MAINTAINING THE MAP
 * - Keys are lowercase topic strings exactly as creators type them
 *   (MySQL collation makes the comparison case-insensitive, so `sneakers`
 *   matches `Sneakers`, `#sneakers` does NOT — topics are stored without
 *   the # prefix by convention).
 * - Values are canonical category `slug`s from prisma/seed.js — never
 *   display names, never invented slugs. When categories are renamed in
 *   the taxonomy, update the slugs here in the same change.
 * - Add a line when a real creator topic should match a category;
 *   prefer the most specific (leaf/subcategory) slug so parent filters
 *   still match via the subtree expansion.
 */
export const TOPIC_CATEGORY_MAP: Readonly<Record<string, readonly string[]>> = {
  // Fashion
  'sneakers': ['shoes-footwear', 'fashion'],
  'streetwear': ['fashion', 'mens-clothing'],
  'vintage': ['fashion', 'womens-clothing', 'mens-clothing'],
  'thrift': ['fashion', 'womens-clothing', 'mens-clothing'],
  'ankara': ['fashion', 'womens-clothing'],
  'asoebi': ['fashion', 'womens-clothing'],
  'ootd': ['fashion'],
  'handbags': ['bags-accessories', 'fashion'],
  'jewelry': ['bags-accessories', 'fashion'],

  // Electronics
  'iphone': ['phones', 'electronics'],
  'android': ['phones', 'electronics'],
  'smartphone': ['phones', 'electronics'],
  'laptop': ['laptops', 'electronics', 'computers-technology'],
  'headphones': ['audio-headphones', 'electronics'],
  'earbuds': ['audio-headphones', 'electronics'],
  'gadgets': ['electronics'],

  // Home & Living
  'interior': ['home-decor', 'home-living'],
  'decor': ['home-decor', 'home-living'],
  'cookware': ['kitchen-dining', 'home-living'],

  // Beauty
  'skincareroutine': ['skincare', 'beauty'],
  'makeuptutorial': ['makeup', 'beauty'],
  'braids': ['hair-care', 'beauty'],
  'perfume': ['fragrance', 'beauty'],

  // Food & Groceries
  'foodie': ['food-groceries'],
  'streetfood': ['fresh-produce', 'food-groceries'],
  'baking': ['kitchen-dining', 'food-groceries'],

  // Vehicles
  'cardeals': ['cars', 'vehicles'],
  'autoparts': ['vehicle-parts', 'vehicles'],

  // Phones & accessories
  'phonecase': ['phone-cases', 'phones-accessories'],
  'usbc': ['chargers-cables', 'phones-accessories'],

  // Sports & Fitness
  'gym': ['gym-equipment', 'sports-fitness'],
  'workout': ['gym-equipment', 'sports-fitness'],
  'football': ['outdoor-sports', 'sports-fitness'],
};

/**
 * Topic terms approved to match the given category subtree.
 * `subtreeSlugs` must contain the selected slug AND all descendant
 * slugs (same expansion as listing filters). Returns a deduplicated
 * list; a topic is included when ANY of its mapped categories sits in
 * the subtree — selecting a parent still surfaces leaf-level topics.
 */
export function topicTermsForSubtree(subtreeSlugs: ReadonlySet<string>): string[] {
  const terms = new Set<string>();
  for (const [topic, slugs] of Object.entries(TOPIC_CATEGORY_MAP)) {
    if (slugs.some((slug) => subtreeSlugs.has(slug))) {
      terms.add(topic);
    }
  }
  return [...terms];
}

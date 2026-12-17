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
 * - Values are canonical category `slug`s from prisma/categories.data.js
 *   — never display names, never invented slugs, never deprecated
 *   slugs. When categories are renamed in the taxonomy, update the
 *   slugs here in the same change.
 * - Add a line when a real creator topic should match a category;
 *   prefer the most specific (leaf/subcategory) slug so parent filters
 *   still match via the subtree expansion.
 */
export const TOPIC_CATEGORY_MAP: Readonly<Record<string, readonly string[]>> = {
  // Fashion & Clothing — fashion-niche taxonomy.
  'streetwear': ['fashion', 'tops-shirts', 'trousers-bottoms', 'outerwear'],
  'vintage': ['fashion'],
  'thrift': ['fashion'],
  'ankara': ['ankara', 'ankara-outfits', 'traditional-cultural-wear', 'fabrics', 'fashion'],
  'asoebi': ['asoebi', 'asoebi-outfits', 'traditional-cultural-wear', 'fabrics', 'fashion'],
  'ootd': ['fashion'],
  'bridal': ['wedding-dresses', 'dresses-gowns', 'fashion'],

  // Fashion Accessories (restored — bags, shoes, jewellery)
  'handbag': ['bags-accessories', 'fashion-accessories'],
  'purse': ['bags-accessories', 'wallets-purses', 'fashion-accessories'],
  'backpack': ['bags-accessories', 'fashion-accessories'],
  'sneakers': ['shoes-footwear', 'fashion-accessories'],
  'heels': ['shoes-footwear', 'fashion-accessories'],
  'sandals': ['shoes-footwear', 'fashion-accessories'],
  'boots': ['shoes-footwear', 'fashion-accessories'],
  'jewelry': ['jewellery', 'fashion-accessories'],
  'necklace': ['jewellery', 'fashion-accessories'],
  'earrings': ['jewellery', 'fashion-accessories'],
  'bracelet': ['jewellery', 'fashion-accessories'],
  'ring': ['jewellery', 'fashion-accessories'],
  'watch': ['other-accessories', 'fashion-accessories'],
  'sunglasses': ['other-accessories', 'fashion-accessories'],
  'belt': ['other-accessories', 'fashion-accessories'],
  'scarf': ['other-accessories', 'fashion-accessories'],
  'hat': ['other-accessories', 'fashion-accessories'],

  // Beauty & Self-Care (5-root restructure)
  'skincareroutine': ['skincare', 'beauty-self-care'],
  'skincare': ['skincare', 'beauty-self-care'],
  'makeuptutorial': ['makeup-cosmetics', 'beauty-self-care'],
  'mua': ['makeup-artists', 'beauty-body-services', 'beauty-self-care'],
  'braids': ['braiding-hair', 'hair-styling-braiding', 'hair-haircare', 'beauty-self-care'],
  'wig': ['wigs', 'hair-haircare', 'beauty-self-care'],
  'weave': ['hair-extensions', 'hair-bundles', 'hair-haircare', 'beauty-self-care'],
  'frontal': ['frontals', 'hair-haircare', 'beauty-self-care'],
  'closure': ['closures', 'hair-haircare', 'beauty-self-care'],
  'humanhair': ['human-hair-extensions', 'hair-haircare', 'beauty-self-care'],
  'futurahair': ['synthetic-hair-extensions', 'hair-haircare', 'beauty-self-care'],
  'perfume': ['perfumes', 'fragrance', 'beauty-self-care'],
  'fragrance': ['fragrance', 'beauty-self-care'],
  'deodorant': ['deodorants', 'fragrance', 'beauty-self-care'],
  'nailart': ['nail-care', 'beauty-self-care'],
  'manicure': ['manicure', 'beauty-body-services', 'beauty-self-care'],
  'pedicure': ['pedicure', 'beauty-body-services', 'beauty-self-care'],
  'facial': ['facials-skincare-treatments', 'beauty-body-services', 'beauty-self-care'],
  'hairstyle': ['hair-styling-braiding', 'beauty-body-services', 'beauty-self-care'],
  'haircolor': ['hair-treatment', 'beauty-body-services', 'beauty-self-care'],
  'waxing': ['waxing-hair-removal', 'beauty-body-services', 'beauty-self-care'],
  'massage': ['body-massage', 'massage-therapy', 'beauty-body-services', 'beauty-self-care'],
  'woodtherapy': ['wood-therapy', 'beauty-body-services', 'beauty-self-care'],
  'bodysculpting': ['body-sculpting-treatments', 'beauty-body-services', 'beauty-self-care'],
  'teethwhitening': ['teeth-whitening-services', 'dental-oral-care', 'beauty-self-care'],
  'dental': ['dental-oral-care', 'beauty-self-care'],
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

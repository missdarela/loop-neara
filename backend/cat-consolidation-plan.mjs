// FYND Phase-1 taxonomy consolidation planner — READ-ONLY artifact generator.
// Reads cat-ids.tsv (id, slug, name, type, parent_slug) + cat-tree.txt,
// applies consolidation rules, emits proposed tree + ID mapping CSVs.
// Does NOT touch the database, schema, seeds, or app code.
import { readFileSync, writeFileSync } from 'node:fs';

const DIR = new URL('.', import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1');
const rows = readFileSync(DIR + 'cat-ids.tsv', 'utf8').trim().split('\n').map(l => {
  const [id, slug, name, type, parentSlug, hasDesc] = l.split('\t');
  return { id, slug, name, type, parentSlug: parentSlug || null };
});
const bySlug = new Map(rows.map(r => [r.slug, r]));

// ---------- RULES ----------
// reparent: existing slug -> new parent slug (null = root)
const REPARENT = {
  // furniture-home-decor-accessories children -> home-living
  'furniture': 'home-living', 'kitchen-dining': 'home-living', 'bedding-bath': 'home-living',
  'home-decor-accessories': 'home-living', 'lighting-electrical-fixtures': 'home-living',
  'plumbing-bathroom-fixtures': 'home-living', 'flooring-tiles-wall-finishes': 'home-living',
  'home-improvement-renovation': 'home-living',
  // service branches -> home-services
  'cleaning-home-maintenance': 'home-services', 'interior-design-decoration': 'home-services',
  // absorbed service leaves
  'office-cleaning': 'cleaning-home-maintenance', 'laundry-dry-cleaning': 'cleaning-home-maintenance',
  // construction materials -> property-real-estate
  'building-construction-materials': 'property-real-estate',
  // catch-alls -> other
  'other-products': 'other', 'other-services': 'other',
  // electronics consolidation
  'screen-protectors': 'electronics-accessories',
  // software -> technology-services
  'software': 'technology-services',
  // hair products -> fashion > wigs-hair-extensions
  'wigs': 'wigs-hair-extensions', 'human-hair-extensions': 'wigs-hair-extensions',
  'synthetic-hair-extensions': 'wigs-hair-extensions', 'braiding-hair': 'wigs-hair-extensions',
  // food-groceries survivors
  'beverages': 'food-beverages', 'snacks-packaged-food': 'food-beverages',
  // barbershop -> beauty > hair
  'barbershop': 'hair',
};
const RENAME = {
  'fashion': 'Fashion & Clothing',
  'automotive': 'Vehicles & Automotive',
  'education-tutoring': 'Education & Learning',
  'technology-services': 'Technology & Digital Services',
  'events-photography': 'Events, Entertainment & Photography',
  'software': 'Software & SaaS',
};
const RETYPE = {
  'education-tutoring': 'BOTH', 'technology-services': 'BOTH',
  'events-photography': 'BOTH', 'sports-fitness': 'BOTH',
  'home-living': 'BOTH',
};
const DEPRECATE = new Set([
  // legacy duplicate roots
  'electronics', 'computers-technology', 'phones-accessories', 'vehicles', 'automotive-services',
  'food-groceries', 'beauty', 'beauty-services', 'cleaning-services', 'repairs-maintenance',
  'furniture-home-decor-accessories',
  // merged leaves (0 listings unless noted)
  'phones', 'audio-headphones', 'tvs-displays', 'components-parts', 'chargers-cables',
  'cars', 'vehicle-parts', 'car-repair', 'towing', 'fresh-produce', 'home-cleaning',
  'electronics-repair', 'general-maintenance', 'home-decor',
  'hair-salon', 'makeup-artistry', 'nail-care',
  'skincare', 'hair-care', 'fragrance',
]);
// MERGE targets for deprecated leaves (canonical survivor)
const MERGE_TARGET = {
  'phones': 'smartphones', 'audio-headphones': 'headphones', 'tvs-displays': 'televisions',
  'components-parts': 'computer-components', 'chargers-cables': 'chargers',
  'cars': 'cars-vehicles', 'vehicle-parts': 'spare-parts-accessories',
  'car-repair': 'vehicle-repairs-maintenance', 'towing': 'towing-roadside-assistance',
  'fresh-produce': 'fruits-vegetables', 'home-cleaning': 'residential-cleaning',
  'electronics-repair': 'device-repair', 'general-maintenance': 'general-handyman-services',
  'home-decor': 'home-decor-accessories',
  'hair-salon': 'hair-styling', 'makeup-artistry': 'professional-makeup', 'nail-care': 'manicure',
  'skincare': 'skincare-products', 'hair-care': 'hair-care-products', 'fragrance': 'perfumes',
};

// NEW nodes: [slug, name, type, parentSlug, allowsRent]
const ADDS = [
  // ── fashion (root stays PRODUCT; branches stay product-only) ──
  // womens-clothing / mens-clothing / shoes-footwear / bags-accessories already exist under fashion
  ['dresses', 'Dresses', 'PRODUCT', 'womens-clothing', 1],
  ['tops-bottoms', 'Tops & Bottoms', 'PRODUCT', 'womens-clothing', 0],
  ['traditional-wear', 'Traditional & Cultural Wear', 'PRODUCT', 'womens-clothing', 0],
  ['plus-size', 'Plus Size', 'PRODUCT', 'womens-clothing', 0],
  ['casual-wear', 'Casual Wear', 'PRODUCT', 'mens-clothing', 0],
  ['formal-wear', 'Formal & Native Wear', 'PRODUCT', 'mens-clothing', 0],
  ['kids-clothing', "Kids' Clothing", 'PRODUCT', 'fashion', 0],
  ['casual-footwear', 'Casual Footwear', 'PRODUCT', 'shoes-footwear', 0],
  ['formal-footwear', 'Formal Footwear', 'PRODUCT', 'shoes-footwear', 1],
  ['sports-footwear', 'Sports Footwear', 'PRODUCT', 'shoes-footwear', 0],
  ['kids-footwear', "Kids' Footwear", 'PRODUCT', 'shoes-footwear', 0],
  ['jewellery', 'Jewellery', 'PRODUCT', 'fashion', 0],
  ['lingerie-underwear', 'Lingerie & Underwear', 'PRODUCT', 'fashion', 0],
  ['bridal-wedding-wear', 'Bridal & Wedding Wear', 'PRODUCT', 'fashion', 0],
  ['wedding-dresses', 'Wedding Dresses', 'PRODUCT', 'bridal-wedding-wear', 1],
  ['occasion-wear', 'Occasion & Bridesmaid Wear', 'PRODUCT', 'bridal-wedding-wear', 1],
  ['bridal-accessories', 'Bridal Accessories', 'PRODUCT', 'bridal-wedding-wear', 0],
  ['wigs-hair-extensions', 'Wigs & Hair Extensions', 'PRODUCT', 'fashion', 0],
  ['activewear', 'Activewear & Sportswear', 'PRODUCT', 'fashion', 0],
  // ── equipment-rentals (NEW root) ──
  ['equipment-rentals', 'Equipment & Rentals', 'BOTH', null, 0],
  ['construction-machinery', 'Construction Machinery', 'PRODUCT', 'equipment-rentals', 1],
  ['heavy-equipment', 'Heavy Equipment', 'PRODUCT', 'equipment-rentals', 1],
  ['generators-power', 'Generators & Power Equipment', 'PRODUCT', 'equipment-rentals', 1],
  ['tools-equipment-hire', 'Tools & Equipment Hire', 'PRODUCT', 'equipment-rentals', 1],
  ['catering-event-equipment', 'Catering & Event Equipment', 'BOTH', 'equipment-rentals', 0],
  ['tents-structures', 'Tents & Structures', 'PRODUCT', 'catering-event-equipment', 1],
  ['sound-lighting-rental', 'Sound & Lighting', 'PRODUCT', 'catering-event-equipment', 1],
  ['event-furniture-decor', 'Event Furniture & Decor', 'PRODUCT', 'catering-event-equipment', 1],
  ['catering-kitchen-equipment', 'Catering & Kitchen Equipment', 'PRODUCT', 'catering-event-equipment', 1],
  ['furniture-appliance-hire', 'Furniture & Appliance Hire', 'PRODUCT', 'equipment-rentals', 1],
  ['party-event-supplies', 'Party & Event Supplies', 'PRODUCT', 'equipment-rentals', 1],
  // ── property-real-estate (NEW root) ──
  ['property-real-estate', 'Real Estate & Property', 'BOTH', null, 0],
  ['real-estate-sales', 'Real Estate for Sale', 'BOTH', 'property-real-estate', 0],
  ['residential-properties', 'Residential Properties', 'PRODUCT', 'real-estate-sales', 0],
  ['commercial-properties', 'Commercial Properties', 'PRODUCT', 'real-estate-sales', 0],
  ['land-plots', 'Land & Plots', 'PRODUCT', 'real-estate-sales', 0],
  ['real-estate-rentals', 'Real Estate for Rent', 'BOTH', 'property-real-estate', 1],
  ['residential-rentals', 'Residential Rentals', 'PRODUCT', 'real-estate-rentals', 1],
  ['commercial-rentals', 'Commercial Rentals', 'PRODUCT', 'real-estate-rentals', 1],
  ['short-stay-rentals', 'Short-Stay & Vacation Rentals', 'PRODUCT', 'real-estate-rentals', 1],
  ['property-services', 'Property Services', 'SERVICE', 'property-real-estate', 0],
  ['construction-services', 'Construction Services', 'SERVICE', 'property-real-estate', 0],
  // ── education-tutoring (retype BOTH) additions ──
  ['exam-prep-certification', 'Exam Prep & Certification', 'SERVICE', 'education-tutoring', 0],
  ['online-courses-edtech', 'Online Courses & EdTech', 'BOTH', 'education-tutoring', 0],
  ['self-paced-courses', 'Self-Paced Courses', 'PRODUCT', 'online-courses-edtech', 0],
  ['live-online-classes', 'Live Online Classes', 'SERVICE', 'online-courses-edtech', 0],
  ['vocational-training', 'Vocational Training', 'SERVICE', 'education-tutoring', 0],
  ['educational-institutions', 'Educational Institutions', 'SERVICE', 'education-tutoring', 0],
  ['learning-materials', 'Learning Materials', 'PRODUCT', 'education-tutoring', 0],
  ['professional-development', 'Professional Development', 'SERVICE', 'education-tutoring', 0],
  // ── technology-services (retype BOTH) additions ──
  ['digital-marketing-design', 'Digital Marketing & Design', 'SERVICE', 'technology-services', 0],
  ['cybersecurity-cloud', 'Cybersecurity & Cloud Services', 'SERVICE', 'technology-services', 0],
  ['tech-training-bootcamps', 'Tech Training & Bootcamps', 'SERVICE', 'technology-services', 0],
  // ── professional-services additions ──
  ['financial-insurance-services', 'Financial & Insurance Services', 'SERVICE', 'professional-services', 0],
  ['hr-recruitment-staffing', 'HR & Recruitment', 'SERVICE', 'professional-services', 0],
  ['translation-language-services', 'Translation & Language Services', 'SERVICE', 'professional-services', 0],
  // ── home-services additions ──
  ['gardening-outdoor-services', 'Gardening & Outdoor Services', 'SERVICE', 'home-services', 0],
  // ── events-photography (retype BOTH) additions ──
  ['event-tickets', 'Event Tickets', 'PRODUCT', 'events-photography', 0],
  ['live-entertainment-services', 'Live Entertainment & Performers', 'SERVICE', 'events-photography', 0],
  // ── sports-fitness (retype BOTH) additions ──
  ['fitness-wellness-services', 'Fitness & Wellness Services', 'BOTH', 'sports-fitness', 0],
  ['personal-training', 'Personal Training', 'SERVICE', 'fitness-wellness-services', 0],
  ['group-fitness-classes', 'Group Fitness Classes', 'SERVICE', 'fitness-wellness-services', 0],
  ['sports-coaching-lessons', 'Sports Coaching & Lessons', 'SERVICE', 'fitness-wellness-services', 0],
  ['yoga-pilates-classes', 'Yoga & Pilates Classes', 'SERVICE', 'fitness-wellness-services', 0],
  // ── NEW roots ──
  ['pets-animals', 'Pets & Animals', 'BOTH', null, 0],
  ['live-pets', 'Live Pets & Animals', 'PRODUCT', 'pets-animals', 0],
  ['pet-supplies', 'Pet Supplies', 'PRODUCT', 'pets-animals', 0],
  ['pet-care-services', 'Pet Care Services', 'SERVICE', 'pets-animals', 0],
  ['agriculture-farming', 'Agriculture & Farming', 'BOTH', null, 0],
  ['live-stock-poultry', 'Livestock & Poultry', 'PRODUCT', 'agriculture-farming', 0],
  ['farm-equipment', 'Farm Equipment & Machinery', 'PRODUCT', 'agriculture-farming', 1],
  ['farming-inputs', 'Farming Inputs & Supplies', 'PRODUCT', 'agriculture-farming', 0],
  ['agricultural-services', 'Agricultural Services', 'SERVICE', 'agriculture-farming', 0],
  ['arts-crafts-collectibles', 'Arts, Crafts & Collectibles', 'BOTH', null, 0],
  ['handmade-crafts', 'Handmade Crafts', 'PRODUCT', 'arts-crafts-collectibles', 0],
  ['art-collectibles', 'Art & Collectibles', 'PRODUCT', 'arts-crafts-collectibles', 0],
  ['craft-supplies', 'Craft Supplies', 'PRODUCT', 'arts-crafts-collectibles', 0],
  ['custom-art-services', 'Custom Art & Restoration Services', 'SERVICE', 'arts-crafts-collectibles', 0],
  ['baby-kids', 'Baby & Kids', 'BOTH', null, 0],
  ['baby-gear', 'Baby Gear & Equipment', 'PRODUCT', 'baby-kids', 1],
  ['baby-care-products', 'Baby Care Products', 'PRODUCT', 'baby-kids', 0],
  ['toys-games', 'Toys & Games', 'PRODUCT', 'baby-kids', 0],
  ['books-media-stationery', 'Books, Media & Stationery', 'BOTH', null, 0],
  ['books-magazines', 'Books & Magazines', 'PRODUCT', 'books-media-stationery', 0],
  ['stationery-office-supplies', 'Stationery & Office Supplies', 'PRODUCT', 'books-media-stationery', 0],
  ['printing-services', 'Printing & Publishing Services', 'SERVICE', 'books-media-stationery', 0],
  ['health-wellness', 'Health & Wellness', 'BOTH', null, 0],
  ['medical-supplies', 'Medical Supplies', 'PRODUCT', 'health-wellness', 0],
  ['wellness-supplements', 'Wellness & Supplements', 'PRODUCT', 'health-wellness', 0],
  ['home-healthcare-services', 'Home Healthcare Services', 'SERVICE', 'health-wellness', 0],
  ['logistics-moving', 'Logistics & Moving', 'BOTH', null, 0],
  ['moving-services', 'Moving & Relocation Services', 'SERVICE', 'logistics-moving', 0],
  ['delivery-courier-services', 'Delivery & Courier Services', 'SERVICE', 'logistics-moving', 0],
  ['storage-solutions', 'Storage Solutions', 'PRODUCT', 'logistics-moving', 1],
  ['other', 'Other', 'BOTH', null, 0],
];

// allowsRent on EXISTING leaves (id preserved)
const RENT_FLAGS = new Set([
  'new-cars','used-cars','suvs-crossovers','trucks-pickups','vans-buses','tricycles-keke',
  'commercial-vehicles','electric-vehicles','project-cars',
  'laptops','desktop-computers','cameras','consoles','monitors',
  'sofas-couches','beds-bed-frames','wardrobes','chairs','mattresses','dining-tables-sets',
  'wigs','human-hair-extensions','synthetic-hair-extensions',
  'refrigerators','washing-machines','air-conditioners','televisions','vacuum-cleaners',
]);

// ---------- BUILD PROPOSED TREE ----------
const nodes = new Map(); // slug -> node
for (const r of rows) {
  nodes.set(r.slug, {
    slug: r.slug, name: RENAME[r.slug] ?? r.name, type: RETYPE[r.slug] ?? r.type,
    parentSlug: REPARENT[r.slug] !== undefined ? REPARENT[r.slug] : r.parentSlug,
    id: r.id, isNew: false,
    deprecated: DEPRECATE.has(r.slug),
    allowsRent: RENT_FLAGS.has(r.slug) ? 1 : 0,
    mergeTarget: MERGE_TARGET[r.slug] ?? '',
  });
}
for (const [slug, name, type, parentSlug, rent] of ADDS) {
  if (nodes.has(slug)) throw new Error('ADD slug collision: ' + slug);
  nodes.set(slug, { slug, name, type, parentSlug, id: '(new)', isNew: true, deprecated: false, allowsRent: rent, mergeTarget: '' });
}

// validation
const depth = (n) => { let d = 0, c = n; const seen = new Set(); while (c) { if (seen.has(c.slug)) throw new Error('cycle at ' + c.slug); seen.add(c.slug); c = c.parentSlug ? nodes.get(c.parentSlug) : null; d++; } return d; };
let maxD = 0; const byDepth = { 1: 0, 2: 0, 3: 0 };
for (const n of nodes.values()) { const d = depth(n); maxD = Math.max(maxD, d); byDepth[d] = (byDepth[d] || 0) + 1; if (d > 3) console.log('DEPTH>3:', n.slug); }
// orphan check
for (const n of nodes.values()) if (n.parentSlug && !nodes.has(n.parentSlug)) console.log('ORPHAN:', n.slug, '->', n.parentSlug);

// children map
const childrenOf = (slug) => [...nodes.values()].filter(n => n.parentSlug === slug).sort((a, b) => a.name.localeCompare(b.name));
const roots = [...nodes.values()].filter(n => !n.parentSlug).sort((a, b) => a.name.localeCompare(b.name));

// ---------- OUTPUTS ----------
// 1) proposed tree text
let tree = '';
const walk = (n, ind) => {
  tree += `${ind}${n.slug} [${n.type}]${n.deprecated ? ' DEPRECATED' : ''}${n.allowsRent ? ' RENT' : ''}${n.isNew ? ' NEW' : ''}\n`;
  for (const c of childrenOf(n.slug)) walk(c, ind + '  ');
};
for (const r of roots) walk(r, '');
writeFileSync(DIR + 'proposed-tree.txt', tree);

// 2b) full mapping for EVERY existing category
let map = 'slug\tname\ttype\texisting_id\tcurrent_parent\tproposed_parent\tproposed_type\tproposed_name\taction\ttarget_or_reason\n';
for (const r of rows) {
  const n = nodes.get(r.slug);
  let action, reason;
  if (n.deprecated) { action = MERGE_TARGET[r.slug] ? 'MERGE' : 'DEPRECATE'; reason = MERGE_TARGET[r.slug] ? `dup of ${MERGE_TARGET[r.slug]}` : 'legacy duplicate/empty branch'; }
  else if (n.isNew) action = 'ADD';
  else {
    const changed = [];
    if (n.parentSlug !== r.parentSlug) changed.push('reparent');
    if (n.name !== r.name) changed.push('rename');
    if (n.type !== r.type) changed.push('retype');
    action = changed.length ? changed.join('+').toUpperCase() : 'KEEP';
    reason = changed.join(', ') || 'unchanged';
  }
  map += [r.slug, n.name, r.type, r.id, r.parentSlug ?? '', n.parentSlug ?? '', n.type, n.name, action, reason].join('\t') + '\n';
}
// add rows for NEW nodes
for (const [slug, name, type, parentSlug, rent] of ADDS) {
  const n = nodes.get(slug);
  map += [slug, name, '(new)', '', '', parentSlug ?? '', type, name, 'ADD', 'new category'].join('\t') + '\n';
}
writeFileSync(DIR + 'category-id-mapping.tsv', map);

// 3) summary
const counts = { existing: rows.length, proposed: nodes.size, added: ADDS.length, deprecated: DEPRECATE.size, roots: roots.length };
const typeDist = {};
for (const n of nodes.values()) if (!n.deprecated) typeDist[n.type] = (typeDist[n.type] || 0) + 1;
console.log(JSON.stringify({ counts, maxDepth: maxD, depthDist: byDepth, typeDist, roots: roots.map(r => r.slug) }, null, 1));

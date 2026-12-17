// Generates prisma/categories.data.js — the canonical FYND taxonomy.
// Read-only w.r.t. app code; emits a seed-data module consumed by seed.js.
// Rules mirror cat-consolidation-plan.mjs (Phase-1 approved mapping).
import { readFileSync, writeFileSync } from 'node:fs';

const DIR = new URL('.', import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1');
const rows = readFileSync(DIR + 'cat-full.tsv', 'utf8').trim().split('\n').map(l => {
  const [slug, name, type, parentSlug, description] = l.split('\t');
  return { slug, name, type, parentSlug: parentSlug || null, description: description || null };
});

const REPARENT = {
  'furniture': 'home-living', 'kitchen-dining': 'home-living', 'bedding-bath': 'home-living',
  'home-decor-accessories': 'home-living', 'lighting-electrical-fixtures': 'home-living',
  'plumbing-bathroom-fixtures': 'home-living', 'flooring-tiles-wall-finishes': 'home-living',
  'home-improvement-renovation': 'home-living',
  'office-cleaning': 'cleaning-home-maintenance', 'laundry-dry-cleaning': 'cleaning-home-maintenance',
  'building-construction-materials': 'property-real-estate',
  'other-products': 'other', 'other-services': 'other',
  'screen-protectors': 'electronics-accessories',
  'software': 'technology-services',
  'beverages': 'food-beverages', 'snacks-packaged-food': 'food-beverages',
  'barbershop': 'hair',
};
const RENAME = {
  'fashion': 'Fashion & Clothing', 'automotive': 'Vehicles & Automotive',
  'education-tutoring': 'Education & Learning',
  'technology-services': 'Technology & Digital Services',
  'events-photography': 'Events, Entertainment & Photography',
  'software': 'Software & SaaS',
};
const RETYPE = {
  'education-tutoring': 'BOTH', 'technology-services': 'BOTH',
  'events-photography': 'BOTH', 'sports-fitness': 'BOTH', 'home-living': 'BOTH',
  // Fashion hosts both product branches and fashion service leaves.
  'fashion': 'BOTH',
};
const DEPRECATED = new Set([
  'electronics', 'computers-technology', 'phones-accessories', 'vehicles', 'automotive-services',
  'food-groceries', 'beauty', 'beauty-services', 'cleaning-services', 'repairs-maintenance',
  'furniture-home-decor-accessories',
  'phones', 'audio-headphones', 'tvs-displays', 'components-parts', 'chargers-cables',
  'cars', 'vehicle-parts', 'car-repair', 'towing', 'fresh-produce', 'home-cleaning',
  'electronics-repair', 'general-maintenance', 'home-decor',
  'hair-salon', 'makeup-artistry', 'nail-care', 'skincare', 'hair-care', 'fragrance',
  // ── Fashion pivot ──────────────────────────────────────────────
  // Out-of-scope fashion categories are retired, not deleted — existing
  // listings/stores keep resolving them, pickers and discovery hide them.
  // Bags, shoes, jewellery, accessories, wigs/hair extensions and
  // lingerie are excluded from the fashion marketplace.
  'womens-clothing', 'mens-clothing', 'shoes-footwear', 'bags-accessories',
  'dresses', 'tops-bottoms', 'traditional-wear', 'plus-size', 'casual-wear',
  'formal-wear', 'kids-clothing', 'casual-footwear', 'formal-footwear',
  'sports-footwear', 'kids-footwear', 'jewellery', 'lingerie-underwear',
  'bridal-wedding-wear', 'occasion-wear', 'bridal-accessories',
  'wigs-hair-extensions', 'activewear',
  'wigs', 'human-hair-extensions', 'synthetic-hair-extensions', 'braiding-hair',
  // Old makeup product slugs retired in favour of the new makeup-cosmetics
  // branch under beauty-personal-care (added below in ADDS).
  'makeup', 'bridal-makeup', 'everyday-makeup', 'professional-makeup',
  'makeup-workshops', 'one-on-one-makeup-lessons', 'online-makeup-training',
  'makeup-certification-courses', 'eyeshadow-palettes', 'foundations',
  'lip-products', 'makeup-brushes-kits',
]);

// ── Marketplace cleanup ──────────────────────────────────────────
// FYND is now fashion + beauty only. All non-fashion/beauty roots are
// deprecated (hidden from pickers/discovery) but kept in the DB for
// historical listing references. Their descendants are deprecated
// transitively — the generator skips them so they never re-seed as
// active nodes.
const ROOTS_TO_DEPRECATE = new Set([
  'agriculture-farming', 'arts-crafts-collectibles', 'baby-kids',
  'books-media-stationery', 'education-tutoring', 'electronics-gadgets',
  'equipment-rentals', 'events-photography', 'food-beverages',
  'health-wellness', 'home-living', 'home-services', 'logistics-moving',
  'other', 'pets-animals', 'professional-services', 'property-real-estate',
  'sports-fitness', 'technology-services', 'automotive',
  // Old beauty root — replaced by beauty-self-care (5-root restructure).
  // All TSV descendants are deprecated transitively; the new
  // Beauty & Self-Care tree is defined entirely in ADDS below.
  'beauty-personal-care',
]);
const RENT = new Set([
  'new-cars','used-cars','suvs-crossovers','trucks-pickups','vans-buses','tricycles-keke',
  'commercial-vehicles','electric-vehicles','project-cars',
  'laptops','desktop-computers','cameras','consoles','monitors',
  'sofas-couches','beds-bed-frames','wardrobes','chairs','mattresses','dining-tables-sets',
  'refrigerators','washing-machines','air-conditioners','televisions','vacuum-cleaners',
  'wigs','human-hair-extensions','synthetic-hair-extensions',
]);

// [slug, name, type, parentSlug, allowsRent]
const ADDS = [
  // ── Fashion & Clothing (root: fashion, from TSV) ───────────────
  // Garment-type branches hold PRODUCT leaves. Fabrics and fashion
  // services are promoted to their own roots (see below).
  ['dresses-gowns','Dresses & Gowns','BOTH','fashion',0],
  ['one-piece-outfits','One-Piece Outfits','BOTH','fashion',0],
  ['tops-shirts','Tops & Shirts','BOTH','fashion',0],
  ['trousers-bottoms','Trousers & Bottoms','BOTH','fashion',0],
  ['outerwear','Outerwear','BOTH','fashion',0],
  ['traditional-cultural-wear','Traditional & Cultural Wear','BOTH','fashion',0],
  ['sports-activewear','Sports & Activewear','BOTH','fashion',0],
  ["baby-childrens-clothing","Baby & Children's Clothing",'BOTH','fashion',0],
  ['casual-dresses','Casual Dresses','PRODUCT','dresses-gowns',0],
  ['church-sunday-dresses','Church & Sunday Dresses','PRODUCT','dresses-gowns',0],
  ['evening-gowns','Evening Gowns','PRODUCT','dresses-gowns',0],
  ['party-dresses','Party Dresses','PRODUCT','dresses-gowns',0],
  ['maxi-midi-mini-dresses','Maxi, Midi & Mini Dresses','PRODUCT','dresses-gowns',0],
  ['wedding-dresses','Wedding Dresses','PRODUCT','dresses-gowns',1],
  ['modest-dresses','Modest Dresses','PRODUCT','dresses-gowns',0],
  ['playsuits','Playsuits','PRODUCT','one-piece-outfits',0],
  ['jumpsuits','Jumpsuits','PRODUCT','one-piece-outfits',0],
  ['rompers','Rompers','PRODUCT','one-piece-outfits',0],
  ['boilersuits','Boilersuits','PRODUCT','one-piece-outfits',0],
  ['t-shirts','T-Shirts','PRODUCT','tops-shirts',0],
  ['polo-shirts','Polo Shirts','PRODUCT','tops-shirts',0],
  ['vintage-shirts','Vintage Shirts','PRODUCT','tops-shirts',0],
  ['formal-shirts','Formal Shirts','PRODUCT','tops-shirts',0],
  ['casual-shirts','Casual Shirts','PRODUCT','tops-shirts',0],
  ['blouses','Blouses','PRODUCT','tops-shirts',0],
  ['crop-tops','Crop Tops','PRODUCT','tops-shirts',0],
  ['tank-tops','Tank Tops','PRODUCT','tops-shirts',0],
  ['jeans','Jeans','PRODUCT','trousers-bottoms',0],
  ['plain-trousers','Plain Trousers','PRODUCT','trousers-bottoms',0],
  ['joggers','Joggers','PRODUCT','trousers-bottoms',0],
  ['cargo-pants','Cargo Pants','PRODUCT','trousers-bottoms',0],
  ['leggings','Leggings','PRODUCT','trousers-bottoms',0],
  ['shorts','Shorts','PRODUCT','trousers-bottoms',0],
  ['skirts','Skirts','PRODUCT','trousers-bottoms',0],
  ['jackets','Jackets','PRODUCT','outerwear',0],
  ['blazers','Blazers','PRODUCT','outerwear',0],
  ['coats','Coats','PRODUCT','outerwear',0],
  ['cardigans','Cardigans','PRODUCT','outerwear',0],
  ['hoodies','Hoodies','PRODUCT','outerwear',0],
  ['sweatshirts','Sweatshirts','PRODUCT','outerwear',0],
  ['vests','Vests','PRODUCT','outerwear',0],
  ['senator-wear','Senator Wear','PRODUCT','traditional-cultural-wear',0],
  ['agbada','Agbada','PRODUCT','traditional-cultural-wear',0],
  ['kaftans','Kaftans','PRODUCT','traditional-cultural-wear',0],
  ['jalabiya','Jalabiya','PRODUCT','traditional-cultural-wear',0],
  ['native-two-piece','Native Two-Piece','PRODUCT','traditional-cultural-wear',0],
  ['traditional-gowns','Traditional Gowns','PRODUCT','traditional-cultural-wear',0],
  ['ankara-outfits','Ankara Outfits','PRODUCT','traditional-cultural-wear',0],
  ['asoebi-outfits','Asoebi Outfits','PRODUCT','traditional-cultural-wear',0],
  ['gym-wear','Gym Wear','PRODUCT','sports-activewear',0],
  ['sports-bras','Sports Bras','PRODUCT','sports-activewear',0],
  ['workout-leggings','Workout Leggings','PRODUCT','sports-activewear',0],
  ['jogger-sets','Jogger Sets','PRODUCT','sports-activewear',0],
  ['activewear-sets','Activewear Sets','PRODUCT','sports-activewear',0],
  ["newborn-clothing",'Newborn Clothing','PRODUCT','baby-childrens-clothing',0],
  ['baby-outfits','Baby Outfits','PRODUCT','baby-childrens-clothing',0],
  ['toddler-clothing','Toddler Clothing','PRODUCT','baby-childrens-clothing',0],
  ["boys-clothing","Boys' Clothing",'PRODUCT','baby-childrens-clothing',0],
  ["girls-clothing","Girls' Clothing",'PRODUCT','baby-childrens-clothing',0],
  ["childrens-occasion-wear","Children's Occasion Wear",'PRODUCT','baby-childrens-clothing',0],

  // ── Fabrics & Textiles (new root) ──────────────────────────────
  // Promoted from a child of `fashion` to its own top-level root.
  // Fabric leaves keep their existing slugs so listing relationships
  // are preserved. allowsRent preserved for fabric-by-the-yard sales.
  ['fabrics','Fabrics & Textiles','BOTH',null,0],
  ['ankara','Ankara','PRODUCT','fabrics',0],
  ['asoebi','Asoebi','PRODUCT','fabrics',0],
  ['lace','Lace','PRODUCT','fabrics',0],
  ['chiffon','Chiffon','PRODUCT','fabrics',0],
  ['cotton','Cotton','PRODUCT','fabrics',0],
  ['silk','Silk','PRODUCT','fabrics',0],
  ['other-fabrics','Other Fabrics','PRODUCT','fabrics',0],
  ['linen','Linen','PRODUCT','fabrics',0],
  ['organza','Organza','PRODUCT','fabrics',0],
  ['suede','Suede','PRODUCT','fabrics',0],
  ['satin','Satin','PRODUCT','fabrics',0],
  ['denim','Denim','PRODUCT','fabrics',0],
  ['velvet','Velvet','PRODUCT','fabrics',0],
  ['crepe','Crepe','PRODUCT','fabrics',0],
  ['tulle','Tulle','PRODUCT','fabrics',0],
  ['wool','Wool','PRODUCT','fabrics',0],
  ['jersey','Jersey','PRODUCT','fabrics',0],
  ['polyester','Polyester','PRODUCT','fabrics',0],
  ['georgette','Georgette','PRODUCT','fabrics',0],

  // ── Fashion Services (new root) ────────────────────────────────
  // Promoted from children of `fashion` to their own SERVICE root.
  ['fashion-services','Fashion Services','BOTH',null,0],
  // Approved rename: "Amendments", not "Alterations". New slug; the old
  // 'tailoring-alterations' row (if present) is retired by the orphan
  // pass in seed.js and stays resolvable for legacy references.
  ['tailoring-amendments','Tailoring & Amendments','SERVICE','fashion-services',0],
  ['fashion-design','Fashion Design','SERVICE','fashion-services',0],
  ['personal-styling','Personal Styling','SERVICE','fashion-services',0],
  ['fashion-photography','Fashion Photography','SERVICE','fashion-services',0],
  ['clothing-rental','Clothing Rental','SERVICE','fashion-services',0],
  ['fashion-consulting','Fashion Consulting','SERVICE','fashion-services',0],

  // ── Fashion Accessories (new root) ─────────────────────────────
  // Restores previously deprecated bags, shoes and jewellery under a
  // dedicated root. Slugs are reused where they existed in the old
  // taxonomy (bags-accessories, shoes-footwear, jewellery) so existing
  // listing relationships are preserved. New leaf slugs are added for
  // the structured subcategories.
  ['fashion-accessories','Fashion Accessories','BOTH',null,0],
  // Bags & Handbags
  ['bags-accessories','Bags & Handbags','BOTH','fashion-accessories',0],
  ['handbags','Handbags','PRODUCT','bags-accessories',0],
  ['tote-bags','Tote Bags','PRODUCT','bags-accessories',0],
  ['shoulder-bags','Shoulder Bags','PRODUCT','bags-accessories',0],
  ['crossbody-bags','Crossbody Bags','PRODUCT','bags-accessories',0],
  ['clutches','Clutches','PRODUCT','bags-accessories',0],
  ['backpacks','Backpacks','PRODUCT','bags-accessories',0],
  ['travel-bags','Travel Bags','PRODUCT','bags-accessories',0],
  // Shoes & Footwear
  ['shoes-footwear','Shoes & Footwear','BOTH','fashion-accessories',0],
  ['sneakers','Sneakers','PRODUCT','shoes-footwear',0],
  ['heels','Heels','PRODUCT','shoes-footwear',0],
  ['flats','Flats','PRODUCT','shoes-footwear',0],
  ['sandals','Sandals','PRODUCT','shoes-footwear',0],
  ['boots','Boots','PRODUCT','shoes-footwear',0],
  ['slippers','Slippers','PRODUCT','shoes-footwear',0],
  ['loafers','Loafers','PRODUCT','shoes-footwear',0],
  // Jewellery
  ['jewellery','Jewellery','BOTH','fashion-accessories',0],
  ['necklaces','Necklaces','PRODUCT','jewellery',0],
  ['earrings','Earrings','PRODUCT','jewellery',0],
  ['bracelets','Bracelets','PRODUCT','jewellery',0],
  ['rings','Rings','PRODUCT','jewellery',0],
  ['anklets','Anklets','PRODUCT','jewellery',0],
  ['jewellery-sets','Jewellery Sets','PRODUCT','jewellery',0],
  // Other Accessories
  ['other-accessories','Other Accessories','BOTH','fashion-accessories',0],
  ['sunglasses','Sunglasses','PRODUCT','other-accessories',0],
  ['belts','Belts','PRODUCT','other-accessories',0],
  ['watches','Watches','PRODUCT','other-accessories',0],
  ['hats-caps','Hats & Caps','PRODUCT','other-accessories',0],
  ['scarves','Scarves','PRODUCT','other-accessories',0],
  ['wallets-purses','Wallets & Purses','PRODUCT','other-accessories',0],
  ['fashion-accessories-misc','Other Fashion Accessories','PRODUCT','other-accessories',0],

  // ── Beauty & Self-Care (new root) ──────────────────────────────
  // Replaces the old beauty-personal-care tree. Seven branches cover
  // skincare, makeup, fragrance, hair, nail, body services and dental.
  // Hair products reuse existing slugs (wigs, human-hair-extensions,
  // synthetic-hair-extensions→"Futura Hair", braiding-hair) so listing
  // relationships are preserved. allowsRent preserved for wigs/hair.
  ['beauty-self-care','Beauty & Self-Care','BOTH',null,0],
  // 2.1 Skincare (products)
  ['skincare','Skincare','BOTH','beauty-self-care',0],
  ['facial-cleansers','Facial Cleansers','PRODUCT','skincare',0],
  ['toners','Toners','PRODUCT','skincare',0],
  ['serums-treatments','Serums & Treatments','PRODUCT','skincare',0],
  ['moisturisers','Moisturisers','PRODUCT','skincare',0],
  ['sunscreen','Sunscreen','PRODUCT','skincare',0],
  ['face-masks-exfoliators','Face Masks & Exfoliators','PRODUCT','skincare',0],
  ['body-care','Body Care','PRODUCT','skincare',0],
  ['lip-care','Lip Care','PRODUCT','skincare',0],
  // Catch-all leaf reused from the legacy tree — keeps the existing
  // 'skincare-products' listings under an active category.
  ['skincare-products','Skincare Products','PRODUCT','skincare',0],
  // 2.2 Makeup & Cosmetics (products)
  ['makeup-cosmetics','Makeup & Cosmetics','BOTH','beauty-self-care',0],
  ['foundation-concealer','Foundation & Concealer','PRODUCT','makeup-cosmetics',0],
  ['powder','Powder','PRODUCT','makeup-cosmetics',0],
  ['lipsticks-lip-gloss','Lipsticks & Lip Gloss','PRODUCT','makeup-cosmetics',0],
  ['eyeshadow-eyeliner','Eyeshadow & Eyeliner','PRODUCT','makeup-cosmetics',0],
  ['mascara-lashes','Mascara & Lashes','PRODUCT','makeup-cosmetics',0],
  ['blush-highlighter','Blush & Highlighter','PRODUCT','makeup-cosmetics',0],
  ['makeup-tools-brushes','Makeup Tools & Brushes','PRODUCT','makeup-cosmetics',0],
  // 2.3 Fragrance (products)
  ['fragrance','Fragrance','BOTH','beauty-self-care',0],
  ['perfumes','Perfumes','PRODUCT','fragrance',0],
  ['body-mists','Body Mists','PRODUCT','fragrance',0],
  ['deodorants','Deodorants','PRODUCT','fragrance',0],
  ['fragrance-oils','Fragrance Oils','PRODUCT','fragrance',0],
  // 2.4 Hair & Haircare (products)
  ['hair-haircare','Hair & Haircare','BOTH','beauty-self-care',0],
  ['wigs','Wigs','PRODUCT','hair-haircare',1],
  ['human-hair-extensions','Human Hair','PRODUCT','hair-haircare',1],
  ['synthetic-hair-extensions','Futura Hair','PRODUCT','hair-haircare',1],
  ['hair-extensions','Hair Extensions','PRODUCT','hair-haircare',0],
  ['braiding-hair','Braids & Braiding Hair','PRODUCT','hair-haircare',0],
  ['hair-bundles','Hair Bundles','PRODUCT','hair-haircare',0],
  ['closures','Closures','PRODUCT','hair-haircare',0],
  ['frontals','Frontals','PRODUCT','hair-haircare',0],
  ['shampoos-conditioners','Shampoos & Conditioners','PRODUCT','hair-haircare',0],
  ['hair-oils-treatments','Hair Oils & Treatments','PRODUCT','hair-haircare',0],
  ['hair-styling-products','Hair Styling Products','PRODUCT','hair-haircare',0],
  ['hair-tools','Hair Tools','PRODUCT','hair-haircare',0],
  // 2.5 Nail Care (products)
  ['nail-care','Nail Care','BOTH','beauty-self-care',0],
  ['nail-polish','Nail Polish','PRODUCT','nail-care',0],
  ['press-on-nails','Press-on Nails','PRODUCT','nail-care',0],
  ['nail-treatments','Nail Treatments','PRODUCT','nail-care',0],
  ['nail-tools-accessories','Nail Tools & Accessories','PRODUCT','nail-care',0],
  // 2.6 Beauty & Body Services (services)
  ['beauty-body-services','Beauty & Body Services','BOTH','beauty-self-care',0],
  ['makeup-artists','Makeup Artists','SERVICE','beauty-body-services',0],
  ['wig-installation-styling','Wig Installation & Styling','SERVICE','beauty-body-services',0],
  ['hair-styling-braiding','Hair Styling & Braiding','SERVICE','beauty-body-services',0],
  ['hair-treatment','Hair Treatment','SERVICE','beauty-body-services',0],
  ['facials-skincare-treatments','Facials & Skincare Treatments','SERVICE','beauty-body-services',0],
  ['manicure','Manicure','SERVICE','beauty-body-services',0],
  ['pedicure','Pedicure','SERVICE','beauty-body-services',0],
  ['eyebrow-eyelash-services','Eyebrow & Eyelash Services','SERVICE','beauty-body-services',0],
  ['waxing-hair-removal','Waxing & Hair Removal','SERVICE','beauty-body-services',0],
  ['beauty-consultations','Beauty Consultations','SERVICE','beauty-body-services',0],
  ['massage-therapy','Massage Therapy','SERVICE','beauty-body-services',0],
  ['body-massage','Body Massage','SERVICE','beauty-body-services',0],
  ['wood-therapy','Wood Therapy','SERVICE','beauty-body-services',0],
  ['body-sculpting-treatments','Body Sculpting Treatments','SERVICE','beauty-body-services',0],
  // Home Services is a Beauty & Body Services leaf per spec — NOT a
  // Fashion Services child. The slug is reused: the old 'home-services'
  // root row is upserted into this leaf (same id, relationships intact)
  // while its TSV children (electrical/painting/plumbing) stay deprecated.
  ['home-services','Home Services','SERVICE','beauty-body-services',0],
  // 2.7 Dental & Oral Care (products + services)
  ['dental-oral-care','Dental & Oral Care','BOTH','beauty-self-care',0],
  ['toothpastes-mouthwash','Toothpastes & Mouthwash','PRODUCT','dental-oral-care',0],
  ['toothbrushes-dental-tools','Toothbrushes & Dental Tools','PRODUCT','dental-oral-care',0],
  ['teeth-whitening-products','Teeth Whitening Products','PRODUCT','dental-oral-care',0],
  ['dental-hygiene-products','Dental Hygiene Products','PRODUCT','dental-oral-care',0],
  ['dental-cleaning','Dental Cleaning','SERVICE','dental-oral-care',0],
  ['teeth-whitening-services','Teeth Whitening Services','SERVICE','dental-oral-care',0],
  ['dental-consultation','Dental Consultation','SERVICE','dental-oral-care',0],
  ['other-dental-services','Other Dental Services','SERVICE','dental-oral-care',0],
  ['equipment-rentals','Equipment & Rentals','BOTH',null,0],
  ['construction-machinery','Construction Machinery','PRODUCT','equipment-rentals',1],
  ['heavy-equipment','Heavy Equipment','PRODUCT','equipment-rentals',1],
  ['generators-power','Generators & Power Equipment','PRODUCT','equipment-rentals',1],
  ['tools-equipment-hire','Tools & Equipment Hire','PRODUCT','equipment-rentals',1],
  ['catering-event-equipment','Catering & Event Equipment','BOTH','equipment-rentals',0],
  ['tents-structures','Tents & Structures','PRODUCT','catering-event-equipment',1],
  ['sound-lighting-rental','Sound & Lighting','PRODUCT','catering-event-equipment',1],
  ['event-furniture-decor','Event Furniture & Decor','PRODUCT','catering-event-equipment',1],
  ['catering-kitchen-equipment','Catering & Kitchen Equipment','PRODUCT','catering-event-equipment',1],
  ['furniture-appliance-hire','Furniture & Appliance Hire','PRODUCT','equipment-rentals',1],
  ['party-event-supplies','Party & Event Supplies','PRODUCT','equipment-rentals',1],
  ['property-real-estate','Real Estate & Property','BOTH',null,0],
  ['real-estate-sales','Real Estate for Sale','BOTH','property-real-estate',0],
  ['residential-properties','Residential Properties','PRODUCT','real-estate-sales',0],
  ['commercial-properties','Commercial Properties','PRODUCT','real-estate-sales',0],
  ['land-plots','Land & Plots','PRODUCT','real-estate-sales',0],
  ['real-estate-rentals','Real Estate for Rent','PRODUCT','property-real-estate',1],
  ['residential-rentals','Residential Rentals','PRODUCT','real-estate-rentals',1],
  ['commercial-rentals','Commercial Rentals','PRODUCT','real-estate-rentals',1],
  ['short-stay-rentals','Short-Stay & Vacation Rentals','PRODUCT','real-estate-rentals',1],
  ['property-services','Property Services','SERVICE','property-real-estate',0],
  ['construction-services','Construction Services','SERVICE','property-real-estate',0],
  ['exam-prep-certification','Exam Prep & Certification','SERVICE','education-tutoring',0],
  ['online-courses-edtech','Online Courses & EdTech','BOTH','education-tutoring',0],
  ['self-paced-courses','Self-Paced Courses','PRODUCT','online-courses-edtech',0],
  ['live-online-classes','Live Online Classes','SERVICE','online-courses-edtech',0],
  ['vocational-training','Vocational Training','SERVICE','education-tutoring',0],
  ['educational-institutions','Educational Institutions','SERVICE','education-tutoring',0],
  ['learning-materials','Learning Materials','PRODUCT','education-tutoring',0],
  ['professional-development','Professional Development','SERVICE','education-tutoring',0],
  ['digital-marketing-design','Digital Marketing & Design','SERVICE','technology-services',0],
  ['cybersecurity-cloud','Cybersecurity & Cloud Services','SERVICE','technology-services',0],
  ['tech-training-bootcamps','Tech Training & Bootcamps','SERVICE','technology-services',0],
  ['financial-insurance-services','Financial & Insurance Services','SERVICE','professional-services',0],
  ['hr-recruitment-staffing','HR & Recruitment','SERVICE','professional-services',0],
  ['translation-language-services','Translation & Language Services','SERVICE','professional-services',0],
  ['event-tickets','Event Tickets','PRODUCT','events-photography',0],
  ['live-entertainment-services','Live Entertainment & Performers','SERVICE','events-photography',0],
  ['fitness-wellness-services','Fitness & Wellness Services','BOTH','sports-fitness',0],
  ['personal-training','Personal Training','SERVICE','fitness-wellness-services',0],
  ['group-fitness-classes','Group Fitness Classes','SERVICE','fitness-wellness-services',0],
  ['sports-coaching-lessons','Sports Coaching & Lessons','SERVICE','fitness-wellness-services',0],
  ['yoga-pilates-classes','Yoga & Pilates Classes','SERVICE','fitness-wellness-services',0],
  ['pets-animals','Pets & Animals','BOTH',null,0],
  ['live-pets','Live Pets & Animals','PRODUCT','pets-animals',0],
  ['pet-supplies','Pet Supplies','PRODUCT','pets-animals',0],
  ['pet-care-services','Pet Care Services','SERVICE','pets-animals',0],
  ['agriculture-farming','Agriculture & Farming','BOTH',null,0],
  ['live-stock-poultry','Livestock & Poultry','PRODUCT','agriculture-farming',0],
  ['farm-equipment','Farm Equipment & Machinery','PRODUCT','agriculture-farming',1],
  ['farming-inputs','Farming Inputs & Supplies','PRODUCT','agriculture-farming',0],
  ['agricultural-services','Agricultural Services','SERVICE','agriculture-farming',0],
  ['arts-crafts-collectibles','Arts, Crafts & Collectibles','BOTH',null,0],
  ['handmade-crafts','Handmade Crafts','PRODUCT','arts-crafts-collectibles',0],
  ['art-collectibles','Art & Collectibles','PRODUCT','arts-crafts-collectibles',0],
  ['craft-supplies','Craft Supplies','PRODUCT','arts-crafts-collectibles',0],
  ['custom-art-services','Custom Art & Restoration Services','SERVICE','arts-crafts-collectibles',0],
  ['baby-kids','Baby & Kids','BOTH',null,0],
  ['baby-gear','Baby Gear & Equipment','PRODUCT','baby-kids',1],
  ['baby-care-products','Baby Care Products','PRODUCT','baby-kids',0],
  ['toys-games','Toys & Games','PRODUCT','baby-kids',0],
  ['books-media-stationery','Books, Media & Stationery','BOTH',null,0],
  ['books-magazines','Books & Magazines','PRODUCT','books-media-stationery',0],
  ['stationery-office-supplies','Stationery & Office Supplies','PRODUCT','books-media-stationery',0],
  ['printing-services','Printing & Publishing Services','SERVICE','books-media-stationery',0],
  ['health-wellness','Health & Wellness','BOTH',null,0],
  ['medical-supplies','Medical Supplies','PRODUCT','health-wellness',0],
  ['wellness-supplements','Wellness & Supplements','PRODUCT','health-wellness',0],
  ['home-healthcare-services','Home Healthcare Services','SERVICE','health-wellness',0],
  ['logistics-moving','Logistics & Moving','BOTH',null,0],
  ['moving-services','Moving & Relocation Services','SERVICE','logistics-moving',0],
  ['delivery-courier-services','Delivery & Courier Services','SERVICE','logistics-moving',0],
  ['storage-solutions','Storage Solutions','PRODUCT','logistics-moving',1],
  ['other','Other','BOTH',null,0],
];

// Description overrides for TSV-sourced rows whose copy predates the
// fashion pivot (ROOT_DESCRIPTIONS only covers ADDS nodes).
const DESC = {
  'fashion': 'Ready-to-wear, custom and made-to-fit clothing for every occasion.',
};

// canonical descriptions for NEW root nodes
const ROOT_DESCRIPTIONS = {
  'equipment-rentals': 'Machinery, equipment and event gear available for rent or sale.',
  'property-real-estate': 'Property sales, rentals and real-estate services.',
  'pets-animals': 'Pets, pet supplies and pet care services.',
  'agriculture-farming': 'Farm produce, livestock, equipment and agricultural services.',
  'arts-crafts-collectibles': 'Handmade crafts, art, antiques and collectibles.',
  'baby-kids': 'Baby gear, childcare products and kids essentials.',
  'books-media-stationery': 'Books, magazines, stationery and printing services.',
  'health-wellness': 'Medical supplies, wellness products and home healthcare.',
  'logistics-moving': 'Moving, delivery, courier and storage services.',
  'other': 'Miscellaneous products and services.',
  'fabrics': 'Ankara, asoebi, lace, chiffon and other fabrics by the yard or metre.',
  'fashion-services': 'Tailoring, design, styling, photography and fashion consulting.',
  'fashion-accessories': 'Bags, shoes, jewellery and fashion accessories.',
  'beauty-self-care': 'Skincare, makeup, fragrance, hair, nail, body and dental care products and services.',
};

// ---------- build node map ----------
// Resolve the root ancestor of a TSV row by walking parentSlug.
const rootOf = (slug, seen = new Set()) => {
  let s = slug;
  let last = slug;
  while (s) {
    if (seen.has(s)) return null; // cycle guard
    seen.add(s);
    last = s;
    const row = rows.find(r => r.slug === s);
    if (!row) return s; // ADDS node or unknown — treat as root
    s = row.parentSlug || null;
  }
  // Return the last slug before parentSlug became null — this is the
  // root. Previously returned null, which meant ROOTS_TO_DEPRECATE
  // never matched descendants of TSV roots (e.g. beauty-personal-care).
  return last;
};

const nodes = new Map();
for (const r of rows) {
  if (DEPRECATED.has(r.slug)) continue; // deprecated rows are not re-seeded as active
  // Skip any row that IS a deprecated root or whose root ancestor is one.
  const root = rootOf(r.slug);
  if (ROOTS_TO_DEPRECATE.has(r.slug) || (root && ROOTS_TO_DEPRECATE.has(root))) {
    DEPRECATED.add(r.slug);
    continue;
  }
  nodes.set(r.slug, {
    slug: r.slug, name: RENAME[r.slug] ?? r.name, type: RETYPE[r.slug] ?? r.type,
    parentSlug: REPARENT[r.slug] !== undefined ? REPARENT[r.slug] : r.parentSlug,
    description: DESC[r.slug] ?? r.description,
    allowsRent:
      RENT.has(r.slug) && (RETYPE[r.slug] ?? r.type) === 'PRODUCT' ? 1 : 0,
  });
}
for (const [slug, name, type, parentSlug, rent] of ADDS) {
  if (nodes.has(slug)) throw new Error('collision ' + slug);
  // Skip ADDS entries that ARE a deprecated root (parentSlug null).
  // A non-root add may reuse a deprecated root's slug to repurpose the
  // row as a leaf elsewhere (e.g. 'home-services' under
  // beauty-body-services) — the post-loop DEPRECATED.delete keeps it
  // out of the retired-slug list.
  if (!parentSlug && ROOTS_TO_DEPRECATE.has(slug)) {
    DEPRECATED.add(slug);
    continue;
  }
  if (parentSlug && !nodes.has(parentSlug)) {
    DEPRECATED.add(slug);
    continue;
  }
  nodes.set(slug, {
    slug, name, type, parentSlug,
    description: ROOT_DESCRIPTIONS[slug] ?? `Browse ${name.toLowerCase()} on FYND.`,
    allowsRent: rent,
  });
}
// Remove from DEPRECATED any slug that ended up in the active tree.
// This handles restored categories (bags-accessories, shoes-footwear,
// wigs, human-hair-extensions, synthetic-hair-extensions, braiding-hair,
// jewellery, makeup-artists, etc.) that were in the initial DEPRECATED
// set or got added during TSV/ADDS skip processing, but were then
// re-added as active ADDS entries under the new 5-root structure.
// Without this, the seed would upsert them as active and then
// immediately re-deprecate them via DEPRECATED_CATEGORY_SLUGS.
for (const slug of nodes.keys()) {
  DEPRECATED.delete(slug);
}
// sanity: every parent exists & depth <= 3
const depth = (s, seen = new Set()) => {
  const n = nodes.get(s); if (!n) return 0;
  if (!n.parentSlug) return 1;
  if (seen.has(s)) throw new Error('cycle ' + s);
  seen.add(s); return 1 + depth(n.parentSlug, seen);
};
for (const s of nodes.keys()) { const d = depth(s); if (d > 3) throw new Error('depth>3 ' + s); }

// ---------- emit nested CATEGORIES ----------
const childrenOf = (p) => [...nodes.values()].filter(n => n.parentSlug === p).sort((a, b) => a.name.localeCompare(b.name));
const emit = (n, ind) => {
  const pad = '  '.repeat(ind);
  const parts = [`name: ${JSON.stringify(n.name)}`, `slug: '${n.slug}'`, `type: ${n.type}`];
  if (n.description) parts.push(`description: ${JSON.stringify(n.description)}`);
  // allowsRent is a PRODUCT-leaf capability — never emit it on BOTH
  // branches or SERVICE nodes even if a rule row asked for it.
  if (n.allowsRent && n.type === 'PRODUCT') parts.push('allowsRent: true');
  const kids = childrenOf(n.slug);
  if (kids.length) {
    parts.push(`children: [\n${kids.map(k => emit(k, ind + 1)).join(',\n')}\n${pad}]`);
  }
  return `${pad}{ ${parts.join(', ')} }`;
};
const roots = [...nodes.values()].filter(n => !n.parentSlug).sort((a, b) => a.name.localeCompare(b.name));
const body = roots.map(r => emit(r, 0)).join(',\n');

const out = `/**
 * AUTO-GENERATED canonical FYND category taxonomy.
 * Source: backend/cat-consolidation-plan.mjs rules + gen-seed-data.mjs.
 * Do not hand-edit — regenerate or update the generator rules instead.
 * Consumed by prisma/seed.js.
 */
const { PRODUCT, SERVICE, BOTH } = require('@prisma/client').CategoryType;

const CATEGORIES = [
${body}
];

/** Slugs retired by the taxonomy consolidation — kept in DB for
 *  historical references, excluded from all selection/browse APIs. */
const DEPRECATED_CATEGORY_SLUGS = ${JSON.stringify([...DEPRECATED].sort(), null, 2)};

module.exports = { CATEGORIES, DEPRECATED_CATEGORY_SLUGS };
`;
writeFileSync(DIR + 'prisma/categories.data.js', out);
console.log(`wrote categories.data.js: ${nodes.size} active nodes, ${roots.length} roots, ${DEPRECATED.size} deprecated slugs`);

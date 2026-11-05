/**
 * LOOP NEARA category seed.
 *
 * Idempotent: every row is upserted by its unique slug, so re-running
 * never creates duplicates — it only refreshes name/description/type/
 * parent for categories defined here.
 *
 * Run:  npm run db:seed        (or: npx prisma db seed)
 */
const { PrismaClient, CategoryType } = require('@prisma/client');

const prisma = new PrismaClient();

const { PRODUCT, SERVICE, BOTH } = CategoryType;

/**
 * Top-level categories. `children` are optional subcategories;
 * children inherit the parent's type.
 */
const CATEGORIES = [
  {
    name: 'Fashion',
    slug: 'fashion',
    type: PRODUCT,
    description: 'Clothing, shoes and accessories',
    children: [
      { name: "Women's Clothing", slug: 'womens-clothing' },
      { name: "Men's Clothing", slug: 'mens-clothing' },
      { name: 'Shoes & Footwear', slug: 'shoes-footwear' },
      { name: 'Bags & Accessories', slug: 'bags-accessories' },
    ],
  },
  {
    name: 'Electronics',
    slug: 'electronics',
    type: PRODUCT,
    description: 'Gadgets, devices and home electronics',
    children: [
      { name: 'Phones', slug: 'phones' },
      { name: 'Laptops', slug: 'laptops' },
      { name: 'Audio & Headphones', slug: 'audio-headphones' },
      { name: 'TVs & Displays', slug: 'tvs-displays' },
    ],
  },
  {
    name: 'Home & Living',
    slug: 'home-living',
    type: PRODUCT,
    description: 'Furniture, décor and household goods',
    children: [
      { name: 'Furniture', slug: 'furniture' },
      { name: 'Kitchen & Dining', slug: 'kitchen-dining' },
      { name: 'Home Décor', slug: 'home-decor' },
      { name: 'Bedding & Bath', slug: 'bedding-bath' },
    ],
  },
  {
    name: 'Beauty',
    slug: 'beauty',
    type: PRODUCT,
    description: 'Skincare, makeup and personal care products',
    children: [
      { name: 'Skincare', slug: 'skincare' },
      { name: 'Makeup', slug: 'makeup' },
      { name: 'Hair Care', slug: 'hair-care' },
      { name: 'Fragrance', slug: 'fragrance' },
    ],
  },
  {
    name: 'Food & Groceries',
    slug: 'food-groceries',
    type: PRODUCT,
    description: 'Fresh food, snacks and pantry staples',
    children: [
      { name: 'Fresh Produce', slug: 'fresh-produce' },
      { name: 'Snacks & Packaged Food', slug: 'snacks-packaged-food' },
      { name: 'Beverages', slug: 'beverages' },
    ],
  },
  {
    name: 'Vehicles',
    slug: 'vehicles',
    type: PRODUCT,
    description: 'Cars, motorcycles and parts',
    children: [
      { name: 'Cars', slug: 'cars' },
      { name: 'Motorcycles', slug: 'motorcycles' },
      { name: 'Vehicle Parts', slug: 'vehicle-parts' },
    ],
  },
  {
    name: 'Phones & Accessories',
    slug: 'phones-accessories',
    type: PRODUCT,
    description: 'Mobile phone add-ons and peripherals',
    children: [
      { name: 'Phone Cases', slug: 'phone-cases' },
      { name: 'Chargers & Cables', slug: 'chargers-cables' },
      { name: 'Screen Protectors', slug: 'screen-protectors' },
    ],
  },
  {
    name: 'Computers & Technology',
    slug: 'computers-technology',
    type: PRODUCT,
    description: 'Computer gear, components and software',
    children: [
      { name: 'Computer Accessories', slug: 'computer-accessories' },
      { name: 'Components & Parts', slug: 'components-parts' },
      { name: 'Software', slug: 'software' },
    ],
  },
  {
    name: 'Sports & Fitness',
    slug: 'sports-fitness',
    type: PRODUCT,
    description: 'Equipment, apparel and outdoor gear',
    children: [
      { name: 'Gym Equipment', slug: 'gym-equipment' },
      { name: 'Outdoor Sports', slug: 'outdoor-sports' },
      { name: 'Sportswear', slug: 'sportswear' },
    ],
  },
  {
    name: 'Other Products',
    slug: 'other-products',
    type: PRODUCT,
    description: 'Miscellaneous physical goods',
    children: [],
  },
  {
    name: 'Home Services',
    slug: 'home-services',
    type: SERVICE,
    description: 'Trades and work done at your home',
    children: [
      { name: 'Plumbing', slug: 'plumbing' },
      { name: 'Electrical', slug: 'electrical' },
      { name: 'Carpentry', slug: 'carpentry' },
      { name: 'Painting', slug: 'painting' },
    ],
  },
  {
    name: 'Beauty Services',
    slug: 'beauty-services',
    type: SERVICE,
    description: 'Salon, grooming and personal care services',
    children: [
      { name: 'Hair Salon', slug: 'hair-salon' },
      { name: 'Makeup Artistry', slug: 'makeup-artistry' },
      { name: 'Nail Care', slug: 'nail-care' },
      { name: 'Barbershop', slug: 'barbershop' },
    ],
  },
  {
    name: 'Education & Tutoring',
    slug: 'education-tutoring',
    type: SERVICE,
    description: 'Lessons, coaching and academic help',
    children: [
      { name: 'Academic Tutoring', slug: 'academic-tutoring' },
      { name: 'Language Lessons', slug: 'language-lessons' },
      { name: 'Music Lessons', slug: 'music-lessons' },
    ],
  },
  {
    name: 'Technology Services',
    slug: 'technology-services',
    type: SERVICE,
    description: 'Development, support and device services',
    children: [
      { name: 'Web Development', slug: 'web-development' },
      { name: 'IT Support', slug: 'it-support' },
      { name: 'Device Repair', slug: 'device-repair' },
    ],
  },
  {
    name: 'Professional Services',
    slug: 'professional-services',
    type: SERVICE,
    description: 'Legal, financial and business services',
    children: [
      { name: 'Legal Services', slug: 'legal-services' },
      { name: 'Accounting', slug: 'accounting' },
      { name: 'Business Consulting', slug: 'business-consulting' },
    ],
  },
  {
    name: 'Automotive Services',
    slug: 'automotive-services',
    type: SERVICE,
    description: 'Vehicle repair, care and recovery',
    children: [
      { name: 'Car Repair', slug: 'car-repair' },
      { name: 'Car Wash & Detailing', slug: 'car-wash-detailing' },
      { name: 'Towing', slug: 'towing' },
    ],
  },
  {
    name: 'Events & Photography',
    slug: 'events-photography',
    type: SERVICE,
    description: 'Event planning, media and entertainment',
    children: [
      { name: 'Photography', slug: 'photography' },
      { name: 'Videography', slug: 'videography' },
      { name: 'Event Planning', slug: 'event-planning' },
      { name: 'DJ & Entertainment', slug: 'dj-entertainment' },
    ],
  },
  {
    name: 'Cleaning Services',
    slug: 'cleaning-services',
    type: SERVICE,
    description: 'Home, office and laundry cleaning',
    children: [
      { name: 'Home Cleaning', slug: 'home-cleaning' },
      { name: 'Office Cleaning', slug: 'office-cleaning' },
      { name: 'Laundry & Dry Cleaning', slug: 'laundry-dry-cleaning' },
    ],
  },
  {
    name: 'Repairs & Maintenance',
    slug: 'repairs-maintenance',
    type: SERVICE,
    description: 'Appliance and general repair work',
    children: [
      { name: 'Appliance Repair', slug: 'appliance-repair' },
      { name: 'Electronics Repair', slug: 'electronics-repair' },
      { name: 'General Maintenance', slug: 'general-maintenance' },
    ],
  },
  {
    name: 'Other Services',
    slug: 'other-services',
    type: SERVICE,
    description: 'Miscellaneous services',
    children: [],
  },
  // ── Approved FYND taxonomy (3 levels) ─────────────────────────────
  // Main → Subcategory (BOTH branches) → Listing type (PRODUCT|
  // SERVICE leaves). Listings only ever point at leaves; branch type
  // is BOTH so the same subcategory can host products and services.
  {
    name: 'Beauty & Personal Care',
    slug: 'beauty-personal-care',
    type: BOTH,
    description: 'Hair, skin, makeup, nail, fragrance and body care products and services.',
    children: [
      {
        name: 'Hair',
        slug: 'hair',
        type: BOTH,
        description: 'Wigs, extensions and hair products, plus styling and installation services.',
        children: [
          { name: 'Wigs', slug: 'wigs', type: PRODUCT, description: 'Ready-made wigs for sale.' },
          { name: 'Human Hair Extensions', slug: 'human-hair-extensions', type: PRODUCT, description: 'Natural human hair extensions and bundles.' },
          { name: 'Synthetic Hair Extensions', slug: 'synthetic-hair-extensions', type: PRODUCT, description: 'Synthetic hair extensions and bundles.' },
          { name: 'Braiding Hair', slug: 'braiding-hair', type: PRODUCT, description: 'Loose hair sold for braiding styles.' },
          { name: 'Hair Care Products', slug: 'hair-care-products', type: PRODUCT, description: 'Shampoos, conditioners, oils and other hair care items.' },
          { name: 'Hair Accessories', slug: 'hair-accessories', type: PRODUCT, description: 'Clips, bands, pins and other hair accessories.' },
          { name: 'Hair Installation', slug: 'hair-installation', type: SERVICE, description: 'Fitting or installing wigs and extensions.' },
          { name: 'Hair Braiding', slug: 'hair-braiding', type: SERVICE, description: 'Braids, twists, cornrows and protective styles.' },
          { name: 'Hair Styling', slug: 'hair-styling', type: SERVICE, description: 'General styling such as blowouts, curls and updos.' },
          { name: 'Wig Revamping', slug: 'wig-revamping', type: SERVICE, description: 'Restoring or refreshing a worn wig.' },
          { name: 'Wig Customization', slug: 'wig-customization', type: SERVICE, description: 'Personalizing a wig\u2019s cut, colour or fit.' },
          { name: 'Dreadlocks', slug: 'dreadlocks', type: SERVICE, description: 'Starting, maintaining or styling locs.' },
          { name: 'Haircuts', slug: 'haircuts', type: SERVICE, description: 'Cutting or trimming hair.' },
          { name: 'Hair Treatment', slug: 'hair-treatment', type: SERVICE, description: 'Repair treatments such as deep conditioning.' },
        ],
      },
      {
        name: 'Beauty & Skin Treatments',
        slug: 'beauty-skin-treatments',
        type: BOTH,
        description: 'Skincare products and professional treatments like facials and peels.',
        children: [
          { name: 'Skincare Products', slug: 'skincare-products', type: PRODUCT, description: 'Moisturizers, creams and general skincare items.' },
          { name: 'Cleansers', slug: 'cleansers', type: PRODUCT, description: 'Face and body cleansing products.' },
          { name: 'Serums', slug: 'serums', type: PRODUCT, description: 'Concentrated serums for targeted skin concerns.' },
          { name: 'Body Creams & Oils', slug: 'body-creams-oils', type: PRODUCT, description: 'Body lotions, butters and oils.' },
          { name: 'Sunscreens', slug: 'sunscreens', type: PRODUCT, description: 'SPF creams, lotions and sprays.' },
          { name: 'Facials', slug: 'facials', type: SERVICE, description: 'Facial treatments for cleansing and glow.' },
          { name: 'Deep Cleansing', slug: 'deep-cleansing', type: SERVICE, description: 'Deep pore-cleansing facial sessions.' },
          { name: 'Chemical Peels', slug: 'chemical-peels', type: SERVICE, description: 'Peel treatments that exfoliate and renew skin.' },
          { name: 'Skin Treatments', slug: 'skin-treatments', type: SERVICE, description: 'Other professional skin treatments.' },
          { name: 'Acne Treatments', slug: 'acne-treatments', type: SERVICE, description: 'Targeted treatments for acne-prone skin.' },
          { name: 'Skin Consultations', slug: 'skin-consultations', type: SERVICE, description: 'Professional skin assessment and advice.' },
        ],
      },
      {
        name: 'Massage & Body Therapy',
        slug: 'massage-body-therapy',
        type: BOTH,
        description: 'Massage oils and tools, plus massage and body sculpting sessions.',
        children: [
          { name: 'Massage Oils', slug: 'massage-oils', type: PRODUCT, description: 'Oils for massage and aromatherapy.' },
          { name: 'Massage Tools', slug: 'massage-tools', type: PRODUCT, description: 'Rollers, stones, cups and massage devices.' },
          { name: 'Body Therapy Accessories', slug: 'body-therapy-accessories', type: PRODUCT, description: 'Other accessories for body therapy sessions.' },
          { name: 'Body Massage', slug: 'body-massage', type: SERVICE, description: 'General full-body massage sessions.' },
          { name: 'Swedish Massage', slug: 'swedish-massage', type: SERVICE, description: 'Gentle, relaxing Swedish massage.' },
          { name: 'Deep Tissue Massage', slug: 'deep-tissue-massage', type: SERVICE, description: 'Firm massage for deep muscle tension.' },
          { name: 'Hot Stone Massage', slug: 'hot-stone-massage', type: SERVICE, description: 'Massage using heated stones.' },
          { name: 'Wood Therapy', slug: 'wood-therapy', type: SERVICE, description: 'Body shaping with wooden massage tools.' },
          { name: 'Lymphatic Drainage', slug: 'lymphatic-drainage', type: SERVICE, description: 'Gentle massage that supports lymph flow.' },
          { name: 'Body Sculpting Treatments', slug: 'body-sculpting-treatments', type: SERVICE, description: 'Non-surgical body contouring treatments.' },
        ],
      },
      {
        name: 'Makeup',
        slug: 'makeup',
        type: BOTH,
        description: 'Makeup products, artist services and makeup training or lessons.',
        children: [
          { name: 'Foundations', slug: 'foundations', type: PRODUCT, description: 'Foundations and complexion base products.' },
          { name: 'Lip Products', slug: 'lip-products', type: PRODUCT, description: 'Lipsticks, glosses, liners and balms.' },
          { name: 'Eyeshadow Palettes', slug: 'eyeshadow-palettes', type: PRODUCT, description: 'Eyeshadow singles and palettes.' },
          { name: 'Makeup Brushes & Kits', slug: 'makeup-brushes-kits', type: PRODUCT, description: 'Brushes, sponges and makeup tool kits.' },
          { name: 'Bridal Makeup', slug: 'bridal-makeup', type: SERVICE, description: 'Makeup for weddings and bridal events.' },
          { name: 'Professional Makeup', slug: 'professional-makeup', type: SERVICE, description: 'Professional glam for events and shoots.' },
          { name: 'Everyday Makeup', slug: 'everyday-makeup', type: SERVICE, description: 'Natural, everyday makeup application.' },
          { name: 'Online Makeup Training & Classes', slug: 'online-makeup-training', type: SERVICE, description: 'Makeup classes held online.' },
          { name: 'One-on-One Makeup Lessons', slug: 'one-on-one-makeup-lessons', type: SERVICE, description: 'Private, in-person makeup lessons.' },
          { name: 'Makeup Workshops', slug: 'makeup-workshops', type: SERVICE, description: 'Group makeup workshops.' },
          { name: 'Professional Makeup Certification Courses', slug: 'makeup-certification-courses', type: SERVICE, description: 'Courses that award a makeup certification.' },
        ],
      },
      {
        name: 'Nails',
        slug: 'nails',
        type: BOTH,
        description: 'Nail polish and press-ons, plus manicure, pedicure and nail art services.',
        children: [
          { name: 'Nail Polish', slug: 'nail-polish', type: PRODUCT, description: 'Nail polishes and related products.' },
          { name: 'Press-On Nails', slug: 'press-on-nails', type: PRODUCT, description: 'Pre-made press-on nail sets.' },
          { name: 'Nail Care Products', slug: 'nail-care-products', type: PRODUCT, description: 'Nail strengtheners, oils and care items.' },
          { name: 'Manicure', slug: 'manicure', type: SERVICE, description: 'Hand and nail grooming sessions.' },
          { name: 'Pedicure', slug: 'pedicure', type: SERVICE, description: 'Foot and toenail care sessions.' },
          { name: 'Acrylic Nails', slug: 'acrylic-nails', type: SERVICE, description: 'Acrylic nail application.' },
          { name: 'Gel Nails', slug: 'gel-nails', type: SERVICE, description: 'Gel polish or gel nail application.' },
          { name: 'Nail Extensions', slug: 'nail-extensions', type: SERVICE, description: 'Adding length with tips or sculpted extensions.' },
          { name: 'Nail Art', slug: 'nail-art', type: SERVICE, description: 'Decorative nail designs and art.' },
        ],
      },
      {
        name: 'Fragrance & Personal Care',
        slug: 'fragrance-personal-care',
        type: BOTH,
        description: 'Perfumes, deodorants and bath products, plus fragrance consultation.',
        children: [
          { name: 'Perfumes', slug: 'perfumes', type: PRODUCT, description: 'Perfumes and eau de parfum.' },
          { name: 'Body Sprays', slug: 'body-sprays', type: PRODUCT, description: 'Body mists and sprays.' },
          { name: 'Deodorants', slug: 'deodorants', type: PRODUCT, description: 'Deodorants and antiperspirants.' },
          { name: 'Bath & Body Products', slug: 'bath-body-products', type: PRODUCT, description: 'Soaps, shower gels and bath items.' },
          { name: 'Fragrance Consultation', slug: 'fragrance-consultation', type: SERVICE, description: 'Help choosing a personal fragrance.' },
          { name: 'Personal Grooming', slug: 'personal-grooming', type: SERVICE, description: 'General grooming services.' },
        ],
      },
    ],
  },
  {
    name: 'Electronics & Gadgets',
    slug: 'electronics-gadgets',
    type: BOTH,
    description: 'Devices, accessories, appliances and their related services.',
    children: [
      {
        name: 'Phones & Tablets',
        slug: 'phones-tablets',
        type: BOTH,
        description: 'Smartphones, tablets and basic mobile phones.',
        children: [
          { name: 'Smartphones', slug: 'smartphones', type: PRODUCT, description: 'Smartphones for sale.' },
          { name: 'Tablets', slug: 'tablets', type: PRODUCT, description: 'Tablets for sale.' },
          { name: 'Feature Phones', slug: 'feature-phones', type: PRODUCT, description: 'Basic, non-smart mobile phones.' },
        ],
      },
      {
        name: 'Computers & Laptops',
        slug: 'computers-laptops',
        type: BOTH,
        description: 'Laptops, desktops, monitors and computer components.',
        children: [
          { name: 'Laptops', slug: 'laptops', type: PRODUCT, description: 'Laptop computers for sale.' },
          { name: 'Desktop Computers', slug: 'desktop-computers', type: PRODUCT, description: 'Desktop computers and towers.' },
          { name: 'Monitors', slug: 'monitors', type: PRODUCT, description: 'Computer monitors and displays.' },
          { name: 'Computer Components', slug: 'computer-components', type: PRODUCT, description: 'RAM, drives, motherboards and other parts.' },
        ],
      },
      {
        name: 'Accessories',
        slug: 'electronics-accessories',
        type: BOTH,
        description: 'Cases, chargers, power banks and other device accessories.',
        children: [
          { name: 'Phone Cases', slug: 'phone-cases', type: PRODUCT, description: 'Cases and covers for phones.' },
          { name: 'Chargers', slug: 'chargers', type: PRODUCT, description: 'Wall, car and wireless chargers.' },
          { name: 'Power Banks', slug: 'power-banks', type: PRODUCT, description: 'Portable charging batteries.' },
          { name: 'Keyboards', slug: 'keyboards', type: PRODUCT, description: 'Computer keyboards.' },
          { name: 'Mice', slug: 'mice', type: PRODUCT, description: 'Computer mice and pointing devices.' },
          { name: 'Computer Accessories', slug: 'computer-accessories', type: PRODUCT, description: 'Stands, hubs, adapters and other computer accessories.' },
        ],
      },
      {
        name: 'Audio & Speakers',
        slug: 'audio-speakers',
        type: BOTH,
        description: 'Headphones, earbuds, speakers and microphones.',
        children: [
          { name: 'Headphones', slug: 'headphones', type: PRODUCT, description: 'Over-ear and on-ear headphones.' },
          { name: 'Earbuds', slug: 'earbuds', type: PRODUCT, description: 'In-ear wired or wireless earbuds.' },
          { name: 'Speakers', slug: 'speakers', type: PRODUCT, description: 'Bluetooth, smart and wired speakers.' },
          { name: 'Microphones', slug: 'microphones', type: PRODUCT, description: 'Microphones for recording or calls.' },
        ],
      },
      {
        name: 'Cameras & Photography Equipment',
        slug: 'cameras-photography',
        type: BOTH,
        description: 'Cameras, lenses, tripods and lighting equipment.',
        children: [
          { name: 'Cameras', slug: 'cameras', type: PRODUCT, description: 'Digital cameras and camcorders.' },
          { name: 'Camera Lenses', slug: 'camera-lenses', type: PRODUCT, description: 'Interchangeable lenses for cameras.' },
          { name: 'Tripods', slug: 'tripods', type: PRODUCT, description: 'Tripods, monopods and mounts.' },
          { name: 'Lighting Equipment', slug: 'lighting-equipment', type: PRODUCT, description: 'Studio lights, ring lights and flashes.' },
        ],
      },
      {
        name: 'Gaming & Consoles',
        slug: 'gaming-consoles',
        type: BOTH,
        description: 'Game consoles, controllers and gaming accessories.',
        children: [
          { name: 'Gaming Consoles', slug: 'consoles', type: PRODUCT, description: 'PlayStation, Xbox and other game consoles.' },
          { name: 'Controllers', slug: 'controllers', type: PRODUCT, description: 'Gamepads, joysticks and controllers.' },
          { name: 'Gaming Accessories', slug: 'gaming-accessories', type: PRODUCT, description: 'Headsets, charging docks and gaming add-ons.' },
        ],
      },
      {
        name: 'Home Appliances',
        slug: 'home-appliances',
        type: BOTH,
        description: 'Household appliances, plus installation, repair and maintenance.',
        children: [
          { name: 'Refrigerators', slug: 'refrigerators', type: PRODUCT, description: 'Fridges and freezers.' },
          { name: 'Washing Machines', slug: 'washing-machines', type: PRODUCT, description: 'Washing machines and dryers.' },
          { name: 'Air Conditioners', slug: 'air-conditioners', type: PRODUCT, description: 'AC units and air coolers.' },
          { name: 'Microwaves', slug: 'microwaves', type: PRODUCT, description: 'Microwave ovens.' },
          { name: 'Blenders', slug: 'blenders', type: PRODUCT, description: 'Blenders and food processors.' },
          { name: 'Electric Cookers', slug: 'electric-cookers', type: PRODUCT, description: 'Rice cookers, pressure cookers and hotplates.' },
          { name: 'Televisions', slug: 'televisions', type: PRODUCT, description: 'TVs and smart displays.' },
          { name: 'Fans', slug: 'fans', type: PRODUCT, description: 'Standing, ceiling and table fans.' },
          { name: 'Vacuum Cleaners', slug: 'vacuum-cleaners', type: PRODUCT, description: 'Vacuums and floor-cleaning machines.' },
          { name: 'Irons', slug: 'irons', type: PRODUCT, description: 'Electric irons and steam presses.' },
          { name: 'Appliance Installation', slug: 'appliance-installation', type: SERVICE, description: 'Setting up or installing appliances.' },
          { name: 'Appliance Repair', slug: 'appliance-repair', type: SERVICE, description: 'Diagnosing and fixing broken appliances.' },
          { name: 'Appliance Maintenance', slug: 'appliance-maintenance', type: SERVICE, description: 'Routine servicing of appliances.' },
        ],
      },
    ],
  },
];

async function upsertCategory({ name, slug, description, type, parentSlug }) {
  const parentId = parentSlug
    ? (
        await prisma.category.findUniqueOrThrow({
          where: { slug: parentSlug },
          select: { id: true },
        })
      ).id
    : null;

  return prisma.category.upsert({
    where: { slug },
    update: { name, description: description ?? null, type, parentId },
    create: { name, slug, description: description ?? null, type, parentId },
  });
}

/**
 * Recursively seeds a category subtree. Children default to their
 * parent's type when `type` is omitted (legacy 2-level entries keep
 * working); new taxonomy entries declare it explicitly.
 */
async function seedTree(nodes, parentSlug, parentType) {
  let count = 0;
  for (const node of nodes) {
    const type = node.type ?? parentType;
    await upsertCategory({ ...node, type, parentSlug });
    count += 1;
    if (node.children?.length) {
      count += await seedTree(node.children, node.slug, type);
    }
  }
  return count;
}

async function main() {
  const created = await seedTree(CATEGORIES, null, undefined);
  console.log(`Seeded ${created} categories (${CATEGORIES.length} top-level)`);
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());

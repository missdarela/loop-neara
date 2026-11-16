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
  // ──── Food & Beverages ─────────────────────────────────────────────
  // Sections A–C implemented. Sections D+ (Frozen Foods, Prepared Meals,
  // Drinks, Food-Related Services) are pending a complete spec.
  {
    name: 'Food & Beverages',
    slug: 'food-beverages',
    type: BOTH,
    description: 'Discover fresh produce, groceries, meat, seafood, prepared meals, drinks, food packages and food-related services from vendors near you and beyond.',
    children: [
      {
        name: 'Fruits & Vegetables',
        slug: 'fruits-vegetables',
        type: PRODUCT,
        description: 'Fresh, dried and preserved fruits, vegetables, herbs and other plant-based food ingredients.',
        children: [
          { name: 'Fresh Fruits', slug: 'fresh-fruits', type: PRODUCT, description: 'Freshly harvested fruits sold individually or in assorted packages.' },
          { name: 'Fresh Vegetables', slug: 'fresh-vegetables', type: PRODUCT, description: 'Fresh vegetables used for everyday cooking and meals.' },
          { name: 'Leafy Vegetables', slug: 'leafy-vegetables', type: PRODUCT, description: 'Fresh leafy greens and edible leaves.' },
          { name: 'Herbs & Spices', slug: 'herbs-spices', type: PRODUCT, description: 'Fresh or dried herbs and spices used for cooking and seasoning.' },
          { name: 'Dried Fruits', slug: 'dried-fruits', type: PRODUCT, description: 'Fruits that have been dried for storage or consumption.' },
          { name: 'Frozen Fruits & Vegetables', slug: 'frozen-fruits-vegetables', type: PRODUCT, description: 'Fruits and vegetables preserved through freezing.' },
          { name: 'Fruit Baskets', slug: 'fruit-baskets', type: PRODUCT, description: 'Curated assortments of fruits packaged and sold together.' },
        ],
      },
      {
        name: 'Meat, Poultry & Seafood',
        slug: 'meat-poultry-seafood',
        type: PRODUCT,
        description: 'Fresh, smoked, dried and other non-frozen meat, poultry, fish and seafood products.',
        children: [
          { name: 'Beef', slug: 'beef', type: PRODUCT, description: 'Fresh beef and beef cuts.' },
          { name: 'Goat Meat', slug: 'goat-meat', type: PRODUCT, description: 'Goat meat sold in different cuts or quantities.' },
          { name: 'Pork', slug: 'pork', type: PRODUCT, description: 'Fresh pork and pork cuts.' },
          { name: 'Chicken', slug: 'chicken', type: PRODUCT, description: 'Fresh chicken and chicken cuts.' },
          { name: 'Turkey', slug: 'turkey', type: PRODUCT, description: 'Fresh turkey and turkey cuts.' },
          { name: 'Fresh Fish', slug: 'fresh-fish', type: PRODUCT, description: 'Fresh fish sold whole, cleaned or in portions.' },
          { name: 'Smoked Fish', slug: 'smoked-fish', type: PRODUCT, description: 'Fish preserved and prepared through smoking.' },
          { name: 'Dried Fish', slug: 'dried-fish', type: PRODUCT, description: 'Fish preserved through drying.' },
          { name: 'Seafood', slug: 'seafood', type: PRODUCT, description: 'Prawns, shrimp, crabs, lobsters and other seafood.' },
          { name: 'Eggs', slug: 'eggs', type: PRODUCT, description: 'Eggs sold individually, in trays or in bulk.' },
        ],
      },
      {
        name: 'Groceries & Foodstuffs',
        slug: 'groceries-foodstuffs',
        type: PRODUCT,
        description: 'Everyday household groceries, cooking ingredients, packaged foods and foodstuff bundles.',
        children: [
          { name: 'Rice & Grains', slug: 'rice-grains', type: PRODUCT, description: 'Rice and other grains sold in different varieties and quantities.' },
          { name: 'Beans & Legumes', slug: 'beans-legumes', type: PRODUCT, description: 'Beans, lentils, peas and other edible legumes.' },
          { name: 'Garri & Cassava Products', slug: 'garri-cassava-products', type: PRODUCT, description: 'Garri, fufu flour and other cassava-based food products.' },
          { name: 'Flour & Baking Ingredients', slug: 'flour-baking-ingredients', type: PRODUCT, description: 'Flour and ingredients used for baking and cooking.' },
          { name: 'Cooking Oils & Fats', slug: 'cooking-oils-fats', type: PRODUCT, description: 'Vegetable oils, palm oil, butter substitutes and cooking fats.' },
          { name: 'Canned & Packaged Foods', slug: 'canned-packaged-foods', type: PRODUCT, description: 'Ready-packaged and preserved food products.' },
          { name: 'Pasta & Noodles', slug: 'pasta-noodles', type: PRODUCT, description: 'Spaghetti, macaroni, noodles and related products.' },
          { name: 'Cereals & Breakfast Foods', slug: 'cereals-breakfast-foods', type: PRODUCT, description: 'Breakfast cereals, oats and similar foods.' },
          { name: 'Nuts & Seeds', slug: 'nuts-seeds', type: PRODUCT, description: 'Edible nuts and seeds sold for cooking or consumption.' },
          { name: 'Condiments & Seasonings', slug: 'condiments-seasonings', type: PRODUCT, description: 'Seasoning cubes, sauces, spices and cooking condiments.' },
          { name: 'Foodstuff Combos', slug: 'foodstuff-combos', type: PRODUCT, description: 'Bundled selections of different grocery items sold together.' },
          { name: 'Foodstuff Restock Packages', slug: 'foodstuff-restock-packages', type: PRODUCT, description: 'Collections of essential groceries designed to help households replenish their food supplies.' },
        ],
      },
    ],
  },
  // ──── Furniture, Home Décor & Accessories ──────────────────────────
  {
    name: 'Furniture, Home Décor & Accessories',
    slug: 'furniture-home-decor-accessories',
    type: BOTH,
    description: 'Discover furniture, home decorations, household accessories, building materials and services for furnishing, improving and maintaining your spaces.',
    children: [
      // A. Furniture
      {
        name: 'Furniture',
        slug: 'furniture',
        type: BOTH,
        description: 'Furniture for homes, offices and outdoor spaces, including ready-made and customised pieces.',
        children: [
          { name: 'Sofas & Couches', slug: 'sofas-couches', type: PRODUCT, description: 'Sofas, couches and seating furniture for living spaces.' },
          { name: 'Beds & Bed Frames', slug: 'beds-bed-frames', type: PRODUCT, description: 'Bed frames and bedroom furniture.' },
          { name: 'Wardrobes', slug: 'wardrobes', type: PRODUCT, description: 'Wardrobes and clothing storage furniture.' },
          { name: 'Chairs', slug: 'chairs', type: PRODUCT, description: 'Individual chairs for homes, offices and other spaces.' },
          { name: 'Dining Tables & Sets', slug: 'dining-tables-sets', type: PRODUCT, description: 'Dining tables and matching dining furniture.' },
          { name: 'Coffee Tables', slug: 'coffee-tables', type: PRODUCT, description: 'Tables designed for living rooms and lounge spaces.' },
          { name: 'TV Stands & Consoles', slug: 'tv-stands-consoles', type: PRODUCT, description: 'Furniture designed for televisions and entertainment equipment.' },
          { name: 'Office Furniture', slug: 'office-furniture', type: PRODUCT, description: 'Desks, office chairs and workplace furniture.' },
          { name: 'Outdoor Furniture', slug: 'outdoor-furniture', type: PRODUCT, description: 'Furniture designed for gardens, patios and outdoor spaces.' },
          { name: "Children's Furniture", slug: 'childrens-furniture', type: PRODUCT, description: 'Beds, chairs, desks and other furniture for children.' },
          { name: 'Custom-Made Furniture', slug: 'custom-made-furniture', type: PRODUCT, description: 'Furniture manufactured according to customer specifications.' },
          { name: 'Custom Furniture Making', slug: 'custom-furniture-making', type: SERVICE, description: "Creating furniture according to a customer's design or measurements." },
          { name: 'Furniture Assembly', slug: 'furniture-assembly', type: SERVICE, description: 'Assembling furniture purchased in flat-pack or separate components.' },
          { name: 'Furniture Installation', slug: 'furniture-installation', type: SERVICE, description: 'Installing furniture in a home, office or other space.' },
          { name: 'Furniture Repair', slug: 'furniture-repair', type: SERVICE, description: 'Repairing damaged or faulty furniture.' },
          { name: 'Furniture Restoration', slug: 'furniture-restoration', type: SERVICE, description: 'Restoring old or worn furniture.' },
          { name: 'Furniture Upholstery', slug: 'furniture-upholstery', type: SERVICE, description: 'Replacing or repairing furniture fabric, padding and coverings.' },
        ],
      },
      // B. Home Décor & Accessories
      {
        name: 'Home Décor & Accessories',
        slug: 'home-decor-accessories',
        type: BOTH,
        description: 'Decorative items and accessories used to personalise and improve the appearance of indoor and outdoor spaces.',
        children: [
          { name: 'Wall Art & Paintings', slug: 'wall-art-paintings', type: PRODUCT, description: 'Paintings, prints and decorative wall artwork.' },
          { name: 'Rugs & Carpets', slug: 'rugs-carpets', type: PRODUCT, description: 'Rugs and carpets for different rooms and spaces.' },
          { name: 'Curtains & Blinds', slug: 'curtains-blinds', type: PRODUCT, description: 'Window coverings for privacy, shade and decoration.' },
          { name: 'Mirrors', slug: 'mirrors', type: PRODUCT, description: 'Decorative and functional mirrors.' },
          { name: 'Decorative Vases', slug: 'decorative-vases', type: PRODUCT, description: 'Vases and decorative containers.' },
          { name: 'Artificial Plants', slug: 'artificial-plants', type: PRODUCT, description: 'Artificial flowers, plants and greenery.' },
          { name: 'Wall Clocks', slug: 'wall-clocks', type: PRODUCT, description: 'Decorative and functional wall clocks.' },
          { name: 'Cushions & Throws', slug: 'cushions-throws', type: PRODUCT, description: 'Decorative cushions, pillow covers and furniture throws.' },
          { name: 'Decorative Accessories', slug: 'decorative-accessories', type: PRODUCT, description: 'Other household decorative items and accessories.' },
          { name: 'Home Styling', slug: 'home-styling', type: SERVICE, description: 'Arranging furniture and decorative elements to improve a space.' },
          { name: 'Wall Decoration', slug: 'wall-decoration', type: SERVICE, description: 'Decorating walls using artwork, decorative features and finishes.' },
          { name: 'Curtain Installation', slug: 'curtain-installation', type: SERVICE, description: 'Measuring and installing curtains and blinds.' },
          { name: 'Art Installation', slug: 'art-installation', type: SERVICE, description: 'Installing paintings, artwork and decorative wall pieces.' },
          { name: 'Home Staging', slug: 'home-staging', type: SERVICE, description: 'Preparing a property to improve its presentation for sale or rental.' },
        ],
      },
      // C. Kitchen & Dining
      {
        name: 'Kitchen & Dining',
        slug: 'kitchen-dining',
        type: BOTH,
        description: 'Kitchen equipment, cookware, dining products and accessories for food preparation, storage and serving.',
        children: [
          { name: 'Cookware & Pots', slug: 'cookware-pots', type: PRODUCT, description: 'Pots, pans and other cooking equipment.' },
          { name: 'Plates & Dinnerware', slug: 'plates-dinnerware', type: PRODUCT, description: 'Plates, bowls and serving dishes.' },
          { name: 'Cutlery & Utensils', slug: 'cutlery-utensils', type: PRODUCT, description: 'Spoons, forks, knives and kitchen utensils.' },
          { name: 'Kitchen Storage', slug: 'kitchen-storage', type: PRODUCT, description: 'Storage products for kitchen ingredients and supplies.' },
          { name: 'Food Containers', slug: 'food-containers', type: PRODUCT, description: 'Containers used for storing and preserving food.' },
          { name: 'Kitchen Organisers', slug: 'kitchen-organisers', type: PRODUCT, description: 'Products designed to organise kitchen spaces.' },
          { name: 'Dining Sets', slug: 'dining-sets', type: PRODUCT, description: 'Coordinated dining tableware and serving sets.' },
          { name: 'Kitchen Accessories', slug: 'kitchen-accessories', type: PRODUCT, description: 'Other kitchen tools and accessories.' },
          { name: 'Kitchen Organisation', slug: 'kitchen-organisation', type: SERVICE, description: 'Arranging kitchen spaces and storage for better functionality.' },
          { name: 'Kitchen Cabinet Installation', slug: 'kitchen-cabinet-installation', type: SERVICE, description: 'Installing kitchen cabinets and storage units.' },
          { name: 'Kitchen Fitting & Setup', slug: 'kitchen-fitting-setup', type: SERVICE, description: 'Fitting and setting up kitchen components and fixtures.' },
          { name: 'Custom Kitchen Design', slug: 'custom-kitchen-design', type: SERVICE, description: 'Designing kitchen layouts and customised kitchen spaces.' },
        ],
      },
      // D. Bedding & Bath
      {
        name: 'Bedding & Bath',
        slug: 'bedding-bath',
        type: BOTH,
        description: 'Bedroom textiles, bedding products, mattresses, bathroom textiles and household bath accessories.',
        children: [
          { name: 'Bedsheets', slug: 'bedsheets', type: PRODUCT, description: 'Bedsheets in different sizes, materials and designs.' },
          { name: 'Duvets & Comforters', slug: 'duvets-comforters', type: PRODUCT, description: 'Bedding covers and filled comforters.' },
          { name: 'Pillows', slug: 'pillows', type: PRODUCT, description: 'Sleeping and decorative pillows.' },
          { name: 'Mattresses', slug: 'mattresses', type: PRODUCT, description: 'Mattresses in different sizes and materials.' },
          { name: 'Blankets', slug: 'blankets', type: PRODUCT, description: 'Blankets and bedding covers.' },
          { name: 'Towels', slug: 'towels', type: PRODUCT, description: 'Bath towels, hand towels and related products.' },
          { name: 'Bath Mats', slug: 'bath-mats', type: PRODUCT, description: 'Mats designed for bathroom floors.' },
          { name: 'Bath Accessories', slug: 'bath-accessories', type: PRODUCT, description: 'Non-electrical accessories used in bathrooms.' },
          { name: 'Mattress Cleaning', slug: 'mattress-cleaning', type: SERVICE, description: 'Professional cleaning of mattresses.' },
          { name: 'Bedding Cleaning', slug: 'bedding-cleaning', type: SERVICE, description: 'Cleaning of duvets, blankets and other bedding items.' },
          { name: 'Bathroom Accessory Installation', slug: 'bathroom-accessory-installation', type: SERVICE, description: 'Installing bathroom accessories and fittings.' },
        ],
      },
      // E. Lighting & Electrical Fixtures
      {
        name: 'Lighting & Electrical Fixtures',
        slug: 'lighting-electrical-fixtures',
        type: BOTH,
        description: 'Lighting products and electrical fixtures for residential and commercial spaces.',
        children: [
          { name: 'Chandeliers', slug: 'chandeliers', type: PRODUCT, description: 'Decorative ceiling-mounted lighting fixtures.' },
          { name: 'Ceiling Lights', slug: 'ceiling-lights', type: PRODUCT, description: 'Lights designed for ceiling installation.' },
          { name: 'Pendant Lights', slug: 'pendant-lights', type: PRODUCT, description: 'Suspended lighting fixtures.' },
          { name: 'Table & Floor Lamps', slug: 'table-floor-lamps', type: PRODUCT, description: 'Portable lamps for indoor spaces.' },
          { name: 'Wall Lights', slug: 'wall-lights', type: PRODUCT, description: 'Lighting fixtures mounted on walls.' },
          { name: 'LED Lighting', slug: 'led-lighting', type: PRODUCT, description: 'LED bulbs, strips and lighting systems.' },
          { name: 'Bulbs', slug: 'bulbs', type: PRODUCT, description: 'Replacement light bulbs.' },
          { name: 'Electrical Switches & Sockets', slug: 'electrical-switches-sockets', type: PRODUCT, description: 'Electrical switches, outlets and sockets.' },
          { name: 'Extension Boxes', slug: 'extension-boxes', type: PRODUCT, description: 'Electrical extension boxes and power distribution accessories.' },
          { name: 'Lighting Installation', slug: 'lighting-installation', type: SERVICE, description: 'Installing lighting fixtures and lighting systems.' },
          { name: 'Electrical Fixture Installation', slug: 'electrical-fixture-installation', type: SERVICE, description: 'Installing electrical switches, sockets and fixtures.' },
          { name: 'Lighting Repairs', slug: 'lighting-repairs', type: SERVICE, description: 'Repairing faulty lighting fixtures and systems.' },
          { name: 'Indoor & Outdoor Lighting Setup', slug: 'indoor-outdoor-lighting-setup', type: SERVICE, description: 'Setting up lighting systems for indoor and outdoor spaces.' },
        ],
      },
      // F. Building & Construction Materials
      {
        name: 'Building & Construction Materials',
        slug: 'building-construction-materials',
        type: BOTH,
        description: 'Building supplies, construction materials and hardware used for residential and commercial construction projects.',
        children: [
          { name: 'Cement & Concrete Products', slug: 'cement-concrete-products', type: PRODUCT, description: 'Cement, concrete products and related materials.' },
          { name: 'Blocks & Bricks', slug: 'blocks-bricks', type: PRODUCT, description: 'Building blocks, bricks and masonry units.' },
          { name: 'Sand & Aggregates', slug: 'sand-aggregates', type: PRODUCT, description: 'Sand, gravel and other construction aggregates.' },
          { name: 'Roofing Materials', slug: 'roofing-materials', type: PRODUCT, description: 'Roofing sheets, shingles and related roofing supplies.' },
          { name: 'Tiles & Flooring', slug: 'tiles-flooring', type: PRODUCT, description: 'Tiles and other floor covering materials.' },
          { name: 'Doors & Windows', slug: 'doors-windows', type: PRODUCT, description: 'Doors, windows and related building components.' },
          { name: 'Ceiling Materials', slug: 'ceiling-materials', type: PRODUCT, description: 'Materials used for ceiling construction and finishing.' },
          { name: 'Paints & Coatings', slug: 'paints-coatings', type: PRODUCT, description: 'Interior, exterior and protective paints.' },
          { name: 'Plumbing Materials', slug: 'plumbing-materials', type: PRODUCT, description: 'Pipes, fittings and plumbing supplies.' },
          { name: 'Electrical Materials', slug: 'electrical-materials', type: PRODUCT, description: 'Wires, cables and electrical installation materials.' },
          { name: 'Steel & Metal Products', slug: 'steel-metal-products', type: PRODUCT, description: 'Steel rods, metal sheets and structural metal products.' },
          { name: 'Timber & Wood', slug: 'timber-wood', type: PRODUCT, description: 'Timber, plywood and other wood construction materials.' },
          { name: 'Glass & Aluminium Materials', slug: 'glass-aluminium-materials', type: PRODUCT, description: 'Glass sheets, aluminium profiles and related materials.' },
          { name: 'Building Hardware & Fittings', slug: 'building-hardware-fittings', type: PRODUCT, description: 'Nails, screws, hinges, locks and general construction fittings.' },
          { name: 'Building Material Supply', slug: 'building-material-supply', type: SERVICE, description: 'Supplying construction materials for building projects.' },
          { name: 'Material Procurement', slug: 'material-procurement', type: SERVICE, description: 'Sourcing and purchasing construction materials on behalf of customers.' },
          { name: 'Material Delivery', slug: 'material-delivery', type: SERVICE, description: 'Transporting construction materials to specified locations.' },
          { name: 'Block Making', slug: 'block-making', type: SERVICE, description: 'Producing concrete blocks and other masonry units.' },
          { name: 'Custom Doors & Windows Fabrication', slug: 'custom-doors-windows-fabrication', type: SERVICE, description: 'Manufacturing doors and windows according to measurements.' },
          { name: 'Aluminium Fabrication', slug: 'aluminium-fabrication', type: SERVICE, description: 'Fabricating aluminium structures and fittings.' },
          { name: 'Glass Installation', slug: 'glass-installation', type: SERVICE, description: 'Installing glass panels and related building components.' },
        ],
      },
      // G. Plumbing & Bathroom Fixtures
      {
        name: 'Plumbing & Bathroom Fixtures',
        slug: 'plumbing-bathroom-fixtures',
        type: BOTH,
        description: 'Bathroom fixtures, plumbing products and water supply components for homes and commercial buildings.',
        children: [
          { name: 'Toilets & Water Closets', slug: 'toilets-water-closets', type: PRODUCT, description: 'Toilets and sanitary ware.' },
          { name: 'Washbasins & Sinks', slug: 'washbasins-sinks', type: PRODUCT, description: 'Bathroom and utility sinks.' },
          { name: 'Taps & Faucets', slug: 'taps-faucets', type: PRODUCT, description: 'Water taps and faucets.' },
          { name: 'Shower Systems', slug: 'shower-systems', type: PRODUCT, description: 'Shower heads, shower sets and related fittings.' },
          { name: 'Bathtubs', slug: 'bathtubs', type: PRODUCT, description: 'Bathtubs and bathing fixtures.' },
          { name: 'Water Heaters', slug: 'water-heaters', type: PRODUCT, description: 'Water heating products.' },
          { name: 'Pipes & Fittings', slug: 'pipes-fittings', type: PRODUCT, description: 'Plumbing pipes, connectors and fittings.' },
          { name: 'Water Tanks', slug: 'water-tanks', type: PRODUCT, description: 'Water storage tanks.' },
          { name: 'Bathroom Fittings & Accessories', slug: 'bathroom-fittings-accessories', type: PRODUCT, description: 'Bathroom fittings and accessories.' },
          { name: 'Plumbing Installation', slug: 'plumbing-installation', type: SERVICE, description: 'Installing plumbing systems and fixtures.' },
          { name: 'Plumbing Repairs', slug: 'plumbing-repairs', type: SERVICE, description: 'Repairing leaking pipes, faulty taps and plumbing systems.' },
          { name: 'Pipe Installation', slug: 'pipe-installation', type: SERVICE, description: 'Installing water supply and drainage pipes.' },
          { name: 'Bathroom Fitting', slug: 'bathroom-fitting', type: SERVICE, description: 'Installing bathroom fixtures and fittings.' },
          { name: 'Water Heater Installation', slug: 'water-heater-installation', type: SERVICE, description: 'Installing water heating systems.' },
          { name: 'Water Tank Installation', slug: 'water-tank-installation', type: SERVICE, description: 'Installing water storage tanks and their connections.' },
        ],
      },
      // H. Interior Design & Decoration (SERVICE only)
      {
        name: 'Interior Design & Decoration',
        slug: 'interior-design-decoration',
        type: SERVICE,
        description: 'Professional design and decoration services for residential, commercial and other indoor spaces.',
        children: [
          { name: 'Residential Interior Design', slug: 'residential-interior-design', type: SERVICE, description: 'Designing interior spaces in homes and apartments.' },
          { name: 'Commercial Interior Design', slug: 'commercial-interior-design', type: SERVICE, description: 'Designing offices, shops and other commercial interiors.' },
          { name: 'Space Planning', slug: 'space-planning', type: SERVICE, description: 'Planning the layout and use of available interior space.' },
          { name: '3D Interior Visualisation', slug: '3d-interior-visualisation', type: SERVICE, description: 'Creating 3D representations of proposed interior designs.' },
          { name: 'Home Decoration', slug: 'home-decoration', type: SERVICE, description: 'Decorating homes using furniture, accessories and design elements.' },
          { name: 'Office Decoration', slug: 'office-decoration', type: SERVICE, description: 'Decorating office and workplace environments.' },
          { name: 'Interior Renovation', slug: 'interior-renovation', type: SERVICE, description: 'Updating and improving existing interior spaces.' },
          { name: 'Furniture & Décor Consultation', slug: 'furniture-decor-consultation', type: SERVICE, description: 'Advising customers on furniture and decoration choices.' },
        ],
      },
      // I. Flooring, Tiles & Wall Finishes
      {
        name: 'Flooring, Tiles & Wall Finishes',
        slug: 'flooring-tiles-wall-finishes',
        type: BOTH,
        description: 'Flooring materials, wall coverings and finishing products used to improve interior and exterior surfaces.',
        children: [
          { name: 'Ceramic Tiles', slug: 'ceramic-tiles', type: PRODUCT, description: 'Ceramic tiles for floors and walls.' },
          { name: 'Porcelain Tiles', slug: 'porcelain-tiles', type: PRODUCT, description: 'Porcelain tiles for residential and commercial spaces.' },
          { name: 'Marble & Granite', slug: 'marble-granite', type: PRODUCT, description: 'Natural stone materials for flooring and surfaces.' },
          { name: 'Vinyl Flooring', slug: 'vinyl-flooring', type: PRODUCT, description: 'Vinyl floor coverings and planks.' },
          { name: 'Wooden Flooring', slug: 'wooden-flooring', type: PRODUCT, description: 'Wooden flooring products.' },
          { name: 'Wall Panels', slug: 'wall-panels', type: PRODUCT, description: 'Decorative and functional wall panels.' },
          { name: 'Wallpaper', slug: 'wallpaper', type: PRODUCT, description: 'Decorative wallpaper for interior walls.' },
          { name: 'Floor Accessories', slug: 'floor-accessories', type: PRODUCT, description: 'Floor trims, underlays and related accessories.' },
          { name: 'Tile Installation', slug: 'tile-installation', type: SERVICE, description: 'Installing ceramic, porcelain and other tiles.' },
          { name: 'Floor Installation', slug: 'floor-installation', type: SERVICE, description: 'Installing different flooring materials.' },
          { name: 'Floor Polishing', slug: 'floor-polishing', type: SERVICE, description: 'Polishing and finishing floor surfaces.' },
          { name: 'Wall Panel Installation', slug: 'wall-panel-installation', type: SERVICE, description: 'Installing decorative and functional wall panels.' },
          { name: 'Wallpaper Installation', slug: 'wallpaper-installation', type: SERVICE, description: 'Applying wallpaper to interior walls.' },
          { name: 'Floor Repairs', slug: 'floor-repairs', type: SERVICE, description: 'Repairing damaged or worn flooring.' },
        ],
      },
      // J. Home Improvement & Renovation
      {
        name: 'Home Improvement & Renovation',
        slug: 'home-improvement-renovation',
        type: BOTH,
        description: 'Products and professional services for improving, renovating and repairing residential and commercial properties.',
        children: [
          { name: 'Doors & Door Hardware', slug: 'doors-door-hardware', type: PRODUCT, description: 'Doors, handles, hinges and door fittings.' },
          { name: 'Locks & Security Fittings', slug: 'locks-security-fittings', type: PRODUCT, description: 'Locks and other physical security fittings.' },
          { name: 'Window Fittings', slug: 'window-fittings', type: PRODUCT, description: 'Window handles, hinges and related accessories.' },
          { name: 'Adhesives & Sealants', slug: 'adhesives-sealants', type: PRODUCT, description: 'Products used for bonding, sealing and construction finishing.' },
          { name: 'Paint Accessories', slug: 'paint-accessories', type: PRODUCT, description: 'Brushes, rollers, trays and painting tools.' },
          { name: 'Building Tools', slug: 'building-tools', type: PRODUCT, description: 'Tools used for construction and home improvement.' },
          { name: 'Home Improvement Supplies', slug: 'home-improvement-supplies', type: PRODUCT, description: 'Other materials and supplies for property improvement.' },
          { name: 'Home Renovation', slug: 'home-renovation', type: SERVICE, description: 'Renovating and upgrading existing properties.' },
          { name: 'House Painting', slug: 'house-painting', type: SERVICE, description: 'Painting interior and exterior property surfaces.' },
          { name: 'Ceiling Installation', slug: 'ceiling-installation', type: SERVICE, description: 'Installing ceiling structures and finishing.' },
          { name: 'POP Installation', slug: 'pop-installation', type: SERVICE, description: 'Installing plaster of Paris ceiling and decorative features.' },
          { name: 'Plastering', slug: 'plastering', type: SERVICE, description: 'Applying plaster to walls and ceilings.' },
          { name: 'Wall Repairs', slug: 'wall-repairs', type: SERVICE, description: 'Repairing cracks, holes and damaged wall surfaces.' },
          { name: 'Carpentry', slug: 'carpentry', type: SERVICE, description: 'Woodwork, fittings and carpentry services.' },
          { name: 'Masonry', slug: 'masonry', type: SERVICE, description: 'Bricklaying, blockwork and other masonry services.' },
          { name: 'General Handyman Services', slug: 'general-handyman-services', type: SERVICE, description: 'General household repairs and maintenance.' },
        ],
      },
      // K. Cleaning & Home Maintenance (SERVICE only)
      {
        name: 'Cleaning & Home Maintenance',
        slug: 'cleaning-home-maintenance',
        type: SERVICE,
        description: 'Professional cleaning, property maintenance and household upkeep services.',
        children: [
          { name: 'Residential Cleaning', slug: 'residential-cleaning', type: SERVICE, description: 'Routine cleaning of homes and apartments.' },
          { name: 'Deep Cleaning', slug: 'deep-cleaning', type: SERVICE, description: 'Detailed cleaning of rooms and household surfaces.' },
          { name: 'Post-Construction Cleaning', slug: 'post-construction-cleaning', type: SERVICE, description: 'Cleaning properties after construction or renovation.' },
          { name: 'Move-In & Move-Out Cleaning', slug: 'move-in-move-out-cleaning', type: SERVICE, description: 'Preparing properties before or after occupants move.' },
          { name: 'Sofa & Upholstery Cleaning', slug: 'sofa-upholstery-cleaning', type: SERVICE, description: 'Cleaning sofas and upholstered furniture.' },
          { name: 'Carpet Cleaning', slug: 'carpet-cleaning', type: SERVICE, description: 'Professional cleaning of carpets and rugs.' },
          { name: 'Window Cleaning', slug: 'window-cleaning', type: SERVICE, description: 'Cleaning residential and commercial windows.' },
          { name: 'Fumigation & Pest Control', slug: 'fumigation-pest-control', type: SERVICE, description: 'Pest management and treatment services.' },
          { name: 'Home Maintenance', slug: 'home-maintenance', type: SERVICE, description: 'Routine property maintenance and upkeep.' },
          { name: 'General Repairs', slug: 'general-repairs', type: SERVICE, description: 'General household repair services.' },
        ],
      },
    ],
  },
  // ──── Automotive ────────────────────────────────────────────────────
  {
    name: 'Automotive',
    slug: 'automotive',
    type: BOTH,
    description: 'Discover vehicles, automotive parts, accessories, vehicle maintenance, repair services, rentals and other automotive-related products and services.',
    children: [
      // A. Cars & Vehicles
      {
        name: 'Cars & Vehicles',
        slug: 'cars-vehicles',
        type: BOTH,
        description: 'New and used vehicles available for purchase, including private cars, commercial vehicles, motorcycles and other vehicle types.',
        children: [
          { name: 'New Cars', slug: 'new-cars', type: PRODUCT, description: 'Brand-new cars available for purchase.' },
          { name: 'Used Cars', slug: 'used-cars', type: PRODUCT, description: 'Previously owned cars available for purchase.' },
          { name: 'SUVs & Crossovers', slug: 'suvs-crossovers', type: PRODUCT, description: 'New and used sport utility vehicles and crossovers.' },
          { name: 'Trucks & Pickups', slug: 'trucks-pickups', type: PRODUCT, description: 'Pickup trucks and other commercial or personal-use trucks.' },
          { name: 'Vans & Buses', slug: 'vans-buses', type: PRODUCT, description: 'Passenger vans, minibuses and buses.' },
          { name: 'Motorcycles', slug: 'motorcycles', type: PRODUCT, description: 'Motorcycles available for purchase.' },
          { name: 'Tricycles (Keke)', slug: 'tricycles-keke', type: PRODUCT, description: 'Commercial and personal-use tricycles.' },
          { name: 'Commercial Vehicles', slug: 'commercial-vehicles', type: PRODUCT, description: 'Vehicles designed for business, logistics and commercial transportation.' },
          { name: 'Electric Vehicles', slug: 'electric-vehicles', type: PRODUCT, description: 'Battery-powered cars and other electric vehicles.' },
          { name: 'Vehicle Parts & Project Cars', slug: 'project-cars', type: PRODUCT, description: 'Complete vehicles sold for restoration, rebuilding or project use.' },
          { name: 'Vehicle Sales Assistance', slug: 'vehicle-sales-assistance', type: SERVICE, description: 'Assistance with finding and purchasing vehicles.' },
          { name: 'Vehicle Importation', slug: 'vehicle-importation', type: SERVICE, description: 'Sourcing and arranging the importation of vehicles for customers.' },
        ],
      },
      // B. Spare Parts & Accessories (PRODUCT only)
      {
        name: 'Spare Parts & Accessories',
        slug: 'spare-parts-accessories',
        type: PRODUCT,
        description: 'Replacement vehicle parts, interior and exterior accessories and automotive equipment.',
        children: [
          { name: 'Engine Parts', slug: 'engine-parts', type: PRODUCT, description: 'Replacement engine components and accessories.' },
          { name: 'Brake Components', slug: 'brake-components', type: PRODUCT, description: 'Brake pads, discs, calipers and related components.' },
          { name: 'Suspension & Steering Parts', slug: 'suspension-steering-parts', type: PRODUCT, description: 'Shock absorbers, steering components and suspension parts.' },
          { name: 'Transmission & Gearbox Parts', slug: 'transmission-gearbox-parts', type: PRODUCT, description: 'Gearbox and transmission replacement components.' },
          { name: 'Filters & Fluids', slug: 'filters-fluids', type: PRODUCT, description: 'Oil filters, air filters, fuel filters and automotive fluids.' },
          { name: 'Car Interior Accessories', slug: 'car-interior-accessories', type: PRODUCT, description: 'Seat covers, floor mats, organisers and interior accessories.' },
          { name: 'Car Exterior Accessories', slug: 'car-exterior-accessories', type: PRODUCT, description: 'Exterior trims, body accessories and protective fittings.' },
          { name: 'Car Electronics & Gadgets', slug: 'car-electronics-gadgets', type: PRODUCT, description: 'Vehicle-compatible electronic accessories and gadgets.' },
          { name: 'Car Security Accessories', slug: 'car-security-accessories', type: PRODUCT, description: 'Vehicle alarms, locks and other security accessories.' },
          { name: 'Vehicle Lighting', slug: 'vehicle-lighting', type: PRODUCT, description: 'Headlights, tail lights and other automotive lighting products.' },
          { name: 'Motorcycle Parts & Accessories', slug: 'motorcycle-parts-accessories', type: PRODUCT, description: 'Replacement parts and accessories for motorcycles.' },
          { name: 'Tricycle Parts & Accessories', slug: 'tricycle-parts-accessories', type: PRODUCT, description: 'Replacement parts and accessories for tricycles.' },
          { name: 'Other Automotive Parts', slug: 'other-automotive-parts', type: PRODUCT, description: 'Other replacement parts and accessories.' },
        ],
      },
      // C. Vehicle Repairs & Maintenance (SERVICE only)
      {
        name: 'Vehicle Repairs & Maintenance',
        slug: 'vehicle-repairs-maintenance',
        type: SERVICE,
        description: 'Professional vehicle servicing, mechanical repairs, diagnostics and routine maintenance services.',
        children: [
          { name: 'General Auto Mechanic Services', slug: 'general-auto-mechanic', type: SERVICE, description: 'General mechanical inspection, servicing and repairs.' },
          { name: 'Engine Repairs', slug: 'engine-repairs', type: SERVICE, description: 'Diagnosing and repairing engine problems.' },
          { name: 'Transmission & Gearbox Repairs', slug: 'transmission-gearbox-repairs', type: SERVICE, description: 'Repairing and maintaining vehicle transmission systems.' },
          { name: 'Brake Repairs', slug: 'brake-repairs', type: SERVICE, description: 'Inspecting and repairing braking systems.' },
          { name: 'Suspension & Steering Repairs', slug: 'suspension-steering-repairs', type: SERVICE, description: 'Repairing vehicle suspension and steering systems.' },
          { name: 'Oil Change & Servicing', slug: 'oil-change-servicing', type: SERVICE, description: 'Routine oil replacement and vehicle servicing.' },
          { name: 'Vehicle Diagnostics', slug: 'vehicle-diagnostics', type: SERVICE, description: 'Identifying mechanical and electronic vehicle faults.' },
          { name: 'Air Conditioning Repairs', slug: 'ac-repairs', type: SERVICE, description: 'Repairing and servicing vehicle air conditioning systems.' },
          { name: 'Motorcycle Repairs', slug: 'motorcycle-repairs', type: SERVICE, description: 'Repairing and servicing motorcycles.' },
          { name: 'Tricycle Repairs', slug: 'tricycle-repairs', type: SERVICE, description: 'Repairing and servicing tricycles.' },
          { name: 'Preventive Maintenance', slug: 'preventive-maintenance', type: SERVICE, description: 'Scheduled maintenance to keep vehicles in good working condition.' },
          { name: 'Mobile Mechanic Services', slug: 'mobile-mechanic-services', type: SERVICE, description: "Mechanical repairs and maintenance performed at the customer's location." },
        ],
      },
      // D. Car Wash & Detailing (SERVICE only)
      {
        name: 'Car Wash & Detailing',
        slug: 'car-wash-detailing',
        type: SERVICE,
        description: 'Vehicle washing, interior cleaning, polishing and professional detailing services.',
        children: [
          { name: 'Basic Car Wash', slug: 'basic-car-wash', type: SERVICE, description: 'Standard exterior vehicle washing.' },
          { name: 'Full Car Wash', slug: 'full-car-wash', type: SERVICE, description: 'Exterior and interior vehicle cleaning.' },
          { name: 'Interior Detailing', slug: 'interior-detailing', type: SERVICE, description: 'Deep cleaning of vehicle interiors.' },
          { name: 'Exterior Detailing', slug: 'exterior-detailing', type: SERVICE, description: 'Detailed exterior vehicle cleaning and finishing.' },
          { name: 'Engine Bay Cleaning', slug: 'engine-bay-cleaning', type: SERVICE, description: 'Cleaning vehicle engine compartments.' },
          { name: 'Car Polishing', slug: 'car-polishing', type: SERVICE, description: 'Polishing vehicle paintwork to improve its appearance.' },
          { name: 'Car Waxing', slug: 'car-waxing', type: SERVICE, description: 'Applying protective wax to vehicle paintwork.' },
          { name: 'Paint Protection', slug: 'paint-protection', type: SERVICE, description: 'Applying protective coatings to vehicle surfaces.' },
          { name: 'Vehicle Upholstery Cleaning', slug: 'vehicle-upholstery-cleaning', type: SERVICE, description: 'Cleaning vehicle seats, carpets and interior fabrics.' },
          { name: 'Motorcycle Wash & Detailing', slug: 'motorcycle-wash-detailing', type: SERVICE, description: 'Cleaning and detailing motorcycle surfaces.' },
        ],
      },
      // E. Auto Body & Paintwork (SERVICE only)
      {
        name: 'Auto Body & Paintwork',
        slug: 'auto-body-paintwork',
        type: SERVICE,
        description: 'Vehicle body repairs, accident restoration, dent removal and automotive painting services.',
        children: [
          { name: 'Panel Beating', slug: 'panel-beating', type: SERVICE, description: 'Repairing damaged vehicle body panels.' },
          { name: 'Dent Removal', slug: 'dent-removal', type: SERVICE, description: 'Removing dents from vehicle bodywork.' },
          { name: 'Spray Painting', slug: 'spray-painting', type: SERVICE, description: 'Applying automotive paint to vehicle surfaces.' },
          { name: 'Full Vehicle Repainting', slug: 'full-vehicle-repainting', type: SERVICE, description: 'Repainting an entire vehicle.' },
          { name: 'Bumper Repairs', slug: 'bumper-repairs', type: SERVICE, description: 'Repairing damaged vehicle bumpers.' },
          { name: 'Accident Damage Repairs', slug: 'accident-damage-repairs', type: SERVICE, description: 'Repairing vehicles damaged in accidents.' },
          { name: 'Body Restoration', slug: 'body-restoration', type: SERVICE, description: 'Restoring damaged or deteriorated vehicle bodywork.' },
          { name: 'Scratch Removal', slug: 'scratch-removal', type: SERVICE, description: 'Repairing scratches and paint damage.' },
          { name: 'Windscreen & Glass Replacement', slug: 'windscreen-glass-replacement', type: SERVICE, description: 'Replacing damaged vehicle glass.' },
          { name: 'Motorcycle Bodywork & Painting', slug: 'motorcycle-bodywork-painting', type: SERVICE, description: 'Repairing and painting motorcycle body components.' },
        ],
      },
      // F. Auto Electrical & Electronics (Car Batteries consolidated to H)
      {
        name: 'Auto Electrical & Electronics',
        slug: 'auto-electrical-electronics',
        type: BOTH,
        description: 'Vehicle electrical systems, electronic components, diagnostics, installation and repair services.',
        children: [
          { name: 'Headlights & Tail Lights', slug: 'headlights-tail-lights', type: PRODUCT, description: 'Vehicle lighting components.' },
          { name: 'Car Audio Systems', slug: 'car-audio-systems', type: PRODUCT, description: 'Speakers, stereos and vehicle sound systems.' },
          { name: 'Vehicle Tracking Devices', slug: 'vehicle-tracking-devices', type: PRODUCT, description: 'Electronic devices used for vehicle tracking.' },
          { name: 'Car Alarms & Security Systems', slug: 'car-alarm-systems', type: PRODUCT, description: 'Electronic vehicle security equipment.' },
          { name: 'Dash Cameras', slug: 'dash-cameras', type: PRODUCT, description: 'Cameras designed to record vehicle journeys.' },
          { name: 'Parking Sensors & Cameras', slug: 'parking-sensors-cameras', type: PRODUCT, description: 'Electronic systems that assist vehicle parking.' },
          { name: 'GPS Navigation Devices', slug: 'gps-navigation-devices', type: PRODUCT, description: 'Devices used for vehicle navigation.' },
          { name: 'Auto Electrical Repairs', slug: 'auto-electrical-repairs', type: SERVICE, description: 'Diagnosing and repairing vehicle electrical faults.' },
          { name: 'Vehicle Wiring', slug: 'vehicle-wiring', type: SERVICE, description: 'Installing and repairing automotive wiring systems.' },
          { name: 'Battery Installation', slug: 'battery-installation', type: SERVICE, description: 'Installing and replacing vehicle batteries.' },
          { name: 'Car Audio Installation', slug: 'car-audio-installation', type: SERVICE, description: 'Installing vehicle speakers and sound systems.' },
          { name: 'Tracking System Installation', slug: 'tracking-system-installation', type: SERVICE, description: 'Installing vehicle tracking devices.' },
          { name: 'Alarm Installation', slug: 'alarm-installation', type: SERVICE, description: 'Installing vehicle security alarm systems.' },
          { name: 'Vehicle Lighting Installation', slug: 'vehicle-lighting-installation', type: SERVICE, description: 'Installing and repairing vehicle lighting.' },
          { name: 'Electronic Diagnostics', slug: 'electronic-diagnostics', type: SERVICE, description: 'Diagnosing faults in vehicle electronic systems.' },
        ],
      },
      // G. Vehicle Rental & Hire (SERVICE only per spec)
      {
        name: 'Vehicle Rental & Hire',
        slug: 'vehicle-rental-hire',
        type: SERVICE,
        description: 'Vehicles available for temporary use through rental, hire and chauffeur services.',
        children: [
          { name: 'Self-Drive Car Rental', slug: 'self-drive-car-rental', type: SERVICE, description: 'Renting vehicles that customers drive themselves.' },
          { name: 'Chauffeur-Driven Car Hire', slug: 'chauffeur-driven-car-hire', type: SERVICE, description: 'Vehicle hire with a professional driver.' },
          { name: 'Luxury Car Hire', slug: 'luxury-car-hire', type: SERVICE, description: 'Renting premium and luxury vehicles.' },
          { name: 'SUV Rental', slug: 'suv-rental', type: SERVICE, description: 'Renting sport utility vehicles.' },
          { name: 'Bus & Van Rental', slug: 'bus-van-rental', type: SERVICE, description: 'Renting passenger buses and vans.' },
          { name: 'Truck Rental', slug: 'truck-rental', type: SERVICE, description: 'Renting commercial trucks and pickup vehicles.' },
          { name: 'Motorcycle Rental', slug: 'motorcycle-rental', type: SERVICE, description: 'Renting motorcycles for temporary use.' },
          { name: 'Tricycle Rental', slug: 'tricycle-rental', type: SERVICE, description: 'Renting tricycles for temporary use.' },
          { name: 'Long-Term Vehicle Rental', slug: 'long-term-vehicle-rental', type: SERVICE, description: 'Vehicle rental arrangements covering extended periods.' },
          { name: 'Event & Wedding Car Hire', slug: 'event-wedding-car-hire', type: SERVICE, description: 'Hiring vehicles for weddings and special events.' },
        ],
      },
      // H. Tyres, Wheels & Batteries (Car Batteries canonical home)
      {
        name: 'Tyres, Wheels & Batteries',
        slug: 'tyres-wheels-batteries',
        type: BOTH,
        description: 'Vehicle tyres, wheels, rims and batteries for cars, motorcycles, trucks and other vehicles.',
        children: [
          { name: 'New Tyres', slug: 'new-tyres', type: PRODUCT, description: 'Brand-new tyres for different vehicle types.' },
          { name: 'Used Tyres', slug: 'used-tyres', type: PRODUCT, description: 'Previously used tyres available for purchase.' },
          { name: 'Rims & Alloy Wheels', slug: 'rims-alloy-wheels', type: PRODUCT, description: 'Vehicle rims and alloy wheel products.' },
          { name: 'Wheel Accessories', slug: 'wheel-accessories', type: PRODUCT, description: 'Wheel nuts, covers and related accessories.' },
          { name: 'Car Batteries', slug: 'car-batteries', type: PRODUCT, description: 'Replacement batteries for cars and vehicles.' },
          { name: 'Truck & Bus Batteries', slug: 'truck-bus-batteries', type: PRODUCT, description: 'Batteries designed for larger commercial vehicles.' },
          { name: 'Motorcycle Batteries', slug: 'motorcycle-batteries', type: PRODUCT, description: 'Batteries for motorcycles and related vehicles.' },
          { name: 'Tyre Accessories', slug: 'tyre-accessories', type: PRODUCT, description: 'Tyre valves, pressure gauges and related accessories.' },
          { name: 'Tyre Installation', slug: 'tyre-installation', type: SERVICE, description: 'Installing tyres on vehicle wheels.' },
          { name: 'Tyre Repair', slug: 'tyre-repair', type: SERVICE, description: 'Repairing punctures and other tyre damage.' },
          { name: 'Wheel Balancing', slug: 'wheel-balancing', type: SERVICE, description: 'Balancing wheels to improve vehicle performance.' },
          { name: 'Wheel Alignment', slug: 'wheel-alignment', type: SERVICE, description: 'Adjusting wheel alignment to manufacturer specifications.' },
          { name: 'Tyre Rotation', slug: 'tyre-rotation', type: SERVICE, description: 'Changing tyre positions to promote even wear.' },
          { name: 'Battery Testing', slug: 'battery-testing', type: SERVICE, description: 'Testing vehicle battery performance.' },
          { name: 'Battery Replacement', slug: 'battery-replacement', type: SERVICE, description: 'Removing and replacing vehicle batteries.' },
        ],
      },
      // I. Vehicle Inspection & Documentation (SERVICE only)
      {
        name: 'Vehicle Inspection & Documentation',
        slug: 'vehicle-inspection-documentation',
        type: SERVICE,
        description: 'Vehicle inspection, valuation and assistance with automotive documentation and compliance processes.',
        children: [
          { name: 'Pre-Purchase Vehicle Inspection', slug: 'pre-purchase-inspection', type: SERVICE, description: 'Inspecting vehicles before customers purchase them.' },
          { name: 'Vehicle Valuation', slug: 'vehicle-valuation', type: SERVICE, description: 'Estimating the market value of a vehicle.' },
          { name: 'Vehicle Condition Assessment', slug: 'vehicle-condition-assessment', type: SERVICE, description: "Assessing a vehicle's physical and mechanical condition." },
          { name: 'Roadworthiness Inspection Assistance', slug: 'roadworthiness-inspection-assistance', type: SERVICE, description: 'Assistance with vehicle roadworthiness inspection processes.' },
          { name: 'Vehicle Registration Assistance', slug: 'vehicle-registration-assistance', type: SERVICE, description: 'Assistance with vehicle registration procedures.' },
          { name: 'Vehicle Documentation Assistance', slug: 'vehicle-documentation-assistance', type: SERVICE, description: 'Assistance with obtaining or organising vehicle documents.' },
          { name: 'Vehicle Ownership Transfer Assistance', slug: 'vehicle-ownership-transfer', type: SERVICE, description: 'Assistance with vehicle ownership transfer procedures.' },
          { name: 'Vehicle History Checks', slug: 'vehicle-history-checks', type: SERVICE, description: 'Checking available vehicle history and records.' },
        ],
      },
      // J. Driving Schools & Lessons (SERVICE only)
      {
        name: 'Driving Schools & Lessons',
        slug: 'driving-schools-lessons',
        type: SERVICE,
        description: 'Professional driving instruction, practical driving lessons and preparation for driving tests.',
        children: [
          { name: 'Beginner Driving Lessons', slug: 'beginner-driving-lessons', type: SERVICE, description: 'Driving lessons for people learning to drive.' },
          { name: 'Private Driving Lessons', slug: 'private-driving-lessons', type: SERVICE, description: 'Individual driving instruction.' },
          { name: 'Refresher Driving Lessons', slug: 'refresher-driving-lessons', type: SERVICE, description: 'Lessons for drivers who want to improve or refresh their skills.' },
          { name: 'Manual Driving Lessons', slug: 'manual-driving-lessons', type: SERVICE, description: 'Lessons focused on manual transmission vehicles.' },
          { name: 'Automatic Driving Lessons', slug: 'automatic-driving-lessons', type: SERVICE, description: 'Lessons focused on automatic transmission vehicles.' },
          { name: 'Driving Test Preparation', slug: 'driving-test-preparation', type: SERVICE, description: 'Instruction and practice for driving assessments.' },
          { name: 'Defensive Driving Lessons', slug: 'defensive-driving-lessons', type: SERVICE, description: 'Training focused on safer and more responsible driving.' },
          { name: 'Commercial Driving Training', slug: 'commercial-driving-training', type: SERVICE, description: 'Driving instruction for commercial vehicle operators.' },
          { name: 'Motorcycle Riding Lessons', slug: 'motorcycle-riding-lessons', type: SERVICE, description: 'Instruction for learning to ride motorcycles.' },
          { name: 'Tricycle Driving Lessons', slug: 'tricycle-driving-lessons', type: SERVICE, description: 'Instruction for learning to operate tricycles.' },
        ],
      },
      // K. Towing & Roadside Assistance (SERVICE only)
      {
        name: 'Towing & Roadside Assistance',
        slug: 'towing-roadside-assistance',
        type: SERVICE,
        description: 'Vehicle recovery, emergency roadside support and assistance for vehicles experiencing breakdowns or unexpected problems.',
        children: [
          { name: 'Vehicle Towing', slug: 'vehicle-towing', type: SERVICE, description: 'Transporting broken-down or damaged vehicles.' },
          { name: 'Breakdown Recovery', slug: 'breakdown-recovery', type: SERVICE, description: 'Recovering vehicles that cannot continue their journey.' },
          { name: 'Emergency Roadside Assistance', slug: 'emergency-roadside-assistance', type: SERVICE, description: 'Providing assistance to drivers experiencing roadside problems.' },
          { name: 'Battery Jump-Start', slug: 'battery-jump-start', type: SERVICE, description: 'Providing jump-start assistance for discharged vehicle batteries.' },
          { name: 'Flat Tyre Assistance', slug: 'flat-tyre-assistance', type: SERVICE, description: 'Helping drivers with flat or damaged tyres.' },
          { name: 'Fuel Delivery', slug: 'fuel-delivery', type: SERVICE, description: 'Delivering fuel to vehicles that have run out.' },
          { name: 'Vehicle Lockout Assistance', slug: 'vehicle-lockout-assistance', type: SERVICE, description: 'Helping drivers regain access to locked vehicles.' },
          { name: 'Accident Vehicle Recovery', slug: 'accident-vehicle-recovery', type: SERVICE, description: 'Recovering vehicles involved in accidents.' },
          { name: 'Motorcycle Recovery', slug: 'motorcycle-recovery', type: SERVICE, description: 'Recovering broken-down motorcycles.' },
          { name: 'Tricycle Recovery', slug: 'tricycle-recovery', type: SERVICE, description: 'Recovering broken-down tricycles.' },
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

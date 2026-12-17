/**
 * Category data layer for the Create Listing wizard (Screen 2).
 *
 * Fetches the public category tree from GET /api/categories?type=.
 * The tree is up to 3 levels deep: main → subcategory → listing type
 * leaf. Branch nodes carry type BOTH and are never selectable — a
 * listing's categoryId always points at a leaf whose type matches the
 * listing type (or at a legacy leaf-level node).
 *
 * Icons are mapped client-side by slug since the API has no icon field.
 */

import {
  Archive,
  Armchair,
  Baby,
  Backpack,
  Bank,
  Barbell,
  Basket,
  Bed,
  Books,
  Briefcase,
  Broom,
  Buildings,
  Camera,
  Car,
  Code,
  CoatHanger,
  Confetti,
  Cow,
  Crown,
  CurrencyDollar,
  DeviceMobile,
  DeviceTablet,
  Diamond,
  DiamondsFour,
  DotsThree,
  Dress,
  Exam,
  FirstAid,
  Flower,
  FlowerLotus,
  ForkKnife,
  FrameCorners,
  GameController,
  GraduationCap,
  Hammer,
  Handbag,
  Handshake,
  HardHat,
  Heart,
  HighHeel,
  HouseLine,
  Key,
  Laptop,
  Lightning,
  MagicWand,
  Megaphone,
  Microphone,
  Package,
  PaintBrush,
  Palette,
  PawPrint,
  PencilLine,
  Pill,
  Plant,
  Plugs,
  Printer,
  Scissors,
  ShieldCheck,
  ShoppingBag,
  Sneaker,
  SpeakerHigh,
  Sparkle,
  SprayBottle,
  Stethoscope,
  Tag,
  Tent,
  Ticket,
  TShirt,
  Tooth,
  Toolbox,
  Tractor,
  Translate,
  Tree,
  TrendUp,
  Trophy,
  Truck,
  UserPlus,
  Users,
  UsersThree,
  VideoCamera,
  WashingMachine,
  Wrench,
  type Icon,
} from "@phosphor-icons/react";
import { apiRequest } from "./api";
import type { ListingType } from "@/types/listing";

/** Category types — BOTH marks a branch that hosts product AND service leaves. */
export type CategoryType = ListingType | "BOTH";

export interface Category {
  id: string;
  name: string;
  slug: string;
  description: string | null;
  type: CategoryType;
  /** PRODUCT leaves — category supports listingMode=RENT. */
  allowsRent?: boolean;
  /** Retired categories — resolvable for history, never selectable. */
  deprecated?: boolean;
  /** Transaction modes available in this node's subtree (API-computed). */
  modes?: string[];
  children: Category[];
}

interface CategoriesResponse {
  categories: Category[];
}

/**
 * Session cache for the pruned trees. Categories are managed by the
 * seed only — there is no runtime write API — so data can't go stale
 * within a page session. Caching the promise also dedupes mounts that
 * fire while the first request is still in flight (SearchPage,
 * ListingEditor, StoreEditor and the listing wizard all call this).
 */
const categoryCache = new Map<ListingType, Promise<Category[]>>();

/**
 * Fetches the pruned tree for a listing type — leaves of the other
 * type and empty branches are removed server-side.
 */
export function fetchCategories(type: ListingType): Promise<Category[]> {
  let cached = categoryCache.get(type);
  if (!cached) {
    cached = apiRequest<CategoriesResponse>(`/categories?type=${type}`).then(
      (r) => r.categories,
    );
    categoryCache.set(type, cached);
    // A transient failure must not poison the session — evict so the
    // next mount retries.
    cached.catch(() => {
      if (categoryCache.get(type) === cached) categoryCache.delete(type);
    });
  }
  return cached;
}

let rootsCache: Promise<Category[]> | null = null;

/**
 * Active ROOT categories only (`GET /categories?roots=true`) — powers
 * shopper interests, category browsing and feed chips. Deprecated
 * roots are excluded server-side; children are stripped to keep the
 * payload small.
 */
export function fetchCategoryRoots(): Promise<Category[]> {
  if (!rootsCache) {
    rootsCache = apiRequest<CategoriesResponse>("/categories?roots=true").then(
      (r) => r.categories,
    );
    rootsCache.catch(() => {
      rootsCache = null;
    });
  }
  return rootsCache;
}

/** Slug → Phosphor icon. Fallback: Tag. */
const CATEGORY_ICONS: Record<string, Icon> = {
  // ── Approved FYND taxonomy ────────────────────────────────────
  "beauty-personal-care": Sparkle,
  hair: Scissors,
  "beauty-skin-treatments": FlowerLotus,
  "massage-body-therapy": FlowerLotus,
  makeup: Palette,
  nails: PaintBrush,
  "fragrance-personal-care": SprayBottle,
  "electronics-gadgets": DeviceTablet,
  "phones-tablets": DeviceMobile,
  "computers-laptops": Laptop,
  "electronics-accessories": Plugs,
  "audio-speakers": SpeakerHigh,
  "cameras-photography": Camera,
  "gaming-consoles": GameController,
  "home-appliances": WashingMachine,
  // ── Food & Beverages ──────────────────────────────────────────
  "food-beverages": Basket,
  "fruits-vegetables": Basket,
  "meat-poultry-seafood": Package,
  "groceries-foodstuffs": Basket,
  // ── Furniture, Home Décor & Accessories ───────────────────────
  "furniture-home-decor-accessories": HouseLine,
  furniture: HouseLine,
  "home-decor-accessories": Palette,
  "kitchen-dining": Package,
  "bedding-bath": HouseLine,
  "lighting-electrical-fixtures": Plugs,
  "building-construction-materials": Toolbox,
  "plumbing-bathroom-fixtures": Wrench,
  "interior-design-decoration": Palette,
  "flooring-tiles-wall-finishes": Toolbox,
  "home-improvement-renovation": Toolbox,
  "cleaning-home-maintenance": Broom,
  // ── Automotive ────────────────────────────────────────────────
  automotive: Car,
  "cars-vehicles": Car,
  "spare-parts-accessories": Toolbox,
  "vehicle-repairs-maintenance": Wrench,
  "car-wash-detailing": Broom,
  "auto-body-paintwork": PaintBrush,
  "auto-electrical-electronics": Plugs,
  "vehicle-rental-hire": Car,
  "tyres-wheels-batteries": Toolbox,
  "vehicle-inspection-documentation": Briefcase,
  "driving-schools-lessons": GraduationCap,
  "towing-roadside-assistance": Wrench,
  // ── Legacy product roots ──────────────────────────────────────
  fashion: CoatHanger,
  electronics: DeviceTablet,
  "home-living": HouseLine,
  beauty: FlowerLotus,
  "food-groceries": Basket,
  vehicles: Car,
  "phones-accessories": DeviceMobile,
  "computers-technology": Laptop,
  "sports-fitness": Barbell,
  "other-products": Package,
  // service roots
  "home-services": Toolbox,
  "beauty-services": Scissors,
  "education-tutoring": GraduationCap,
  "technology-services": Code,
  "professional-services": Briefcase,
  "automotive-services": Car,
  "events-photography": Camera,
  "cleaning-services": Broom,
  "repairs-maintenance": Wrench,
  "other-services": Tag,
  // ── Consolidated taxonomy additions ───────────────────────────
  // Fashion depth
  dresses: Dress,
  "tops-bottoms": TShirt,
  "traditional-wear": Users,
  "plus-size": UserPlus,
  "casual-wear": TShirt,
  "formal-wear": Crown,
  "kids-clothing": Baby,
  "casual-footwear": Sneaker,
  "formal-footwear": Dress,
  "sports-footwear": Sneaker,
  "kids-footwear": Sneaker,
  jewellery: Diamond,
  "lingerie-underwear": Dress,
  "bridal-wedding-wear": Heart,
  "wedding-dresses": Dress,
  "occasion-wear": Dress,
  "bridal-accessories": DiamondsFour,
  "wigs-hair-extensions": Scissors,
  activewear: Barbell,
  // ── Fashion niche taxonomy (FYND pivot) ───────────────────────
  // Fashion root + branches
  "dresses-gowns": Dress,
  "tops-shirts": TShirt,
  "trousers-bottoms": TShirt,
  "one-piece-outfits": FrameCorners,
  outerwear: CoatHanger,
  "traditional-cultural-wear": Users,
  "sports-activewear": Barbell,
  "baby-childrens-clothing": Baby,
  fabrics: Package,
  // Clothing leaves
  "casual-dresses": Dress,
  "church-sunday-dresses": Dress,
  "evening-gowns": Dress,
  "maxi-midi-mini-dresses": Dress,
  "modest-dresses": Dress,
  "party-dresses": Dress,
  blouses: TShirt,
  "casual-shirts": TShirt,
  "crop-tops": TShirt,
  "formal-shirts": TShirt,
  "polo-shirts": TShirt,
  "t-shirts": TShirt,
  "tank-tops": TShirt,
  "vintage-shirts": TShirt,
  "cargo-pants": TShirt,
  jeans: TShirt,
  joggers: TShirt,
  leggings: TShirt,
  "plain-trousers": TShirt,
  shorts: TShirt,
  skirts: TShirt,
  boilersuits: FrameCorners,
  jumpsuits: FrameCorners,
  playsuits: FrameCorners,
  rompers: FrameCorners,
  blazers: CoatHanger,
  cardigans: CoatHanger,
  coats: CoatHanger,
  hoodies: CoatHanger,
  jackets: CoatHanger,
  sweatshirts: CoatHanger,
  vests: CoatHanger,
  agbada: Users,
  "ankara-outfits": Users,
  "asoebi-outfits": Users,
  jalabiya: Users,
  kaftans: Users,
  "native-two-piece": Users,
  "senator-wear": Users,
  "traditional-gowns": Dress,
  "activewear-sets": Barbell,
  "gym-wear": Barbell,
  "jogger-sets": Barbell,
  "sports-bras": Barbell,
  "workout-leggings": Barbell,
  "baby-outfits": Baby,
  "boys-clothing": Baby,
  "childrens-occasion-wear": Baby,
  "girls-clothing": Baby,
  "newborn-clothing": Baby,
  "toddler-clothing": Baby,
  // Fabric leaves
  ankara: Package,
  asoebi: Package,
  chiffon: Package,
  cotton: Package,
  crepe: Package,
  denim: Package,
  georgette: Package,
  jersey: Package,
  lace: Package,
  linen: Package,
  organza: Package,
  "other-fabrics": Package,
  polyester: Package,
  satin: Package,
  silk: Package,
  suede: Package,
  tulle: Package,
  velvet: Package,
  wool: Package,
  // Fashion services
  "tailoring-amendments": Scissors,
  "fashion-design": PencilLine,
  "personal-styling": Sparkle,
  "fashion-photography": Camera,
  "clothing-rental": CoatHanger,
  "fashion-consulting": Briefcase,
  // Makeup & cosmetics (beauty branch)
  "makeup-cosmetics": Palette,
  "face-makeup": Palette,
  "eye-makeup": Palette,
  "lip-makeup-products": Palette,
  "makeup-tools-brushes": PaintBrush,
  "makeup-artists": Sparkle,
  // ── 5-root restructure: Fabrics, Accessories, Services, Beauty ──
  // Fabrics & Textiles (promoted to root) — icon already mapped above
  // Fashion Services (promoted to root)
  "fashion-services": MagicWand,
  // Fashion Accessories (new root — restored bags/shoes/jewellery)
  "fashion-accessories": ShoppingBag,
  "bags-accessories": Handbag,
  "shoes-footwear": HighHeel,
  // Beauty & Self-Care (new root — replaces beauty-personal-care)
  "beauty-self-care": Sparkle,
  skincare: FlowerLotus,
  "skincare-products": FlowerLotus,
  "beauty-body-services": Handshake,
  "dental-oral-care": Tooth,
  fragrance: SprayBottle,
  perfumes: SprayBottle,
  "body-mists": SprayBottle,
  deodorants: SprayBottle,
  "fragrance-oils": SprayBottle,
  "hair-haircare": Scissors,
  wigs: Scissors,
  "human-hair-extensions": Scissors,
  "synthetic-hair-extensions": Scissors,
  "hair-extensions": Scissors,
  "braiding-hair": Scissors,
  "hair-bundles": Scissors,
  closures: Scissors,
  frontals: Scissors,
  "shampoos-conditioners": SprayBottle,
  "hair-oils-treatments": SprayBottle,
  "hair-styling-products": SprayBottle,
  "hair-tools": Scissors,
  "nail-care": PaintBrush,
  "nail-polish": PaintBrush,
  "press-on-nails": PaintBrush,
  "nail-treatments": PaintBrush,
  "nail-tools-accessories": PaintBrush,
  // Beauty service leaves
  "wig-installation-styling": Scissors,
  "hair-styling-braiding": Scissors,
  "hair-treatment": Scissors,
  "facials-skincare-treatments": FlowerLotus,
  manicure: PaintBrush,
  pedicure: PaintBrush,
  "eyebrow-eyelash-services": Sparkle,
  "waxing-hair-removal": Sparkle,
  "beauty-consultations": Sparkle,
  "massage-therapy": FlowerLotus,
  "body-massage": FlowerLotus,
  "wood-therapy": FlowerLotus,
  "body-sculpting-treatments": FlowerLotus,
  // Dental service leaves
  "dental-cleaning": Tooth,
  "dental-consultation": Tooth,
  "teeth-whitening-services": Tooth,
  "other-dental-services": Tooth,
  // Skincare product leaves
  "facial-cleansers": FlowerLotus,
  toners: SprayBottle,
  "serums-treatments": FlowerLotus,
  moisturisers: FlowerLotus,
  sunscreen: Sparkle,
  "face-masks-exfoliators": FlowerLotus,
  "body-care": FlowerLotus,
  "lip-care": Palette,
  // Makeup product leaves
  "foundation-concealer": Palette,
  powder: Palette,
  "lipsticks-lip-gloss": Palette,
  "eyeshadow-eyeliner": Palette,
  "mascara-lashes": Palette,
  "blush-highlighter": Palette,
  // Fashion accessory leaves
  handbags: Handbag,
  "tote-bags": Handbag,
  "shoulder-bags": Handbag,
  "crossbody-bags": Handbag,
  clutches: Handbag,
  backpacks: Backpack,
  "travel-bags": Handbag,
  sneakers: Sneaker,
  heels: HighHeel,
  flats: Sneaker,
  sandals: Sneaker,
  boots: Sneaker,
  slippers: Sneaker,
  loafers: Sneaker,
  necklaces: Diamond,
  earrings: Diamond,
  bracelets: Diamond,
  rings: Diamond,
  anklets: Diamond,
  "jewellery-sets": Diamond,
  sunglasses: Sparkle,
  belts: Tag,
  watches: Sparkle,
  "hats-caps": Sparkle,
  scarves: Sparkle,
  "wallets-purses": Handbag,
  "fashion-accessories-misc": ShoppingBag,
  // Dental product leaves
  "toothpastes-mouthwash": Tooth,
  "toothbrushes-dental-tools": Tooth,
  "teeth-whitening-products": Tooth,
  "dental-hygiene-products": Tooth,
  // Rentals & equipment
  "equipment-rentals": Hammer,
  "construction-machinery": Hammer,
  "heavy-equipment": Hammer,
  "generators-power": Lightning,
  "tools-equipment-hire": Wrench,
  "catering-event-equipment": ForkKnife,
  "tents-structures": Tent,
  "sound-lighting-rental": SpeakerHigh,
  "event-furniture-decor": Armchair,
  "catering-kitchen-equipment": ForkKnife,
  "furniture-appliance-hire": Armchair,
  "party-event-supplies": Confetti,
  // Real estate & property
  "property-real-estate": Buildings,
  "real-estate-sales": Buildings,
  "residential-properties": HouseLine,
  "commercial-properties": Buildings,
  "land-plots": Tree,
  "real-estate-rentals": Key,
  "residential-rentals": HouseLine,
  "commercial-rentals": Buildings,
  "short-stay-rentals": Bed,
  "property-services": Handshake,
  "construction-services": HardHat,
  // Education & learning
  "exam-prep-certification": Exam,
  "online-courses-edtech": GraduationCap,
  "self-paced-courses": VideoCamera,
  "live-online-classes": UsersThree,
  "vocational-training": Wrench,
  "educational-institutions": Bank,
  "learning-materials": Books,
  "professional-development": TrendUp,
  // Technology services
  "digital-marketing-design": Megaphone,
  "cybersecurity-cloud": ShieldCheck,
  "tech-training-bootcamps": Code,
  // Professional services
  "financial-insurance-services": CurrencyDollar,
  "hr-recruitment-staffing": Users,
  "translation-language-services": Translate,
  // Home services
  "gardening-outdoor-services": Flower,
  // Events
  "event-tickets": Ticket,
  "live-entertainment-services": Microphone,
  // Sports & fitness
  "fitness-wellness-services": Barbell,
  "personal-training": Barbell,
  "group-fitness-classes": UsersThree,
  "sports-coaching-lessons": Trophy,
  "yoga-pilates-classes": FlowerLotus,
  // Pets & animals
  "pets-animals": PawPrint,
  "live-pets": PawPrint,
  "pet-supplies": PawPrint,
  "pet-care-services": Stethoscope,
  // Agriculture
  "agriculture-farming": Plant,
  "live-stock-poultry": Cow,
  "farm-equipment": Tractor,
  "farming-inputs": Package,
  "agricultural-services": Handshake,
  // Arts, crafts & collectibles
  "arts-crafts-collectibles": Palette,
  "handmade-crafts": PaintBrush,
  "art-collectibles": FrameCorners,
  "craft-supplies": Scissors,
  "custom-art-services": Palette,
  // Baby & kids
  "baby-kids": Baby,
  "baby-gear": Baby,
  "baby-care-products": Baby,
  "toys-games": GameController,
  // Books, media & stationery
  "books-media-stationery": Books,
  "books-magazines": Books,
  "stationery-office-supplies": PencilLine,
  "printing-services": Printer,
  // Health & wellness
  "health-wellness": FirstAid,
  "medical-supplies": FirstAid,
  "wellness-supplements": Pill,
  "home-healthcare-services": Stethoscope,
  // Logistics & moving
  "logistics-moving": Truck,
  "moving-services": Truck,
  "delivery-courier-services": Package,
  "storage-solutions": Archive,
  // Catch-all
  other: DotsThree,
};

export function categoryIcon(slug: string): Icon {
  return CATEGORY_ICONS[slug] ?? Tag;
}

/** A node with no children — the only nodes a listing may point at. */
export function isLeaf(category: Category): boolean {
  return category.children.length === 0;
}

/**
 * Returns true when the **selected** PRODUCT category itself supports
 * listingMode=RENT, based on its own `allowsRent` field only.
 *
 * Do NOT use `modes` here — `modes` is subtree-aggregated (a parent whose
 * children allow rent carries modes=["SALE","RENT"] even when the parent's
 * own allowsRent is false).  Using subtree modes to gate the UI was D1: the
 * user could select a non-rentable parent, see "For rent", submit, and get a
 * backend 400.
 */
export function categoryOwnAllowsRent(category: Category | null | undefined): boolean {
  if (!category) return false;
  if (category.type === "SERVICE") return false;
  return category.allowsRent ?? false;
}

/** Breadcrumb for a selection, e.g. "Beauty & Personal Care › Hair › Wigs". */
export function categoryPathName(path: Category[]): string {
  return path.map((c) => c.name).join(" › ");
}

/** Depth-first search for a node by id — returns null when absent. */
export function findCategory(
  categories: Category[],
  id: string,
): Category | null {
  for (const c of categories) {
    if (c.id === id) return c;
    const found = findCategory(c.children, id);
    if (found) return found;
  }
  return null;
}

/**
 * Union of two pruned trees by node id — the PRODUCT and SERVICE
 * responses overlap on BOTH branches, so merging keeps every
 * descendant instead of whichever copy happened to come first.
 */
export function mergeCategoryTrees(a: Category[], b: Category[]): Category[] {
  const byId = new Map<string, Category>();
  for (const c of a) byId.set(c.id, c);
  for (const c of b) {
    const existing = byId.get(c.id);
    byId.set(
      c.id,
      existing
        ? { ...existing, children: mergeCategoryTrees(existing.children, c.children) }
        : c,
    );
  }
  return [...byId.values()];
}

export interface FlatCategoryOption {
  id: string;
  /** Display label prefixed with "— " per depth level for <option> indentation. */
  label: string;
  description: string | null;
}

/** Depth-first flatten for <select> filters — every node, indented by level. */
export function flattenCategories(
  categories: Category[],
  depth = 0,
): FlatCategoryOption[] {
  return categories.flatMap((c) => [
    {
      id: c.id,
      label: `${"— ".repeat(depth)}${c.name}`,
      description: c.description,
    },
    ...flattenCategories(c.children, depth + 1),
  ]);
}

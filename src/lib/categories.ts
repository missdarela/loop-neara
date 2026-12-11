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
  Barbell,
  Briefcase,
  Broom,
  Camera,
  Car,
  Code,
  DeviceMobile,
  DeviceTablet,
  FlowerLotus,
  GameController,
  GraduationCap,
  CoatHanger,
  HouseLine,
  Laptop,
  Package,
  PaintBrush,
  Palette,
  Plugs,
  Scissors,
  Basket,
  SpeakerHigh,
  Sparkle,
  SprayBottle,
  Tag,
  Toolbox,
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
};

export function categoryIcon(slug: string): Icon {
  return CATEGORY_ICONS[slug] ?? Tag;
}

/** A node with no children — the only nodes a listing may point at. */
export function isLeaf(category: Category): boolean {
  return category.children.length === 0;
}

/** Breadcrumb for a selection, e.g. "Beauty & Personal Care › Hair › Wigs". */
export function categoryPathName(path: Category[]): string {
  return path.map((c) => c.name).join(" › ");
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

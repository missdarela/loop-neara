/**
 * UAT — H. Listing and discovery integration.
 *
 * Creates three PUBLISHED listing fixtures directly through Prisma because
 * real media upload targets Cloudinary. The fixture rows use the canonical
 * schema shape (VIDEO + one video row), are marked with a unique UAT-H slug,
 * and are deleted in afterAll.
 *
 * UAT-H-01 through UAT-H-08
 */
import { test, expect } from "@playwright/test";
import { createRequire } from "module";
import path from "path";
import { api, loadFixtures } from "./helpers";

const fx = loadFixtures();
const vendorToken = fx.vendor.token;

function getPrisma() {
  const requireBackend = createRequire(
    path.join(__dirname, "..", "..", "backend", "package.json"),
  );
  const { PrismaClient } = requireBackend("@prisma/client");
  return new PrismaClient();
}

const suffix = `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 5)}`;
const ids: string[] = [];
const locationIds: string[] = [];
let storeSlug = "";

async function leafCategory(slug: string) {
  const r = await api("GET", `/categories/${slug}`);
  expect(r.status).toBe(200);
  return r.body.category as {
    id: string;
    parent?: { id: string } | null;
  };
}

async function storeForVendor() {
  const me = await api("GET", "/vendors/me", { token: vendorToken });
  expect(me.status).toBe(200);
  const store = me.body?.vendor?.stores?.[0];
  expect(store?.id).toBeTruthy();
  storeSlug = store.slug as string;
  return store as { id: string; slug: string };
}

async function createPublishedListing(
  prisma: ReturnType<typeof getPrisma>,
  storeId: string,
  input: {
    title: string;
    slug: string;
    type: "PRODUCT" | "SERVICE";
    categoryId: string;
    listingMode?: "SALE" | "RENT";
  },
) {
  const location = await prisma.location.create({
    data: { city: "Lagos", state: "Lagos", latitude: 6.5244, longitude: 3.3792 },
  });
  locationIds.push(location.id);
  const listing = await prisma.listing.create({
    data: {
      storeId,
      categoryId: input.categoryId,
      locationId: location.id,
      type: input.type,
      status: "PUBLISHED",
      mediaMode: "VIDEO",
      title: input.title,
      slug: input.slug,
      description: "UAT-H discovery integration fixture",
      price: 1000,
      currency: "NGN",
      listingMode: input.listingMode ?? "SALE",
      condition: input.type === "PRODUCT" ? "NEW" : null,
      servicePricingType: input.type === "SERVICE" ? "FIXED" : null,
      videos: {
        create: {
          url: "https://res.cloudinary.com/demo/video/upload/samples/sea-turtle.mp4",
          publicId: `uat-h-${input.slug}`,
          durationSeconds: 30,
        },
      },
    },
  });
  ids.push(listing.id);
  return listing;
}

test.beforeAll(async () => {
  const prisma = getPrisma();
  try {
    const store = await storeForVendor();
    const laptops = await leafCategory("laptops");
    const office = await leafCategory("office-cleaning");
    expect(laptops.parent?.id).toBeTruthy();

    await createPublishedListing(prisma, store.id, {
      title: `UAT-H sale ${suffix}`,
      slug: `uat-h-sale-${suffix}`,
      type: "PRODUCT",
      categoryId: laptops.id,
      listingMode: "SALE",
    });
    await createPublishedListing(prisma, store.id, {
      title: `UAT-H rent ${suffix}`,
      slug: `uat-h-rent-${suffix}`,
      type: "PRODUCT",
      categoryId: laptops.id,
      listingMode: "RENT",
    });
    await createPublishedListing(prisma, store.id, {
      title: `UAT-H service ${suffix}`,
      slug: `uat-h-service-${suffix}`,
      type: "SERVICE",
      categoryId: office.id,
    });
  } finally {
    await prisma.$disconnect();
  }
});

test.afterAll(async () => {
  const prisma = getPrisma();
  try {
    if (ids.length) {
      await prisma.listing.deleteMany({ where: { id: { in: ids } } });
    }
    if (locationIds.length) {
      await prisma.location.deleteMany({ where: { id: { in: locationIds } } });
    }
  } finally {
    await prisma.$disconnect();
  }
});

async function feedItems(path: string) {
  const r = await api("GET", path);
  expect(r.status).toBe(200);
  return (r.body?.items ?? []) as Array<{
    id: string;
    slug: string;
    title: string;
    type: string;
    listingMode: string | null;
    store?: { slug?: string };
  }>;
}

test.describe("UAT-H: Listing and discovery integration", () => {
  test("UAT-H-01: parent category feed filter includes child-category SALE and RENT fixtures exactly once", async () => {
    const parent = await leafCategory("laptops");
    const items = await feedItems(
      `/listings/feed?categoryId=${parent.parent!.id}&limit=50`,
    );
    const matches = items.filter((i) => i.slug.startsWith(`uat-h-`));
    expect(matches.map((m) => m.slug).sort()).toEqual(
      [`uat-h-rent-${suffix}`, `uat-h-sale-${suffix}`].sort(),
    );
  });

  test("UAT-H-02: search category filter returns the same child-category fixtures", async () => {
    const parent = await leafCategory("laptops");
    const items = await feedItems(
      `/listings/search?categoryId=${parent.parent!.id}&q=UAT-H&limit=50`,
    );
    const matches = items.filter((i) => i.slug.startsWith(`uat-h-`));
    expect(matches.map((m) => m.slug).sort()).toEqual(
      [`uat-h-rent-${suffix}`, `uat-h-sale-${suffix}`].sort(),
    );
  });

  test("UAT-H-03: PRODUCT+RENT filter returns RENT items only", async () => {
    const items = await feedItems(
      "/listings/search?type=PRODUCT&listingMode=RENT&limit=50",
    );
    expect(items.length).toBeGreaterThan(0);
    for (const item of items) {
      expect(item.type).toBe("PRODUCT");
      expect(item.listingMode).toBe("RENT");
    }
    expect(items.some((i) => i.slug === `uat-h-rent-${suffix}`)).toBe(true);
    expect(items.some((i) => i.slug === `uat-h-sale-${suffix}`)).toBe(false);
  });

  test("UAT-H-04: PRODUCT+SALE filter returns SALE items only", async () => {
    const items = await feedItems(
      "/listings/search?type=PRODUCT&listingMode=SALE&limit=50",
    );
    expect(items.length).toBeGreaterThan(0);
    for (const item of items) {
      expect(item.type).toBe("PRODUCT");
      expect(item.listingMode).toBe("SALE");
    }
    expect(items.some((i) => i.slug === `uat-h-sale-${suffix}`)).toBe(true);
    expect(items.some((i) => i.slug === `uat-h-rent-${suffix}`)).toBe(false);
  });

  test("UAT-H-05: SERVICE filter returns service items with no Sale/Rent label", async () => {
    const items = await feedItems("/listings/search?type=SERVICE&limit=50");
    expect(items.length).toBeGreaterThan(0);
    for (const item of items) {
      expect(item.type).toBe("SERVICE");
      expect(item.listingMode).toBeNull();
    }
    expect(items.some((i) => i.slug === `uat-h-service-${suffix}`)).toBe(true);
    expect(items.some((i) => i.slug === `uat-h-sale-${suffix}`)).toBe(false);
  });

  test("UAT-H-06: public store listing feed contains all UAT fixtures once", async () => {
    const items = await feedItems(`/stores/${storeSlug}/listings?limit=50`);
    const matches = items.filter((i) => i.slug.startsWith(`uat-h-`));
    expect(matches.map((m) => m.slug).sort()).toEqual(
      [`uat-h-rent-${suffix}`, `uat-h-sale-${suffix}`, `uat-h-service-${suffix}`].sort(),
    );
  });

  test("UAT-H-07: vendor dashboard listing list contains all UAT fixtures once", async () => {
    const r = await api("GET", "/vendors/me/listings", { token: vendorToken });
    expect(r.status).toBe(200);
    const items = (r.body?.listings ?? []) as Array<{ slug: string }>;
    const matches = items.filter((i) => i.slug.startsWith(`uat-h-`));
    expect(matches.map((m) => m.slug).sort()).toEqual(
      [`uat-h-rent-${suffix}`, `uat-h-sale-${suffix}`, `uat-h-service-${suffix}`].sort(),
    );
  });

  test("UAT-H-08: SERVICE subtree category filter includes the service fixture", async () => {
    const office = await leafCategory("office-cleaning");
    const items = await feedItems(
      `/listings/search?categoryId=${office.parent!.id}&q=UAT-H&limit=50`,
    );
    const matches = items.filter((i) => i.slug === `uat-h-service-${suffix}`);
    expect(matches).toHaveLength(1);
  });
});

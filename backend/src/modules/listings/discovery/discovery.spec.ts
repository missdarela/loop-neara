import { ListingStatus, ListingType, Prisma, VendorStatus } from '@prisma/client';
import {
  discoveryWhere,
  haversineKm,
  passesRadiusGate,
} from './discovery-eligibility';
import { decodeCursor, encodeCursor, cursorWhere } from './cursor';
import { toFeedCard, type FeedCardRow } from './feed-card';
import type { GeoFilter } from './discovery.types';

/**
 * Phase 0 foundation tests — discovery eligibility, radius gate,
 * cursor codec, and the public feed-card projection.
 */

const GEO: GeoFilter = { latitude: 6.5244, longitude: 3.3792, radiusKm: 25 };

describe('discoveryWhere', () => {
  it('requires PUBLISHED status plus a valid single-format media set', () => {
    const where = discoveryWhere();
    expect(where.status).toBe(ListingStatus.PUBLISHED);

    const or = where.OR as Prisma.ListingWhereInput[];
    expect(or).toHaveLength(2);

    // VIDEO (or legacy null): ≥1 video AND no images — never mixed.
    const videoBranch = (or[0] as Prisma.ListingWhereInput).AND as Prisma.ListingWhereInput[];
    expect(videoBranch).toEqual([
      { OR: [{ mediaMode: 'VIDEO' }, { mediaMode: { equals: null } }] },
      { videos: { some: {} } },
      { images: { none: {} } },
    ]);

    // IMAGE: ≥2 ordered images AND no videos.
    expect(or[1]).toEqual({
      mediaMode: 'IMAGE',
      images: { some: { sortOrder: { gt: 0 } } },
      videos: { none: {} },
    });
  });

  it('adds a bounding box when geo params are supplied', () => {
    const where = discoveryWhere(GEO);
    const loc = where.location as Prisma.LocationWhereInput;
    const lat = loc?.latitude as { gte: number; lte: number };
    const lng = loc?.longitude as { gte: number; lte: number };
    expect(lat.gte).toBeLessThan(GEO.latitude);
    expect(lat.lte).toBeGreaterThan(GEO.latitude);
    expect(lng.gte).toBeLessThan(GEO.longitude);
    expect(lng.lte).toBeGreaterThan(GEO.longitude);
  });

  it('never requires auth/user fields — anonymous-safe', () => {
    expect(JSON.stringify(discoveryWhere(GEO))).not.toContain('userId');
    expect(JSON.stringify(discoveryWhere(GEO))).not.toContain('storeId');
  });

  it('requires vendor status ACTIVE — suspended vendors are excluded', () => {
    const where = discoveryWhere();
    const store = where.store as Prisma.StoreWhereInput;
    const vendor = store?.vendor as Prisma.VendorWhereInput;
    expect(vendor?.status).toBe(VendorStatus.ACTIVE);
  });
});

describe('passesRadiusGate (MIN of seller reach and shopper radius)', () => {
  const base = {
    discoveryRadiusKm: 50,
    location: { latitude: new Prisma.Decimal(6.53), longitude: new Prisma.Decimal(3.38) },
  };

  it('accepts when inside both radii', () => {
    const d = passesRadiusGate(base, GEO);
    expect(d).not.toBeNull();
    expect(d).toBeLessThan(25);
  });

  it('rejects when inside shopper radius but beyond seller reach', () => {
    // ~6km away — inside shopper 25km, outside seller 5km
    const geo: GeoFilter = { ...GEO, latitude: 6.47 };
    expect(
      passesRadiusGate({ ...base, discoveryRadiusKm: 5 }, geo),
    ).toBeNull();
  });

  it('rejects when inside seller reach but beyond shopper radius', () => {
    const nearGeo: GeoFilter = { ...GEO, radiusKm: 2 };
    // listing ~6.4km from GEO point is inside seller 50km but outside shopper 2km
    const d = passesRadiusGate(base, { ...nearGeo, latitude: 6.47 });
    expect(d).toBeNull();
  });

  it('null discoveryRadiusKm means no seller-side restriction', () => {
    const d = passesRadiusGate(
      { ...base, discoveryRadiusKm: null },
      GEO,
    );
    expect(d).not.toBeNull();
  });

  it('rejects listings without coordinates', () => {
    expect(
      passesRadiusGate({ ...base, location: null }, GEO),
    ).toBeNull();
    expect(
      passesRadiusGate(
        { ...base, location: { latitude: null, longitude: 3.38 } },
        GEO,
      ),
    ).toBeNull();
  });
});

describe('haversineKm', () => {
  it('is ~0 for identical points and sane for Lagos→Abuja', () => {
    expect(haversineKm(6.5244, 3.3792, 6.5244, 3.3792)).toBeCloseTo(0, 5);
    // Lagos → Abuja ≈ 540km (±5%)
    const d = haversineKm(6.5244, 3.3792, 9.0765, 7.3986);
    expect(d).toBeGreaterThan(500);
    expect(d).toBeLessThan(590);
  });
});

describe('cursor codec', () => {
  it('round-trips a composite cursor', () => {
    const c = { createdAt: new Date('2026-10-08T01:00:00Z'), id: 'clx123' };
    const back = decodeCursor(encodeCursor(c));
    expect(back?.id).toBe('clx123');
    expect(back?.createdAt.getTime()).toBe(c.createdAt.getTime());
  });

  it('returns null for malformed input', () => {
    expect(decodeCursor('not-a-cursor')).toBeNull();
    expect(decodeCursor('')).toBeNull();
    expect(decodeCursor('MTIzNDU6')).toBeNull(); // "12345:" — missing id
  });

  it('cursorWhere emits the strict-older composite boundary', () => {
    const c = { createdAt: new Date('2026-10-08T01:00:00Z'), id: 'clx123' };
    const w = cursorWhere(c);
    const or = w.OR!;
    expect(or[0]).toEqual({ createdAt: { lt: c.createdAt } });
    expect(or[1]).toEqual({ createdAt: c.createdAt, id: { lt: 'clx123' } });
  });
});

describe('toFeedCard projection', () => {
  const row: FeedCardRow = {
    id: 'l1',
    slug: 'nice-bag',
    title: 'Nice Bag',
    type: ListingType.PRODUCT,
    mediaMode: 'VIDEO',
    price: new Prisma.Decimal('5000'),
    currency: 'NGN',
    negotiable: true,
    condition: 'NEW' as never,
    servicePricingType: null,
    discoveryRadiusKm: 50,
    createdAt: new Date('2026-10-08T00:00:00Z'),
    store: {
      name: 'Bag Store',
      slug: 'bag-store',
      logoUrl: 'https://x/logo.png',
      locationVisibility: 'EXACT',
    },
    category: { name: 'Fashion', slug: 'fashion' },
    location: {
      city: 'Lagos',
      neighbourhood: 'Ikeja',
      latitude: new Prisma.Decimal(6.5244),
      longitude: new Prisma.Decimal(3.3792),
    },
    videos: [
      { url: 'https://x/v.mp4', thumbnailUrl: 'https://x/v.jpg', durationSeconds: 60 },
    ],
    images: [],
  } as unknown as FeedCardRow;

  it('maps a PRODUCT card without leaking store contacts or vendor internals', () => {
    const card = toFeedCard(row)!;
    expect(card.slug).toBe('nice-bag');
    expect(card.price).toBe('5000');
    expect(card.condition).toBe('NEW');
    expect(card.servicePricingType).toBeNull();
    expect(card.video!.url).toBe('https://x/v.mp4');
    expect(card.video!.thumbnailUrl).toBe('https://x/v.jpg');
    expect(card.images).toHaveLength(0);
    expect(card.distanceKm).toBeUndefined();
    // contact fields must not even be on the select — assert via row type
    expect('contactEmail' in row.store).toBe(false);
    expect('contactPhone' in row.store).toBe(false);
    expect(JSON.stringify(card)).not.toContain('contactEmail');
    expect(JSON.stringify(card)).not.toContain('contactPhone');
    expect(JSON.stringify(card)).not.toContain('publicId');
    expect(JSON.stringify(card)).not.toContain('vendorId');
  });

  it('populates distanceKm only under geo filtering', () => {
    const card = toFeedCard(row, GEO)!;
    expect(card.distanceKm).toBeDefined();
    expect(card.distanceKm).toBeLessThan(1); // same coords
  });

  it('drops rows failing the radius gate', () => {
    const far: GeoFilter = { latitude: 9.0765, longitude: 7.3986, radiusKm: 10 };
    expect(toFeedCard(row, far)).toBeNull();
  });

  it('EXACT visibility exposes coordinates, neighbourhood and distanceKm', () => {
    const card = toFeedCard(row, GEO)!;
    expect(card.location?.latitude).not.toBeNull();
    expect(card.location?.longitude).not.toBeNull();
    expect(card.location?.neighbourhood).toBe('Ikeja');
    expect(card.distanceKm).toBeDefined();
  });

  it('GENERAL visibility exposes city + neighbourhood but not coordinates or distance', () => {
    const general = {
      ...row,
      store: { ...row.store, locationVisibility: 'GENERAL' },
    } as unknown as FeedCardRow;
    const card = toFeedCard(general, GEO)!;
    expect(card.location).toEqual({
      city: 'Lagos',
      neighbourhood: 'Ikeja',
      latitude: null,
      longitude: null,
    });
    expect(card.distanceKm).toBeUndefined();
    // Radius gate still passes — coordinates used internally for proximity matching.
    expect(card).not.toBeNull();
  });

  it('HIDDEN visibility: entire location block is null — no city, neighbourhood, coords or distance', () => {
    const hidden = {
      ...row,
      store: { ...row.store, locationVisibility: 'HIDDEN' },
    } as unknown as FeedCardRow;
    const card = toFeedCard(hidden, GEO)!;
    expect(card.location).toBeNull();
    expect(card.distanceKm).toBeUndefined();
    // Radius gate still passes — coordinates are used internally, not exposed.
    expect(card).not.toBeNull();
    // Regression: no public location fields must leak through.
    const json = JSON.stringify(card);
    expect(json).not.toContain('Lagos');
    expect(json).not.toContain('Ikeja');
    expect(json).not.toContain('latitude');
    expect(json).not.toContain('longitude');
  });

  it('suppresses condition on SERVICE and vice versa', () => {
    const svc = {
      ...row,
      type: ListingType.SERVICE,
      condition: 'NEW' as never,
      servicePricingType: 'FIXED' as never,
    } as unknown as FeedCardRow;
    const card = toFeedCard(svc)!;
    expect(card.condition).toBeNull();
    expect(card.servicePricingType).toBe('FIXED');
  });
});

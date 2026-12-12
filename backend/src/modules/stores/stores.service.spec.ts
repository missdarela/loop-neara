import { Test, TestingModule } from '@nestjs/testing';
import { NotFoundException } from '@nestjs/common';
import { LocationVisibility } from '@prisma/client';
import { StoresService } from './stores.service';
import { PrismaService } from '../../prisma/prisma.service';
import { ListingsService } from '../listings/listings.service';
import { VendorsService } from '../vendors/vendors.service';

/**
 * Unit tests for StoresService — Phase 1 public storefront.
 *
 * Covers: location privacy (EXACT/GENERAL/HIDDEN) and slug-history
 * redirects.
 */
describe('StoresService', () => {
  let service: StoresService;

  const baseRow = {
    id: 'store-1',
    name: 'My Store',
    slug: 'my-store',
    description: 'Desc',
    logoUrl: 'https://cdn/x.png',
    coverUrl: null,
    locationVisibility: LocationVisibility.GENERAL,
    category: { id: 'c1', name: 'Cat', slug: 'cat' },
    location: {
      addressLine: '12 Secret Street',
      city: 'Lagos',
      neighbourhood: 'Ikeja',
      state: 'Lagos',
      country: 'NG',
      postalCode: '100001',
      latitude: 6.5,
      longitude: 3.37,
    },
    createdAt: new Date(),
    _count: { listings: 3 },
  };

  const mockPrisma = {
    store: { findFirst: jest.fn(), findMany: jest.fn() },
  };
  const mockListingsService = { storeFeed: jest.fn() };
  const mockVendorsService = { resolveSlugRedirect: jest.fn() };

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        StoresService,
        { provide: PrismaService, useValue: mockPrisma },
        { provide: ListingsService, useValue: mockListingsService },
        { provide: VendorsService, useValue: mockVendorsService },
      ],
    }).compile();

    service = module.get<StoresService>(StoresService);
    jest.clearAllMocks();
  });

  describe('findBySlug — location privacy', () => {
    it('GENERAL visibility exposes city, neighbourhood, state, country — no street, no postal code, no coords', async () => {
      mockPrisma.store.findFirst.mockResolvedValue(baseRow);
      const result = await service.findBySlug('my-store');
      if ('redirect' in result) throw new Error('expected store, got redirect');

      expect(result.store.location).toEqual({
        city: 'Lagos',
        neighbourhood: 'Ikeja',
        state: 'Lagos',
        country: 'NG',
      });
      const json = JSON.stringify(result.store.location);
      expect(json).not.toContain('Secret Street');
      expect(json).not.toContain('100001');
      expect(json).not.toContain('latitude');
      expect(json).not.toContain('longitude');
    });

    it('EXACT visibility exposes full address including postalCode and neighbourhood', async () => {
      mockPrisma.store.findFirst.mockResolvedValue({
        ...baseRow,
        locationVisibility: LocationVisibility.EXACT,
      });
      const result = await service.findBySlug('my-store');
      if ('redirect' in result) throw new Error('expected store, got redirect');

      expect(result.store.location).toEqual({
        addressLine: '12 Secret Street',
        postalCode: '100001',
        city: 'Lagos',
        neighbourhood: 'Ikeja',
        state: 'Lagos',
        country: 'NG',
      });
      // Raw coordinates must not appear in the public card response
      expect(JSON.stringify(result.store)).not.toContain('latitude');
      expect(JSON.stringify(result.store)).not.toContain('longitude');
    });

    it('EXACT visibility emits distanceKm when geo params are supplied', async () => {
      mockPrisma.store.findMany.mockResolvedValue([
        {
          ...baseRow,
          locationVisibility: LocationVisibility.EXACT,
          id: 'store-1',
          createdAt: new Date(),
        },
      ]);
      const result = await service.findAll({
        lat: 6.5,
        lng: 3.37,
        radiusKm: 50,
      } as never);
      expect(result.items[0].distanceKm).toBeDefined();
    });

    it('HIDDEN visibility exposes no location at all', async () => {
      mockPrisma.store.findFirst.mockResolvedValue({
        ...baseRow,
        locationVisibility: LocationVisibility.HIDDEN,
      });
      const result = await service.findBySlug('my-store');
      if ('redirect' in result) throw new Error('expected store, got redirect');

      expect(result.store.location).toBeNull();
      expect(JSON.stringify(result.store)).not.toContain('Secret Street');
      expect(JSON.stringify(result.store)).not.toContain('Ikeja');
    });
  });

  describe('findBySlug — slug history redirects', () => {
    it('returns a redirect descriptor for a slug found in history', async () => {
      mockPrisma.store.findFirst.mockResolvedValue(null);
      mockVendorsService.resolveSlugRedirect.mockResolvedValue('my-store');

      const result = await service.findBySlug('old-store-slug');
      expect(result).toEqual({ redirect: 'my-store' });
    });

    it('throws 404 for a slug with no store and no history', async () => {
      mockPrisma.store.findFirst.mockResolvedValue(null);
      mockVendorsService.resolveSlugRedirect.mockResolvedValue(null);

      await expect(service.findBySlug('never-existed')).rejects.toThrow(
        NotFoundException,
      );
    });
  });

  describe('findAll — keyword matching', () => {
    it('matches q against name, description and category names', async () => {
      mockPrisma.store.findMany.mockResolvedValue([]);

      await service.findAll({ q: 'clo', limit: 5 } as never);

      const where = mockPrisma.store.findMany.mock.calls[0][0].where;
      expect(where.AND).toEqual(
        expect.arrayContaining([
          {
            OR: expect.arrayContaining([
              { name: { contains: 'clo' } },
              { description: { contains: 'clo' } },
              {
                category: {
                  OR: expect.arrayContaining([
                    { name: { contains: 'clo' } },
                    { parent: { name: { contains: 'clo' } } },
                    { parent: { parent: { name: { contains: 'clo' } } } },
                  ]),
                },
              },
              {
                secondaryCategories: {
                  some: {
                    category: {
                      OR: expect.arrayContaining([
                        { name: { contains: 'clo' } },
                      ]),
                    },
                  },
                },
              },
            ]),
          },
        ]),
      );
    });
  });
});

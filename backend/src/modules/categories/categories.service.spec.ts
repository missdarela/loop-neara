import { Test, TestingModule } from '@nestjs/testing';
import { BadRequestException, NotFoundException } from '@nestjs/common';
import { CategoryType } from '@prisma/client';
import { CategoriesService } from './categories.service';
import { PrismaService } from '../../prisma/prisma.service';

/**
 * Unit tests for CategoriesService — deprecated exclusion, subtree
 * mode capabilities, roots-only payloads, and admin create/update
 * validation (depth, type compatibility, allowsRent rules).
 */
describe('CategoriesService', () => {
  let service: CategoriesService;

  const mockPrismaService = {
    category: {
      findMany: jest.fn(),
      findUnique: jest.fn(),
      create: jest.fn(),
      update: jest.fn(),
    },
  };

  beforeEach(async () => {
    const testModule: TestingModule = await Test.createTestingModule({
      providers: [
        CategoriesService,
        { provide: PrismaService, useValue: mockPrismaService },
      ],
    }).compile();

    service = testModule.get<CategoriesService>(CategoriesService);
    jest.clearAllMocks();
  });

  const leaf = (over: Record<string, unknown> = {}) => ({
    id: 'leaf-1',
    name: 'Wigs',
    slug: 'wigs',
    description: null,
    type: CategoryType.PRODUCT,
    allowsRent: false,
    deprecated: false,
    children: [],
    ...over,
  });

  describe('findAll', () => {
    it('excludes deprecated nodes at every level by default', async () => {
      mockPrismaService.category.findMany.mockResolvedValue([]);
      await service.findAll();
      const arg = mockPrismaService.category.findMany.mock.calls[0][0];
      expect(arg.where.deprecated).toBe(false);
      expect(arg.select.children.where.deprecated).toBe(false);
      expect(arg.select.children.select.children.where.deprecated).toBe(false);
    });

    it('includes deprecated nodes for the admin tree', async () => {
      mockPrismaService.category.findMany.mockResolvedValue([]);
      await service.findAllForAdmin();
      const arg = mockPrismaService.category.findMany.mock.calls[0][0];
      expect(arg.where.deprecated).toBeUndefined();
    });

    it('computes subtree modes on every node', async () => {
      mockPrismaService.category.findMany.mockResolvedValue([
        {
          id: 'root-1',
          name: 'Electronics',
          slug: 'electronics',
          description: null,
          type: CategoryType.BOTH,
          allowsRent: false,
          deprecated: false,
          children: [
            {
              ...leaf({ id: 'l2', name: 'Phones', slug: 'phones', allowsRent: true }),
            },
            {
              ...leaf({
                id: 'l3',
                name: 'Repair',
                slug: 'repair',
                type: CategoryType.SERVICE,
              }),
            },
          ],
        },
      ]);
      const [root] = await service.findAll();
      expect(root.modes).toEqual(
        expect.arrayContaining(['SALE', 'RENT', 'SERVICE']),
      );
      expect(root.children?.[0].modes).toEqual(
        expect.arrayContaining(['SALE', 'RENT']),
      );
      expect(root.children?.[1].modes).toEqual(['SERVICE']);
    });

    it('rootsOnly strips children for interest/browse payloads', async () => {
      mockPrismaService.category.findMany.mockResolvedValue([
        { ...leaf({ id: 'r1' }), children: [leaf({ id: 'c1' })] },
      ]);
      const [root] = await service.findAll(undefined, true);
      expect(root.children).toEqual([]);
    });
  });

  describe('createCategory', () => {
    it('creates a root node with a generated slug', async () => {
      mockPrismaService.category.findUnique.mockResolvedValue(null);
      mockPrismaService.category.create.mockImplementation(({ data }) =>
        Promise.resolve({ id: 'new-1', ...data }),
      );
      const res = await service.createCategory({
        name: 'Baby & Kids',
        type: CategoryType.BOTH,
      });
      expect(res.slug).toBe('baby-kids');
      expect(mockPrismaService.category.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({ parentId: null }),
        }),
      );
    });

    it('dedupes slugs against existing rows', async () => {
      mockPrismaService.category.findUnique
        .mockResolvedValueOnce({ id: 'existing' }) // slug 'tools'
        .mockResolvedValueOnce(null); // slug 'tools-2'
      mockPrismaService.category.create.mockImplementation(({ data }) =>
        Promise.resolve({ id: 'new-1', ...data }),
      );
      const res = await service.createCategory({
        name: 'Tools',
        type: CategoryType.PRODUCT,
      });
      expect(res.slug).toBe('tools-2');
    });

    it('rejects a child under a missing parent', async () => {
      mockPrismaService.category.findUnique.mockResolvedValue(null);
      await expect(
        service.createCategory({
          name: 'X',
          type: CategoryType.PRODUCT,
          parentId: 'missing',
        }),
      ).rejects.toThrow(BadRequestException);
    });

    it('rejects depth beyond 3 levels', async () => {
      // parent chain: L2 → L1 → root — new node would be level 4.
      mockPrismaService.category.findUnique
        .mockResolvedValueOnce({
          id: 'p1',
          type: CategoryType.SERVICE,
          parentId: 'p2',
          deprecated: false,
        })
        .mockResolvedValueOnce({
          id: 'p2',
          type: CategoryType.BOTH,
          parentId: 'p3',
          deprecated: false,
        })
        .mockResolvedValueOnce({
          id: 'p3',
          type: CategoryType.BOTH,
          parentId: null,
          deprecated: false,
        });
      await expect(
        service.createCategory({
          name: 'Too Deep',
          type: CategoryType.SERVICE,
          parentId: 'p1',
        }),
      ).rejects.toThrow('at most 3 levels');
    });

    it('enforces type compatibility with the nearest typed ancestor', async () => {
      mockPrismaService.category.findUnique.mockResolvedValue({
        id: 'p1',
        type: CategoryType.PRODUCT,
        parentId: null,
        deprecated: false,
      });
      await expect(
        service.createCategory({
          name: 'Wrong Type',
          type: CategoryType.SERVICE,
          parentId: 'p1',
        }),
      ).rejects.toThrow('type must be PRODUCT');
    });

    it('rejects allowsRent on non-PRODUCT categories', async () => {
      await expect(
        service.createCategory({
          name: 'Consulting',
          type: CategoryType.SERVICE,
          allowsRent: true,
        }),
      ).rejects.toThrow('allowsRent only applies to PRODUCT');
    });
  });

  describe('updateCategory', () => {
    it('toggles deprecated without touching other fields', async () => {
      mockPrismaService.category.findUnique.mockResolvedValue(leaf());
      mockPrismaService.category.update.mockImplementation(({ data }) =>
        Promise.resolve({ ...leaf(), ...data }),
      );
      const res = await service.updateCategory('leaf-1', { deprecated: true });
      expect(res.deprecated).toBe(true);
    });

    it('rejects allowsRent on SERVICE nodes', async () => {
      mockPrismaService.category.findUnique.mockResolvedValue(
        leaf({ type: CategoryType.SERVICE }),
      );
      await expect(
        service.updateCategory('leaf-1', { allowsRent: true }),
      ).rejects.toThrow('allowsRent only applies to PRODUCT');
    });

    it('404s for unknown ids', async () => {
      mockPrismaService.category.findUnique.mockResolvedValue(null);
      await expect(
        service.updateCategory('nope', { name: 'X' }),
      ).rejects.toThrow(NotFoundException);
    });
  });
});

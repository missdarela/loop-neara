import { Injectable, NotFoundException } from '@nestjs/common';
import { CategoryType, Prisma } from '@prisma/client';
import { PrismaService } from '../../prisma/prisma.service';

/** Recursive view of a category tree node for pruning. */
export interface CategoryNode {
  id: string;
  name: string;
  slug: string;
  description: string | null;
  type: CategoryType;
  children?: CategoryNode[];
}

/** Fields exposed publicly for every category node. */
const CATEGORY_NODE_SELECT = {
  id: true,
  name: true,
  slug: true,
  description: true,
  type: true,
  createdAt: true,
  updatedAt: true,
} satisfies Prisma.CategorySelect;

@Injectable()
export class CategoriesService {
  constructor(private readonly prisma: PrismaService) {}

  /**
   * GET /categories[?type=] — the category tree, up to 3 levels deep
   * (main → subcategory → listing type leaf).
   *
   * Branch nodes carry type BOTH; leaves carry PRODUCT or SERVICE.
   * When `type` is given, leaves of the other type are pruned and
   * branches left with no matching descendants are dropped, so a
   * PRODUCT request never surfaces service-only branches.
   */
  async findAll(type?: CategoryType) {
    const branchable = type ? { in: [type, CategoryType.BOTH] } : undefined;
    const roots = await this.prisma.category.findMany({
      where: { parentId: null, ...(branchable ? { type: branchable } : {}) },
      orderBy: { name: 'asc' },
      select: {
        ...CATEGORY_NODE_SELECT,
        children: {
          where: branchable ? { type: branchable } : {},
          orderBy: { name: 'asc' },
          select: {
            ...CATEGORY_NODE_SELECT,
            children: {
              where: type ? { type } : {},
              orderBy: { name: 'asc' },
              select: CATEGORY_NODE_SELECT,
            },
          },
        },
      },
    });
    if (!type) return roots;

    // Prune branches that no matching leaf survives under.
    const prune = (nodes: CategoryNode[]): CategoryNode[] =>
      nodes
        .map((n) => ({ ...n, children: prune(n.children ?? []) }))
        .filter((n) => n.type === type || n.children.length > 0);
    return prune(roots as CategoryNode[]);
  }

  /**
   * GET /categories/:slug — a single category with its parent and
   * children so clients can render breadcrumbs and subcategory lists.
   */
  async findBySlug(slug: string) {
    const category = await this.prisma.category.findUnique({
      where: { slug },
      select: {
        ...CATEGORY_NODE_SELECT,
        parent: {
          select: {
            ...CATEGORY_NODE_SELECT,
            // Grandparent — lets clients render full breadcrumbs
            // (main → subcategory → leaf) for deep nodes.
            parent: { select: CATEGORY_NODE_SELECT },
          },
        },
        children: {
          orderBy: { name: 'asc' },
          select: {
            ...CATEGORY_NODE_SELECT,
            children: {
              orderBy: { name: 'asc' },
              select: CATEGORY_NODE_SELECT,
            },
          },
        },
      },
    });
    if (!category) {
      throw new NotFoundException(`Category '${slug}' not found`);
    }
    return category;
  }
}

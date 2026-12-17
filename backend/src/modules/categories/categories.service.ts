import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { CategoryType, Prisma } from '@prisma/client';
import { PrismaService } from '../../prisma/prisma.service';
import {
  CreateCategoryDto,
  UpdateCategoryDto,
} from './dto/category-admin.dto';

/** Recursive view of a category tree node for pruning. */
export interface CategoryNode {
  id: string;
  name: string;
  slug: string;
  description: string | null;
  type: CategoryType;
  allowsRent: boolean;
  deprecated: boolean;
  /** Transaction modes available anywhere in this node's subtree. */
  modes: string[];
  children?: CategoryNode[];
}

/** Fields exposed publicly for every category node. */
const CATEGORY_NODE_SELECT = {
  id: true,
  name: true,
  slug: true,
  description: true,
  type: true,
  allowsRent: true,
  deprecated: true,
  createdAt: true,
  updatedAt: true,
} satisfies Prisma.CategorySelect;

/** Modes a single node contributes when it is itself selectable. */
function ownModes(node: { type: CategoryType; allowsRent: boolean }): string[] {
  if (node.type === CategoryType.PRODUCT) {
    return node.allowsRent ? ['SALE', 'RENT'] : ['SALE'];
  }
  if (node.type === CategoryType.SERVICE) return ['SERVICE'];
  return []; // BOTH is a branch marker — never selectable itself
}

/** Union of a node's own modes with all descendant modes. */
function subtreeModes(node: CategoryNode): string[] {
  const modes = new Set(ownModes(node));
  for (const child of node.children ?? []) {
    for (const m of subtreeModes(child)) modes.add(m);
  }
  return [...modes];
}

@Injectable()
export class CategoriesService {
  constructor(private readonly prisma: PrismaService) {}

  /**
   * GET /categories[?type=&roots=] — the category tree, up to 3 levels
   * deep (main → subcategory → listing type leaf).
   *
   * Branch nodes carry type BOTH (or the single-type of their subtree);
   * leaves carry PRODUCT or SERVICE. When `type` is given, leaves of
   * the other type are pruned and branches left with no matching
   * descendants are dropped.
   *
   * Deprecated categories are excluded by default — they remain
   * resolvable via findBySlug for historical listing references.
   * `roots=true` returns only top-level nodes (shopper interests,
   * category browsing).
   */
  async findAll(type?: CategoryType, rootsOnly = false, includeDeprecated = false) {
    const branchable = type ? { in: [type, CategoryType.BOTH] } : undefined;
    const active = includeDeprecated ? {} : { deprecated: false };
    const roots = await this.prisma.category.findMany({
      where: {
        parentId: null,
        ...active,
        ...(branchable ? { type: branchable } : {}),
      },
      orderBy: { name: 'asc' },
      select: {
        ...CATEGORY_NODE_SELECT,
        children: {
          where: { ...active, ...(branchable ? { type: branchable } : {}) },
          orderBy: { name: 'asc' },
          select: {
            ...CATEGORY_NODE_SELECT,
            children: {
              where: { ...active, ...(type ? { type } : {}) },
              orderBy: { name: 'asc' },
              select: CATEGORY_NODE_SELECT,
            },
          },
        },
      },
    });
    if (rootsOnly) {
      // Root nodes only — children stripped; used by shopper interests
      // and category landing pages which never need the subtree.
      return (roots as unknown as CategoryNode[]).map((n) => ({
        ...n,
        modes: subtreeModes(n),
        children: [],
      }));
    }
    if (!type) return this.withModes(roots as unknown as CategoryNode[]);

    // Prune branches that no matching leaf survives under.
    const prune = (nodes: CategoryNode[]): CategoryNode[] =>
      nodes
        .map((n) => ({ ...n, children: prune(n.children ?? []) }))
        .filter((n) => n.type === type || n.children.length > 0);
    return this.withModes(prune(roots as unknown as CategoryNode[]));
  }

  /** Attach the subtree-aggregated `modes` capability to every node. */
  private withModes(nodes: CategoryNode[]): CategoryNode[] {
    return nodes.map((n) => ({
      ...n,
      modes: subtreeModes(n),
      children: n.children ? this.withModes(n.children) : [],
    }));
  }

  /**
   * GET /categories/:slug — a single category with its parent and
   * children so clients can render breadcrumbs and subcategory lists.
   * Deprecated categories still resolve here (historical references).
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
    return {
      ...category,
      modes: subtreeModes(category as unknown as CategoryNode),
    };
  }

  // ─── Admin (guarded by AdminGuard at the controller) ──────────────

  /** Full tree including deprecated nodes — admin management view. */
  findAllForAdmin() {
    return this.findAll(undefined, false, true);
  }

  /**
   * Slugify a display name and guarantee uniqueness across ALL rows
   * (deprecated included — their slugs must stay resolvable).
   */
  private async uniqueSlug(name: string): Promise<string> {
    const base =
      name
        .toLowerCase()
        .trim()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-+|-+$/g, '') || 'category';
    let slug = base;
    for (let i = 2; ; i++) {
      const exists = await this.prisma.category.findUnique({
        where: { slug },
        select: { id: true },
      });
      if (!exists) return slug;
      slug = `${base}-${i}`;
    }
  }

  /**
   * Nearest non-BOTH ancestor type — a typed subtree may only contain
   * nodes of that type (BOTH branches may hold anything).
   */
  private nearestTypedAncestor(
    chain: { type: CategoryType }[],
  ): CategoryType | null {
    for (const n of chain) {
      if (n.type !== CategoryType.BOTH) return n.type;
    }
    return null;
  }

  async createCategory(dto: CreateCategoryDto) {
    // Ancestor chain for depth + type-compat checks (max depth 3 → at
    // most two ancestors above the new node).
    const ancestors: { id: string; type: CategoryType; parentId: string | null }[] = [];
    let parentId: string | null = dto.parentId ?? null;
    let depth = 1;
    while (parentId) {
      const p = await this.prisma.category.findUnique({
        where: { id: parentId },
        select: { id: true, type: true, parentId: true, deprecated: true },
      });
      if (!p) throw new BadRequestException('Parent category not found');
      if (p.deprecated) {
        throw new BadRequestException(
          'Cannot add a category under a deprecated parent',
        );
      }
      ancestors.push(p); // nearest-first for type-compat checks
      depth += 1;
      parentId = p.parentId;
      if (ancestors.length > 2) break; // safety — tree is max 3 deep
    }
    if (depth > 3) {
      throw new BadRequestException('Categories support at most 3 levels');
    }
    if (depth === 3 && dto.type === CategoryType.BOTH) {
      throw new BadRequestException(
        'Leaf categories must be PRODUCT or SERVICE, not BOTH',
      );
    }
    const typed = this.nearestTypedAncestor(ancestors);
    if (typed && dto.type !== typed) {
      throw new BadRequestException(
        `This category lives under a ${typed} branch — type must be ${typed}`,
      );
    }
    if (dto.allowsRent && dto.type !== CategoryType.PRODUCT) {
      throw new BadRequestException('allowsRent only applies to PRODUCT categories');
    }

    const slug = await this.uniqueSlug(dto.name);
    return this.prisma.category.create({
      data: {
        name: dto.name.trim(),
        slug,
        description: dto.description?.trim() || null,
        type: dto.type,
        parentId: dto.parentId ?? null,
        allowsRent: dto.type === CategoryType.PRODUCT && !!dto.allowsRent,
      },
      select: CATEGORY_NODE_SELECT,
    });
  }

  async updateCategory(id: string, dto: UpdateCategoryDto) {
    const node = await this.prisma.category.findUnique({
      where: { id },
      select: CATEGORY_NODE_SELECT,
    });
    if (!node) throw new NotFoundException(`Category '${id}' not found`);

    if (dto.allowsRent !== undefined && dto.allowsRent && node.type !== CategoryType.PRODUCT) {
      throw new BadRequestException('allowsRent only applies to PRODUCT categories');
    }
    // Type is intentionally immutable — changing it would invalidate
    // existing listings' category/type compatibility. Deprecate and
    // recreate instead.
    return this.prisma.category.update({
      where: { id },
      data: {
        ...(dto.name !== undefined ? { name: dto.name.trim() } : {}),
        ...(dto.description !== undefined
          ? { description: dto.description?.trim() || null }
          : {}),
        ...(dto.allowsRent !== undefined
          ? { allowsRent: node.type === CategoryType.PRODUCT && dto.allowsRent }
          : {}),
        ...(dto.deprecated !== undefined ? { deprecated: dto.deprecated } : {}),
      },
      select: CATEGORY_NODE_SELECT,
    });
  }
}

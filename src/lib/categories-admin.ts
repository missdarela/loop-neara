/**
 * Admin category-management API client — /categories/admin/*.
 * Every route requires a JWT whose email is in the backend's
 * ADMIN_EMAILS allowlist; non-admins get 403.
 */
import { apiRequest } from "./api";
import { getStoredToken } from "./token-storage";
import type { Category } from "./categories";

function auth() {
  return { token: getStoredToken() };
}

interface AdminTreeResponse {
  categories: Category[];
}

/** GET /categories/admin/tree — full taxonomy incl. deprecated nodes. */
export async function getAdminCategoryTree(): Promise<Category[]> {
  const res = await apiRequest<AdminTreeResponse>("/categories/admin/tree", {
    ...auth(),
  });
  return res.categories;
}

export interface CreateCategoryInput {
  name: string;
  description?: string;
  type: "PRODUCT" | "SERVICE" | "BOTH";
  parentId?: string;
  allowsRent?: boolean;
}

export async function createAdminCategory(
  input: CreateCategoryInput,
): Promise<Category> {
  const res = await apiRequest<{ category: Category }>(
    "/categories/admin",
    { method: "POST", body: input, ...auth() },
  );
  return res.category;
}

export interface UpdateCategoryInput {
  name?: string;
  description?: string | null;
  allowsRent?: boolean;
  deprecated?: boolean;
}

export async function updateAdminCategory(
  id: string,
  input: UpdateCategoryInput,
): Promise<Category> {
  const res = await apiRequest<{ category: Category }>(
    `/categories/admin/${id}`,
    { method: "PATCH", body: input, ...auth() },
  );
  return res.category;
}

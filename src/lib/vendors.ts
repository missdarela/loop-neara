/**
 * Vendor API service — thin typed wrappers over the backend vendor
 * endpoints (self-service; every route resolves the caller from the JWT).
 * Backend: backend/src/modules/vendors.
 */

import { apiRequest } from "./api";

export interface StoreProfile {
  id: string;
  name: string;
  slug: string;
  description: string | null;
  logoUrl: string | null;
  contactEmail: string | null;
  contactPhone: string | null;
  category: { id: string; name: string; slug: string } | null;
  location: {
    id: string;
    addressLine: string | null;
    city: string | null;
    state: string | null;
    country: string | null;
    postalCode: string | null;
    latitude: string | null;
    longitude: string | null;
  } | null;
  createdAt: string;
  updatedAt: string;
}

export interface VendorProfile {
  id: string;
  status: "ACTIVE" | "SUSPENDED" | "PENDING_VERIFICATION";
  store: StoreProfile | null;
  createdAt: string;
  updatedAt: string;
}

export interface BecomeVendorInput {
  storeName: string;
  description?: string;
  contactEmail?: string;
  contactPhone?: string;
}

/**
 * The caller's vendor record + primary store.
 * Throws ApiError 404 when the account is not a vendor yet.
 */
export async function getMyVendor(token: string): Promise<VendorProfile> {
  const res = await apiRequest<{ vendor: VendorProfile }>("/vendors/me", {
    token,
  });
  return res.vendor;
}

/**
 * Upgrade the caller's account to a vendor — creates the Vendor record +
 * store atomically. Throws ApiError 409 if already a vendor.
 */
export async function becomeVendor(
  token: string,
  input: BecomeVendorInput,
): Promise<VendorProfile> {
  const res = await apiRequest<{ vendor: VendorProfile }>("/vendors", {
    method: "POST",
    token,
    body: input,
  });
  return res.vendor;
}

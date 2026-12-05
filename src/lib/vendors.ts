/**
 * Vendor API service — thin typed wrappers over the backend vendor
 * endpoints (self-service; every route resolves the caller from the JWT).
 * Backend: backend/src/modules/vendors.
 */

import { apiRequest, API_URL } from "./api";
import { getStoredToken } from "./token-storage";

export type StoreStatus = "ACTIVE" | "INACTIVE" | "SUSPENDED";
export type LocationVisibility = "EXACT" | "GENERAL" | "HIDDEN";
export type BusinessType = "PHYSICAL" | "ONLINE" | "HOME_BASED";

export interface StoreCategory {
  id: string;
  name: string;
  slug: string;
}

export interface StoreLocation {
  id: string;
  addressLine: string | null;
  city: string | null;
  state: string | null;
  country: string | null;
  postalCode: string | null;
  latitude: string | null;
  longitude: string | null;
}

export interface ServiceCoverage {
  radiusKm: number | null;
  namedAreas: string[];
}

/** Mirrors backend OWNED_STORE_SELECT — everything the owner may see. */
export interface StoreProfile {
  id: string;
  name: string;
  slug: string;
  description: string | null;
  logoUrl: string | null;
  logoPublicId: string | null;
  coverUrl: string | null;
  coverPublicId: string | null;
  contactEmail: string | null;
  contactPhone: string | null;
  contactEmailVerified: boolean;
  contactPhoneVerified: boolean;
  /** Vendor opt-ins — a verified method is never public until enabled. */
  contactPhoneVisible: boolean;
  contactWhatsappVisible: boolean;
  contactEmailVisible: boolean;
  messagingEnabled: boolean;
  deliveryAvailable: boolean;
  pickupAvailable: boolean;
  status: StoreStatus;
  locationVisibility: LocationVisibility;
  category: StoreCategory | null;
  secondaryCategories: Array<{ category: StoreCategory }>;
  businessTypes: Array<{ type: BusinessType }>;
  serviceCoverage: ServiceCoverage | null;
  location: StoreLocation | null;
  createdAt: string;
  updatedAt: string;
}

export interface VendorProfile {
  id: string;
  status: "ACTIVE" | "SUSPENDED" | "PENDING_VERIFICATION";
  /** All stores owned by this vendor, oldest first. */
  stores: StoreProfile[];
  /** Convenience alias for the first store (legacy single-store shape). */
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

export type ContactVerificationType = "EMAIL" | "PHONE";

export interface VerificationRequestResult {
  /** Null outside development — the token is delivered by the provider. */
  token: string | null;
  expiresAt: string;
}

/** Location payload accepted by create/update store endpoints. */
export interface StoreLocationInput {
  addressLine?: string | null;
  city?: string | null;
  state?: string | null;
  country?: string | null;
  postalCode?: string | null;
  latitude?: number;
  longitude?: number;
}

/** Shared shape for create/update store endpoints. */
export interface StoreUpdateInput {
  name?: string;
  slug?: string;
  description?: string | null;
  primaryCategoryId?: string | null;
  secondaryCategoryIds?: string[];
  businessTypes?: BusinessType[];
  contactEmail?: string | null;
  contactPhone?: string | null;
  deliveryAvailable?: boolean;
  pickupAvailable?: boolean;
  contactPhoneVisible?: boolean;
  contactWhatsappVisible?: boolean;
  contactEmailVisible?: boolean;
  messagingEnabled?: boolean;
  locationVisibility?: LocationVisibility;
  location?: StoreLocationInput | null;
}

export interface CreateStoreInput extends StoreUpdateInput {
  storeName: string;
}

/**
 * The caller's vendor record + all stores.
 * Throws ApiError 404 when the account is not a vendor yet.
 */
export async function getMyVendor(token: string): Promise<VendorProfile> {
  const res = await apiRequest<{ vendor: VendorProfile }>("/vendors/me", {
    token,
  });
  // Normalize: some responses expose `store`, newer ones `stores`.
  const v = res.vendor as VendorProfile & { stores?: StoreProfile[] };
  if (!v.stores && (v as { store?: StoreProfile | null }).store) {
    v.stores = [v.store as StoreProfile];
  }
  v.stores = v.stores ?? [];
  v.store = v.stores[0] ?? null;
  return v;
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

/** GET /vendors/me/stores — all stores owned by the caller. */
export async function listMyStores(token: string): Promise<StoreProfile[]> {
  const res = await apiRequest<{ stores: StoreProfile[] }>(
    "/vendors/me/stores",
    { token },
  );
  return res.stores;
}

/** GET /vendors/me/stores/:storeId — one owned store. */
export async function getMyStore(
  token: string,
  storeId: string,
): Promise<StoreProfile> {
  const res = await apiRequest<{ store: StoreProfile }>(
    `/vendors/me/stores/${storeId}`,
    { token },
  );
  return res.store;
}

/** POST /vendors/me/stores — create an additional store. */
export async function createStore(
  token: string,
  input: CreateStoreInput,
): Promise<StoreProfile> {
  const res = await apiRequest<{ store: StoreProfile }>(
    "/vendors/me/stores",
    { method: "POST", token, body: input },
  );
  return res.store;
}

/** PATCH /vendors/me/stores/:storeId — update any subset of store fields. */
export async function updateStore(
  token: string,
  storeId: string,
  input: StoreUpdateInput,
): Promise<StoreProfile> {
  const res = await apiRequest<{ store: StoreProfile }>(
    `/vendors/me/stores/${storeId}`,
    { method: "PATCH", token, body: input },
  );
  return res.store;
}

/** DELETE /vendors/me/stores/:storeId — deactivate (soft-delete). */
export async function deactivateStore(
  token: string,
  storeId: string,
): Promise<{ deactivated: boolean }> {
  return apiRequest(`/vendors/me/stores/${storeId}`, {
    method: "DELETE",
    token,
  });
}

/** POST /vendors/me/stores/:storeId/reactivate — restore a deactivated store. */
export async function reactivateStore(
  token: string,
  storeId: string,
): Promise<{ reactivated: boolean }> {
  return apiRequest(`/vendors/me/stores/${storeId}/reactivate`, {
    method: "POST",
    token,
  });
}

/** PUT /vendors/me/stores/:storeId/coverage — set service coverage. */
export async function setStoreCoverage(
  token: string,
  storeId: string,
  coverage: { radiusKm?: number | null; namedAreas?: string[] },
): Promise<StoreProfile> {
  const res = await apiRequest<{ store: StoreProfile }>(
    `/vendors/me/stores/${storeId}/coverage`,
    { method: "PUT", token, body: coverage },
  );
  return res.store;
}

/**
 * GET /vendors/onboarding/slug-availability?slug=… — advisory check
 * whether a store URL slug is free. Never reveals store details.
 */
export async function checkSlugAvailability(
  token: string,
  slug: string,
): Promise<{ available: boolean; reason?: string }> {
  return apiRequest(
    `/vendors/onboarding/slug-availability?slug=${encodeURIComponent(slug)}`,
    { token },
  );
}

/** POST /vendors/me/stores/:storeId/verify/request — issue a verification token. */
export async function requestContactVerification(
  token: string,
  storeId: string,
  type: ContactVerificationType,
): Promise<VerificationRequestResult> {
  return apiRequest<VerificationRequestResult>(
    `/vendors/me/stores/${storeId}/verify/request`,
    { method: "POST", token, body: { type } },
  );
}

/** POST /vendors/me/stores/:storeId/verify/confirm — confirm a token. */
export async function confirmContactVerification(
  token: string,
  storeId: string,
  verificationToken: string,
): Promise<StoreProfile> {
  const res = await apiRequest<{ store: StoreProfile }>(
    `/vendors/me/stores/${storeId}/verify/confirm`,
    { method: "POST", token, body: { token: verificationToken } },
  );
  return res.store;
}

/**
 * POST /vendors/me/stores/:storeId/logo — multipart upload (field "logo").
 * Images only (jpeg/png/webp) — enforced server-side.
 */
export function uploadStoreLogo(
  token: string,
  storeId: string,
  file: File,
  onProgress?: (percent: number) => void,
): Promise<StoreProfile> {
  return uploadStoreImage(token, storeId, "logo", file, onProgress);
}

/** POST /vendors/me/stores/:storeId/cover — multipart upload (field "cover"). */
export function uploadStoreCover(
  token: string,
  storeId: string,
  file: File,
  onProgress?: (percent: number) => void,
): Promise<StoreProfile> {
  return uploadStoreImage(token, storeId, "cover", file, onProgress);
}

function uploadStoreImage(
  token: string,
  storeId: string,
  field: "logo" | "cover",
  file: File,
  onProgress?: (percent: number) => void,
): Promise<StoreProfile> {
  const form = new FormData();
  form.append(field, file, file.name);

  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open("POST", `${API_URL}/vendors/me/stores/${storeId}/${field}`);
    xhr.setRequestHeader("Authorization", `Bearer ${token}`);

    xhr.upload.onprogress = (e) => {
      if (e.lengthComputable && onProgress) {
        onProgress(Math.round((e.loaded / e.total) * 100));
      }
    };

    xhr.onload = () => {
      let body: { store?: StoreProfile; message?: string | string[] } | null =
        null;
      try {
        body = xhr.responseText ? JSON.parse(xhr.responseText) : null;
      } catch {
        // handled via status below
      }
      if (xhr.status >= 200 && xhr.status < 300 && body?.store) {
        onProgress?.(100);
        resolve(body.store);
        return;
      }
      const message = Array.isArray(body?.message)
        ? body.message.join(". ")
        : body?.message;
      reject(new Error(message ?? `Upload failed (${xhr.status})`));
    };
    xhr.onerror = () => reject(new Error("Network error during upload."));
    xhr.send(form);
  });
}

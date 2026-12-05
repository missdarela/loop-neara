/**
 * Typed client for the vendor onboarding draft endpoints.
 *
 * Backend routes (all require Bearer auth):
 *   GET    /api/vendors/onboarding/draft          — resume or create draft
 *   GET    /api/vendors/onboarding/draft/status   — read-only status (never creates)
 *   PUT    /api/vendors/onboarding/draft          — save progress
 *   POST   /api/vendors/onboarding/draft/complete — complete onboarding
 *   DELETE /api/vendors/onboarding/draft          — abandon draft
 */

import { apiRequest } from "./api";
import type { VendorProfile } from "./vendors";

export type LocationVisibility = "EXACT" | "GENERAL" | "HIDDEN";
export type DraftStatus = "IN_PROGRESS" | "COMPLETED" | "ABANDONED";

export interface DraftLocationData {
  addressLine?: string | null;
  city?: string | null;
  neighbourhood?: string | null;
  state?: string | null;
  country?: string | null;
  postalCode?: string | null;
  latitude?: number | null;
  longitude?: number | null;
}

/** Shape of an OnboardingDraft as returned by the backend. */
export interface OnboardingDraft {
  id: string;
  status: DraftStatus;
  currentStep: number;
  storeName: string | null;
  slug: string | null;
  description: string | null;
  businessTypes: string[];
  primaryCategoryId: string | null;
  secondaryCategoryIds: string[];
  locationVisibility: LocationVisibility;
  locationData: DraftLocationData | null;
  contactEmail: string | null;
  contactPhone: string | null;
  contactEmailVerified: boolean;
  contactPhoneVerified: boolean;
  deliveryAvailable: boolean;
  pickupAvailable: boolean;
  coverageRadiusKm: number | null;
  coverageNamedAreas: string[] | null;
  logoUrl: string | null;
  coverUrl: string | null;
  createdAt: string;
  updatedAt: string;
}

/** Subset of fields accepted by PUT /api/vendors/onboarding/draft. */
export interface SaveDraftInput {
  currentStep?: number;
  storeName?: string | null;
  slug?: string | null;
  description?: string | null;
  businessTypes?: string[];
  primaryCategoryId?: string | null;
  secondaryCategoryIds?: string[];
  locationVisibility?: LocationVisibility;
  locationData?: DraftLocationData | null;
  contactEmail?: string | null;
  contactPhone?: string | null;
  deliveryAvailable?: boolean;
  pickupAvailable?: boolean;
  coverageRadiusKm?: number | null;
  coverageNamedAreas?: string[];
  termsAccepted?: boolean;
}

/** GET /vendors/onboarding/draft — returns the existing draft or creates one. */
export async function getOrCreateDraft(token: string): Promise<OnboardingDraft> {
  const res = await apiRequest<{ draft: OnboardingDraft }>(
    "/vendors/onboarding/draft",
    { token },
  );
  return res.draft;
}

/** Minimal draft info returned by the read-only status endpoint. */
export interface DraftStatusInfo {
  draft: { status: DraftStatus; currentStep: number } | null;
  hasVendor: boolean;
}

/**
 * GET /vendors/onboarding/draft/status — read-only check used by the
 * account dashboard. Unlike getOrCreateDraft this never creates a draft.
 */
export async function getDraftStatus(token: string): Promise<DraftStatusInfo> {
  const res = await apiRequest<{ status: DraftStatusInfo }>(
    "/vendors/onboarding/draft/status",
    { token },
  );
  return res.status;
}

/**
 * Whether the account dashboard should show the "continue setup" prompt:
 * an existing IN_PROGRESS draft and no vendor profile yet.
 */
export function shouldResumeOnboarding(info: DraftStatusInfo | null): boolean {
  return info?.draft?.status === "IN_PROGRESS" && !info.hasVendor;
}

/** PUT /vendors/onboarding/draft — save step progress. All fields optional. */
export async function saveDraft(
  token: string,
  input: SaveDraftInput,
): Promise<OnboardingDraft> {
  const res = await apiRequest<{ draft: OnboardingDraft }>(
    "/vendors/onboarding/draft",
    { method: "PUT", token, body: input },
  );
  return res.draft;
}

/**
 * POST /vendors/onboarding/draft/complete — atomically create Vendor + Store.
 * Caller must have already confirmed terms (termsAccepted: true is forwarded).
 */
export async function completeDraft(token: string): Promise<VendorProfile> {
  const res = await apiRequest<{ vendor: VendorProfile }>(
    "/vendors/onboarding/draft/complete",
    { method: "POST", token, body: { termsAccepted: true } },
  );
  return res.vendor;
}

export type SlugAvailability =
  | { available: true; reason: "available" }
  | { available: false; reason: "taken" | "invalid" };

/**
 * GET /vendors/onboarding/slug-availability?slug=… — advisory check for
 * the onboarding Store URL. Uniqueness is re-validated server-side when
 * the draft completes, so this is UX feedback only.
 */
export async function checkSlugAvailability(
  token: string,
  slug: string,
): Promise<SlugAvailability> {
  const res = await apiRequest<SlugAvailability>(
    `/vendors/onboarding/slug-availability?slug=${encodeURIComponent(slug)}`,
    { token },
  );
  return res;
}

/** DELETE /vendors/onboarding/draft — abandon an in-progress draft. */
export async function abandonDraft(token: string): Promise<void> {
  await apiRequest<{ abandoned: boolean }>("/vendors/onboarding/draft", {
    method: "DELETE",
    token,
  });
}

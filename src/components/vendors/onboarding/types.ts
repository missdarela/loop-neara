/**
 * Shared form-state types for the vendor onboarding wizard.
 *
 * DraftForm uses strings for numeric inputs (latitude, longitude,
 * coverageRadiusKm) so they work with HTML inputs without coercion.
 * Conversion to numbers happens only when saving to the backend.
 */

export type LocationVisibility = "EXACT" | "GENERAL" | "HIDDEN";
export type BusinessType = "PHYSICAL" | "ONLINE" | "HOME_BASED";

export interface LocationForm {
  addressLine: string;
  city: string;
  neighbourhood: string;
  state: string;
  country: string;
  postalCode: string;
  latitude: string;
  longitude: string;
}

export interface DraftForm {
  storeName: string;
  slug: string;
  /** Frontend-only: true once the vendor hand-edits the slug in Step 3.
   *  Not persisted — a restored draft with a saved slug counts as customized. */
  slugCustomized: boolean;
  description: string;
  businessTypes: BusinessType[];
  primaryCategoryId: string;
  primaryCategoryName: string;
  secondaryCategoryIds: string[];
  locationVisibility: LocationVisibility;
  location: LocationForm;
  contactEmail: string;
  contactPhone: string;
  deliveryAvailable: boolean;
  pickupAvailable: boolean;
  coverageRadiusKm: string;
  coverageNamedAreas: string;
  logoUrl: string | null;
  coverUrl: string | null;
  termsAccepted: boolean;
}

export const EMPTY_FORM: DraftForm = {
  storeName: "",
  slug: "",
  slugCustomized: false,
  description: "",
  businessTypes: [],
  primaryCategoryId: "",
  primaryCategoryName: "",
  secondaryCategoryIds: [],
  locationVisibility: "GENERAL",
  location: {
    addressLine: "",
    city: "",
    neighbourhood: "",
    state: "",
    country: "",
    postalCode: "",
    latitude: "",
    longitude: "",
  },
  contactEmail: "",
  contactPhone: "",
  deliveryAvailable: false,
  pickupAvailable: false,
  coverageRadiusKm: "",
  coverageNamedAreas: "",
  logoUrl: null,
  coverUrl: null,
  termsAccepted: false,
};

export const STEP_COUNT = 6;

export const STEP_META: { title: string; subtitle: string }[] = [
  {
    title: "Business identity",
    subtitle: "Tell customers about your business.",
  },
  {
    title: "Category",
    subtitle: "Help buyers find your store.",
  },
  {
    title: "Appearance",
    subtitle: "Make your store recognisable.",
  },
  {
    title: "Location",
    subtitle: "Let buyers know where you operate.",
  },
  {
    title: "Contact & operations",
    subtitle: "How buyers can reach you.",
  },
  {
    title: "Review & submit",
    subtitle: "Check everything before you go live.",
  },
];

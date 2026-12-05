"use client";

/**
 * Vendor Onboarding Wizard — six-step guided store setup.
 *
 * Responsibilities:
 * - Load the existing draft on mount (GET /vendors/onboarding/draft)
 * - Manage the shared DraftForm state across all steps
 * - Validate the current step before saving and advancing
 * - Save progress to the backend on every "Continue" (PUT /vendors/onboarding/draft)
 * - Complete onboarding on Step 6 (POST /vendors/onboarding/draft/complete)
 * - Redirect to /sell on success (which shows the new vendor store card)
 */

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { ApiError } from "@/lib/api";
import {
  getOrCreateDraft,
  saveDraft,
  completeDraft,
  type OnboardingDraft,
  type SaveDraftInput,
} from "@/lib/onboarding-api";
import { getStoredToken } from "@/lib/token-storage";
import { OnboardingShell } from "./OnboardingShell";
import { Step1Identity, validateStep1 } from "./Step1Identity";
import { Step2Category, validateStep2 } from "./Step2Category";
import { Step3Appearance, validateStep3 } from "./Step3Appearance";
import { Step4Location, validateStep4 } from "./Step4Location";
import { Step5Contact, validateStep5 } from "./Step5Contact";
import { Step6Review, validateStep6 } from "./Step6Review";
import {
  EMPTY_FORM,
  STEP_META,
  type BusinessType,
  type DraftForm,
  type LocationVisibility,
} from "./types";

// ── Helpers ──────────────────────────────────────────────────────────────────

function draftToForm(draft: OnboardingDraft): DraftForm {
  const loc = draft.locationData;
  return {
    storeName: draft.storeName ?? "",
    slug: draft.slug ?? "",
    // A saved slug is never silently overwritten — treat it as customized
    // so Step 1 name edits don't regenerate it after a resume.
    slugCustomized: Boolean(draft.slug),
    description: draft.description ?? "",
    businessTypes: (draft.businessTypes ?? []) as BusinessType[],
    primaryCategoryId: draft.primaryCategoryId ?? "",
    primaryCategoryName: "",
    secondaryCategoryIds: draft.secondaryCategoryIds ?? [],
    locationVisibility: (draft.locationVisibility ?? "GENERAL") as LocationVisibility,
    location: {
      addressLine: loc?.addressLine ?? "",
      city: loc?.city ?? "",
      neighbourhood: loc?.neighbourhood ?? "",
      state: loc?.state ?? "",
      country: loc?.country ?? "",
      postalCode: loc?.postalCode ?? "",
      latitude: loc?.latitude != null ? String(loc.latitude) : "",
      longitude: loc?.longitude != null ? String(loc.longitude) : "",
    },
    contactEmail: draft.contactEmail ?? "",
    contactPhone: draft.contactPhone ?? "",
    deliveryAvailable: draft.deliveryAvailable,
    pickupAvailable: draft.pickupAvailable,
    coverageRadiusKm:
      draft.coverageRadiusKm != null ? String(draft.coverageRadiusKm) : "",
    coverageNamedAreas: draft.coverageNamedAreas?.join(", ") ?? "",
    logoUrl: draft.logoUrl ?? null,
    coverUrl: draft.coverUrl ?? null,
    termsAccepted: false,
  };
}

function formToSaveInput(form: DraftForm, step: number): SaveDraftInput {
  const lat = parseFloat(form.location.latitude);
  const lng = parseFloat(form.location.longitude);
  const hasCoords = Number.isFinite(lat) && Number.isFinite(lng);

  const hasLocation = !!(
    form.location.addressLine.trim() ||
    form.location.city.trim() ||
    form.location.state.trim() ||
    form.location.country.trim() ||
    hasCoords
  );

  const radius = parseFloat(form.coverageRadiusKm);
  const namedAreas = form.coverageNamedAreas
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);

  return {
    currentStep: step,
    storeName: form.storeName.trim() || null,
    slug: form.slug.trim() || null,
    description: form.description.trim() || null,
    businessTypes: form.businessTypes,
    primaryCategoryId: form.primaryCategoryId || null,
    secondaryCategoryIds: form.secondaryCategoryIds,
    locationVisibility: form.locationVisibility,
    locationData: hasLocation
      ? {
          addressLine: form.location.addressLine.trim() || null,
          city: form.location.city.trim() || null,
          neighbourhood: form.location.neighbourhood.trim() || null,
          state: form.location.state.trim() || null,
          country: form.location.country.trim() || null,
          postalCode: form.location.postalCode.trim() || null,
          latitude: hasCoords ? lat : null,
          longitude: hasCoords ? lng : null,
        }
      : null,
    contactEmail: form.contactEmail.trim() || null,
    contactPhone: form.contactPhone.trim() || null,
    deliveryAvailable: form.deliveryAvailable,
    pickupAvailable: form.pickupAvailable,
    coverageRadiusKm: Number.isFinite(radius) ? radius : null,
    coverageNamedAreas: namedAreas,
  };
}

const VALIDATORS = [
  validateStep1,
  validateStep2,
  validateStep3,
  validateStep4,
  validateStep5,
  validateStep6,
];

// ── Component ─────────────────────────────────────────────────────────────────

type LoadState = "loading" | "ready" | "error";

export function OnboardingWizard() {
  const router = useRouter();

  const [loadState, setLoadState] = useState<LoadState>("loading");
  const [loadError, setLoadError] = useState<string | null>(null);
  const [step, setStep] = useState(1);
  const [form, setForm] = useState<DraftForm>(EMPTY_FORM);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [submitError, setSubmitError] = useState<string | null>(null);

  // Load draft on mount
  useEffect(() => {
    let cancelled = false;
    const timer = window.setTimeout(async () => {
      const token = getStoredToken();
      if (!token) {
        if (!cancelled) setLoadState("error");
        return;
      }
      try {
        const draft = await getOrCreateDraft(token);
        if (cancelled) return;
        // If already completed, the vendor exists — go to store card
        if (draft.status === "COMPLETED") {
          router.replace("/sell");
          return;
        }
        setForm(draftToForm(draft));
        setStep(Math.min(Math.max(draft.currentStep, 1), 6));
        setLoadState("ready");
      } catch {
        if (!cancelled) {
          setLoadError("Couldn't load your draft. Check your connection and try again.");
          setLoadState("error");
        }
      }
    }, 0);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [router]);

  function updateForm(patch: Partial<DraftForm>) {
    setForm((prev) => ({ ...prev, ...patch }));
    // Clear field errors touched by this patch
    const keys = Object.keys(patch) as (keyof DraftForm)[];
    setFieldErrors((prev) => {
      const next = { ...prev };
      keys.forEach((k) => delete next[k]);
      return next;
    });
  }

  async function handleContinue() {
    setSaveError(null);
    const validate = VALIDATORS[step - 1];
    const errors = validate(form);
    if (Object.keys(errors).length > 0) {
      setFieldErrors(errors);
      return;
    }

    const token = getStoredToken();
    if (!token) return;

    if (step === 6) {
      // Final step: save + complete
      setSaving(true);
      setSubmitError(null);
      try {
        await saveDraft(token, { ...formToSaveInput(form, 6), termsAccepted: true });
        await completeDraft(token);
        router.replace("/sell");
      } catch (e) {
        const msg =
          e instanceof ApiError
            ? e.message
            : "Something went wrong. Please try again.";
        setSubmitError(msg);
      } finally {
        setSaving(false);
      }
      return;
    }

    setSaving(true);
    try {
      await saveDraft(token, formToSaveInput(form, step + 1));
      setFieldErrors({});
      setStep((prev) => prev + 1);
      window.scrollTo({ top: 0 });
    } catch (e) {
      setSaveError(
        e instanceof ApiError
          ? e.message
          : "Couldn't save your progress. Please try again.",
      );
    } finally {
      setSaving(false);
    }
  }

  function handleBack() {
    if (step > 1) {
      setFieldErrors({});
      setSaveError(null);
      setSubmitError(null);
      setStep((prev) => prev - 1);
      window.scrollTo({ top: 0 });
    }
  }

  // ── Loading / error states ──
  if (loadState === "loading") {
    return (
      <div
        role="status"
        aria-label="Loading your draft"
        className="flex flex-1 items-center justify-center"
      >
        <p className="text-sm text-muted">Loading your draft…</p>
      </div>
    );
  }

  if (loadState === "error") {
    return (
      <div className="flex flex-1 flex-col items-center justify-center gap-4 px-6 text-center">
        <p className="max-w-md text-sm text-muted">
          {loadError ?? "Couldn't load your draft."}
        </p>
        <button
          type="button"
          onClick={() => {
            setLoadState("loading");
            setLoadError(null);
          }}
          className="rounded-md bg-accent px-4 py-2 text-sm font-semibold text-accent-foreground transition-colors hover:bg-accent-hover"
        >
          Try again
        </button>
      </div>
    );
  }

  const meta = STEP_META[step - 1];
  const isLastStep = step === 6;

  const stepProps = { form, onChange: updateForm, errors: fieldErrors };

  return (
    <OnboardingShell
      step={step}
      title={meta.title}
      subtitle={meta.subtitle}
      onBack={step > 1 ? handleBack : undefined}
      onContinue={handleContinue}
      continueLabel={isLastStep ? "Launch store" : "Continue"}
      saving={saving}
    >
      {saveError && (
        <p role="alert" className="mt-4 rounded-lg bg-accent-soft px-4 py-3 text-sm text-danger">
          {saveError}
        </p>
      )}

      {step === 1 && <Step1Identity {...stepProps} />}
      {step === 2 && <Step2Category {...stepProps} />}
      {step === 3 && (
        <Step3Appearance
          form={form}
          onChange={updateForm}
          errors={fieldErrors}
        />
      )}
      {step === 4 && <Step4Location {...stepProps} />}
      {step === 5 && <Step5Contact {...stepProps} />}
      {step === 6 && (
        <Step6Review
          form={form}
          onChange={updateForm}
          errors={fieldErrors}
          submitError={submitError}
        />
      )}
    </OnboardingShell>
  );
}

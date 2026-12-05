"use client";

/**
 * Store create/edit form for the vendor dashboard.
 *
 * Create mode posts to POST /vendors/me/stores; edit mode PATCHes
 * /vendors/me/stores/:storeId. Every field maps to a validated backend
 * DTO — the server remains the authority on ownership, slug uniqueness
 * and contact verification.
 */

import { useRouter } from "next/navigation";
import { useEffect, useMemo, useState, type FormEvent } from "react";
import { CheckCircle, Storefront, Trash, UploadSimple } from "@phosphor-icons/react";
import { ApiError } from "@/lib/api";
import {
  fetchCategories,
  flattenCategories,
  mergeCategoryTrees,
  type Category,
} from "@/lib/categories";
import { getStoredToken } from "@/lib/token-storage";
import {
  checkSlugAvailability,
  confirmContactVerification,
  createStore,
  deactivateStore,
  reactivateStore,
  requestContactVerification,
  setStoreCoverage,
  updateStore,
  uploadStoreCover,
  uploadStoreLogo,
  type BusinessType,
  type ContactVerificationType,
  type LocationVisibility,
  type StoreProfile,
  type StoreUpdateInput,
} from "@/lib/vendors";
import { useVendorDashboard } from "./VendorDashboardContext";

const inputClass =
  "w-full rounded-md border border-border bg-background px-3 py-2 text-sm text-foreground placeholder:text-muted focus:border-accent focus:outline-none";
const labelClass = "block text-sm font-medium text-foreground";

const BUSINESS_TYPES: { value: BusinessType; label: string }[] = [
  { value: "PHYSICAL", label: "Physical store" },
  { value: "ONLINE", label: "Online" },
  { value: "HOME_BASED", label: "Home-based" },
];

const VISIBILITY_OPTIONS: { value: LocationVisibility; label: string; hint: string }[] = [
  { value: "GENERAL", label: "General", hint: "City + neighbourhood only (recommended)" },
  { value: "EXACT", label: "Exact", hint: "Full address shown publicly" },
  { value: "HIDDEN", label: "Hidden", hint: "No location shown publicly" },
];

interface Props {
  /** When set, the form edits this store; otherwise it creates one. */
  store?: StoreProfile;
}

export function StoreEditor({ store }: Props) {
  const router = useRouter();
  const { refresh, patchStore, setActiveStoreId } = useVendorDashboard();
  const isEdit = !!store;

  // ── Form state ──
  const [name, setName] = useState(store?.name ?? "");
  const [slug, setSlug] = useState(store?.slug ?? "");
  const [slugStatus, setSlugStatus] = useState<"idle" | "checking" | "free" | "taken">("idle");
  const [description, setDescription] = useState(store?.description ?? "");
  const [primaryCategoryId, setPrimaryCategoryId] = useState<string>(
    store?.category?.id ?? "",
  );
  const [secondaryIds, setSecondaryIds] = useState<string[]>(
    store?.secondaryCategories.map((s) => s.category.id) ?? [],
  );
  const [businessTypes, setBusinessTypes] = useState<BusinessType[]>(
    store?.businessTypes.map((b) => b.type) ?? [],
  );
  const [contactEmail, setContactEmail] = useState(store?.contactEmail ?? "");
  const [contactPhone, setContactPhone] = useState(store?.contactPhone ?? "");
  const [locationVisibility, setLocationVisibility] = useState<LocationVisibility>(
    store?.locationVisibility ?? "GENERAL",
  );
  const [address, setAddress] = useState({
    addressLine: store?.location?.addressLine ?? "",
    city: store?.location?.city ?? "",
    state: store?.location?.state ?? "",
    country: store?.location?.country ?? "",
    postalCode: store?.location?.postalCode ?? "",
  });
  const [deliveryAvailable, setDeliveryAvailable] = useState(
    store?.deliveryAvailable ?? false,
  );
  const [pickupAvailable, setPickupAvailable] = useState(
    store?.pickupAvailable ?? false,
  );
  const [radiusKm, setRadiusKm] = useState<string>(
    store?.serviceCoverage?.radiusKm?.toString() ?? "",
  );
  const [namedAreas, setNamedAreas] = useState(
    store?.serviceCoverage?.namedAreas.join(", ") ?? "",
  );

  // ── Categories ──
  const [categories, setCategories] = useState<Category[]>([]);
  useEffect(() => {
    let cancelled = false;
    const timer = window.setTimeout(() => {
      Promise.all([fetchCategories("PRODUCT"), fetchCategories("SERVICE")])
        .then(([p, s]) => {
          if (!cancelled) setCategories(mergeCategoryTrees(p, s));
        })
        .catch(() => {});
    }, 0);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, []);
  const flatCategories = useMemo(
    () => flattenCategories(categories),
    [categories],
  );

  // ── Contact visibility prefs ──
  const [phoneVisible, setPhoneVisible] = useState(store?.contactPhoneVisible ?? false);
  const [whatsappVisible, setWhatsappVisible] = useState(store?.contactWhatsappVisible ?? false);
  const [emailVisible, setEmailVisible] = useState(store?.contactEmailVisible ?? false);
  const [messagingEnabled, setMessagingEnabled] = useState(store?.messagingEnabled ?? true);

  // ── Verification ──
  const [verifyPending, setVerifyPending] = useState<{
    type: ContactVerificationType;
    devToken: string | null;
  } | null>(null);
  const [verifyCode, setVerifyCode] = useState("");
  const [verifyBusy, setVerifyBusy] = useState(false);
  const [verifyError, setVerifyError] = useState<string | null>(null);

  // ── Media ──
  const [mediaBusy, setMediaBusy] = useState<"logo" | "cover" | null>(null);
  const [mediaError, setMediaError] = useState<string | null>(null);

  // ── Danger zone ──
  const [confirmDeactivate, setConfirmDeactivate] = useState(false);
  const [dangerBusy, setDangerBusy] = useState(false);
  const [dangerError, setDangerError] = useState<string | null>(null);

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);

  const token = () => getStoredToken();

  // Slug availability check (edit mode, debounced — all setState deferred).
  useEffect(() => {
    if (!isEdit) return;
    const timer = window.setTimeout(() => {
      const normalized = slug.trim().toLowerCase();
      if (!normalized || normalized === store?.slug) {
        setSlugStatus("idle");
        return;
      }
      if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(normalized)) {
        setSlugStatus("taken");
        return;
      }
      const t = token();
      if (!t) return;
      setSlugStatus("checking");
      checkSlugAvailability(t, normalized)
        .then((r) => setSlugStatus(r.available ? "free" : "taken"))
        .catch(() => setSlugStatus("idle"));
    }, 400);
    return () => window.clearTimeout(timer);
  }, [slug, isEdit, store?.slug]);

  function toggleSecondary(id: string) {
    setSecondaryIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id],
    );
  }

  function toggleBusinessType(t: BusinessType) {
    setBusinessTypes((prev) =>
      prev.includes(t) ? prev.filter((x) => x !== t) : [...prev, t],
    );
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setSaved(false);
    const t = token();
    if (!t) return;
    if (!name.trim()) {
      setError("Store name is required.");
      return;
    }
    if (isEdit && slugStatus === "taken") {
      setError("That store URL is already taken.");
      return;
    }

    const payload: StoreUpdateInput = {
      name: name.trim(),
      description: description.trim() || null,
      primaryCategoryId: primaryCategoryId || null,
      secondaryCategoryIds: secondaryIds,
      businessTypes,
      contactEmail: contactEmail.trim() || null,
      contactPhone: contactPhone.trim() || null,
      deliveryAvailable,
      pickupAvailable,
      contactPhoneVisible: phoneVisible,
      contactWhatsappVisible: whatsappVisible,
      contactEmailVisible: emailVisible,
      messagingEnabled,
      locationVisibility,
      location: {
        addressLine: address.addressLine.trim() || null,
        city: address.city.trim() || null,
        state: address.state.trim() || null,
        country: address.country.trim() || null,
        postalCode: address.postalCode.trim() || null,
      },
    };
    if (isEdit && slug.trim() && slug.trim() !== store?.slug) {
      payload.slug = slug.trim().toLowerCase();
    }

    setSubmitting(true);
    try {
      let updated: StoreProfile;
      if (isEdit && store) {
        updated = await updateStore(t, store.id, payload);
        // Coverage is a separate endpoint — only call when changed.
        const radius = radiusKm.trim() === "" ? null : Number(radiusKm);
        const areas = namedAreas
          .split(",")
          .map((a) => a.trim())
          .filter(Boolean);
        const prevRadius = store.serviceCoverage?.radiusKm ?? null;
        const prevAreas = store.serviceCoverage?.namedAreas ?? [];
        const coverageChanged =
          radius !== prevRadius ||
          JSON.stringify(areas) !== JSON.stringify(prevAreas);
        if (coverageChanged) {
          updated = await setStoreCoverage(t, store.id, {
            radiusKm: radius,
            namedAreas: areas,
          });
        }
        patchStore(updated);
      } else {
        const created = await createStore(t, {
          storeName: name.trim(),
          ...payload,
        });
        setActiveStoreId(created.id);
        await refresh();
        router.push(`/dashboard/stores/${created.id}`);
        return;
      }
      setSaved(true);
      await refresh();
    } catch (err) {
      setError(
        err instanceof ApiError
          ? err.message
          : "Couldn't save the store. Try again.",
      );
    } finally {
      setSubmitting(false);
    }
  }

  async function handleVerifyRequest(type: ContactVerificationType) {
    const t = token();
    if (!t || !store) return;
    setVerifyBusy(true);
    setVerifyError(null);
    try {
      const res = await requestContactVerification(t, store.id, type);
      setVerifyPending({ type, devToken: res.token });
      setVerifyCode("");
    } catch (err) {
      setVerifyError(
        err instanceof ApiError ? err.message : "Couldn't send verification.",
      );
    } finally {
      setVerifyBusy(false);
    }
  }

  async function handleVerifyConfirm() {
    const t = token();
    if (!t || !store || !verifyCode.trim()) return;
    setVerifyBusy(true);
    setVerifyError(null);
    try {
      const updated = await confirmContactVerification(t, store.id, verifyCode.trim());
      patchStore(updated);
      setVerifyPending(null);
      setVerifyCode("");
    } catch (err) {
      setVerifyError(
        err instanceof ApiError ? err.message : "Couldn't verify that code.",
      );
    } finally {
      setVerifyBusy(false);
    }
  }

  async function handleMediaUpload(kind: "logo" | "cover", file: File) {
    const t = token();
    if (!t || !store) return;
    setMediaBusy(kind);
    setMediaError(null);
    try {
      const updated =
        kind === "logo"
          ? await uploadStoreLogo(t, store.id, file)
          : await uploadStoreCover(t, store.id, file);
      patchStore(updated);
    } catch (err) {
      setMediaError(err instanceof Error ? err.message : "Upload failed.");
    } finally {
      setMediaBusy(null);
    }
  }

  async function handleDeactivate() {
    const t = token();
    if (!t || !store) return;
    setDangerBusy(true);
    setDangerError(null);
    try {
      await deactivateStore(t, store.id);
      await refresh();
      router.push("/dashboard/stores");
    } catch (err) {
      setDangerError(
        err instanceof ApiError ? err.message : "Couldn't deactivate the store.",
      );
      setDangerBusy(false);
    }
  }

  async function handleReactivate() {
    const t = token();
    if (!t || !store) return;
    setDangerBusy(true);
    setDangerError(null);
    try {
      await reactivateStore(t, store.id);
      const updated = await import("@/lib/vendors").then((m) =>
        m.getMyStore(t, store.id),
      );
      patchStore(updated);
      await refresh();
    } catch (err) {
      setDangerError(
        err instanceof ApiError ? err.message : "Couldn't reactivate the store.",
      );
    } finally {
      setDangerBusy(false);
    }
  }

  const phoneReady = !!store?.contactPhone && store.contactPhoneVerified;
  const emailReady = !!store?.contactEmail && store.contactEmailVerified;

  return (
    <form onSubmit={handleSubmit} className="space-y-5">
      {error && (
        <p role="alert" className="rounded-md bg-accent-soft px-3 py-2 text-sm text-danger">
          {error}
        </p>
      )}
      {saved && (
        <p className="flex items-center gap-2 rounded-md bg-accent-soft px-3 py-2 text-sm text-foreground">
          <CheckCircle size={16} className="text-accent" aria-hidden="true" />
          Store saved.
        </p>
      )}

      {/* ── Identity ── */}
      <section className="rounded-xl border border-border bg-surface p-5">
        <h2 className="flex items-center gap-2 text-sm font-semibold text-foreground">
          <Storefront size={17} className="text-accent" aria-hidden="true" />
          Store identity
        </h2>
        <div className="mt-4 grid gap-4 sm:grid-cols-2">
          <div>
            <label htmlFor="store-name" className={labelClass}>
              Store name
            </label>
            <input
              id="store-name"
              value={name}
              onChange={(e) => setName(e.target.value)}
              maxLength={100}
              required
              className={`${inputClass} mt-1`}
            />
          </div>
          {isEdit && (
            <div>
              <label htmlFor="store-slug" className={labelClass}>
                Store URL
              </label>
              <div className="mt-1 flex items-center gap-2">
                <span className="text-sm text-muted">/stores/</span>
                <input
                  id="store-slug"
                  value={slug}
                  onChange={(e) => setSlug(e.target.value.toLowerCase())}
                  pattern="[a-z0-9]+(-[a-z0-9]+)*"
                  maxLength={70}
                  className={`${inputClass} flex-1`}
                />
              </div>
              <p className="mt-1 text-xs text-muted" aria-live="polite">
                {slugStatus === "checking" && "Checking availability…"}
                {slugStatus === "free" && "This URL is available."}
                {slugStatus === "taken" && "This URL is already taken."}
              </p>
            </div>
          )}
        </div>
        <div className="mt-4">
          <label htmlFor="store-desc" className={labelClass}>
            Description <span className="text-muted">(optional)</span>
          </label>
          <textarea
            id="store-desc"
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            maxLength={2000}
            rows={3}
            className={`${inputClass} mt-1`}
          />
        </div>
      </section>

      {/* ── Media (edit only) ── */}
      {isEdit && store && (
        <section className="rounded-xl border border-border bg-surface p-5">
          <h2 className="text-sm font-semibold text-foreground">Store media</h2>
          <div className="mt-4 grid gap-4 sm:grid-cols-2">
            {(
              [
                { kind: "logo" as const, label: "Logo", url: store.logoUrl },
                { kind: "cover" as const, label: "Cover image", url: store.coverUrl },
              ]
            ).map(({ kind, label, url }) => (
              <div key={kind}>
                <p className={labelClass}>{label}</p>
                <div className="mt-1 flex items-center gap-3">
                  <div className="flex h-14 w-14 shrink-0 items-center justify-center overflow-hidden rounded-lg border border-border bg-surface-muted">
                    {url ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img src={url} alt={label} className="h-full w-full object-cover" />
                    ) : (
                      <UploadSimple size={18} className="text-muted" aria-hidden="true" />
                    )}
                  </div>
                  <label className="cursor-pointer rounded-md border border-border px-3 py-1.5 text-xs font-semibold text-foreground transition-colors hover:border-border-strong">
                    {mediaBusy === kind ? "Uploading…" : "Change"}
                    <input
                      type="file"
                      accept="image/jpeg,image/png,image/webp"
                      className="sr-only"
                      disabled={mediaBusy !== null}
                      onChange={(e) => {
                        const f = e.target.files?.[0];
                        if (f) void handleMediaUpload(kind, f);
                        e.target.value = "";
                      }}
                    />
                  </label>
                </div>
              </div>
            ))}
          </div>
          {mediaError && (
            <p role="alert" className="mt-2 text-xs text-danger">{mediaError}</p>
          )}
        </section>
      )}

      {/* ── Categories & business type ── */}
      <section className="rounded-xl border border-border bg-surface p-5">
        <h2 className="text-sm font-semibold text-foreground">Categories</h2>
        <p className="mt-0.5 text-xs text-muted">
          Store categories organize your shop — they don&rsquo;t restrict what you
          can list.
        </p>
        <div className="mt-4 grid gap-4 sm:grid-cols-2">
          <div>
            <label htmlFor="primary-cat" className={labelClass}>
              Primary category
            </label>
            <select
              id="primary-cat"
              value={primaryCategoryId}
              onChange={(e) => setPrimaryCategoryId(e.target.value)}
              className={`${inputClass} mt-1`}
            >
              <option value="">None</option>
              {flatCategories.map((c) => (
                <option key={c.id} value={c.id}>{c.label}</option>
              ))}
            </select>
          </div>
          <div>
            <p className={labelClass}>Secondary categories</p>
            <div className="mt-1 max-h-36 overflow-y-auto rounded-md border border-border bg-background p-2">
              {flatCategories.length === 0 && (
                <p className="px-1 py-2 text-xs text-muted">Loading categories…</p>
              )}
              {flatCategories.map((c) => (
                <label
                  key={c.id}
                  className="flex cursor-pointer items-center gap-2 rounded px-1.5 py-1 text-sm text-foreground hover:bg-surface-muted"
                >
                  <input
                    type="checkbox"
                    checked={secondaryIds.includes(c.id)}
                    onChange={() => toggleSecondary(c.id)}
                    className="h-3.5 w-3.5 accent-accent"
                  />
                  <span className="truncate">{c.label}</span>
                </label>
              ))}
            </div>
          </div>
        </div>
        <div className="mt-4">
          <p className={labelClass}>Business type</p>
          <div className="mt-1 flex flex-wrap gap-2">
            {BUSINESS_TYPES.map(({ value, label }) => (
              <label
                key={value}
                className={`flex cursor-pointer items-center gap-2 rounded-full border px-3 py-1.5 text-sm transition-colors ${
                  businessTypes.includes(value)
                    ? "border-accent bg-accent-soft text-accent"
                    : "border-border text-foreground hover:border-border-strong"
                }`}
              >
                <input
                  type="checkbox"
                  checked={businessTypes.includes(value)}
                  onChange={() => toggleBusinessType(value)}
                  className="sr-only"
                />
                {label}
              </label>
            ))}
          </div>
        </div>
      </section>

      {/* ── Contacts ── */}
      <section className="rounded-xl border border-border bg-surface p-5">
        <h2 className="text-sm font-semibold text-foreground">Contact details</h2>
        <div className="mt-4 grid gap-4 sm:grid-cols-2">
          <div>
            <label htmlFor="contact-email" className={labelClass}>
              Contact email
            </label>
            <input
              id="contact-email"
              type="email"
              value={contactEmail}
              onChange={(e) => setContactEmail(e.target.value)}
              className={`${inputClass} mt-1`}
            />
            {isEdit && store && (
              <ContactVerifyRow
                kind="EMAIL"
                verified={store.contactEmailVerified}
                hasValue={!!store.contactEmail}
                pending={verifyPending?.type === "EMAIL" ? verifyPending : null}
                code={verifyCode}
                setCode={setVerifyCode}
                busy={verifyBusy}
                error={verifyError}
                onRequest={() => void handleVerifyRequest("EMAIL")}
                onConfirm={() => void handleVerifyConfirm()}
              />
            )}
          </div>
          <div>
            <label htmlFor="contact-phone" className={labelClass}>
              Contact phone
            </label>
            <input
              id="contact-phone"
              type="tel"
              value={contactPhone}
              onChange={(e) => setContactPhone(e.target.value)}
              className={`${inputClass} mt-1`}
            />
            {isEdit && store && (
              <ContactVerifyRow
                kind="PHONE"
                verified={store.contactPhoneVerified}
                hasValue={!!store.contactPhone}
                pending={verifyPending?.type === "PHONE" ? verifyPending : null}
                code={verifyCode}
                setCode={setVerifyCode}
                busy={verifyBusy}
                error={verifyError}
                onRequest={() => void handleVerifyRequest("PHONE")}
                onConfirm={() => void handleVerifyConfirm()}
              />
            )}
          </div>
        </div>

        {/* Public visibility — verified methods only reach shoppers when
            both verified AND enabled here. */}
        <div className="mt-4 rounded-lg border border-border p-3">
          <p className="text-xs font-semibold uppercase tracking-wide text-muted">
            Public visibility
          </p>
          <div className="mt-2 grid gap-2 sm:grid-cols-2">
            {(
              [
                { label: "Show phone number", hint: "Call button", ready: phoneReady, value: phoneVisible, set: setPhoneVisible },
                { label: "Show WhatsApp", hint: "WhatsApp button", ready: phoneReady, value: whatsappVisible, set: setWhatsappVisible },
                { label: "Show email address", hint: "Email button", ready: emailReady, value: emailVisible, set: setEmailVisible },
                { label: "FYND messages", hint: "In-app messaging", ready: true, value: messagingEnabled, set: setMessagingEnabled },
              ] as const
            ).map((row) => (
              <label
                key={row.label}
                className={`flex items-center justify-between gap-2 rounded-md border border-border px-3 py-2 ${
                  row.ready ? "cursor-pointer" : "opacity-60"
                }`}
              >
                <span>
                  <span className="block text-sm font-medium text-foreground">{row.label}</span>
                  <span className="block text-xs text-muted">
                    {row.ready ? row.hint : "Verify first"}
                  </span>
                </span>
                <input
                  type="checkbox"
                  checked={row.value}
                  disabled={!row.ready}
                  onChange={(e) => row.set(e.target.checked)}
                  className="h-4 w-4 accent-accent"
                />
              </label>
            ))}
          </div>
        </div>
      </section>

      {/* ── Location ── */}
      <section className="rounded-xl border border-border bg-surface p-5">
        <h2 className="text-sm font-semibold text-foreground">Location</h2>
        <div className="mt-4">
          <p className={labelClass}>Public visibility</p>
          <div className="mt-1 grid gap-2 sm:grid-cols-3">
            {VISIBILITY_OPTIONS.map((opt) => (
              <label
                key={opt.value}
                className={`cursor-pointer rounded-md border px-3 py-2 transition-colors ${
                  locationVisibility === opt.value
                    ? "border-accent bg-accent-soft"
                    : "border-border hover:border-border-strong"
                }`}
              >
                <input
                  type="radio"
                  name="locationVisibility"
                  value={opt.value}
                  checked={locationVisibility === opt.value}
                  onChange={() => setLocationVisibility(opt.value)}
                  className="sr-only"
                />
                <span className="block text-sm font-semibold text-foreground">
                  {opt.label}
                </span>
                <span className="block text-xs text-muted">{opt.hint}</span>
              </label>
            ))}
          </div>
        </div>
        <div className="mt-4 grid gap-4 sm:grid-cols-2">
          <div className="sm:col-span-2">
            <label htmlFor="addr-line" className={labelClass}>
              Address line
            </label>
            <input
              id="addr-line"
              value={address.addressLine}
              onChange={(e) => setAddress({ ...address, addressLine: e.target.value })}
              maxLength={200}
              className={`${inputClass} mt-1`}
            />
          </div>
          <div>
            <label htmlFor="addr-city" className={labelClass}>City</label>
            <input
              id="addr-city"
              value={address.city}
              onChange={(e) => setAddress({ ...address, city: e.target.value })}
              maxLength={100}
              className={`${inputClass} mt-1`}
            />
          </div>
          <div>
            <label htmlFor="addr-state" className={labelClass}>State / Region</label>
            <input
              id="addr-state"
              value={address.state}
              onChange={(e) => setAddress({ ...address, state: e.target.value })}
              maxLength={100}
              className={`${inputClass} mt-1`}
            />
          </div>
          <div>
            <label htmlFor="addr-country" className={labelClass}>Country</label>
            <input
              id="addr-country"
              value={address.country}
              onChange={(e) => setAddress({ ...address, country: e.target.value })}
              maxLength={100}
              className={`${inputClass} mt-1`}
            />
          </div>
          <div>
            <label htmlFor="addr-postal" className={labelClass}>Postal code</label>
            <input
              id="addr-postal"
              value={address.postalCode}
              onChange={(e) => setAddress({ ...address, postalCode: e.target.value })}
              maxLength={20}
              className={`${inputClass} mt-1`}
            />
          </div>
        </div>
        <p className="mt-3 text-xs text-muted">
          Your exact address is only shown publicly when visibility is set to
          Exact. General shows city + neighbourhood; Hidden shows nothing.
        </p>
      </section>

      {/* ── Operations ── */}
      <section className="rounded-xl border border-border bg-surface p-5">
        <h2 className="text-sm font-semibold text-foreground">Operations</h2>
        <div className="mt-4 grid gap-4 sm:grid-cols-2">
          <label className="flex items-center justify-between rounded-md border border-border px-3 py-2.5">
            <span>
              <span className="block text-sm font-medium text-foreground">Delivery available</span>
              <span className="block text-xs text-muted">You deliver orders to customers</span>
            </span>
            <input
              type="checkbox"
              checked={deliveryAvailable}
              onChange={(e) => setDeliveryAvailable(e.target.checked)}
              className="h-4 w-4 accent-accent"
            />
          </label>
          <label className="flex items-center justify-between rounded-md border border-border px-3 py-2.5">
            <span>
              <span className="block text-sm font-medium text-foreground">Pickup available</span>
              <span className="block text-xs text-muted">Customers can collect in person</span>
            </span>
            <input
              type="checkbox"
              checked={pickupAvailable}
              onChange={(e) => setPickupAvailable(e.target.checked)}
              className="h-4 w-4 accent-accent"
            />
          </label>
        </div>
        <div className="mt-4 grid gap-4 sm:grid-cols-2">
          <div>
            <label htmlFor="coverage-radius" className={labelClass}>
              Service radius (km)
            </label>
            <input
              id="coverage-radius"
              type="number"
              min={0}
              max={500}
              step={0.5}
              value={radiusKm}
              onChange={(e) => setRadiusKm(e.target.value)}
              placeholder="e.g. 15"
              className={`${inputClass} mt-1`}
            />
          </div>
          <div>
            <label htmlFor="coverage-areas" className={labelClass}>
              Named areas <span className="text-muted">(comma-separated)</span>
            </label>
            <input
              id="coverage-areas"
              value={namedAreas}
              onChange={(e) => setNamedAreas(e.target.value)}
              placeholder="e.g. Accra, Tema, Kasoa"
              className={`${inputClass} mt-1`}
            />
          </div>
        </div>
      </section>

      {/* ── Danger zone (edit only) ── */}
      {isEdit && store && (
        <section className="rounded-xl border border-danger/40 bg-surface p-5">
          <h2 className="text-sm font-semibold text-danger">Store status</h2>
          {store.status === "ACTIVE" ? (
            <>
              <p className="mt-1 text-xs text-muted">
                Deactivating hides this store and its listings from the
                marketplace. You can reactivate it later — nothing is deleted.
              </p>
              {confirmDeactivate ? (
                <div className="mt-3 flex items-center gap-2">
                  <button
                    type="button"
                    disabled={dangerBusy}
                    onClick={() => void handleDeactivate()}
                    className="rounded-md bg-danger px-3 py-1.5 text-xs font-semibold text-white disabled:opacity-60"
                  >
                    {dangerBusy ? "Deactivating…" : "Confirm deactivate"}
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmDeactivate(false)}
                    className="rounded-md border border-border px-3 py-1.5 text-xs font-semibold text-foreground"
                  >
                    Cancel
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => setConfirmDeactivate(true)}
                  className="mt-3 flex items-center gap-1.5 rounded-md border border-danger/50 px-3 py-1.5 text-xs font-semibold text-danger transition-colors hover:bg-danger/10"
                >
                  <Trash size={13} aria-hidden="true" />
                  Deactivate store
                </button>
              )}
            </>
          ) : store.status === "INACTIVE" ? (
            <>
              <p className="mt-1 text-xs text-muted">
                This store is deactivated — it&rsquo;s hidden from shoppers.
              </p>
              <button
                type="button"
                disabled={dangerBusy}
                onClick={() => void handleReactivate()}
                className="mt-3 rounded-md bg-accent px-3 py-1.5 text-xs font-semibold text-accent-foreground disabled:opacity-60"
              >
                {dangerBusy ? "Reactivating…" : "Reactivate store"}
              </button>
            </>
          ) : (
            <p className="mt-1 text-xs text-muted">
              This store is suspended by the platform and can&rsquo;t be changed here.
            </p>
          )}
          {dangerError && (
            <p role="alert" className="mt-2 text-xs text-danger">{dangerError}</p>
          )}
        </section>
      )}

      {/* ── Submit ── */}
      <div className="flex items-center gap-3">
        <button
          type="submit"
          disabled={submitting || (isEdit && slugStatus === "taken")}
          className="rounded-md bg-accent px-5 py-2.5 text-sm font-bold text-accent-foreground transition-colors hover:bg-accent-hover disabled:cursor-not-allowed disabled:opacity-60"
        >
          {submitting ? "Saving…" : isEdit ? "Save changes" : "Create store"}
        </button>
        <button
          type="button"
          onClick={() => router.back()}
          className="rounded-md border border-border px-4 py-2.5 text-sm font-semibold text-foreground transition-colors hover:border-border-strong"
        >
          Cancel
        </button>
      </div>
    </form>
  );
}

/** Verification request/confirm row shared by email + phone. */
function ContactVerifyRow({
  kind,
  verified,
  hasValue,
  pending,
  code,
  setCode,
  busy,
  error,
  onRequest,
  onConfirm,
}: {
  kind: "EMAIL" | "PHONE";
  verified: boolean;
  hasValue: boolean;
  pending: { type: ContactVerificationType; devToken: string | null } | null;
  code: string;
  setCode: (v: string) => void;
  busy: boolean;
  error: string | null;
  onRequest: () => void;
  onConfirm: () => void;
}) {
  if (verified) {
    return (
      <p className="mt-1.5 flex items-center gap-1.5 text-xs font-medium text-accent">
        <CheckCircle size={14} weight="fill" aria-hidden="true" />
        Verified
      </p>
    );
  }
  if (!hasValue) {
    return <p className="mt-1.5 text-xs text-muted">Add a value to verify.</p>;
  }
  return (
    <div className="mt-2 rounded-md border border-border p-2.5">
      {!pending ? (
        <button
          type="button"
          onClick={onRequest}
          disabled={busy}
          className="text-xs font-semibold text-accent hover:text-accent-hover disabled:opacity-60"
        >
          {busy ? "Sending…" : `Verify ${kind === "EMAIL" ? "email" : "phone"}`}
        </button>
      ) : (
        <div className="flex flex-col gap-2">
          <p className="text-xs text-muted">
            {kind === "EMAIL"
              ? "Check your inbox for the verification link."
              : "Enter the verification code."}
          </p>
          {pending.devToken && (
            <p className="rounded bg-surface-muted px-2 py-1 font-mono text-xs text-foreground">
              Dev token: {pending.devToken}
            </p>
          )}
          <div className="flex gap-2">
            <input
              value={code}
              onChange={(e) => setCode(e.target.value)}
              placeholder="Verification code"
              className="flex-1 rounded-md border border-border bg-background px-2 py-1.5 text-xs text-foreground"
            />
            <button
              type="button"
              onClick={onConfirm}
              disabled={busy || !code.trim()}
              className="rounded-md bg-accent px-3 py-1.5 text-xs font-semibold text-accent-foreground disabled:opacity-60"
            >
              Confirm
            </button>
          </div>
        </div>
      )}
      {error && (
        <p role="alert" className="mt-1.5 text-xs text-danger">{error}</p>
      )}
    </div>
  );
}

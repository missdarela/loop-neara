"use client";

/**
 * "Sell on LOOP NEARA" — vendor onboarding entry point.
 *
 * One account for everyone: this page upgrades the SAME User record with
 * a Vendor + Store (POST /api/vendors). No second account, no separate
 * auth — the user keeps the feed, search, messaging, everything.
 *
 * States:
 *  - loading   — resolving GET /vendors/me
 *  - vendor    — already a vendor (existing or just created): store card
 *  - form      — not a vendor yet: minimal store setup (name + contacts)
 */

import { Storefront, Plus, CheckCircle, ShieldWarning } from "@phosphor-icons/react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState, type FormEvent } from "react";
import { ApiError } from "@/lib/api";
import {
  becomeVendor,
  getMyVendor,
  requestContactVerification,
  confirmContactVerification,
  updateStore,
  type ContactVerificationType,
  type StoreUpdateInput,
  type VendorProfile,
} from "@/lib/vendors";
import { getStoredToken } from "@/lib/token-storage";
import { useAuth } from "@/components/auth/AuthContext";

const inputClass =
  "w-full rounded-md border border-border bg-background px-3 py-2 text-sm text-foreground placeholder:text-muted focus:border-accent focus:outline-none";
const labelClass = "block text-sm font-medium text-foreground";

export function SellPanel() {
  const { user } = useAuth();
  const router = useRouter();

  const [loading, setLoading] = useState(true);
  const [vendor, setVendor] = useState<VendorProfile | null>(null);
  const [storeName, setStoreName] = useState("");
  const [contactEmail, setContactEmail] = useState("");
  const [contactPhone, setContactPhone] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  // ── Contact verification state ──
  const [verifyPending, setVerifyPending] = useState<{
    type: ContactVerificationType;
    /** Dev-only — returned by the API outside production. */
    devToken: string | null;
    expiresAt: string;
  } | null>(null);
  const [verifyCode, setVerifyCode] = useState("");
  const [verifyBusy, setVerifyBusy] = useState(false);
  const [verifyError, setVerifyError] = useState<string | null>(null);

  // ── Public contact visibility ──
  const [prefBusy, setPrefBusy] = useState<keyof StoreUpdateInput | null>(null);
  const [prefError, setPrefError] = useState<string | null>(null);

  // Resolve whether this account already has a Vendor record
  useEffect(() => {
    let cancelled = false;
    // Defer so the state updates don't run synchronously inside the effect.
    const timer = window.setTimeout(async () => {
      const token = getStoredToken();
      if (!token) {
        setLoading(false);
        return;
      }
      try {
        const v = await getMyVendor(token);
        if (!cancelled) setVendor(v);
      } catch (e) {
        // 404 = not a vendor yet — show the setup form; anything else surfaces
        if (e instanceof ApiError && e.status === 404) {
          if (!cancelled) router.replace("/sell/onboarding");
        } else if (!cancelled) {
          setError("Couldn’t check your vendor status. Try again.");
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    }, 0);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [router]);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    const token = getStoredToken();
    if (!token || !storeName.trim()) return;

    setSubmitting(true);
    try {
      const created = await becomeVendor(token, {
        storeName: storeName.trim(),
        contactEmail: contactEmail.trim() || undefined,
        contactPhone: contactPhone.trim() || undefined,
      });
      setVendor(created); // success → vendor card below
    } catch (e) {
      if (e instanceof ApiError && e.status === 409) {
        // Already a vendor (raced or missed the check) — treat as success
        const existing = await getMyVendor(token).catch(() => null);
        if (existing) {
          setVendor(existing);
          return;
        }
      }
      setError(
        e instanceof ApiError ? e.message : "Something went wrong. Try again.",
      );
    } finally {
      setSubmitting(false);
    }
  }

  if (loading) {
    return (
      <div
        role="status"
        aria-label="Checking vendor status"
        className="h-40 w-full max-w-sm animate-pulse rounded-lg bg-surface-muted"
      />
    );
  }

  async function handleRequestVerification(type: ContactVerificationType) {
    const token = getStoredToken();
    const storeId = vendor?.store?.id;
    if (!token || !storeId) return;
    setVerifyBusy(true);
    setVerifyError(null);
    setVerifyCode("");
    try {
      const res = await requestContactVerification(token, storeId, type);
      setVerifyPending({
        type,
        devToken: res.token,
        expiresAt: res.expiresAt,
      });
    } catch (e) {
      setVerifyError(
        e instanceof ApiError
          ? e.message
          : "Couldn't send a verification code. Try again.",
      );
    } finally {
      setVerifyBusy(false);
    }
  }

  async function handleConfirmVerification() {
    const token = getStoredToken();
    const storeId = vendor?.store?.id;
    if (!token || !storeId || !verifyPending || !verifyCode.trim()) return;
    setVerifyBusy(true);
    setVerifyError(null);
    try {
      await confirmContactVerification(
        token,
        storeId,
        verifyCode.trim(),
      );
      setVerifyPending(null);
      setVerifyCode("");
      // Refresh the vendor profile so verified flags render truthfully.
      setVendor(await getMyVendor(token));
    } catch (e) {
      setVerifyError(
        e instanceof ApiError
          ? e.message
          : "Couldn't verify that code. Try again.",
      );
    } finally {
      setVerifyBusy(false);
    }
  }

  async function handleTogglePref(
    field: keyof StoreUpdateInput,
    value: boolean,
  ) {
    const token = getStoredToken();
    const storeId = vendor?.store?.id;
    if (!token || !storeId) return;
    setPrefBusy(field);
    setPrefError(null);
    try {
      const updated = await updateStore(token, storeId, { [field]: value });
      setVendor((v) =>
        v && v.store ? { ...v, store: { ...v.store, ...updated } } : v,
      );
    } catch {
      setPrefError("Couldn't save that preference. Try again.");
    } finally {
      setPrefBusy(null);
    }
  }

  /* ---- Already a vendor ---- */
  if (vendor) {
    const store = vendor.store;
    const hasVerifiedContact =
      !!store && (store.contactEmailVerified || store.contactPhoneVerified);
    const contactRows =
      store == null
        ? []
        : (
            [
              {
                type: "EMAIL" as const,
                label: "Email",
                value: store.contactEmail,
                verified: store.contactEmailVerified,
              },
              {
                type: "PHONE" as const,
                label: "Phone",
                value: store.contactPhone,
                verified: store.contactPhoneVerified,
              },
            ] satisfies {
              type: ContactVerificationType;
              label: string;
              value: string | null;
              verified: boolean;
            }[]
          ).filter((row) => row.value !== null);

    return (
      <section className="w-full max-w-sm rounded-lg border border-border bg-surface p-6">
        <span
          aria-hidden="true"
          className="flex h-12 w-12 items-center justify-center rounded-xl bg-accent-soft text-accent"
        >
          <Storefront size={26} weight="duotone" />
        </span>
        <h1 className="mt-4 text-xl font-semibold text-foreground">
          {store?.name ?? "Your store"}
        </h1>
        <p className="mt-1 text-sm text-muted">
          You’re set up to sell on LOOP NEARA. Create a listing to reach
          people nearby.
        </p>

        {/* Experience switching — same session, no re-login. */}
        <div className="mt-4 flex flex-col gap-2">
          <Link
            href="/dashboard"
            className="flex w-full items-center justify-center gap-2 rounded-full bg-accent px-4 py-2.5 text-sm font-bold text-accent-foreground transition-colors hover:bg-accent-hover"
          >
            <Storefront size={16} weight="duotone" aria-hidden="true" />
            Open Vendor Dashboard
          </Link>
          <Link
            href="/"
            className="flex w-full items-center justify-center gap-2 rounded-full border border-border px-4 py-2.5 text-sm font-semibold text-foreground transition-colors hover:border-border-strong"
          >
            Back to shopping
          </Link>
        </div>

        {/* Contact verification — required before publishing listings. */}
        {store && !hasVerifiedContact && (
          <div className="mt-5 rounded-lg border border-border bg-accent-soft/50 p-4">
            <div className="flex items-start gap-2">
              <ShieldWarning
                size={18}
                weight="duotone"
                className="mt-0.5 shrink-0 text-accent"
                aria-hidden="true"
              />
              <div className="min-w-0">
                <p className="text-sm font-semibold text-foreground">
                  Verify your contact details
                </p>
                <p className="mt-0.5 text-xs text-muted">
                  Confirm at least one contact method before you can publish
                  listings.
                </p>
              </div>
            </div>

            <div className="mt-3 flex flex-col gap-2">
              {contactRows.map((row) => (
                <div
                  key={row.type}
                  className="flex items-center justify-between gap-2"
                >
                  <span className="min-w-0 truncate text-xs text-muted">
                    {row.label}: {row.value}
                  </span>
                  {row.verified ? (
                    <span className="inline-flex shrink-0 items-center gap-1 text-xs font-semibold text-foreground">
                      <CheckCircle
                        size={14}
                        weight="fill"
                        className="text-accent"
                        aria-hidden="true"
                      />
                      Verified
                    </span>
                  ) : (
                    <button
                      type="button"
                      disabled={verifyBusy}
                      onClick={() => void handleRequestVerification(row.type)}
                      className="shrink-0 rounded-full bg-accent px-3 py-1 text-xs font-semibold text-accent-foreground transition-colors hover:bg-accent-hover disabled:opacity-60"
                    >
                      Verify
                    </button>
                  )}
                </div>
              ))}
              {contactRows.length === 0 && (
                <p className="text-xs text-muted">
                  Add a contact email or phone number to your store to verify
                  it.
                </p>
              )}
            </div>

            {verifyPending && (
              <div className="mt-3 border-t border-border pt-3">
                <label htmlFor="verify-code" className={labelClass}>
                  {verifyPending.type === "EMAIL" ? "Email" : "Phone"} code
                </label>
                <input
                  id="verify-code"
                  type="text"
                  value={verifyCode}
                  onChange={(e) => setVerifyCode(e.target.value)}
                  disabled={verifyBusy}
                  placeholder="Enter verification code"
                  className={`${inputClass} mt-1`}
                />
                {verifyPending.devToken && (
                  <p className="mt-1 break-all text-xs text-muted">
                    Dev code: {verifyPending.devToken}
                  </p>
                )}
                <button
                  type="button"
                  disabled={verifyBusy || !verifyCode.trim()}
                  onClick={() => void handleConfirmVerification()}
                  className="mt-2 rounded-md bg-accent px-3 py-1.5 text-xs font-semibold text-accent-foreground transition-colors hover:bg-accent-hover disabled:opacity-60"
                >
                  {verifyBusy ? "Verifying…" : "Confirm code"}
                </button>
              </div>
            )}

            {verifyError && (
              <p role="alert" className="mt-2 text-xs text-danger">
                {verifyError}
              </p>
            )}
          </div>
        )}

        {/* Public contact options — verified methods only; each channel
            is opt-in and never exposed publicly until enabled here. */}
        {store && (
          <div className="mt-5 rounded-lg border border-border bg-surface p-4">
            <p className="text-sm font-semibold text-foreground">
              Public contact options
            </p>
            <p className="mt-0.5 text-xs text-muted">
              Choose how shoppers can reach you on your public store and
              listings. Verified methods stay private until you enable them.
            </p>
            <div className="mt-3 flex flex-col gap-2">
              {(
                [
                  {
                    field: "contactPhoneVisible" as const,
                    label: "Show phone number",
                    hint: "Call button on your public pages",
                    available:
                      !!store.contactPhone && store.contactPhoneVerified,
                    value: store.contactPhoneVisible,
                  },
                  {
                    field: "contactWhatsappVisible" as const,
                    label: "Show WhatsApp",
                    hint: "WhatsApp button using your phone number",
                    available:
                      !!store.contactPhone && store.contactPhoneVerified,
                    value: store.contactWhatsappVisible,
                  },
                  {
                    field: "contactEmailVisible" as const,
                    label: "Show email address",
                    hint: "Email button on your public pages",
                    available:
                      !!store.contactEmail && store.contactEmailVerified,
                    value: store.contactEmailVisible,
                  },
                  {
                    field: "messagingEnabled" as const,
                    label: "FYND messages",
                    hint: "Let shoppers message you inside FYND",
                    available: true,
                    value: store.messagingEnabled,
                  },
                ] satisfies {
                  field: keyof StoreUpdateInput;
                  label: string;
                  hint: string;
                  available: boolean;
                  value: boolean;
                }[]
              ).map((row) => (
                <label
                  key={row.field}
                  className={`flex items-center justify-between gap-3 rounded-lg border border-border px-3 py-2.5 ${
                    row.available ? "cursor-pointer" : "opacity-60"
                  }`}
                >
                  <span className="min-w-0">
                    <span className="block text-sm font-medium text-foreground">
                      {row.label}
                    </span>
                    <span className="block text-xs text-muted">
                      {row.available
                        ? row.hint
                        : row.field === "contactEmailVisible"
                          ? "Verify your email first"
                          : "Verify your phone first"}
                    </span>
                  </span>
                  <input
                    type="checkbox"
                    checked={row.value}
                    disabled={!row.available || prefBusy !== null}
                    onChange={(e) =>
                      void handleTogglePref(row.field, e.target.checked)
                    }
                    className="h-4 w-4 shrink-0 accent-accent"
                    aria-label={row.label}
                  />
                </label>
              ))}
            </div>
            {prefError && (
              <p role="alert" className="mt-2 text-xs text-danger">
                {prefError}
              </p>
            )}
          </div>
        )}
        <div className="mt-6 flex flex-col gap-3">
          <button
            type="button"
            onClick={() => router.push("/listings/new")}
            className="flex w-full items-center justify-center gap-2 rounded-full bg-accent py-3 text-sm font-bold text-accent-foreground transition-colors hover:bg-accent-hover focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
          >
            <Plus size={16} weight="bold" aria-hidden="true" />
            Create a listing
          </button>
          <Link
            href="/account"
            className="text-center text-sm text-muted transition-colors hover:text-foreground"
          >
            Back to account
          </Link>
        </div>
      </section>
    );
  }

  /* ---- Not a vendor yet → store setup ---- */
  return (
    <form
      onSubmit={handleSubmit}
      noValidate
      className="flex w-full max-w-sm flex-col gap-5 rounded-lg border border-border bg-surface p-6"
    >
      <div>
        <span
          aria-hidden="true"
          className="flex h-12 w-12 items-center justify-center rounded-xl bg-accent-soft text-accent"
        >
          <Storefront size={26} weight="duotone" />
        </span>
        <h1 className="mt-4 text-xl font-semibold text-foreground">
          Set up your store
        </h1>
        <p className="mt-1 text-sm text-muted">
          One account for everything{user?.firstName ? `, ${user.firstName}` : ""}
          {" "}— selling uses your existing profile, and you keep full access to
          the feed.
        </p>
      </div>

      {error && (
        <p role="alert" className="rounded-md bg-accent-soft px-3 py-2 text-sm text-danger">
          {error}
        </p>
      )}

      <div>
        <label htmlFor="store-name" className={labelClass}>
          Store name
        </label>
        <input
          id="store-name"
          type="text"
          value={storeName}
          onChange={(e) => setStoreName(e.target.value)}
          disabled={submitting}
          required
          maxLength={200}
          placeholder="e.g. Ada's Thrift Corner"
          className={`${inputClass} mt-1`}
        />
      </div>

      <div>
        <label htmlFor="store-contact-email" className={labelClass}>
          Contact email <span className="text-muted">(optional)</span>
        </label>
        <input
          id="store-contact-email"
          type="email"
          value={contactEmail}
          onChange={(e) => setContactEmail(e.target.value)}
          disabled={submitting}
          className={`${inputClass} mt-1`}
        />
      </div>

      <div>
        <label htmlFor="store-contact-phone" className={labelClass}>
          Contact phone <span className="text-muted">(optional)</span>
        </label>
        <input
          id="store-contact-phone"
          type="tel"
          value={contactPhone}
          onChange={(e) => setContactPhone(e.target.value)}
          disabled={submitting}
          className={`${inputClass} mt-1`}
        />
      </div>

      <button
        type="submit"
        disabled={submitting || !storeName.trim()}
        className="rounded-md bg-accent px-4 py-2 text-sm font-semibold text-accent-foreground transition-colors hover:bg-accent-hover disabled:cursor-not-allowed disabled:opacity-60"
      >
        {submitting ? "Setting up…" : "Start selling"}
      </button>

      <p className="text-sm text-muted">
        Not yet?{" "}
        <Link href="/account" className="text-accent hover:text-accent-hover">
          Keep browsing for now
        </Link>
      </p>
    </form>
  );
}

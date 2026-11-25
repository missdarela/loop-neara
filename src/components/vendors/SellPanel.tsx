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

import { Storefront, Plus } from "@phosphor-icons/react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState, type FormEvent } from "react";
import { ApiError } from "@/lib/api";
import { becomeVendor, getMyVendor, type VendorProfile } from "@/lib/vendors";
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

  /* ---- Already a vendor ---- */
  if (vendor) {
    return (
      <section className="w-full max-w-sm rounded-lg border border-border bg-surface p-6">
        <span
          aria-hidden="true"
          className="flex h-12 w-12 items-center justify-center rounded-xl bg-accent-soft text-accent"
        >
          <Storefront size={26} weight="duotone" />
        </span>
        <h1 className="mt-4 text-xl font-semibold text-foreground">
          {vendor.store?.name ?? "Your store"}
        </h1>
        <p className="mt-1 text-sm text-muted">
          You’re set up to sell on LOOP NEARA. Create a listing to reach
          people nearby.
        </p>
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

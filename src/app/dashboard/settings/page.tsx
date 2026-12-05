"use client";

/**
 * Store operations settings — quick controls for the ACTIVE store:
 * delivery/pickup availability, public location visibility, service
 * coverage and contact/messaging preferences. Full editing (identity,
 * media, categories, address) lives in the store editor.
 */

import Link from "next/link";
import { useState } from "react";
import { CheckCircle, GearSix } from "@phosphor-icons/react";
import { ApiError } from "@/lib/api";
import { getStoredToken } from "@/lib/token-storage";
import {
  setStoreCoverage,
  updateStore,
  type LocationVisibility,
  type StoreProfile,
  type StoreUpdateInput,
} from "@/lib/vendors";
import { useVendorDashboard } from "@/components/dashboard/VendorDashboardContext";

const VISIBILITY_OPTIONS: { value: LocationVisibility; label: string; hint: string }[] = [
  { value: "GENERAL", label: "General", hint: "City-level only" },
  { value: "EXACT", label: "Exact", hint: "Full address public" },
  { value: "HIDDEN", label: "Hidden", hint: "No location public" },
];

export default function DashboardSettingsPage() {
  const { activeStore, patchStore } = useVendorDashboard();
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);

  // Local coverage draft
  const [radiusKm, setRadiusKm] = useState(
    activeStore?.serviceCoverage?.radiusKm?.toString() ?? "",
  );
  const [namedAreas, setNamedAreas] = useState(
    activeStore?.serviceCoverage?.namedAreas.join(", ") ?? "",
  );

  // Narrow once — closures below keep the non-null type.
  if (!activeStore) return null;
  const store: StoreProfile = activeStore;

  async function patch(fields: StoreUpdateInput, key: string) {
    const token = getStoredToken();
    if (!token) return;
    setBusy(key);
    setError(null);
    setSaved(false);
    try {
      const updated = await updateStore(token, store.id, fields);
      patchStore(updated);
      setSaved(true);
    } catch (e) {
      setError(e instanceof ApiError ? e.message : "Couldn't save. Try again.");
    } finally {
      setBusy(null);
    }
  }

  async function saveCoverage() {
    const token = getStoredToken();
    if (!token) return;
    setBusy("coverage");
    setError(null);
    setSaved(false);
    try {
      const updated = await setStoreCoverage(token, store.id, {
        radiusKm: radiusKm.trim() === "" ? null : Number(radiusKm),
        namedAreas: namedAreas
          .split(",")
          .map((a) => a.trim())
          .filter(Boolean),
      });
      patchStore(updated);
      setSaved(true);
    } catch (e) {
      setError(e instanceof ApiError ? e.message : "Couldn't save coverage.");
    } finally {
      setBusy(null);
    }
  }

  const phoneReady = !!activeStore.contactPhone && activeStore.contactPhoneVerified;
  const emailReady = !!activeStore.contactEmail && activeStore.contactEmailVerified;

  return (
    <div className="mx-auto max-w-2xl space-y-5">
      <div>
        <h1 className="flex items-center gap-2 text-xl font-bold text-foreground">
          <GearSix size={20} className="text-accent" aria-hidden="true" />
          Settings
        </h1>
        <p className="mt-1 text-sm text-muted">
          Operations for <span className="font-semibold">{activeStore.name}</span>.
          For identity, media and address,{" "}
          <Link
            href={`/dashboard/stores/${activeStore.id}`}
            className="font-semibold text-accent hover:text-accent-hover"
          >
            edit the store
          </Link>
          .
        </p>
      </div>

      {error && (
        <p role="alert" className="rounded-md bg-accent-soft px-3 py-2 text-sm text-danger">
          {error}
        </p>
      )}
      {saved && (
        <p className="flex items-center gap-2 rounded-md bg-accent-soft px-3 py-2 text-sm text-foreground">
          <CheckCircle size={16} className="text-accent" aria-hidden="true" />
          Saved.
        </p>
      )}

      {/* Availability */}
      <section className="rounded-xl border border-border bg-surface p-5">
        <h2 className="text-sm font-semibold text-foreground">Availability</h2>
        <div className="mt-3 grid gap-2 sm:grid-cols-2">
          {(
            [
              { key: "delivery", label: "Delivery available", value: activeStore.deliveryAvailable, field: "deliveryAvailable" as const },
              { key: "pickup", label: "Pickup available", value: activeStore.pickupAvailable, field: "pickupAvailable" as const },
            ] as const
          ).map((row) => (
            <label
              key={row.key}
              className="flex cursor-pointer items-center justify-between rounded-md border border-border px-3 py-2.5"
            >
              <span className="text-sm font-medium text-foreground">{row.label}</span>
              <input
                type="checkbox"
                checked={row.value}
                disabled={busy !== null}
                onChange={(e) => void patch({ [row.field]: e.target.checked }, row.key)}
                className="h-4 w-4 accent-accent"
              />
            </label>
          ))}
        </div>
      </section>

      {/* Location visibility */}
      <section className="rounded-xl border border-border bg-surface p-5">
        <h2 className="text-sm font-semibold text-foreground">
          Public location visibility
        </h2>
        <div className="mt-3 grid gap-2 sm:grid-cols-3">
          {VISIBILITY_OPTIONS.map((opt) => (
            <button
              key={opt.value}
              type="button"
              disabled={busy !== null}
              onClick={() =>
                void patch({ locationVisibility: opt.value }, `vis-${opt.value}`)
              }
              className={`rounded-md border px-3 py-2 text-left transition-colors disabled:opacity-60 ${
                activeStore.locationVisibility === opt.value
                  ? "border-accent bg-accent-soft"
                  : "border-border hover:border-border-strong"
              }`}
            >
              <span className="block text-sm font-semibold text-foreground">
                {opt.label}
              </span>
              <span className="block text-xs text-muted">{opt.hint}</span>
            </button>
          ))}
        </div>
      </section>

      {/* Coverage */}
      <section className="rounded-xl border border-border bg-surface p-5">
        <h2 className="text-sm font-semibold text-foreground">Service coverage</h2>
        <div className="mt-3 grid gap-4 sm:grid-cols-2">
          <div>
            <label htmlFor="set-radius" className="block text-sm font-medium text-foreground">
              Radius (km)
            </label>
            <input
              id="set-radius"
              type="number"
              min={0}
              max={500}
              step={0.5}
              value={radiusKm}
              onChange={(e) => setRadiusKm(e.target.value)}
              placeholder="e.g. 15"
              className="mt-1 w-full rounded-md border border-border bg-background px-3 py-2 text-sm text-foreground focus:border-accent focus:outline-none"
            />
          </div>
          <div>
            <label htmlFor="set-areas" className="block text-sm font-medium text-foreground">
              Named areas <span className="text-muted">(comma-separated)</span>
            </label>
            <input
              id="set-areas"
              value={namedAreas}
              onChange={(e) => setNamedAreas(e.target.value)}
              placeholder="e.g. Accra, Tema"
              className="mt-1 w-full rounded-md border border-border bg-background px-3 py-2 text-sm text-foreground focus:border-accent focus:outline-none"
            />
          </div>
        </div>
        <button
          type="button"
          disabled={busy !== null}
          onClick={() => void saveCoverage()}
          className="mt-3 rounded-md bg-accent px-4 py-2 text-sm font-bold text-accent-foreground transition-colors hover:bg-accent-hover disabled:opacity-60"
        >
          {busy === "coverage" ? "Saving…" : "Save coverage"}
        </button>
      </section>

      {/* Contact visibility */}
      <section className="rounded-xl border border-border bg-surface p-5">
        <h2 className="text-sm font-semibold text-foreground">
          Public contact options
        </h2>
        <p className="mt-0.5 text-xs text-muted">
          Verified contact methods only appear publicly when enabled here.
        </p>
        <div className="mt-3 grid gap-2 sm:grid-cols-2">
          {(
            [
              { key: "phone", label: "Show phone", ready: phoneReady, field: "contactPhoneVisible" as const, value: activeStore.contactPhoneVisible },
              { key: "whatsapp", label: "Show WhatsApp", ready: phoneReady, field: "contactWhatsappVisible" as const, value: activeStore.contactWhatsappVisible },
              { key: "email", label: "Show email", ready: emailReady, field: "contactEmailVisible" as const, value: activeStore.contactEmailVisible },
              { key: "messaging", label: "FYND messages", ready: true, field: "messagingEnabled" as const, value: activeStore.messagingEnabled },
            ] as const
          ).map((row) => (
            <label
              key={row.key}
              className={`flex items-center justify-between rounded-md border border-border px-3 py-2.5 ${
                row.ready ? "cursor-pointer" : "opacity-60"
              }`}
            >
              <span className="text-sm font-medium text-foreground">{row.label}</span>
              <input
                type="checkbox"
                checked={row.value}
                disabled={!row.ready || busy !== null}
                onChange={(e) => void patch({ [row.field]: e.target.checked }, row.key)}
                className="h-4 w-4 accent-accent"
              />
            </label>
          ))}
        </div>
        {(!phoneReady || !emailReady) && (
          <p className="mt-3 text-xs text-muted">
            Phone/email appear after verification — manage contact details in{" "}
            <Link href={`/dashboard/stores/${activeStore.id}`} className="font-semibold text-accent">
              the store editor
            </Link>
            .
          </p>
        )}
      </section>
    </div>
  );
}

"use client";

/**
 * InterestsPrompt — one-time bottom sheet inviting signed-in shoppers
 * to pick main-category interests. Mounted on Window Shop.
 *
 * Rules (per spec):
 * - Optional — Skip dismisses permanently for this account on this
 *   device (localStorage flag keyed by user id).
 * - Never gates content — the feed renders normally behind the sheet.
 * - Skippable later / editable anytime in Account → Profile.
 * - Only shows when the account has no saved interests yet; users who
 *   already picked (or cleared) them are not re-prompted.
 */

import { useEffect, useState } from "react";
import { Sparkle, X } from "@phosphor-icons/react";
import { useAuth } from "@/components/auth/AuthContext";
import { getMyInterests, saveMyInterests } from "@/lib/users-api";
import { InterestPicker } from "./InterestPicker";

function promptedKey(userId: string) {
  return `fynd.interestsPrompted.${userId}`;
}

export function InterestsPrompt() {
  const { status, user } = useAuth();
  const userId = user?.id ?? null;

  const [open, setOpen] = useState(false);
  const [selected, setSelected] = useState<string[]>([]);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Decide once per mount whether the sheet should appear. Deferred so
  // no setState runs synchronously inside the effect body.
  useEffect(() => {
    if (status !== "authenticated" || !userId) return;
    if (window.localStorage.getItem(promptedKey(userId))) return;
    let cancelled = false;
    const timer = window.setTimeout(() => {
      getMyInterests()
        .then((ids) => {
          if (cancelled) return;
          if (ids.length > 0) {
            // Already has interests — nothing to prompt for, but mark
            // so we don't re-check on every visit.
            window.localStorage.setItem(promptedKey(userId), "1");
            return;
          }
          setSelected([]);
          setOpen(true);
        })
        .catch(() => {
          // Interests are optional — a failed check never blocks the app.
        });
    }, 0);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [status, userId]);

  function dismiss() {
    if (userId) window.localStorage.setItem(promptedKey(userId), "1");
    setOpen(false);
  }

  async function handleSave() {
    if (saving || !userId) return;
    setSaving(true);
    setError(null);
    try {
      await saveMyInterests(selected);
      dismiss();
    } catch {
      setError("Couldn't save your interests. Try again.");
      setSaving(false);
    }
  }

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/40 sm:items-center sm:p-6"
      role="dialog"
      aria-modal="true"
      aria-label="Pick your interests"
      onClick={dismiss}
    >
      <div
        className="w-full max-w-lg rounded-t-3xl border border-border bg-surface p-5 pb-[max(1.25rem,env(safe-area-inset-bottom))] shadow-2xl sm:rounded-3xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <span className="flex h-9 w-9 items-center justify-center rounded-full bg-accent-soft text-accent">
              <Sparkle size={18} weight="duotone" aria-hidden="true" />
            </span>
            <div>
              <h2 className="text-base font-semibold text-foreground">
                What are you into?
              </h2>
              <p className="text-xs text-muted">
                Pick a few interests to personalize your feed. You can skip
                or change this anytime.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={dismiss}
            aria-label="Skip for now"
            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-muted transition-colors hover:bg-surface-muted hover:text-foreground focus-visible:outline-2 focus-visible:outline-accent"
          >
            <X size={18} aria-hidden="true" />
          </button>
        </div>

        <div className="mt-4 max-h-[50dvh] overflow-y-auto pr-1">
          <InterestPicker
            selectedIds={selected}
            onChange={setSelected}
            disabled={saving}
          />
        </div>

        {error && (
          <p role="alert" className="mt-3 text-xs text-danger">
            {error}
          </p>
        )}

        <div className="mt-4 flex gap-2">
          <button
            type="button"
            onClick={dismiss}
            disabled={saving}
            className="flex-1 rounded-full border border-border bg-surface-muted px-4 py-2.5 text-sm font-semibold text-foreground transition-colors hover:border-border-strong disabled:opacity-60"
          >
            Skip
          </button>
          <button
            type="button"
            onClick={() => void handleSave()}
            disabled={saving || selected.length === 0}
            className="flex-1 rounded-full bg-accent px-4 py-2.5 text-sm font-semibold text-accent-foreground transition-colors hover:bg-accent-hover disabled:opacity-60"
          >
            {saving ? "Saving…" : "Save interests"}
          </button>
        </div>
      </div>
    </div>
  );
}

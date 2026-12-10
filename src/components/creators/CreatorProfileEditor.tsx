"use client";

/**
 * Creator profile editor — display name, bio, general location and
 * topics. The handle is the account's global User.username — it is
 * edited in the universal account profile editor, not here.
 */

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { Check, UserPlus } from "@phosphor-icons/react";
import { ApiError } from "@/lib/api";
import {
  getMyCreatorProfile,
  updateMyCreatorProfile,
  type CreatorProfilePublic,
} from "@/lib/creators-api";
import { CREATOR_BIO_MAX } from "@/lib/creator-constants";

export function CreatorProfileEditor() {
  const [profile, setProfile] = useState<CreatorProfilePublic | null>(null);
  const [displayName, setDisplayName] = useState("");
  const [bio, setBio] = useState("");
  const [locationLabel, setLocationLabel] = useState("");
  const [topics, setTopics] = useState("");
  const [state, setState] = useState<"loading" | "ready" | "error" | "not-creator">(
    "loading",
  );
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setState("loading");
    try {
      const { profile: p } = await getMyCreatorProfile();
      setProfile(p);
      setDisplayName(p.displayName);
      setBio(p.bio ?? "");
      setLocationLabel(p.locationLabel ?? "");
      setTopics(p.topics.join(", "));
      setState("ready");
    } catch (e) {
      if (e instanceof ApiError && e.status === 404) {
        setState("not-creator");
      } else {
        setState("error");
      }
    }
  }, []);

  useEffect(() => {
    // Defer so load's loading-state update doesn't run synchronously
    // inside the effect body.
    const timer = window.setTimeout(() => void load(), 0);
    return () => window.clearTimeout(timer);
  }, [load]);

  async function save(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    setError(null);
    setSaved(false);
    try {
      const { profile: p } = await updateMyCreatorProfile({
        displayName: displayName.trim(),
        bio: bio.trim() || null,
        locationLabel: locationLabel.trim() || null,
        topics: topics
          .split(",")
          .map((t) => t.trim().replace(/^#/, ""))
          .filter(Boolean)
          .slice(0, 10),
      });
      setProfile(p);
      setSaved(true);
      window.setTimeout(() => setSaved(false), 3000);
    } catch (err) {
      setError(
        err instanceof ApiError ? err.message : "Could not save changes.",
      );
    } finally {
      setSaving(false);
    }
  }

  if (state === "loading") {
    return (
      <div className="mx-auto max-w-lg space-y-4">
        <div className="h-8 w-40 animate-pulse rounded bg-surface-muted" />
        <div className="h-64 animate-pulse rounded-xl bg-surface-muted" />
      </div>
    );
  }

  if (state === "not-creator") {
    return (
      <div className="mx-auto max-w-md rounded-xl border border-border bg-surface p-8 text-center">
        <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-accent-soft">
          <UserPlus size={22} className="text-accent" aria-hidden="true" />
        </div>
        <p className="mt-4 text-sm text-muted">
          You don&rsquo;t have a creator profile yet.
        </p>
        <Link
          href="/creator"
          className="mt-4 inline-block rounded-md bg-accent px-4 py-2 text-sm font-semibold text-accent-foreground"
        >
          Become a creator
        </Link>
      </div>
    );
  }

  if (state === "error" || !profile) {
    return (
      <div className="mx-auto max-w-md rounded-xl border border-border bg-surface p-8 text-center">
        <p className="text-sm text-muted">Couldn&rsquo;t load your profile.</p>
        <button
          type="button"
          onClick={() => void load()}
          className="mt-4 rounded-md bg-accent px-4 py-2 text-sm font-semibold text-accent-foreground"
        >
          Try again
        </button>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-lg">
      <h1 className="text-xl font-bold text-foreground">Creator profile</h1>
      <p className="mt-1 text-sm text-muted">
        This is how you appear across FYND — feed cards, profiles and search.
      </p>

      <form
        onSubmit={save}
        className="mt-6 space-y-4 rounded-xl border border-border bg-surface p-5"
      >
        <div>
          <label className="mb-1 block text-xs font-semibold uppercase tracking-wide text-muted">
            Username
          </label>
          <div className="rounded-md border border-border bg-surface-muted px-3 py-2.5 text-sm text-muted">
            @{profile.username}
          </div>
          <p className="mt-1 text-xs text-muted">
            Your account username —{" "}
            <Link href="/account/profile" className="text-accent hover:underline">
              change it in Account profile
            </Link>
            .
          </p>
        </div>

        <div>
          <label
            htmlFor="edit-display-name"
            className="mb-1 block text-xs font-semibold uppercase tracking-wide text-muted"
          >
            Display name
          </label>
          <input
            id="edit-display-name"
            type="text"
            value={displayName}
            onChange={(e) => setDisplayName(e.target.value)}
            maxLength={80}
            required
            className="w-full rounded-md border border-border bg-background px-3 py-2.5 text-sm text-foreground focus:border-accent focus:outline-none"
          />
        </div>

        <div>
          <label
            htmlFor="edit-bio"
            className="mb-1 block text-xs font-semibold uppercase tracking-wide text-muted"
          >
            Bio
          </label>
          <textarea
            id="edit-bio"
            value={bio}
            onChange={(e) => setBio(e.target.value)}
            maxLength={CREATOR_BIO_MAX}
            rows={4}
            className="w-full resize-none rounded-md border border-border bg-background px-3 py-2.5 text-sm text-foreground focus:border-accent focus:outline-none"
          />
          <p className="mt-1 text-right text-xs text-muted">
            {bio.length}/{CREATOR_BIO_MAX}
          </p>
        </div>

        <div>
          <label
            htmlFor="edit-location"
            className="mb-1 block text-xs font-semibold uppercase tracking-wide text-muted"
          >
            General location
          </label>
          <input
            id="edit-location"
            type="text"
            value={locationLabel}
            onChange={(e) => setLocationLabel(e.target.value)}
            placeholder="e.g. Nairobi, Kenya"
            maxLength={120}
            className="w-full rounded-md border border-border bg-background px-3 py-2.5 text-sm text-foreground focus:border-accent focus:outline-none"
          />
          <p className="mt-1 text-xs text-muted">
            A general area only — never your exact address.
          </p>
        </div>

        <div>
          <label
            htmlFor="edit-topics"
            className="mb-1 block text-xs font-semibold uppercase tracking-wide text-muted"
          >
            Topics
          </label>
          <input
            id="edit-topics"
            type="text"
            value={topics}
            onChange={(e) => setTopics(e.target.value)}
            placeholder="food, travel, fashion"
            className="w-full rounded-md border border-border bg-background px-3 py-2.5 text-sm text-foreground focus:border-accent focus:outline-none"
          />
        </div>

        {error && (
          <p className="rounded-md bg-red-50 px-3 py-2 text-sm text-red-600 dark:bg-red-950/40 dark:text-red-400">
            {error}
          </p>
        )}

        <div className="flex items-center justify-between">
          <Link
            href={`/creators/${profile.username}`}
            target="_blank"
            className="text-sm font-medium text-accent hover:underline"
          >
            View public profile
          </Link>
          <button
            type="submit"
            disabled={saving || !displayName.trim()}
            className="flex items-center gap-1.5 rounded-md bg-accent px-4 py-2 text-sm font-bold text-accent-foreground transition-colors hover:bg-accent-hover disabled:cursor-not-allowed disabled:opacity-50"
          >
            {saved ? (
              <>
                <Check size={15} weight="bold" aria-hidden="true" />
                Saved
              </>
            ) : saving ? (
              "Saving…"
            ) : (
              "Save changes"
            )}
          </button>
        </div>
      </form>
    </div>
  );
}

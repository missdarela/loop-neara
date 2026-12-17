"use client";

/**
 * Universal account profile editor — display names, the global username,
 * bio and avatar. Backed by GET/PATCH /users/me + avatar endpoints.
 * Shared by /account/profile (all authenticated users) and the vendor
 * dashboard's /dashboard/profile.
 *
 * Username semantics: the handle is shared across Shopper, Creator and
 * Vendor identities. It can be changed to a new 3–20 char value but
 * never cleared; pre-existing legacy handles (e.g. >20 chars, migrated
 * from creator profiles) stay valid — unchanged values are never
 * re-submitted so they don't hit new-write validation.
 */

import { useRouter } from "next/navigation";
import { useEffect, useState, type FormEvent } from "react";
import { CheckCircle, UserCircle } from "@phosphor-icons/react";
import { ApiError } from "@/lib/api";
import { useUsernameAvailability } from "@/lib/use-username-availability";
import {
  normalizeUsername,
  USERNAME_MAX_LENGTH,
  USERNAME_PATTERN,
} from "@/lib/username";
import { useAuth } from "@/components/auth/AuthContext";
import { UsernameAvailabilityHint } from "@/components/auth/UsernameAvailabilityHint";
import {
  deleteMyAvatar,
  getMyInterests,
  getMyProfile,
  saveMyInterests,
  updateMyProfile,
  uploadMyAvatar,
  type UserProfile,
} from "@/lib/users-api";
import { InterestPicker } from "@/components/categories/InterestPicker";

const inputClass =
  "w-full rounded-md border border-border bg-background px-3 py-2 text-sm text-foreground placeholder:text-muted focus:border-accent focus:outline-none";
const labelClass = "block text-sm font-medium text-foreground";

export function ProfileEditor() {
  const { user, refreshSession } = useAuth();
  const router = useRouter();

  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  const [firstName, setFirstName] = useState("");
  const [lastName, setLastName] = useState("");
  const [username, setUsername] = useState("");
  const [bio, setBio] = useState("");

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);
  const [avatarBusy, setAvatarBusy] = useState(false);
  const [avatarError, setAvatarError] = useState<string | null>(null);

  // Shopper interests — main categories, saved independently of the
  // profile form (PUT /users/me/interests replace-set).
  const [interests, setInterests] = useState<string[]>([]);
  const [interestsLoaded, setInterestsLoaded] = useState(false);
  const [interestsBusy, setInterestsBusy] = useState(false);
  const [interestsError, setInterestsError] = useState<string | null>(null);
  const [interestsSaved, setInterestsSaved] = useState(false);

  const usernameAvailability = useUsernameAvailability(username, {
    current: profile?.username,
  });

  useEffect(() => {
    let cancelled = false;
    const timer = window.setTimeout(() => {
      getMyProfile()
        .then((p) => {
          if (cancelled) return;
          setProfile(p);
          setFirstName(p.firstName);
          setLastName(p.lastName);
          setUsername(p.username ?? "");
          setBio(p.bio ?? "");
        })
        .catch((e) => {
          if (!cancelled) {
            setLoadError(
              e instanceof ApiError ? e.message : "Couldn't load your profile.",
            );
          }
        })
        .finally(() => {
          if (!cancelled) setLoading(false);
        });
      getMyInterests()
        .then((ids) => {
          if (cancelled) return;
          setInterests(ids);
          setInterestsLoaded(true);
        })
        .catch(() => {
          if (!cancelled) setInterestsLoaded(true);
        });
    }, 0);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, []);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setSaved(false);
    if (!firstName.trim() || !lastName.trim()) {
      setError("First and last name are required.");
      return;
    }

    const normalized = normalizeUsername(username);
    const unchanged = normalized === normalizeUsername(profile?.username ?? "");
    const usernameChanged = normalized !== "" && !unchanged;
    if (usernameChanged) {
      if (!USERNAME_PATTERN.test(normalized)) {
        setError(
          "Username must be 3–20 characters: lowercase letters, numbers and underscores.",
        );
        return;
      }
      if (usernameAvailability.status === "taken") {
        setError("That username is already taken.");
        return;
      }
    }
    // Accounts with no handle yet (pre-gate sessions) must pick one here.
    if (!normalized && !profile?.username) {
      setError("Pick a username. Every account needs one.");
      return;
    }

    setSubmitting(true);
    try {
      const updated = await updateMyProfile({
        firstName: firstName.trim(),
        lastName: lastName.trim(),
        // Only send a changed username — clearing is not allowed and
        // re-sending a legacy handle would fail new-write validation.
        ...(usernameChanged ? { username: normalized } : {}),
        bio: bio.trim() === "" ? null : bio.trim(),
      });
      setProfile(updated);
      setSaved(true);
      refreshSession(); // keep AuthContext user in sync
    } catch (err) {
      setError(
        err instanceof ApiError ? err.message : "Couldn't save your profile.",
      );
    } finally {
      setSubmitting(false);
    }
  }

  async function handleAvatarUpload(file: File) {
    setAvatarBusy(true);
    setAvatarError(null);
    try {
      const updated = await uploadMyAvatar(file);
      setProfile(updated);
      refreshSession();
    } catch (err) {
      setAvatarError(err instanceof Error ? err.message : "Upload failed.");
    } finally {
      setAvatarBusy(false);
    }
  }

  async function handleInterestsSave() {
    setInterestsBusy(true);
    setInterestsError(null);
    setInterestsSaved(false);
    try {
      const saved = await saveMyInterests(interests);
      setInterests(saved);
      setInterestsSaved(true);
    } catch (err) {
      setInterestsError(
        err instanceof ApiError
          ? err.message
          : "Couldn't save your interests. Try again.",
      );
    } finally {
      setInterestsBusy(false);
    }
  }

  async function handleAvatarDelete() {
    setAvatarBusy(true);
    setAvatarError(null);
    try {
      const updated = await deleteMyAvatar();
      setProfile(updated);
      refreshSession();
    } catch (err) {
      setAvatarError(err instanceof Error ? err.message : "Couldn't remove avatar.");
    } finally {
      setAvatarBusy(false);
    }
  }

  if (loading) {
    return <div className="h-64 animate-pulse rounded-xl bg-surface-muted" />;
  }

  if (loadError) {
    return (
      <div className="rounded-xl border border-border bg-surface p-8 text-center">
        <p className="text-sm text-muted">{loadError}</p>
        <button
          type="button"
          onClick={() => router.refresh()}
          className="mt-3 rounded-md bg-accent px-4 py-2 text-sm font-semibold text-accent-foreground"
        >
          Try again
        </button>
      </div>
    );
  }

  const displayName =
    profile?.displayName ??
    [profile?.firstName, profile?.lastName].filter(Boolean).join(" ") ??
    user?.email ??
    "";

  // A stored handle that fails the new-write rule (e.g. >20 chars,
  // migrated from a creator profile) is grandfathered — it stays valid.
  const legacyUsername =
    !!profile?.username && !USERNAME_PATTERN.test(profile.username);

  return (
    <div className="mx-auto w-full max-w-2xl">
      <h1 className="text-xl font-bold text-foreground">Profile</h1>
      <p className="mt-1 mb-5 text-sm text-muted">
        Your account details, shared across shopping, creating and selling.
      </p>

      <form onSubmit={handleSubmit} className="space-y-5">
        {/* Avatar */}
        <section className="rounded-xl border border-border bg-surface p-5">
          <h2 className="flex items-center gap-2 text-sm font-semibold text-foreground">
            <UserCircle size={17} className="text-accent" aria-hidden="true" />
            Photo
          </h2>
          <div className="mt-4 flex items-center gap-4">
            <div className="flex h-16 w-16 shrink-0 items-center justify-center overflow-hidden rounded-full bg-surface-muted">
              {profile?.avatarUrl ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={profile.avatarUrl}
                  alt={displayName}
                  className="h-full w-full object-cover"
                />
              ) : (
                <UserCircle size={28} className="text-muted" aria-hidden="true" />
              )}
            </div>
            <div className="flex flex-wrap gap-2">
              <label className="cursor-pointer rounded-md border border-border px-3 py-1.5 text-xs font-semibold text-foreground transition-colors hover:border-border-strong">
                {avatarBusy ? "Uploading…" : "Upload photo"}
                <input
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  className="sr-only"
                  disabled={avatarBusy}
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    if (f) void handleAvatarUpload(f);
                    e.target.value = "";
                  }}
                />
              </label>
              {profile?.avatarUrl && (
                <button
                  type="button"
                  disabled={avatarBusy}
                  onClick={() => void handleAvatarDelete()}
                  className="rounded-md border border-border px-3 py-1.5 text-xs font-semibold text-foreground transition-colors hover:border-danger/50 hover:text-danger disabled:opacity-60"
                >
                  Remove
                </button>
              )}
            </div>
          </div>
          {avatarError && (
            <p role="alert" className="mt-2 text-xs text-danger">{avatarError}</p>
          )}
        </section>

        {/* Names + username + bio */}
        <section className="rounded-xl border border-border bg-surface p-5">
          <h2 className="text-sm font-semibold text-foreground">Name</h2>
          <div className="mt-4 grid gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="pf-first" className={labelClass}>First name</label>
              <input
                id="pf-first"
                value={firstName}
                onChange={(e) => setFirstName(e.target.value)}
                maxLength={100}
                required
                className={`${inputClass} mt-1`}
              />
            </div>
            <div>
              <label htmlFor="pf-last" className={labelClass}>Last name</label>
              <input
                id="pf-last"
                value={lastName}
                onChange={(e) => setLastName(e.target.value)}
                maxLength={100}
                required
                className={`${inputClass} mt-1`}
              />
            </div>
          </div>
          <div className="mt-4">
            <label htmlFor="pf-username" className={labelClass}>
              Username
            </label>
            <div className="mt-1 flex items-center rounded-md border border-border bg-background px-3 focus-within:border-accent">
              <span className="text-sm text-muted">@</span>
              <input
                id="pf-username"
                value={username}
                onChange={(e) =>
                  setUsername(
                    e.target.value.toLowerCase().replace(/[^a-z0-9_]/g, ""),
                  )
                }
                maxLength={USERNAME_MAX_LENGTH}
                placeholder="lowercase, numbers, underscores"
                className="w-full bg-transparent px-1 py-2 text-sm text-foreground placeholder:text-muted focus:outline-none"
              />
            </div>
            {legacyUsername &&
            usernameAvailability.status === "unchanged" ? (
              <p className="mt-1 text-xs text-muted">
                Your username was carried over from before the new rules
                and stays valid. Choosing a new one needs 3–20 characters:
                lowercase letters, numbers and underscores.
              </p>
            ) : (
              <UsernameAvailabilityHint state={usernameAvailability} />
            )}
          </div>
          <div className="mt-4">
            <label htmlFor="pf-bio" className={labelClass}>
              Bio <span className="text-muted">(optional)</span>
            </label>
            <textarea
              id="pf-bio"
              value={bio}
              onChange={(e) => setBio(e.target.value)}
              maxLength={500}
              rows={3}
              className={`${inputClass} mt-1`}
            />
          </div>
        </section>

        {/* Interests — optional personalization, editable anytime */}
        <section className="rounded-xl border border-border bg-surface p-5">
          <h2 className="text-sm font-semibold text-foreground">
            Interests <span className="font-normal text-muted">(optional)</span>
          </h2>
          <p className="mt-1 text-xs text-muted">
            Main categories you care about — used to personalize
            recommendations. They never limit what you can browse.
          </p>
          <div className="mt-4">
            {interestsLoaded ? (
              <InterestPicker
                selectedIds={interests}
                onChange={(ids) => {
                  setInterests(ids);
                  setInterestsSaved(false);
                }}
                disabled={interestsBusy}
              />
            ) : (
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
                {Array.from({ length: 6 }, (_, i) => (
                  <div
                    key={i}
                    className="h-11 animate-pulse rounded-xl bg-surface-muted"
                  />
                ))}
              </div>
            )}
          </div>
          {interestsError && (
            <p role="alert" className="mt-2 text-xs text-danger">
              {interestsError}
            </p>
          )}
          {interestsSaved && (
            <p className="mt-2 flex items-center gap-1.5 text-xs text-foreground">
              <CheckCircle size={14} className="text-accent" aria-hidden="true" />
              Interests saved.
            </p>
          )}
          <button
            type="button"
            onClick={() => void handleInterestsSave()}
            disabled={interestsBusy || !interestsLoaded}
            className="mt-4 rounded-md border border-border px-4 py-2 text-sm font-semibold text-foreground transition-colors hover:border-border-strong disabled:opacity-60"
          >
            {interestsBusy ? "Saving…" : "Save interests"}
          </button>
        </section>

        {/* Account info (read-only) */}
        <section className="rounded-xl border border-border bg-surface p-5">
          <h2 className="text-sm font-semibold text-foreground">Account</h2>
          <dl className="mt-3 space-y-2 text-sm">
            <div className="flex justify-between">
              <dt className="text-muted">Email</dt>
              <dd className="text-foreground">{profile?.email ?? user?.email}</dd>
            </div>
            <div className="flex justify-between">
              <dt className="text-muted">Member since</dt>
              <dd className="text-foreground">
                {profile?.createdAt
                  ? new Date(profile.createdAt).toLocaleDateString()
                  : "—"}
              </dd>
            </div>
          </dl>
        </section>

        {error && (
          <p role="alert" className="rounded-md bg-accent-soft px-3 py-2 text-sm text-danger">
            {error}
          </p>
        )}
        {saved && (
          <p className="flex items-center gap-2 rounded-md bg-accent-soft px-3 py-2 text-sm text-foreground">
            <CheckCircle size={16} className="text-accent" aria-hidden="true" />
            Profile saved.
          </p>
        )}

        <button
          type="submit"
          disabled={submitting}
          className="rounded-md bg-accent px-5 py-2.5 text-sm font-bold text-accent-foreground transition-colors hover:bg-accent-hover disabled:cursor-not-allowed disabled:opacity-60"
        >
          {submitting ? "Saving…" : "Save profile"}
        </button>
      </form>
    </div>
  );
}

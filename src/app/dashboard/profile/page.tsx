"use client";

/**
 * Personal account profile — display name, username, bio and avatar.
 * Backed by GET/PATCH /users/me + avatar endpoints. This is the USER's
 * profile, completely separate from any store profile.
 */

import { useRouter } from "next/navigation";
import { useEffect, useState, type FormEvent } from "react";
import { CheckCircle, UserCircle } from "@phosphor-icons/react";
import { ApiError } from "@/lib/api";
import { useAuth } from "@/components/auth/AuthContext";
import {
  deleteMyAvatar,
  getMyProfile,
  updateMyProfile,
  uploadMyAvatar,
  type UserProfile,
} from "@/lib/users-api";

const inputClass =
  "w-full rounded-md border border-border bg-background px-3 py-2 text-sm text-foreground placeholder:text-muted focus:border-accent focus:outline-none";
const labelClass = "block text-sm font-medium text-foreground";

export default function DashboardProfilePage() {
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
    setSubmitting(true);
    try {
      const updated = await updateMyProfile({
        firstName: firstName.trim(),
        lastName: lastName.trim(),
        username: username.trim() === "" ? null : username.trim(),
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

  return (
    <div className="mx-auto max-w-2xl">
      <h1 className="text-xl font-bold text-foreground">Profile</h1>
      <p className="mt-1 mb-5 text-sm text-muted">
        Your personal account details — separate from any store profile.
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

        {/* Names */}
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
              Username <span className="text-muted">(optional)</span>
            </label>
            <input
              id="pf-username"
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              maxLength={20}
              placeholder="lowercase, numbers, underscores"
              className={`${inputClass} mt-1`}
            />
            <p className="mt-1 text-xs text-muted">
              3–20 characters: lowercase letters, numbers, underscores.
            </p>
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

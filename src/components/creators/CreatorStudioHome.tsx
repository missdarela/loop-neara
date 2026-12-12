"use client";

/**
 * Creator Studio overview — activation form for new creators, or a
 * stats + recent-posts dashboard for existing ones. Activation is
 * independent of vendor status: any authenticated account can become
 * a creator.
 */

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowRight,
  FilmSlate,
  Plus,
  UserPlus,
} from "@phosphor-icons/react";
import { ApiError } from "@/lib/api";
import { useAuth } from "@/components/auth/AuthContext";
import {
  activateCreator,
  getMyCreatorPosts,
  type CreatorPostCounts,
  getMyCreatorProfile,
  type CreatorPost,
  type CreatorProfilePublic,
} from "@/lib/creators-api";

export function CreatorStudioHome() {
  const [profile, setProfile] = useState<CreatorProfilePublic | null>(null);
  const [posts, setPosts] = useState<CreatorPost[]>([]);
  const [counts, setCounts] = useState<CreatorPostCounts | null>(null);
  const [state, setState] = useState<"loading" | "ready" | "error">(
    "loading",
  );

  const load = useCallback(async () => {
    setState("loading");
    try {
      const { profile: p } = await getMyCreatorProfile();
      setProfile(p);
      const { posts: mine, counts: c } = await getMyCreatorPosts();
      setPosts(mine);
      setCounts(c);
      setState("ready");
    } catch (e) {
      if (e instanceof ApiError && e.status === 404) {
        setProfile(null);
        setState("ready"); // not a creator yet → activation form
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

  if (state === "loading") {
    return (
      <div className="space-y-4">
        <div className="h-8 w-56 animate-pulse rounded bg-surface-muted" />
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          {[0, 1, 2, 3].map((i) => (
            <div
              key={i}
              className="h-20 animate-pulse rounded-xl bg-surface-muted"
            />
          ))}
        </div>
      </div>
    );
  }

  if (state === "error") {
    return (
      <div className="rounded-xl border border-border bg-surface p-8 text-center">
        <p className="text-sm text-muted">
          Couldn&rsquo;t load your creator profile.
        </p>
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

  if (!profile) {
    return <ActivationForm onActivated={() => void load()} />;
  }

  // Per-status totals come from the API — the loaded page only holds
  // the newest posts, not the full set.
  const published = counts?.published ?? 0;
  const drafts = counts?.drafts ?? 0;
  const recent = posts.slice(0, 6);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-foreground">
            {profile.displayName || profile.fallbackName}
          </h1>
          <p className="mt-1 text-sm text-muted">
            @{profile.username} · {profile.followersCount} followers ·{" "}
            {profile.postsCount} posts
          </p>
        </div>
        <div className="flex gap-2">
          <Link
            href={`/creators/${profile.username}`}
            target="_blank"
            className="flex items-center gap-1.5 rounded-full border border-border px-4 py-2 text-sm font-semibold text-foreground transition-colors hover:border-border-strong"
          >
            View profile
            <ArrowRight size={14} aria-hidden="true" />
          </Link>
          <Link
            href="/creator/new"
            className="flex items-center gap-1.5 rounded-full bg-accent px-4 py-2 text-sm font-bold text-accent-foreground transition-colors hover:bg-accent-hover"
          >
            <Plus size={15} weight="bold" aria-hidden="true" />
            New post
          </Link>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <Stat label="Posts" value={published + drafts + (counts?.archived ?? 0)} />
        <Stat label="Published" value={published} />
        <Stat label="Drafts" value={drafts} />
        <Stat label="Followers" value={profile.followersCount} />
      </div>

      <section>
        <div className="mb-3 flex items-center justify-between">
          <h2 className="text-sm font-semibold uppercase tracking-wide text-muted">
            Recent posts
          </h2>
          <Link
            href="/creator/posts"
            className="text-sm font-medium text-accent hover:underline"
          >
            Manage all
          </Link>
        </div>
        {recent.length === 0 ? (
          <div className="rounded-xl border border-dashed border-border py-12 text-center">
            <FilmSlate
              size={28}
              className="mx-auto text-muted"
              aria-hidden="true"
            />
            <p className="mt-2 text-sm font-semibold text-foreground">
              No posts yet
            </p>
            <p className="mt-1 text-xs text-muted">
              Share a video, photo or carousel with your audience.
            </p>
            <Link
              href="/creator/new"
              className="mt-4 inline-flex items-center gap-1.5 rounded-md bg-accent px-4 py-2 text-sm font-semibold text-accent-foreground transition-colors hover:bg-accent-hover"
            >
              <Plus size={14} weight="bold" aria-hidden="true" />
              Create your first post
            </Link>
          </div>
        ) : (
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
            {recent.map((post) => (
              <Link
                key={post.id}
                href="/creator/posts"
                className="group relative aspect-square overflow-hidden rounded-xl bg-black"
              >
                {post.media[0]?.type === "VIDEO" ? (
                  <video
                    src={post.media[0].url}
                    poster={post.media[0].thumbnailUrl ?? undefined}
                    className="h-full w-full object-cover"
                    muted
                    playsInline
                    preload="metadata"
                  />
                ) : post.media[0] ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={post.media[0].url}
                    alt={post.media[0].altText ?? ""}
                    className="h-full w-full object-cover"
                    loading="lazy"
                  />
                ) : (
                  <div className="flex h-full items-center justify-center bg-surface-muted" />
                )}
                <span className="absolute left-2 top-2 rounded-full bg-black/60 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-white">
                  {post.status === "PUBLISHED"
                    ? "Live"
                    : post.status === "DRAFT"
                      ? "Draft"
                      : "Archived"}
                </span>
                {post.media.length > 1 && (
                  <span className="absolute bottom-2 right-2 rounded-full bg-black/60 px-2 py-0.5 text-[10px] font-semibold text-white">
                    {post.media.length} items
                  </span>
                )}
              </Link>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}

function Stat({ label, value }: { label: string; value: number }) {
  return (
    <div className="rounded-xl border border-border bg-surface p-4">
      <p className="text-2xl font-bold text-foreground">{value}</p>
      <p className="mt-1 text-xs font-medium uppercase tracking-wide text-muted">
        {label}
      </p>
    </div>
  );
}

// ─── activation ────────────────────────────────────────────────────────

function ActivationForm({ onActivated }: { onActivated: () => void }) {
  const router = useRouter();
  const { user } = useAuth();
  const [displayName, setDisplayName] = useState("");
  const [bio, setBio] = useState("");
  const [topics, setTopics] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  // The creator handle is the account's global username — the
  // ProtectedRoute gate guarantees one exists on this page.
  const accountUsername = user?.username ?? null;
  const canSubmit =
    accountUsername !== null && displayName.trim().length > 0 && !saving;

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!canSubmit) return;
    setSaving(true);
    setError(null);
    try {
      await activateCreator({
        displayName: displayName.trim(),
        bio: bio.trim() || null,
        topics: topics
          .split(",")
          .map((t) => t.trim().replace(/^#/, ""))
          .filter(Boolean)
          .slice(0, 10),
      });
      onActivated();
      router.refresh();
    } catch (err) {
      setError(
        err instanceof ApiError
          ? err.message
          : "Could not create your creator profile. Try again.",
      );
      setSaving(false);
    }
  }

  return (
    <div className="mx-auto max-w-lg">
      <div className="rounded-2xl border border-border bg-surface p-6 sm:p-8">
        <div className="flex h-12 w-12 items-center justify-center rounded-full bg-accent-soft">
          <UserPlus size={22} className="text-accent" aria-hidden="true" />
        </div>
        <h1 className="mt-4 text-xl font-bold text-foreground">
          Become a creator
        </h1>
        <p className="mt-1 text-sm text-muted">
          Share videos, photos and carousels with the FYND community. This is
          separate from selling, and you can do both on one account.
        </p>

        <form onSubmit={submit} className="mt-6 space-y-4">
          <div>
            <span className="mb-1 block text-xs font-semibold uppercase tracking-wide text-muted">
              Username
            </span>
            {accountUsername ? (
              <>
                <div className="rounded-md border border-border bg-surface-muted px-3 py-2.5 text-sm text-foreground">
                  @{accountUsername}
                </div>
                <p className="mt-1 text-xs text-muted">
                  Your account username is your creator handle.{" "}
                  <Link href="/account/profile" className="text-accent hover:underline">
                    change it in Account profile
                  </Link>
                  .
                </p>
              </>
            ) : (
              <div className="rounded-md border border-border bg-surface-muted px-3 py-2.5 text-sm text-muted">
                <Link
                  href="/setup/username?next=/creator"
                  className="text-accent hover:underline"
                >
                  Pick a username
                </Link>{" "}
                before creating your creator profile.
              </div>
            )}
          </div>

          <div>
            <label
              htmlFor="creator-display-name"
              className="mb-1 block text-xs font-semibold uppercase tracking-wide text-muted"
            >
              Display name
            </label>
            <input
              id="creator-display-name"
              type="text"
              value={displayName}
              onChange={(e) => setDisplayName(e.target.value)}
              placeholder="How followers see you"
              maxLength={80}
              className="w-full rounded-md border border-border bg-background px-3 py-2.5 text-sm text-foreground focus:border-accent focus:outline-none"
            />
          </div>

          <div>
            <label
              htmlFor="creator-bio"
              className="mb-1 block text-xs font-semibold uppercase tracking-wide text-muted"
            >
              Bio <span className="normal-case text-muted/70">(optional)</span>
            </label>
            <textarea
              id="creator-bio"
              value={bio}
              onChange={(e) => setBio(e.target.value)}
              placeholder="What do you create?"
              maxLength={500}
              rows={3}
              className="w-full resize-none rounded-md border border-border bg-background px-3 py-2.5 text-sm text-foreground focus:border-accent focus:outline-none"
            />
          </div>

          <div>
            <label
              htmlFor="creator-topics"
              className="mb-1 block text-xs font-semibold uppercase tracking-wide text-muted"
            >
              Topics <span className="normal-case text-muted/70">(optional, comma-separated)</span>
            </label>
            <input
              id="creator-topics"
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

          <button
            type="submit"
            disabled={!canSubmit}
            className="w-full rounded-md bg-accent px-4 py-2.5 text-sm font-bold text-accent-foreground transition-colors hover:bg-accent-hover disabled:cursor-not-allowed disabled:opacity-50"
          >
            {saving ? "Creating…" : "Create creator profile"}
          </button>
        </form>
      </div>
    </div>
  );
}

"use client";

/**
 * Creator followers/following manager — two tabs listing the people
 * the creator follows and their followers, with links to creator
 * profiles where available.
 */

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { Users, UserMinus } from "@phosphor-icons/react";
import { ApiError } from "@/lib/api";
import {
  getCreatorFollowers,
  getMyCreatorProfile,
  getMyFollowing,
  unfollowCreator,
  type CreatorFollower,
  type FollowedCreator,
} from "@/lib/creators-api";

type Tab = "followers" | "following";

export function CreatorFollowersManager() {
  const [tab, setTab] = useState<Tab>("followers");
  const [username, setUsername] = useState<string | null>(null);
  const [followers, setFollowers] = useState<CreatorFollower[]>([]);
  const [followersCursor, setFollowersCursor] = useState<string | null>(null);
  const [following, setFollowing] = useState<FollowedCreator[]>([]);
  const [state, setState] = useState<"loading" | "ready" | "error" | "not-creator">(
    "loading",
  );
  const [busyUser, setBusyUser] = useState<string | null>(null);
  const [loadingMore, setLoadingMore] = useState(false);

  const load = useCallback(async () => {
    setState("loading");
    try {
      const { profile } = await getMyCreatorProfile();
      setUsername(profile.username);
      const [f, g] = await Promise.all([
        getCreatorFollowers(profile.username),
        getMyFollowing(),
      ]);
      setFollowers(f.followers);
      setFollowersCursor(f.nextCursor);
      setFollowing(g.following);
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

  async function loadMoreFollowers() {
    if (!username || !followersCursor || loadingMore) return;
    setLoadingMore(true);
    try {
      const page = await getCreatorFollowers(username, {
        cursor: followersCursor,
      });
      setFollowers((prev) => {
        const seen = new Set(prev.map((f) => f.username ?? f.displayName));
        return [
          ...prev,
          ...page.followers.filter(
            (f) => !seen.has(f.username ?? f.displayName),
          ),
        ];
      });
      setFollowersCursor(page.nextCursor);
    } catch {
      // ignore — next manual retry reloads the list
    } finally {
      setLoadingMore(false);
    }
  }

  async function unfollow(username: string) {
    setBusyUser(username);
    try {
      await unfollowCreator(username);
      setFollowing((prev) => prev.filter((c) => c.username !== username));
    } catch {
      // ignore — list refresh on next load
    } finally {
      setBusyUser(null);
    }
  }

  if (state === "loading") {
    return (
      <div className="space-y-3">
        {[0, 1, 2].map((i) => (
          <div
            key={i}
            className="h-14 animate-pulse rounded-xl bg-surface-muted"
          />
        ))}
      </div>
    );
  }

  if (state === "not-creator") {
    return (
      <div className="rounded-xl border border-border bg-surface p-8 text-center">
        <p className="text-sm text-muted">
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

  if (state === "error") {
    return (
      <div className="rounded-xl border border-border bg-surface p-8 text-center">
        <p className="text-sm text-muted">Couldn&rsquo;t load your network.</p>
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

  const list = tab === "followers" ? followers : following;

  return (
    <div className="space-y-5">
      <h1 className="text-xl font-bold text-foreground">Audience</h1>

      <div className="flex gap-1.5">
        {(["followers", "following"] as Tab[]).map((t) => (
          <button
            key={t}
            type="button"
            onClick={() => setTab(t)}
            className={`rounded-full px-3.5 py-1.5 text-xs font-semibold capitalize transition-colors ${
              tab === t
                ? "bg-accent text-accent-foreground"
                : "bg-surface-muted text-muted hover:text-foreground"
            }`}
          >
            {t} ({t === "followers" ? followers.length : following.length})
          </button>
        ))}
      </div>

      {list.length === 0 ? (
        <div className="rounded-xl border border-dashed border-border py-16 text-center">
          <Users size={28} className="mx-auto text-muted" aria-hidden="true" />
          <p className="mt-2 text-sm font-semibold text-foreground">
            {tab === "followers" ? "No followers yet" : "Not following anyone"}
          </p>
          <p className="mt-1 text-xs text-muted">
            {tab === "followers"
              ? "Share your profile link to grow your audience."
              : "Discover creators in the Window Shop feed."}
          </p>
        </div>
      ) : (
        <ul className="divide-y divide-border rounded-xl border border-border bg-surface">
          {tab === "followers"
            ? (followers as CreatorFollower[]).map((f, i) => (
                <li
                  key={`${f.username ?? f.displayName}-${i}`}
                  className="flex items-center gap-3 px-4 py-3"
                >
                  <Avatar name={f.displayName} url={f.avatarUrl} />
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-semibold text-foreground">
                      {f.displayName}
                    </p>
                    <p className="text-xs text-muted">
                      {f.username ? `@${f.username}` : "Shopper"}
                      {f.isCreator && " · Creator"}
                    </p>
                  </div>
                  {f.username && (
                    <Link
                      href={`/creators/${f.username}`}
                      className="rounded-md border border-border px-3 py-1.5 text-xs font-semibold text-foreground transition-colors hover:border-border-strong"
                    >
                      View
                    </Link>
                  )}
                </li>
              ))
            : (following as FollowedCreator[]).map((c) => (
                <li
                  key={c.id}
                  className="flex items-center gap-3 px-4 py-3"
                >
                  <Avatar name={c.displayName} url={c.avatarUrl} />
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-semibold text-foreground">
                      {c.displayName}
                    </p>
                    <p className="text-xs text-muted">@{c.username}</p>
                  </div>
                  <Link
                    href={`/creators/${c.username}`}
                    className="rounded-md border border-border px-3 py-1.5 text-xs font-semibold text-foreground transition-colors hover:border-border-strong"
                  >
                    View
                  </Link>
                  <button
                    type="button"
                    onClick={() => void unfollow(c.username)}
                    disabled={busyUser === c.username}
                    className="flex items-center gap-1 rounded-md px-2 py-1.5 text-xs font-medium text-muted transition-colors hover:text-red-500 disabled:opacity-50"
                  >
                    <UserMinus size={13} aria-hidden="true" />
                    Unfollow
                  </button>
                </li>
              ))}
        </ul>
      )}

      {tab === "followers" && followersCursor && (
        <div className="flex justify-center">
          <button
            type="button"
            onClick={() => void loadMoreFollowers()}
            disabled={loadingMore}
            className="rounded-full border border-border px-5 py-2 text-sm font-semibold text-foreground transition-colors hover:border-border-strong disabled:opacity-60"
          >
            {loadingMore ? "Loading…" : "Load more"}
          </button>
        </div>
      )}
    </div>
  );
}

function Avatar({ name, url }: { name: string; url: string | null }) {
  if (url) {
    return (
      // eslint-disable-next-line @next/next/no-img-element
      <img
        src={url}
        alt={name}
        className="h-9 w-9 shrink-0 rounded-full object-cover"
      />
    );
  }
  return (
    <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-accent-soft text-sm font-bold text-accent">
      {name.charAt(0).toUpperCase()}
    </span>
  );
}

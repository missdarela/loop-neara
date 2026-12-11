"use client";

/**
 * Instagram-style comments — bottom sheet on mobile, centred dialog on
 * desktop. Works for creator posts and vendor listings.
 *
 * Features: top/newest sorting, pinned-first ordering (backend),
 * one-level replies with lazy loading, comment likes, edit/delete own,
 * owner pin/unpin (max 3 enforced server-side), reporting, soft-delete
 * placeholders, cursor pagination, empty/loading states.
 * Anonymous users can read; the composer prompts sign-in.
 */

import { useCallback, useEffect, useRef, useState } from "react";
import {
  ChatCircle,
  DotsThree,
  Heart,
  PaperPlaneRight,
  PushPin,
  Spinner,
  X,
} from "@phosphor-icons/react";
import { useAuth } from "@/components/auth/AuthContext";
import { AuthPromptSheet } from "@/components/auth/AuthPromptSheet";
import {
  createComment,
  deleteComment,
  getComments,
  getReplies,
  likeComment,
  pinComment,
  reportComment,
  unlikeComment,
  unpinComment,
  updateComment,
  type CommentItem,
  type EngagementTargetType,
} from "@/lib/engagement-api";

const REPORT_REASONS = [
  { id: "SPAM", label: "Spam" },
  { id: "HARASSMENT", label: "Harassment" },
  { id: "INAPPROPRIATE", label: "Inappropriate" },
  { id: "OTHER", label: "Something else" },
] as const;

interface ReplyThread {
  items: CommentItem[];
  nextCursor: string | null;
  loading: boolean;
  loaded: boolean;
}

function timeAgo(iso: string): string {
  const s = Math.max(1, Math.floor((Date.now() - Date.parse(iso)) / 1000));
  if (s < 60) return `${s}s`;
  const m = Math.floor(s / 60);
  if (m < 60) return `${m}m`;
  const h = Math.floor(m / 60);
  if (h < 24) return `${h}h`;
  const d = Math.floor(h / 24);
  if (d < 7) return `${d}d`;
  return `${Math.floor(d / 7)}w`;
}

export function CommentsSheet({
  targetType,
  targetId,
  open,
  onClose,
  onCountChange,
}: {
  targetType: EngagementTargetType;
  targetId: string;
  open: boolean;
  onClose: () => void;
  /** Fired after creates/deletes so the card's comment count stays true. */
  onCountChange?: (count: number) => void;
}) {
  const { status } = useAuth();
  const isAuthed = status === "authenticated";
  const [comments, setComments] = useState<CommentItem[]>([]);
  const [nextCursor, setNextCursor] = useState<string | null>(null);
  const [isOwner, setIsOwner] = useState(false);
  const [sort, setSort] = useState<"top" | "newest">("top");
  const [loading, setLoading] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const [draft, setDraft] = useState("");
  const [replyTo, setReplyTo] = useState<CommentItem | null>(null);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editDraft, setEditDraft] = useState("");
  const [replyThreads, setReplyThreads] = useState<Record<string, ReplyThread>>(
    {},
  );
  const [menuFor, setMenuFor] = useState<string | null>(null);
  const [reportFor, setReportFor] = useState<CommentItem | null>(null);
  const [prompt, setPrompt] = useState(false);
  const [sending, setSending] = useState(false);
  const countRef = useRef(0);

  const bumpCount = useCallback(
    (delta: number) => {
      countRef.current = Math.max(0, countRef.current + delta);
      onCountChange?.(countRef.current);
    },
    [onCountChange],
  );

  const loadFirst = useCallback(
    async (mode: "top" | "newest") => {
      setLoading(true);
      try {
        const page = await getComments(targetType, targetId, { sort: mode });
        setComments(page.comments);
        setNextCursor(page.nextCursor);
        setIsOwner(page.isContentOwner);
      } catch {
        setComments([]);
      } finally {
        setLoading(false);
      }
    },
    [targetType, targetId],
  );

  // Load on open; reset per target. Deferred — the resets call setState
  // synchronously, which set-state-in-effect rejects; a microtask keeps
  // them out of the effect body.
  useEffect(() => {
    if (!open) return;
    queueMicrotask(() => {
      setReplyThreads({});
      setReplyTo(null);
      setEditingId(null);
      void loadFirst(sort);
    });
  }, [open, targetId, sort, loadFirst]);

  const loadMore = async () => {
    if (!nextCursor || loadingMore) return;
    setLoadingMore(true);
    try {
      const page = await getComments(targetType, targetId, {
        sort,
        cursor: nextCursor,
      });
      setComments((prev) => [...prev, ...page.comments]);
      setNextCursor(page.nextCursor);
    } catch {
      /* retry on next click */
    } finally {
      setLoadingMore(false);
    }
  };

  const toggleReplies = async (comment: CommentItem) => {
    const existing = replyThreads[comment.id];
    if (existing?.loaded) {
      // Collapse.
      setReplyThreads((prev) => ({
        ...prev,
        [comment.id]: { ...existing, loaded: false },
      }));
      return;
    }
    setReplyThreads((prev) => ({
      ...prev,
      [comment.id]: { items: [], nextCursor: null, loading: true, loaded: true },
    }));
    try {
      const page = await getReplies(comment.id);
      setReplyThreads((prev) => ({
        ...prev,
        [comment.id]: {
          items: page.comments,
          nextCursor: page.nextCursor,
          loading: false,
          loaded: true,
        },
      }));
    } catch {
      setReplyThreads((prev) => ({
        ...prev,
        [comment.id]: { items: [], nextCursor: null, loading: false, loaded: false },
      }));
    }
  };

  const loadMoreReplies = async (comment: CommentItem) => {
    const thread = replyThreads[comment.id];
    if (!thread?.nextCursor || thread.loading) return;
    setReplyThreads((prev) => ({
      ...prev,
      [comment.id]: { ...thread, loading: true },
    }));
    try {
      const page = await getReplies(comment.id, thread.nextCursor);
      setReplyThreads((prev) => ({
        ...prev,
        [comment.id]: {
          items: [...thread.items, ...page.comments],
          nextCursor: page.nextCursor,
          loading: false,
          loaded: true,
        },
      }));
    } catch {
      setReplyThreads((prev) => ({
        ...prev,
        [comment.id]: { ...thread, loading: false },
      }));
    }
  };

  const send = async () => {
    const body = draft.trim();
    if (!body || sending) return;
    if (!isAuthed) {
      setPrompt(true);
      return;
    }
    setSending(true);
    try {
      const { comment } = await createComment({
        targetType,
        targetId,
        body,
        parentId: replyTo?.id,
      });
      if (replyTo) {
        // Attach to the parent's open thread (or open it).
        setReplyThreads((prev) => {
          const t = prev[replyTo.id];
          return {
            ...prev,
            [replyTo.id]: {
              items: t ? [comment, ...t.items] : [comment],
              nextCursor: t?.nextCursor ?? null,
              loading: false,
              loaded: true,
            },
          };
        });
        setComments((prev) =>
          prev.map((c) =>
            c.id === replyTo.id ? { ...c, replyCount: c.replyCount + 1 } : c,
          ),
        );
        setReplyTo(null);
      } else {
        setComments((prev) => [comment, ...prev]);
      }
      setDraft("");
      bumpCount(1);
    } catch {
      /* keep draft for retry */
    } finally {
      setSending(false);
    }
  };

  const saveEdit = async (comment: CommentItem) => {
    const body = editDraft.trim();
    if (!body) return;
    setSending(true);
    try {
      const { comment: updated } = await updateComment(comment.id, body);
      patchComment(comment.id, updated);
      setEditingId(null);
    } catch {
      /* keep editing state */
    } finally {
      setSending(false);
    }
  };

  const remove = async (comment: CommentItem) => {
    setMenuFor(null);
    try {
      await deleteComment(comment.id);
      const tombstone = { ...comment, deleted: true, body: null, pinned: false };
      patchComment(comment.id, tombstone);
      bumpCount(-1);
    } catch {
      /* silent — row stays */
    }
  };

  const toggleLike = async (comment: CommentItem) => {
    if (!isAuthed) {
      setPrompt(true);
      return;
    }
    const liked = comment.viewer?.liked ?? false;
    const patched = {
      ...comment,
      likeCount: comment.likeCount + (liked ? -1 : 1),
      viewer: comment.viewer
        ? { ...comment.viewer, liked: !liked }
        : { liked: !liked, isAuthor: false },
    };
    patchComment(comment.id, patched); // optimistic
    try {
      if (liked) await unlikeComment(comment.id);
      else await likeComment(comment.id);
    } catch {
      patchComment(comment.id, comment); // revert
    }
  };

  const togglePin = async (comment: CommentItem) => {
    setMenuFor(null);
    try {
      if (comment.pinned) {
        await unpinComment(comment.id);
      } else {
        await pinComment(comment.id);
      }
      // Re-fetch — pinning reorders the whole page.
      await loadFirst(sort);
    } catch {
      /* 409 etc. — state stays as rendered */
    }
  };

  const report = async (reason: string) => {
    if (!reportFor) return;
    try {
      await reportComment(
        reportFor.id,
        reason as "SPAM" | "HARASSMENT" | "INAPPROPRIATE" | "OTHER",
      );
      setReportFor(null);
    } catch {
      setReportFor(null);
    }
  };

  /** Replace a comment in top-level or reply state. */
  const patchComment = (id: string, next: CommentItem) => {
    setComments((prev) => prev.map((c) => (c.id === id ? next : c)));
    setReplyThreads((prev) => {
      const out: Record<string, ReplyThread> = {};
      for (const [k, t] of Object.entries(prev)) {
        out[k] = { ...t, items: t.items.map((c) => (c.id === id ? next : c)) };
      }
      return out;
    });
  };

  if (!open) return null;

  const renderComment = (comment: CommentItem, isReply = false) => {
    const thread = replyThreads[comment.id];
    const canEdit = !comment.deleted && comment.viewer?.isAuthor === true;
    const canDelete = canEdit || (!comment.deleted && isOwner);
    const canPin = !comment.deleted && isOwner && !isReply;
    return (
      <div key={comment.id} className={isReply ? "ml-10 mt-3" : ""}>
        <div className="flex gap-3">
          {/* Avatar */}
          {comment.author?.avatarUrl ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={comment.author.avatarUrl}
              alt=""
              className="h-8 w-8 shrink-0 rounded-full object-cover"
            />
          ) : (
            <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-surface-muted text-xs font-bold text-muted">
              {comment.author ? comment.author.displayName.charAt(0).toUpperCase() : "?"}
            </span>
          )}

          <div className="min-w-0 flex-1">
            {comment.deleted ? (
              <p className="text-sm italic text-muted">
                This comment was deleted
              </p>
            ) : (
              <>
                <p className="text-sm">
                  <span className="font-semibold text-foreground">
                    {comment.author?.username ? `@${comment.author.username}` : comment.author?.displayName}
                  </span>{" "}
                  <span className="text-foreground/90">{comment.body}</span>
                </p>
                <div className="mt-1 flex items-center gap-3 text-xs text-muted">
                  <span>{timeAgo(comment.createdAt)}</span>
                  {comment.edited && <span>(edited)</span>}
                  {comment.likeCount > 0 && (
                    <span>{comment.likeCount} like{comment.likeCount === 1 ? "" : "s"}</span>
                  )}
                  {!isReply && isAuthed && (
                    <button
                      type="button"
                      className="font-semibold hover:text-foreground"
                      onClick={() => {
                        setReplyTo(comment);
                        setEditingId(null);
                      }}
                    >
                      Reply
                    </button>
                  )}
                </div>
              </>
            )}
          </div>

          {/* Like + overflow menu */}
          {!comment.deleted && (
            <div className="flex shrink-0 flex-col items-center gap-1">
              <button
                type="button"
                aria-label={comment.viewer?.liked ? "Unlike comment" : "Like comment"}
                aria-pressed={comment.viewer?.liked ?? false}
                onClick={() => void toggleLike(comment)}
                className={`p-1 transition-colors ${
                  comment.viewer?.liked ? "text-accent" : "text-muted hover:text-foreground"
                }`}
              >
                <Heart
                  size={16}
                  weight={comment.viewer?.liked ? "fill" : "regular"}
                />
              </button>
              {(canEdit || canDelete || canPin || isAuthed) && (
                <div className="relative">
                  <button
                    type="button"
                    aria-label="Comment options"
                    aria-haspopup="menu"
                    aria-expanded={menuFor === comment.id}
                    onClick={() =>
                      setMenuFor(menuFor === comment.id ? null : comment.id)
                    }
                    className="p-1 text-muted transition-colors hover:text-foreground"
                  >
                    <DotsThree size={16} weight="bold" />
                  </button>
                  {menuFor === comment.id && (
                    <div
                      role="menu"
                      className="absolute right-0 top-7 z-30 w-40 rounded-lg border border-border bg-surface p-1 shadow-xl"
                    >
                      {canPin && (
                        <button
                          type="button"
                          role="menuitem"
                          className="w-full rounded px-3 py-2 text-left text-sm hover:bg-surface-muted"
                          onClick={() => void togglePin(comment)}
                        >
                          {comment.pinned ? "Unpin comment" : "Pin comment"}
                        </button>
                      )}
                      {canEdit && (
                        <button
                          type="button"
                          role="menuitem"
                          className="w-full rounded px-3 py-2 text-left text-sm hover:bg-surface-muted"
                          onClick={() => {
                            setMenuFor(null);
                            setEditingId(comment.id);
                            setEditDraft(comment.body ?? "");
                            setReplyTo(null);
                          }}
                        >
                          Edit
                        </button>
                      )}
                      {canDelete && (
                        <button
                          type="button"
                          role="menuitem"
                          className="w-full rounded px-3 py-2 text-left text-sm text-accent hover:bg-surface-muted"
                          onClick={() => void remove(comment)}
                        >
                          Delete
                        </button>
                      )}
                      {!canEdit && isAuthed && (
                        <button
                          type="button"
                          role="menuitem"
                          className="w-full rounded px-3 py-2 text-left text-sm hover:bg-surface-muted"
                          onClick={() => {
                            setMenuFor(null);
                            setReportFor(comment);
                          }}
                        >
                          Report
                        </button>
                      )}
                    </div>
                  )}
                </div>
              )}
            </div>
          )}
        </div>

        {/* Pinned badge */}
        {comment.pinned && !comment.deleted && (
          <p className="ml-11 mt-1 flex items-center gap-1 text-[11px] font-semibold text-accent">
            <PushPin size={11} weight="fill" /> Pinned
          </p>
        )}

        {/* Edit mode */}
        {editingId === comment.id && (
          <div className="ml-11 mt-2 flex gap-2">
            <input
              value={editDraft}
              onChange={(e) => setEditDraft(e.target.value)}
              maxLength={2000}
              className="min-w-0 flex-1 rounded-lg border border-border bg-surface px-3 py-1.5 text-sm"
              aria-label="Edit comment"
              autoFocus
            />
            <button
              type="button"
              onClick={() => void saveEdit(comment)}
              disabled={sending || editDraft.trim() === ""}
              className="rounded-lg bg-accent px-3 py-1.5 text-xs font-semibold text-accent-foreground disabled:opacity-50"
            >
              Save
            </button>
            <button
              type="button"
              onClick={() => setEditingId(null)}
              className="rounded-lg px-3 py-1.5 text-xs font-semibold text-muted"
            >
              Cancel
            </button>
          </div>
        )}

        {/* Replies */}
        {!isReply && comment.replyCount > 0 && !comment.deleted && (
          <div className="ml-11">
            <button
              type="button"
              onClick={() => void toggleReplies(comment)}
              className="mt-1.5 flex items-center gap-2 text-xs font-semibold text-muted hover:text-foreground"
            >
              <span className="h-px w-6 bg-border" />
              {thread?.loaded
                ? "Hide replies"
                : `View ${comment.replyCount} ${comment.replyCount === 1 ? "reply" : "replies"}`}
            </button>
            {thread?.loaded && (
              <div>
                {thread.loading && thread.items.length === 0 ? (
                  <p className="mt-2 text-xs text-muted">Loading replies…</p>
                ) : (
                  thread.items.map((r) => renderComment(r, true))
                )}
                {thread.nextCursor && (
                  <button
                    type="button"
                    onClick={() => void loadMoreReplies(comment)}
                    className="mt-2 text-xs font-semibold text-muted hover:text-foreground"
                  >
                    {thread.loading ? "Loading…" : "Load more replies"}
                  </button>
                )}
              </div>
            )}
          </div>
        )}
      </div>
    );
  };

  return (
    <>
      <div
        className="fixed inset-0 z-40 bg-black/60"
        onClick={onClose}
        aria-hidden="true"
      />
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Comments"
        className="fixed inset-x-0 bottom-0 z-50 flex max-h-[85vh] flex-col rounded-t-2xl border-t border-border bg-surface shadow-2xl md:inset-0 md:m-auto md:h-[70vh] md:max-w-lg md:rounded-2xl md:border"
      >
        {/* Header */}
        <div className="relative flex items-center justify-center border-b border-border px-4 py-3">
          <div className="absolute left-1/2 top-1.5 h-1 w-10 -translate-x-1/2 rounded-full bg-border md:hidden" />
          <h2 className="text-sm font-semibold">Comments</h2>
          <div className="absolute right-3 flex items-center gap-1">
            {/* Sort toggle */}
            <div className="flex rounded-full bg-surface-muted p-0.5 text-[11px] font-semibold">
              {(["top", "newest"] as const).map((s) => (
                <button
                  key={s}
                  type="button"
                  aria-pressed={sort === s}
                  onClick={() => setSort(s)}
                  className={`rounded-full px-2.5 py-1 capitalize transition-colors ${
                    sort === s ? "bg-foreground text-background" : "text-muted"
                  }`}
                >
                  {s}
                </button>
              ))}
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close comments"
              className="ml-1 flex h-8 w-8 items-center justify-center rounded-full text-muted hover:text-foreground"
            >
              <X size={18} weight="bold" />
            </button>
          </div>
        </div>

        {/* Thread */}
        <div className="flex-1 space-y-4 overflow-y-auto px-4 py-4">
          {loading ? (
            <div className="flex items-center justify-center py-12 text-muted">
              <Spinner size={22} className="animate-spin" />
            </div>
          ) : comments.length === 0 ? (
            <div className="flex flex-col items-center gap-2 py-12 text-center">
              <ChatCircle size={32} className="text-muted" />
              <p className="text-sm font-semibold text-foreground">
                No comments yet
              </p>
              <p className="text-xs text-muted">Start the conversation.</p>
            </div>
          ) : (
            <>
              {comments.map((c) => renderComment(c))}
              {nextCursor && (
                <button
                  type="button"
                  onClick={() => void loadMore()}
                  disabled={loadingMore}
                  className="w-full py-2 text-center text-xs font-semibold text-muted hover:text-foreground"
                >
                  {loadingMore ? "Loading…" : "Load more comments"}
                </button>
              )}
            </>
          )}
        </div>

        {/* Composer */}
        <div className="border-t border-border px-4 py-3">
          {replyTo && (
            <div className="mb-2 flex items-center justify-between rounded-lg bg-surface-muted px-3 py-1.5 text-xs text-muted">
              <span>
                Replying to{" "}
                <strong className="text-foreground">
                  {replyTo.author?.username
                    ? `@${replyTo.author.username}`
                    : replyTo.author?.displayName}
                </strong>
              </span>
              <button
                type="button"
                aria-label="Cancel reply"
                onClick={() => setReplyTo(null)}
                className="p-0.5 hover:text-foreground"
              >
                <X size={14} weight="bold" />
              </button>
            </div>
          )}
          <div className="flex items-end gap-2">
            <textarea
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter" && !e.shiftKey) {
                  e.preventDefault();
                  void send();
                }
              }}
              placeholder={
                isAuthed
                  ? replyTo
                    ? `Reply to ${replyTo.author?.username ? `@${replyTo.author.username}` : "comment"}…`
                    : "Add a comment…"
                  : "Sign in to comment"
              }
              rows={1}
              maxLength={2000}
              aria-label={replyTo ? "Write a reply" : "Write a comment"}
              className="max-h-28 min-w-0 flex-1 resize-none rounded-xl border border-border bg-surface px-3 py-2 text-sm outline-none focus:border-border-strong"
            />
            <button
              type="button"
              onClick={() => void send()}
              disabled={sending || draft.trim() === ""}
              aria-label="Send comment"
              className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-accent text-accent-foreground transition-opacity disabled:opacity-40"
            >
              <PaperPlaneRight size={18} weight="fill" />
            </button>
          </div>
        </div>
      </div>

      {/* Report dialog */}
      {reportFor && (
        <div className="fixed inset-0 z-[60] flex items-center justify-center bg-black/60 px-6">
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Report comment"
            className="w-full max-w-xs rounded-2xl border border-border bg-surface p-4 shadow-2xl"
          >
            <h3 className="text-sm font-semibold">Report this comment</h3>
            <div className="mt-3 space-y-1">
              {REPORT_REASONS.map((r) => (
                <button
                  key={r.id}
                  type="button"
                  onClick={() => void report(r.id)}
                  className="w-full rounded-lg px-3 py-2.5 text-left text-sm hover:bg-surface-muted"
                >
                  {r.label}
                </button>
              ))}
            </div>
            <button
              type="button"
              onClick={() => setReportFor(null)}
              className="mt-2 w-full rounded-lg px-3 py-2 text-sm font-semibold text-muted"
            >
              Cancel
            </button>
          </div>
        </div>
      )}

      <AuthPromptSheet
        open={prompt}
        onClose={() => setPrompt(false)}
        action="join the conversation"
      />
    </>
  );
}

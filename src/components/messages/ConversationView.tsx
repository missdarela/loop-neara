"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import {
  ArrowLeft,
  ChatCircle,
  DotsThree,
  PaperPlaneRight,
  Storefront,
  Tag,
} from "@phosphor-icons/react";
import { ApiError } from "@/lib/api";
import {
  blockUser,
  getConversation,
  listMessages,
  markConversationRead,
  reportConversation,
  sendMessage,
  type ChatMessage,
  type ConversationDetail,
} from "@/lib/messages-api";
import { usePolling } from "@/lib/use-polling";
import { useAuth } from "@/components/auth/AuthContext";
import { ReportDialog } from "@/components/safety/ReportDialog";

const POLL_MS = 5_000;

function displayName(user: ConversationDetail["otherUser"]): string {
  if (!user) return "Conversation";
  return (
    user.displayName ??
    [user.firstName, user.lastName].filter(Boolean).join(" ") ??
    user.username ??
    "User"
  );
}

function formatTime(iso: string): string {
  return new Date(iso).toLocaleTimeString([], {
    hour: "2-digit",
    minute: "2-digit",
  });
}

function formatDay(iso: string): string {
  const d = new Date(iso);
  const today = new Date();
  const yesterday = new Date(today);
  yesterday.setDate(today.getDate() - 1);
  if (d.toDateString() === today.toDateString()) return "Today";
  if (d.toDateString() === yesterday.toDateString()) return "Yesterday";
  return d.toLocaleDateString([], { day: "numeric", month: "short", year: "numeric" });
}

/**
 * /messages/[conversationId] — single conversation thread.
 * Polls for new messages every ~5s while visible; pauses when hidden.
 */
export function ConversationView({ conversationId }: { conversationId: string }) {
  const { user } = useAuth();
  const [detail, setDetail] = useState<ConversationDetail | null>(null);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [nextCursor, setNextCursor] = useState<string | null>(null);
  const [loadingOlder, setLoadingOlder] = useState(false);
  const [draft, setDraft] = useState("");
  const [sending, setSending] = useState(false);
  const [sendError, setSendError] = useState<string | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [menuOpen, setMenuOpen] = useState(false);
  const [reportOpen, setReportOpen] = useState(false);
  const [blocked, setBlocked] = useState(false);
  const bottomRef = useRef<HTMLDivElement>(null);
  const listRef = useRef<HTMLDivElement>(null);
  const stickToBottom = useRef(true);

  const myId = user?.id ?? null;

  // ── Initial load + polling refresh ──────────────────────────────
  const refreshLatest = useCallback(async () => {
    try {
      const page = await listMessages(conversationId);
      setMessages((prev) => {
        // Merge: keep older pages, replace/append the newest page.
        const seen = new Set(page.messages.map((m) => m.id));
        const older = prev.filter((m) => !seen.has(m.id));
        return [...older, ...page.messages].sort(
          (a, b) => new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime(),
        );
      });
      setNextCursor((prev) => prev ?? page.nextCursor);
      setLoadError(null);
      // Mark read whenever fresh messages arrive.
      void markConversationRead(conversationId).catch(() => {});
    } catch {
      setLoadError("Couldn't refresh messages.");
    }
  }, [conversationId]);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const [{ conversation }, page] = await Promise.all([
          getConversation(conversationId),
          listMessages(conversationId),
        ]);
        if (cancelled) return;
        setDetail(conversation);
        setMessages(page.messages);
        setNextCursor(page.nextCursor);
        void markConversationRead(conversationId).catch(() => {});
      } catch (err) {
        if (cancelled) return;
        if (err instanceof ApiError && err.status === 404) {
          setLoadError("Conversation not found.");
        } else {
          setLoadError("Couldn't load this conversation.");
        }
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [conversationId]);

  usePolling(refreshLatest, POLL_MS);

  // Scroll handling: stick to bottom unless the user scrolled up.
  useEffect(() => {
    const el = listRef.current;
    if (!el) return;
    const onScroll = () => {
      stickToBottom.current =
        el.scrollHeight - el.scrollTop - el.clientHeight < 80;
    };
    el.addEventListener("scroll", onScroll, { passive: true });
    return () => el.removeEventListener("scroll", onScroll);
  }, []);

  useEffect(() => {
    if (stickToBottom.current) {
      bottomRef.current?.scrollIntoView({ block: "end" });
    }
  }, [messages.length]);

  // ── Actions ─────────────────────────────────────────────────────
  const loadOlder = useCallback(async () => {
    if (!nextCursor || loadingOlder) return;
    setLoadingOlder(true);
    try {
      const page = await listMessages(conversationId, nextCursor);
      setMessages((prev) => {
        const seen = new Set(prev.map((m) => m.id));
        const fresh = page.messages.filter((m) => !seen.has(m.id));
        return [...fresh, ...prev].sort(
          (a, b) => new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime(),
        );
      });
      setNextCursor(page.nextCursor);
    } catch {
      // ignore — user can retry
    } finally {
      setLoadingOlder(false);
    }
  }, [conversationId, nextCursor, loadingOlder]);

  const handleSend = useCallback(async () => {
    const content = draft.trim();
    if (!content || sending || blocked) return;
    setSending(true);
    setSendError(null);
    try {
      const { message } = await sendMessage(conversationId, content, {
        storeId: detail?.store?.id,
        listingId: detail?.listing?.id,
      });
      setMessages((prev) =>
        prev.some((m) => m.id === message.id) ? prev : [...prev, message],
      );
      setDraft("");
      stickToBottom.current = true;
    } catch (err) {
      if (err instanceof ApiError && err.status === 403) {
        setBlocked(true);
        setSendError("Messaging is unavailable for this conversation.");
      } else {
        setSendError(err instanceof Error ? err.message : "Couldn't send.");
      }
    } finally {
      setSending(false);
    }
  }, [draft, sending, blocked, conversationId, detail]);

  const handleReport = useCallback(() => {
    setMenuOpen(false);
    setReportOpen(true);
  }, []);

  const handleBlock = useCallback(async () => {
    setMenuOpen(false);
    const otherId = detail?.otherUser?.id;
    if (!otherId) return;
    if (!window.confirm("Block this user? You won't be able to message each other.")) return;
    try {
      await blockUser(otherId);
      setBlocked(true);
    } catch (err) {
      alert(err instanceof Error ? err.message : "Couldn't block user.");
    }
  }, [detail]);

  // ── Render ──────────────────────────────────────────────────────
  if (loadError && !detail) {
    return (
      <div className="mx-auto flex min-h-[60vh] w-full max-w-2xl flex-col items-center justify-center px-4 text-center">
        <ChatCircle size={40} className="mb-3 text-muted" />
        <p className="text-muted">{loadError}</p>
        <Link href="/messages" className="mt-4 text-sm font-semibold text-foreground underline">
          Back to messages
        </Link>
      </div>
    );
  }

  if (!detail) {
    return (
      <div className="mx-auto w-full max-w-2xl px-4 py-6">
        <div className="h-14 animate-pulse rounded-2xl bg-surface-muted" />
        <div className="mt-4 space-y-3">
          {[0, 1, 2, 3].map((i) => (
            <div key={i} className="h-12 animate-pulse rounded-2xl bg-surface-muted" />
          ))}
        </div>
      </div>
    );
  }

  const name = displayName(detail.otherUser);
  const contextHref = detail.listing?.slug
    ? `/listings/${detail.listing.slug}`
    : detail.store?.slug
      ? `/stores/${detail.store.slug}`
      : null;
  const contextLabel = detail.listing?.title ?? detail.store?.name ?? null;

  return (
    <div className="mx-auto flex h-[calc(100dvh-4rem)] w-full max-w-2xl flex-col">
      {/* Header */}
      <div className="flex items-center gap-3 border-b border-border bg-surface px-4 py-3">
        <Link
          href="/messages"
          className="rounded-full p-2 text-muted hover:bg-surface-muted"
          aria-label="Back to messages"
        >
          <ArrowLeft size={20} />
        </Link>
        <div className="flex h-10 w-10 items-center justify-center overflow-hidden rounded-full bg-surface-muted text-muted">
          {detail.otherUser?.avatarUrl ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={detail.otherUser.avatarUrl}
              alt={name}
              className="h-full w-full object-cover"
            />
          ) : (
            <ChatCircle size={18} />
          )}
        </div>
        <div className="min-w-0 flex-1">
          <p className="truncate text-sm font-semibold text-foreground">{name}</p>
          {contextLabel && contextHref ? (
            <Link
              href={contextHref}
              className="mt-0.5 flex items-center gap-1 truncate text-xs text-muted hover:text-muted"
            >
              {detail.listing ? <Tag size={12} /> : <Storefront size={12} />}
              {contextLabel}
            </Link>
          ) : null}
        </div>
        <div className="relative">
          <button
            onClick={() => setMenuOpen((v) => !v)}
            className="rounded-full p-2 text-muted hover:bg-surface-muted"
            aria-label="Conversation options"
          >
            <DotsThree size={20} weight="bold" />
          </button>
          {menuOpen && (
            <div className="absolute right-0 top-11 z-20 w-44 overflow-hidden rounded-xl border border-border bg-surface shadow-lg">
              <button
                onClick={handleReport}
                className="block w-full px-4 py-2.5 text-left text-sm text-foreground hover:bg-surface-muted"
              >
                Report conversation
              </button>
              <button
                onClick={handleBlock}
                className="block w-full px-4 py-2.5 text-left text-sm text-danger hover:bg-danger/10"
              >
                Block user
              </button>
            </div>
          )}
        </div>
      </div>

      <ReportDialog
        open={reportOpen}
        onClose={() => setReportOpen(false)}
        targetLabel="this conversation"
        heading="Report conversation"
        onSubmit={(reason, details) =>
          reportConversation(conversationId, reason, details)
        }
      />

      {/* Messages */}
      <div ref={listRef} className="flex-1 overflow-y-auto px-4 py-4">
        {nextCursor && (
          <div className="mb-3 flex justify-center">
            <button
              onClick={loadOlder}
              disabled={loadingOlder}
              className="rounded-full border border-border bg-surface px-4 py-1.5 text-xs font-medium text-muted hover:bg-surface-muted disabled:opacity-50"
            >
              {loadingOlder ? "Loading…" : "Load earlier messages"}
            </button>
          </div>
        )}
        {messages.length === 0 ? (
          <div className="flex h-full flex-col items-center justify-center text-center">
            <ChatCircle size={36} className="mb-2 text-muted" />
            <p className="text-sm text-muted">
              No messages yet. Say hello.
            </p>
          </div>
        ) : (
          <div className="space-y-1">
            {messages.map((m, i) => {
              const mine = m.senderId === myId;
              const prev = messages[i - 1];
              const showDay =
                !prev ||
                formatDay(prev.createdAt) !== formatDay(m.createdAt);
              return (
                <div key={m.id}>
                  {showDay && (
                    <p className="my-3 text-center text-xs font-medium text-muted">
                      {formatDay(m.createdAt)}
                    </p>
                  )}
                  <div className={`flex ${mine ? "justify-end" : "justify-start"}`}>
                    <div
                      className={`max-w-[75%] rounded-2xl px-3.5 py-2 text-sm ${
                        mine
                          ? "rounded-br-md bg-accent text-accent-foreground"
                          : "rounded-bl-md bg-surface-muted text-foreground"
                      }`}
                    >
                      <p className="whitespace-pre-wrap break-words">{m.content}</p>
                      <p
                        className={`mt-0.5 text-right text-[10px] ${
                          mine ? "text-accent-foreground/70" : "text-muted"
                        }`}
                      >
                        {formatTime(m.createdAt)}
                      </p>
                    </div>
                  </div>
                </div>
              );
            })}
            <div ref={bottomRef} />
          </div>
        )}
        {loadError && (
          <p className="mt-2 text-center text-xs text-muted">{loadError}</p>
        )}
      </div>

      {/* Composer */}
      <div className="border-t border-border bg-surface px-4 py-3">
        {blocked ? (
          <p className="py-2 text-center text-sm text-muted">
            Messaging is unavailable for this conversation.
          </p>
        ) : (
          <div className="flex items-end gap-2">
            <textarea
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter" && !e.shiftKey) {
                  e.preventDefault();
                  void handleSend();
                }
              }}
              placeholder="Type a message…"
              rows={1}
              maxLength={2000}
              className="max-h-32 flex-1 resize-none rounded-2xl border border-border bg-surface-muted px-4 py-2.5 text-sm text-foreground placeholder:text-muted focus:border-border-strong focus:outline-none"
            />
            <button
              onClick={() => void handleSend()}
              disabled={!draft.trim() || sending}
              className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-accent text-accent-foreground transition hover:bg-accent-hover disabled:opacity-40"
              aria-label="Send message"
            >
              <PaperPlaneRight size={18} />
            </button>
          </div>
        )}
        {sendError && (
          <p className="mt-1.5 text-xs text-danger">{sendError}</p>
        )}
      </div>
    </div>
  );
}

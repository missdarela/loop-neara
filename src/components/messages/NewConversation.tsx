"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { ChatCircle } from "@phosphor-icons/react";
import { ApiError } from "@/lib/api";
import { startConversation } from "@/lib/messages-api";

/**
 * /messages/new?storeId=…&listingId=… — resolves (or creates) the direct
 * conversation with the store's vendor, then redirects into it.
 * The backend dedupes by user pair, so revisiting this URL is safe.
 */
export function NewConversation() {
  const router = useRouter();
  const params = useSearchParams();
  const [error, setError] = useState<string | null>(null);
  const started = useRef(false);

  useEffect(() => {
    if (started.current) return;
    started.current = true;

    const storeId = params.get("storeId") ?? undefined;
    const listingId = params.get("listingId") ?? undefined;

    if (!storeId && !listingId) {
      const id = window.setTimeout(
        () => setError("Missing store or listing context."),
        0,
      );
      return () => window.clearTimeout(id);
    }

    startConversation({ storeId, listingId })
      .then(({ conversation }) => {
        router.replace(`/messages/${conversation.id}`);
      })
      .catch((err) => {
        if (err instanceof ApiError) {
          setError(err.message);
        } else {
          setError("Couldn't start the conversation. Try again.");
        }
      });
  }, [params, router]);

  if (error) {
    return (
      <div className="w-full max-w-sm rounded-3xl border border-border bg-surface p-8 text-center">
        <ChatCircle size={36} className="mx-auto mb-3 text-muted" />
        <p className="text-sm text-muted">{error}</p>
        <Link
          href="/messages"
          className="mt-4 inline-block text-sm font-semibold text-foreground underline"
        >
          Go to messages
        </Link>
      </div>
    );
  }

  return (
    <div className="flex flex-col items-center gap-3 text-muted">
      <div className="h-10 w-10 animate-spin rounded-full border-2 border-border-strong border-t-accent" />
      <p className="text-sm">Opening conversation…</p>
    </div>
  );
}

"use client";

/**
 * Shared review widgets — star display, accessible star picker, and the
 * create/edit form used by the store page, the account reviews page,
 * and the vendor dashboard preview.
 */

import { useState } from "react";
import { Star } from "@phosphor-icons/react";
import { ApiError } from "@/lib/api";

export function Stars({
  rating,
  size = 14,
}: {
  rating: number;
  size?: number;
}) {
  return (
    <span
      className="inline-flex items-center gap-0.5"
      role="img"
      aria-label={`${rating} out of 5 stars`}
    >
      {[1, 2, 3, 4, 5].map((n) => (
        <Star
          key={n}
          size={size}
          weight={n <= rating ? "fill" : "regular"}
          className={n <= rating ? "text-accent" : "text-muted"}
          aria-hidden="true"
        />
      ))}
    </span>
  );
}

export function StarPicker({
  value,
  onChange,
}: {
  value: number;
  onChange: (v: number) => void;
}) {
  const labels = ["Very poor", "Poor", "Average", "Good", "Excellent"];
  return (
    <div className="flex items-center gap-1" role="radiogroup" aria-label="Your rating">
      {[1, 2, 3, 4, 5].map((n) => (
        <button
          key={n}
          type="button"
          role="radio"
          aria-checked={value === n}
          aria-label={`${n} star${n === 1 ? "" : "s"} — ${labels[n - 1]}`}
          onClick={() => onChange(n)}
          className="rounded p-1 transition-transform hover:scale-110 focus:outline-none focus-visible:ring-2 focus-visible:ring-accent"
        >
          <Star
            size={24}
            weight={n <= value ? "fill" : "regular"}
            className={n <= value ? "text-accent" : "text-muted"}
            aria-hidden="true"
          />
        </button>
      ))}
    </div>
  );
}

/** Write/edit form — validation and error states included. */
export function ReviewForm({
  initialRating = 0,
  initialTitle = "",
  initialBody = "",
  submitLabel,
  onSubmit,
  onCancel,
}: {
  initialRating?: number;
  initialTitle?: string;
  initialBody?: string;
  submitLabel: string;
  onSubmit: (v: { rating: number; title: string; body: string }) => Promise<void>;
  onCancel: () => void;
}) {
  const [rating, setRating] = useState(initialRating);
  const [title, setTitle] = useState(initialTitle);
  const [body, setBody] = useState(initialBody);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const submit = async () => {
    if (rating < 1 || rating > 5) {
      setError("Choose a star rating first.");
      return;
    }
    setBusy(true);
    setError(null);
    try {
      await onSubmit({ rating, title, body });
    } catch (e) {
      setError(
        e instanceof ApiError
          ? e.message
          : "Could not save the review — try again.",
      );
      setBusy(false);
    }
  };

  return (
    <div className="mt-3 space-y-3 rounded-lg border border-border bg-surface-muted p-3">
      <StarPicker value={rating} onChange={setRating} />
      <input
        type="text"
        value={title}
        onChange={(e) => setTitle(e.target.value)}
        maxLength={120}
        placeholder="Title (optional)"
        className="w-full rounded-md border border-border bg-background px-3 py-2 text-sm text-foreground placeholder:text-muted focus:border-accent focus:outline-none"
      />
      <textarea
        value={body}
        onChange={(e) => setBody(e.target.value)}
        maxLength={5000}
        rows={3}
        placeholder="Tell other shoppers about your experience (optional)"
        className="w-full resize-none rounded-md border border-border bg-background px-3 py-2 text-sm text-foreground placeholder:text-muted focus:border-accent focus:outline-none"
      />
      {error && <p className="text-xs text-danger">{error}</p>}
      <div className="flex gap-2">
        <button
          type="button"
          onClick={() => void submit()}
          disabled={busy}
          className="rounded-md bg-accent px-4 py-1.5 text-sm font-semibold text-accent-foreground transition-colors hover:bg-accent-hover disabled:opacity-60"
        >
          {busy ? "Saving…" : submitLabel}
        </button>
        <button
          type="button"
          onClick={onCancel}
          disabled={busy}
          className="rounded-md px-3 py-1.5 text-sm text-muted transition-colors hover:text-foreground"
        >
          Cancel
        </button>
      </div>
    </div>
  );
}

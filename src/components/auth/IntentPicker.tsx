"use client";

/**
 * Shared step-2 intent picker — "What are you here to do?"
 * Used by email/password signup and the Google signup continuation.
 * Intent steers onboarding only; it never restricts account access.
 */

import { Check, ShoppingBag, Storefront } from "@phosphor-icons/react";
import type { PrimaryIntent } from "@/types/auth";

export const INTENT_OPTIONS: {
  value: PrimaryIntent;
  title: string;
  description: string;
  Icon: typeof ShoppingBag;
}[] = [
  {
    value: "SHOPPER",
    title: "Find products & services",
    description: "Discover what you need from people nearby.",
    Icon: ShoppingBag,
  },
  {
    value: "SELLER",
    title: "Sell products & services",
    description: "Reach people looking for what you offer.",
    Icon: Storefront,
  },
];

export function IntentPicker({
  value,
  onChange,
  disabled,
}: {
  value: PrimaryIntent | null;
  onChange: (intent: PrimaryIntent) => void;
  disabled?: boolean;
}) {
  return (
    <div
      role="radiogroup"
      aria-label="What are you here to do?"
      aria-required="true"
      className="flex flex-col gap-3"
    >
      {INTENT_OPTIONS.map(({ value: option, title, description, Icon }) => {
        const selected = value === option;
        return (
          <button
            key={option}
            type="button"
            role="radio"
            aria-checked={selected}
            onClick={() => onChange(option)}
            disabled={disabled}
            className={`flex items-center gap-4 rounded-2xl border p-4 text-left transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent disabled:cursor-not-allowed disabled:opacity-60 ${
              selected
                ? "border-accent bg-accent-soft"
                : "border-border bg-surface-muted hover:border-border-strong"
            }`}
          >
            <span
              aria-hidden="true"
              className={`flex h-12 w-12 shrink-0 items-center justify-center rounded-xl ${
                selected ? "bg-accent/15 text-accent" : "bg-surface text-muted"
              }`}
            >
              <Icon size={24} weight="duotone" />
            </span>
            <span className="flex-1">
              <span className="block text-sm font-semibold">{title}</span>
              <span className="mt-0.5 block text-xs text-muted">
                {description}
              </span>
            </span>
            <span
              aria-hidden="true"
              className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-full border-2 transition-colors ${
                selected
                  ? "border-accent bg-accent text-accent-foreground"
                  : "border-border-strong text-transparent"
              }`}
            >
              <Check size={12} weight="bold" />
            </span>
            {selected && <span className="sr-only">Selected</span>}
          </button>
        );
      })}
    </div>
  );
}

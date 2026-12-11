"use client";

/**
 * Save/bookmark toggle — private to the user. Anonymous visitors get
 * the auth prompt. Optimistic toggle with revert on failure.
 */

import { useState } from "react";
import { BookmarkSimple } from "@phosphor-icons/react";
import { motion, useReducedMotion } from "motion/react";
import { useAuth } from "@/components/auth/AuthContext";
import { AuthPromptSheet } from "@/components/auth/AuthPromptSheet";
import {
  saveItem,
  unsaveItem,
  type EngagementTargetType,
} from "@/lib/engagement-api";

export function SaveButton({
  targetType,
  targetId,
  saved,
  onChange,
  variant = "row",
}: {
  targetType: EngagementTargetType;
  targetId: string;
  saved: boolean;
  onChange: (saved: boolean) => void;
  variant?: "row" | "rail";
}) {
  const { status } = useAuth();
  const reducedMotion = useReducedMotion();
  const [busy, setBusy] = useState(false);
  const [prompt, setPrompt] = useState(false);
  const [nonce, setNonce] = useState(0);

  const toggle = async () => {
    if (status !== "authenticated") {
      setPrompt(true);
      return;
    }
    if (busy) return;
    setBusy(true);
    const next = !saved;
    onChange(next); // optimistic
    try {
      if (next) {
        await saveItem(targetType, targetId);
        setNonce((n) => n + 1);
      } else {
        await unsaveItem(targetType, targetId);
      }
    } catch {
      onChange(!next); // revert
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <button
        type="button"
        onClick={toggle}
        disabled={busy}
        aria-label={saved ? "Remove from saved" : "Save"}
        aria-pressed={saved}
        className={`flex flex-col items-center gap-1 transition-opacity hover:opacity-80 disabled:opacity-60 ${
          variant === "rail" ? "text-white" : "text-foreground"
        }`}
      >
        <motion.span
          key={nonce}
          animate={
            !reducedMotion && nonce > 0 ? { scale: [1, 1.3, 1] } : undefined
          }
          transition={{ duration: 0.3 }}
          className="inline-block"
        >
          <BookmarkSimple
            size={26}
            weight={saved ? "fill" : "regular"}
            className={saved ? "text-accent" : undefined}
          />
        </motion.span>
        <span className="text-[11px] font-medium">
          {saved ? "Saved" : "Save"}
        </span>
      </button>
      <AuthPromptSheet
        open={prompt}
        onClose={() => setPrompt(false)}
        action="save items"
      />
    </>
  );
}

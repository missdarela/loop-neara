"use client";

/**
 * FYND reaction button + picker — one reusable component for both
 * creator posts and vendor listings.
 *
 * - Tap the button: opens the five-reaction picker popover.
 * - Pick a reaction: applies it (replaces any previous one).
 * - Tap the currently-selected reaction inside the picker: removes it.
 * - Anonymous users get the auth prompt sheet instead.
 *
 * Animations use motion/react: heart pop + floating hearts (Love),
 * cart bounce + sparkles (Buying), flame flicker + sparks (Fire),
 * playful tilt + sparkle (Slay), stamp scale (Perfect). All skipped
 * under prefers-reduced-motion.
 */

import { useEffect, useRef, useState } from "react";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { Heart } from "@phosphor-icons/react";
import { useAuth } from "@/components/auth/AuthContext";
import { AuthPromptSheet } from "@/components/auth/AuthPromptSheet";
import {
  REACTIONS,
  reactionEmoji,
  removeReaction,
  setReaction,
  type EngagementSummary,
  type EngagementTargetType,
  type ReactionType,
} from "@/lib/engagement-api";

/** Per-reaction play animation for the button's emoji after applying. */
const REACTION_ANIMATION: Record<
  ReactionType,
  { scale?: number[]; rotate?: number[]; y?: number[] }
> = {
  LOVE: { scale: [1, 1.5, 0.92, 1.12, 1] }, // heart pop
  BUYING: { y: [0, -8, 0, -4, 0] }, // cart bounce
  FIRE: { rotate: [-8, 8, -5, 5, 0], scale: [1, 1.2, 1.05, 1.12, 1] }, // flicker
  SLAY: { rotate: [-14, 10, -6, 0] }, // playful tilt
  PERFECT: { scale: [1.6, 0.95, 1] }, // stamp
};

/** Floating particle glyphs per reaction (rendered above the button). */
const REACTION_PARTICLES: Record<ReactionType, string[]> = {
  LOVE: ["💖", "💖", "💖"],
  BUYING: ["✨", "✨"],
  FIRE: ["✦", "✦", "✦"],
  SLAY: ["✨", "✨"],
  PERFECT: ["💯"],
};

export function ReactionButton({
  targetType,
  targetId,
  reaction,
  total,
  onApplied,
  variant = "row",
}: {
  targetType: EngagementTargetType;
  targetId: string;
  /** The viewer's current reaction, or null. */
  reaction: ReactionType | null;
  /** Total reactions on the item — displayed beside the button. */
  total: number;
  /** Called after a successful mutation with the server summary. */
  onApplied: (summary: EngagementSummary) => void;
  /** "rail" = vertical overlay styling for the snap feed. */
  variant?: "row" | "rail";
}) {
  const { status } = useAuth();
  const reducedMotion = useReducedMotion();
  const [open, setOpen] = useState(false);
  const [prompt, setPrompt] = useState(false);
  const [busy, setBusy] = useState(false);
  // Synchronous re-entry guard — `busy` is render-time state, so two
  // same-frame taps could both pass the check and race their requests.
  const busyRef = useRef(false);
  const [nonce, setNonce] = useState(0); // re-triggers the play animation
  // Floating meaning label — one per applied reaction, keyed by sequence
  // so rapid repeats restart cleanly instead of stacking.
  const [meaning, setMeaning] = useState<{ id: number; text: string } | null>(
    null,
  );
  const meaningSeq = useRef(0);
  // Picker horizontal alignment — clamped at open time so the menu never
  // overflows the viewport when the button sits near a screen edge.
  const [menuAlign, setMenuAlign] = useState<"left" | "center" | "right">(
    "center",
  );
  const rootRef = useRef<HTMLDivElement>(null);

  // Close the picker on outside pointer / Escape.
  useEffect(() => {
    if (!open) return;
    const onPointerDown = (e: PointerEvent) => {
      if (rootRef.current && !rootRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    const onKey = (e: globalThis.KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    document.addEventListener("pointerdown", onPointerDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("pointerdown", onPointerDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  const apply = async (type: ReactionType) => {
    if (busyRef.current) return;
    busyRef.current = true;
    setBusy(true);
    setOpen(false);
    try {
      const summary =
        reaction === type
          ? await removeReaction(targetType, targetId)
          : await setReaction(targetType, targetId, type);
      onApplied(summary);
      const applied = summary.viewer?.reaction;
      if (applied) {
        setNonce((n) => n + 1);
        const label = REACTIONS.find((r) => r.type === applied)?.label;
        if (label) setMeaning({ id: ++meaningSeq.current, text: label });
      }
    } catch {
      /* transient failure — state reconciles from props */
    } finally {
      busyRef.current = false;
      setBusy(false);
    }
  };

  const onMainClick = () => {
    if (status === "loading") return; // auth still resolving — wait it out
    if (status !== "authenticated") {
      setPrompt(true);
      return;
    }
    if (!open && rootRef.current) {
      const rect = rootRef.current.getBoundingClientRect();
      const center = rect.left + rect.width / 2;
      const halfMenu = 120; // picker ≈240px: 5×~36px items + gaps + padding
      if (center - halfMenu < 8) setMenuAlign("left");
      else if (center + halfMenu > window.innerWidth - 8)
        setMenuAlign("right");
      else setMenuAlign("center");
    }
    setOpen((o) => !o);
  };

  const active = reaction !== null;
  const particles = reaction ? REACTION_PARTICLES[reaction] : [];

  return (
    <div ref={rootRef} className="relative">
      <button
        type="button"
        onClick={onMainClick}
        disabled={busy}
        aria-label={active ? "Change reaction" : "React"}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-pressed={active}
        className={`flex flex-col items-center gap-1 transition-opacity hover:opacity-80 disabled:opacity-60 ${
          variant === "rail" ? "text-white" : "text-foreground"
        }`}
      >
        <span className="relative">
          {active ? (
            <motion.span
              key={`${reaction}-${nonce}`}
              initial={false}
              animate={reducedMotion ? undefined : REACTION_ANIMATION[reaction]}
              transition={{ duration: 0.45, ease: "easeOut" }}
              className="inline-block text-[22px] leading-none"
            >
              {reactionEmoji(reaction)}
            </motion.span>
          ) : (
            <Heart size={26} />
          )}

          {/* Floating meaning label — text only, after a successful
              add/change. Never on removal or failure; skipped entirely
              under prefers-reduced-motion. */}
          {meaning && !reducedMotion && (
            <motion.span
              key={meaning.id}
              aria-hidden="true"
              data-floating-meaning
              initial={{ opacity: 0, y: 6, scale: 1 }}
              animate={{ opacity: [0, 1, 1, 0], y: -36, scale: 0.82 }}
              transition={{
                duration: 0.9,
                ease: "easeOut",
                times: [0, 0.18, 0.7, 1],
              }}
              onAnimationComplete={() =>
                setMeaning((m) => (m?.id === meaning.id ? null : m))
              }
              className="pointer-events-none absolute left-1/2 top-0 z-30 -translate-x-1/2 whitespace-nowrap rounded-full border border-border bg-surface px-2 py-0.5 text-[11px] font-semibold text-foreground shadow-md"
            >
              {meaning.text}
            </motion.span>
          )}

          {/* Floating particles on apply — skipped for reduced motion. */}
          <AnimatePresence>
            {active && !reducedMotion && nonce > 0 && (
              <motion.span key={nonce} className="pointer-events-none absolute inset-0">
                {particles.map((glyph, i) => (
                  <motion.span
                    key={`${nonce}-${i}`}
                    initial={{ opacity: 0, y: 4, x: 0, scale: 0.4 }}
                    animate={{
                      opacity: [0, 1, 0],
                      y: -28 - i * 10,
                      x: (i - (particles.length - 1) / 2) * 14,
                      scale: 1,
                    }}
                    transition={{ duration: 0.5, delay: i * 0.05, ease: "easeOut" }}
                    className="absolute left-1/2 top-0 text-sm"
                  >
                    {glyph}
                  </motion.span>
                ))}
              </motion.span>
            )}
          </AnimatePresence>
        </span>
        <span className="text-[11px] font-medium tabular-nums">
          {total > 0 ? total : "React"}
        </span>
      </button>

      {/* Picker — five reactions, spec order. Pops upward from the button. */}
      {open && (
        <div
          role="menu"
          aria-label="Choose a reaction"
          className={`absolute bottom-full z-30 mb-2 rounded-full border border-border bg-surface px-2 py-1.5 shadow-xl ${
            menuAlign === "left"
              ? "left-0"
              : menuAlign === "right"
                ? "right-0"
                : "left-1/2 -translate-x-1/2"
          }`}
        >
          <div className="flex items-center gap-1">
            {REACTIONS.map((r) => {
              const selected = reaction === r.type;
              return (
                <button
                  key={r.type}
                  type="button"
                  role="menuitem"
                  title={r.label}
                  aria-label={`${r.label}${selected ? ", selected. Tap to remove" : ""}`}
                  onClick={() => void apply(r.type)}
                  disabled={busy}
                  className={`rounded-full p-1.5 text-xl leading-none transition-transform hover:scale-125 focus-visible:scale-125 focus-visible:outline-2 focus-visible:outline-accent ${
                    selected ? "bg-accent-soft ring-1 ring-accent" : ""
                  }`}
                >
                  {r.emoji}
                </button>
              );
            })}
          </div>
          {/* Labels row — only the hovered/selected one is announced via title;
              keep the visual hint minimal. */}
          <p className="mt-1 text-center text-[10px] font-medium text-muted">
            {reaction
              ? `${REACTIONS.find((r) => r.type === reaction)?.label}. Tap to remove`
              : "Tap a reaction"}
          </p>
        </div>
      )}

      <AuthPromptSheet
        open={prompt}
        onClose={() => setPrompt(false)}
        action="react to posts and listings"
      />
    </div>
  );
}

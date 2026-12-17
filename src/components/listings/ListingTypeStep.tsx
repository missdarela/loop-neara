"use client";

/**
 * Create Listing — Screen 1: "What are you offering?"
 * The vendor picks PRODUCT or SERVICE on a card pair rendered as a
 * radiogroup (single select, arrow-key navigation, roving tabindex).
 * The selection seeds the wizard draft (`type` maps 1:1 to the backend
 * ListingType enum) and is carried to the next step via query param.
 */

import {
  Check,
  Dress,
  Images,
  MagicWand,
  MapPin,
  Scissors,
  TrendUp,
  VideoCamera,
} from "@phosphor-icons/react";
import { useRouter } from "next/navigation";
import { useRef, useState, useTransition, type KeyboardEvent } from "react";
import type {
  ListingMediaMode,
  ListingOfferType,
  ListingType,
} from "@/types/listing";
import { ListingMediaStack } from "./ListingMediaStack";
import { ListingWizardShell } from "./ListingWizardShell";
import { useCreateListing } from "./CreateListingContext";

const STEP = 1;

/**
 * The four fashion entry points. Each maps to the underlying listing
 * type + offerType — they are shortcuts, not a separate taxonomy.
 * CUSTOM_DESIGN stays reachable on the options step.
 */
const OPTIONS: {
  value: ListingType;
  offerType: ListingOfferType | null;
  title: string;
  description: string;
  Icon: typeof Dress;
}[] = [
  {
    value: "PRODUCT",
    offerType: "READY_TO_WEAR",
    title: "Ready-to-Wear",
    description: "Finished clothing and outfits you sell as-is",
    Icon: Dress,
  },
  {
    value: "PRODUCT",
    offerType: "MADE_TO_FIT",
    title: "Custom & Made-to-Fit",
    description: "Made to measure or customised for each customer",
    Icon: Scissors,
  },
  {
    value: "PRODUCT",
    offerType: "FABRIC",
    title: "Fabrics",
    description: "Ankara, asoebi, lace and other fabrics by the yard",
    Icon: Images,
  },
  {
    value: "SERVICE",
    offerType: null,
    title: "Fashion Services",
    description: "Tailoring, design, styling, photography and more",
    Icon: MagicWand,
  },
];

const MEDIA_OPTIONS: {
  value: ListingMediaMode;
  title: string;
  description: string;
  Icon: typeof VideoCamera;
}[] = [
  {
    value: "VIDEO",
    title: "Video-first",
    description: "1–3 videos, 30 sec to 3 min each — photos optional",
    Icon: VideoCamera,
  },
  {
    value: "IMAGE",
    title: "Photo listing",
    description: "2–10 photos — a video is optional",
    Icon: Images,
  },
];

const VALUE_POINTS = [
  {
    Icon: VideoCamera,
    title: "Video first",
    description: "Get more views",
  },
  {
    Icon: MapPin,
    title: "Reach nearby buyers",
    description: "Find nearby customers",
  },
  {
    Icon: TrendUp,
    title: "Grow your business",
    description: "Reach more customers",
  },
] as const;

export function ListingTypeStep() {
  const router = useRouter();
  const { draft, setType, setOfferType, setMediaMode, switchMediaMode } =
    useCreateListing();
  const [isPending, startTransition] = useTransition();
  const cardRefs = useRef<(HTMLButtonElement | null)[]>([]);
  const mediaCardRefs = useRef<(HTMLButtonElement | null)[]>([]);
  /** Pending format switch awaiting confirmation (media would be cleared). */
  const [confirmMode, setConfirmMode] = useState<ListingMediaMode | null>(null);

  function select(option: (typeof OPTIONS)[number]) {
    setType(option.value);
    if (option.offerType) setOfferType(option.offerType);
  }

  /** The draft's active entry point — PRODUCT cards match on offerType. */
  function isSelected(option: (typeof OPTIONS)[number]) {
    if (draft.type !== option.value) return false;
    return option.offerType == null || draft.offerType === option.offerType;
  }

  function selectMedia(mode: ListingMediaMode) {
    if (!setMediaMode(mode)) {
      // Media of the other format exists — ask before discarding it.
      setConfirmMode(mode);
    }
  }

  function confirmMediaSwitch() {
    if (confirmMode) switchMediaMode(confirmMode);
    setConfirmMode(null);
  }

  // radiogroup arrow-key behaviour: move selection + focus together
  function onGroupKeyDown(event: KeyboardEvent<HTMLDivElement>) {
    if (
      event.key !== "ArrowRight" &&
      event.key !== "ArrowDown" &&
      event.key !== "ArrowLeft" &&
      event.key !== "ArrowUp"
    ) {
      return;
    }
    event.preventDefault();
    const dir =
      event.key === "ArrowRight" || event.key === "ArrowDown" ? 1 : -1;
    const idx = OPTIONS.findIndex(isSelected);
    const next = (idx + dir + OPTIONS.length) % OPTIONS.length;
    select(OPTIONS[next]);
    cardRefs.current[next]?.focus();
  }

  function onMediaGroupKeyDown(event: KeyboardEvent<HTMLDivElement>) {
    if (
      event.key !== "ArrowRight" &&
      event.key !== "ArrowDown" &&
      event.key !== "ArrowLeft" &&
      event.key !== "ArrowUp"
    ) {
      return;
    }
    event.preventDefault();
    const dir =
      event.key === "ArrowRight" || event.key === "ArrowDown" ? 1 : -1;
    const idx = MEDIA_OPTIONS.findIndex((o) => o.value === draft.mediaMode);
    const next = (idx + dir + MEDIA_OPTIONS.length) % MEDIA_OPTIONS.length;
    selectMedia(MEDIA_OPTIONS[next].value);
    mediaCardRefs.current[next]?.focus();
  }

  function handleNext() {
    startTransition(() => {
      router.push("/listings/new/category");
    });
  }

  return (
    <ListingWizardShell
      step={STEP}
      title="What are you offering?"
      subtitle="Choose the type of listing you want to create."
      onNext={handleNext}
      nextDisabled={isPending}
      wide
    >
      <div className="mt-6 flex flex-col gap-8 lg:grid lg:grid-cols-[1.1fr_1fr] lg:items-center lg:gap-12">
        <div className="flex flex-col gap-8">
          {/* Listing type — single-select radiogroup */}
          <div
            role="radiogroup"
            aria-label="Listing type"
            onKeyDown={onGroupKeyDown}
            className="flex flex-col gap-4"
          >
            {OPTIONS.map((option, idx) => {
              const { value, title, description, Icon } = option;
              const selected = isSelected(option);
              return (
                <button
                  key={value}
                  ref={(el) => {
                    cardRefs.current[idx] = el;
                  }}
                  type="button"
                  role="radio"
                  aria-checked={selected}
                  tabIndex={selected ? 0 : -1}
                  onClick={() => select(option)}
                  className={`flex items-center gap-4 rounded-2xl border p-4 text-left transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent ${
                    selected
                      ? "border-accent bg-surface"
                      : "border-border bg-surface/60 hover:border-border-strong"
                  }`}
                >
                  <span
                    aria-hidden="true"
                    className={`flex h-16 w-16 shrink-0 items-center justify-center rounded-xl ${
                      selected ? "bg-accent-soft text-accent" : "bg-surface-muted text-muted"
                    }`}
                  >
                    <Icon size={30} weight="duotone" />
                  </span>
                  <span className="flex-1">
                    <span className="block text-base font-semibold">
                      {title}
                    </span>
                    <span className="mt-0.5 block text-sm text-muted">
                      {description}
                    </span>
                  </span>
                  {/* Selection indicator — a real check, not colour alone */}
                  <span
                    aria-hidden="true"
                    className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-full border-2 transition-colors ${
                      selected
                        ? "border-accent bg-accent text-accent-foreground"
                        : "border-border-strong text-transparent"
                    }`}
                  >
                    <Check size={14} weight="bold" />
                  </span>
                  {selected && <span className="sr-only">Selected</span>}
                </button>
              );
            })}
          </div>

          {/* Media format — single-select radiogroup */}
          <div
            role="radiogroup"
            aria-label="Media format"
            onKeyDown={onMediaGroupKeyDown}
            className="flex flex-col gap-3 border-t border-border pt-6"
          >
            <p className="text-xs font-semibold uppercase tracking-wide text-muted">
              How will you show it?
            </p>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              {MEDIA_OPTIONS.map(({ value, title, description, Icon }, idx) => {
                const selected = draft.mediaMode === value;
                return (
                  <button
                    key={value}
                    ref={(el) => {
                      mediaCardRefs.current[idx] = el;
                    }}
                    type="button"
                    role="radio"
                    aria-checked={selected}
                    tabIndex={selected ? 0 : -1}
                    onClick={() => selectMedia(value)}
                    className={`flex items-start gap-3 rounded-2xl border p-4 text-left transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent ${
                      selected
                        ? "border-accent bg-surface"
                        : "border-border bg-surface/60 hover:border-border-strong"
                    }`}
                  >
                    <span
                      aria-hidden="true"
                      className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${
                        selected ? "bg-accent-soft text-accent" : "bg-surface-muted text-muted"
                      }`}
                    >
                      <Icon size={20} weight="duotone" />
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="flex items-center gap-2 text-sm font-semibold">
                        {title}
                        <span
                          aria-hidden="true"
                          className={`ml-auto flex h-5 w-5 shrink-0 items-center justify-center rounded-full border-2 transition-colors ${
                            selected
                              ? "border-accent bg-accent text-accent-foreground"
                              : "border-border-strong text-transparent"
                          }`}
                        >
                          <Check size={11} weight="bold" />
                        </span>
                      </span>
                      <span className="mt-0.5 block text-xs leading-snug text-muted">
                        {description}
                      </span>
                    </span>
                    {selected && <span className="sr-only">Selected</span>}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Video-first media stack — mobile order between cards + points */}
          <div className="lg:hidden">
            <ListingMediaStack />
          </div>

          {/* Value points */}
          <ul className="grid grid-cols-3 gap-3 border-t border-border pt-6">
            {VALUE_POINTS.map(({ Icon, title, description }) => (
              <li key={title} className="flex flex-col gap-1.5">
                <Icon
                  size={22}
                  weight="duotone"
                  className="text-accent"
                  aria-hidden="true"
                />
                <span className="text-xs font-semibold sm:text-sm">
                  {title}
                </span>
                <span className="text-[11px] leading-snug text-muted sm:text-xs">
                  {description}
                </span>
              </li>
            ))}
          </ul>
        </div>

        {/* Media stack — right column on desktop */}
        <div className="hidden lg:block">
          <ListingMediaStack />
        </div>
      </div>

      {/* Confirm discarding media when switching format */}
      {confirmMode && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="media-switch-title"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 px-5"
        >
          <div className="w-full max-w-sm rounded-2xl bg-background p-6 shadow-xl">
            <h2 id="media-switch-title" className="text-lg font-bold">
              Switch to {confirmMode === "IMAGE" ? "images" : "video"}?
            </h2>
            <p className="mt-2 text-sm text-muted">
              You&apos;ve already added media to this listing. Switching the
              primary format will remove{" "}
              {confirmMode === "IMAGE" ? "your videos" : "your photos and videos"}.
            </p>
            <div className="mt-5 flex gap-3">
              <button
                type="button"
                onClick={() => setConfirmMode(null)}
                className="flex-1 rounded-full border border-border py-2.5 text-sm font-semibold transition-colors hover:border-border-strong"
              >
                Keep {confirmMode === "IMAGE" ? "video" : "images"}
              </button>
              <button
                type="button"
                onClick={confirmMediaSwitch}
                className="flex-1 rounded-full bg-accent py-2.5 text-sm font-semibold text-accent-foreground transition-colors hover:bg-accent-hover"
              >
                Switch format
              </button>
            </div>
          </div>
        </div>
      )}
    </ListingWizardShell>
  );
}

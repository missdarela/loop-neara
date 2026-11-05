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
  MapPin,
  ShoppingBag,
  TrendUp,
  VideoCamera,
  Wrench,
} from "@phosphor-icons/react";
import { useRouter } from "next/navigation";
import { useRef, useTransition, type KeyboardEvent } from "react";
import type { ListingType } from "@/types/listing";
import { ListingMediaStack } from "./ListingMediaStack";
import { ListingWizardShell } from "./ListingWizardShell";
import { useCreateListing } from "./CreateListingContext";

const STEP = 1;

const OPTIONS: {
  value: ListingType;
  title: string;
  description: string;
  Icon: typeof ShoppingBag;
}[] = [
  {
    value: "PRODUCT",
    title: "Product",
    description: "Physical items you sell",
    Icon: ShoppingBag,
  },
  {
    value: "SERVICE",
    title: "Service",
    description: "Skills or services you provide",
    Icon: Wrench,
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
  const { draft, setType } = useCreateListing();
  const [isPending, startTransition] = useTransition();
  const cardRefs = useRef<(HTMLButtonElement | null)[]>([]);

  function select(type: ListingType) {
    setType(type);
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
    const idx = OPTIONS.findIndex((o) => o.value === draft.type);
    const next = (idx + dir + OPTIONS.length) % OPTIONS.length;
    setType(OPTIONS[next].value);
    cardRefs.current[next]?.focus();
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
            {OPTIONS.map(({ value, title, description, Icon }, idx) => {
              const selected = draft.type === value;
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
                  onClick={() => select(value)}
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
    </ListingWizardShell>
  );
}

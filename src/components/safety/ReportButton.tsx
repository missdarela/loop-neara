"use client";

/**
 * Flag button that opens the shared ReportDialog. Drop into any public
 * surface that should be reportable (listing, store, creator post, user).
 */

import { useState } from "react";
import { Flag } from "@phosphor-icons/react";
import { ReportDialog } from "./ReportDialog";
import type { ReportTargetType } from "@/lib/reports-api";

export function ReportButton({
  targetType,
  targetId,
  targetLabel,
  className = "",
  label = "Report",
}: {
  targetType: ReportTargetType;
  targetId: string;
  targetLabel: string;
  className?: string;
  label?: string;
}) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className={`inline-flex items-center gap-1.5 rounded-full border border-border px-3 py-1.5 text-xs font-semibold text-muted transition-colors hover:border-border-strong hover:text-foreground ${className}`}
      >
        <Flag size={13} aria-hidden="true" />
        {label}
      </button>
      <ReportDialog
        open={open}
        onClose={() => setOpen(false)}
        targetType={targetType}
        targetId={targetId}
        targetLabel={targetLabel}
      />
    </>
  );
}

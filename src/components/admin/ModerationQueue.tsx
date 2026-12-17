"use client";

/**
 * Admin moderation console — unified report queue across comments,
 * reviews, conversations and content reports; decision recording;
 * enforcement actions; appeal decisions; and the ModerationAction
 * audit log. All data comes from /admin/moderation/* (AdminGuard).
 */

import { useCallback, useEffect, useState } from "react";
import { ArrowClockwise, Flag, Gavel, Scroll } from "@phosphor-icons/react";
import { ApiError } from "@/lib/api";
import {
  applyModerationAction,
  decideModerationAppeal,
  decideModerationReport,
  getModerationReportDetail,
  listModerationActions,
  listModerationAppeals,
  listModerationReports,
  type EnforcementActionType,
  type ModerationAction,
  type ModerationAppeal,
  type ModerationQueueItem,
  type ReportDetail,
  type ReportKind,
  type ReportStatus,
  type Severity,
} from "@/lib/moderation-api";

const KIND_LABELS: Record<ReportKind, string> = {
  COMMENT: "Comment",
  REVIEW: "Review",
  REVIEW_REPLY: "Review reply",
  CONVERSATION: "Conversation",
  LISTING: "Listing",
  STORE: "Store",
  CREATOR_POST: "Creator post",
  USER: "User",
};

const SEVERITY_STYLES: Record<Severity, string> = {
  HIGH: "bg-red-500/15 text-red-600 dark:text-red-400",
  MEDIUM: "bg-amber-500/15 text-amber-600 dark:text-amber-400",
  LOW: "bg-surface-muted text-muted",
};

const STATUS_STYLES: Record<ReportStatus, string> = {
  OPEN: "bg-accent-soft text-accent",
  RESOLVED: "bg-emerald-500/15 text-emerald-600 dark:text-emerald-400",
  DISMISSED: "bg-surface-muted text-muted",
};

/** Enforcement actions offered per report target type. */
const ACTIONS_FOR_TARGET: Record<string, EnforcementActionType[]> = {
  LISTING: ["CONTENT_ARCHIVED"],
  CREATOR_POST: ["CONTENT_ARCHIVED"],
  REVIEW: ["REVIEW_HIDDEN", "REVIEW_RESTORED", "REVIEW_REMOVED"],
  REVIEW_REPLY: [],
  COMMENT: ["COMMENT_REMOVED", "COMMENT_RESTORED"],
  STORE: ["STORE_SUSPENDED", "STORE_RESTORED"],
  CONVERSATION: [],
  USER: [
    "USER_SUSPENDED",
    "USER_UNSUSPENDED",
    "VENDOR_SUSPENDED",
    "VENDOR_RESTORED",
  ],
};

const ACTION_LABELS: Record<EnforcementActionType, string> = {
  CONTENT_ARCHIVED: "Archive content",
  REVIEW_HIDDEN: "Hide review",
  REVIEW_RESTORED: "Restore review",
  REVIEW_REMOVED: "Remove review",
  COMMENT_REMOVED: "Remove comment",
  COMMENT_RESTORED: "Restore comment",
  STORE_SUSPENDED: "Suspend store",
  STORE_RESTORED: "Restore store",
  VENDOR_SUSPENDED: "Suspend vendor",
  VENDOR_RESTORED: "Restore vendor",
  USER_SUSPENDED: "Suspend user",
  USER_UNSUSPENDED: "Unsuspend user",
};

const SOURCE_FOR_KIND: Record<ReportKind, string> = {
  COMMENT: "COMMENT",
  REVIEW: "REVIEW",
  REVIEW_REPLY: "REVIEW",
  CONVERSATION: "MESSAGE",
  LISTING: "CONTENT",
  STORE: "CONTENT",
  CREATOR_POST: "CONTENT",
  USER: "CONTENT",
};

function fmt(iso: string) {
  return new Date(iso).toLocaleString(undefined, {
    month: "short",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

export function ModerationQueue() {
  const [tab, setTab] = useState<"reports" | "appeals" | "audit">("reports");
  return (
    <div>
      <div className="mb-5 flex gap-1 rounded-full border border-border bg-surface-muted p-1 w-fit">
        {(
          [
            ["reports", "Reports", Flag],
            ["appeals", "Appeals", Gavel],
            ["audit", "Audit log", Scroll],
          ] as const
        ).map(([key, label, Icon]) => (
          <button
            key={key}
            type="button"
            onClick={() => setTab(key)}
            className={`inline-flex items-center gap-1.5 rounded-full px-4 py-1.5 text-sm font-semibold transition-colors ${
              tab === key
                ? "bg-surface text-foreground shadow-sm"
                : "text-muted hover:text-foreground"
            }`}
          >
            <Icon size={15} aria-hidden="true" />
            {label}
          </button>
        ))}
      </div>
      {tab === "reports" && <ReportsTab />}
      {tab === "appeals" && <AppealsTab />}
      {tab === "audit" && <AuditTab />}
    </div>
  );
}

// ─── reports tab ─────────────────────────────────────────────────────

function ReportsTab() {
  const [status, setStatus] = useState<ReportStatus | "">("OPEN");
  const [type, setType] = useState<ReportKind | "">("");
  const [severity, setSeverity] = useState<Severity | "">("");
  const [items, setItems] = useState<ModerationQueueItem[]>([]);
  const [total, setTotal] = useState(0);
  const [offset, setOffset] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [selected, setSelected] = useState<{
    kind: ReportKind;
    id: string;
  } | null>(null);
  const limit = 25;

  const load = useCallback(
    async (off: number) => {
      setLoading(true);
      setError(null);
      try {
        const res = await listModerationReports({
          status: status || undefined,
          type: type || undefined,
          severity: severity || undefined,
          limit,
          offset: off,
        });
        setItems((prev) => (off === 0 ? res.items : [...prev, ...res.items]));
        setTotal(res.total);
        setOffset(off);
      } catch (err) {
        setError(
          err instanceof ApiError ? err.message : "Couldn't load reports.",
        );
      } finally {
        setLoading(false);
      }
    },
    [status, type, severity],
  );

  useEffect(() => {
    const timer = window.setTimeout(() => void load(0), 0);
    return () => window.clearTimeout(timer);
  }, [load]);

  return (
    <div className="grid grid-cols-1 gap-6 lg:grid-cols-[1fr_420px]">
      <div>
        <div className="mb-4 flex flex-wrap gap-2">
          <select
            value={status}
            onChange={(e) => setStatus(e.target.value as ReportStatus | "")}
            className="rounded-md border border-border bg-background px-2 py-1.5 text-sm"
            aria-label="Filter by status"
          >
            <option value="">All statuses</option>
            <option value="OPEN">Open</option>
            <option value="RESOLVED">Resolved</option>
            <option value="DISMISSED">Dismissed</option>
          </select>
          <select
            value={type}
            onChange={(e) => setType(e.target.value as ReportKind | "")}
            className="rounded-md border border-border bg-background px-2 py-1.5 text-sm"
            aria-label="Filter by type"
          >
            <option value="">All types</option>
            {Object.entries(KIND_LABELS).map(([k, l]) => (
              <option key={k} value={k}>
                {l}
              </option>
            ))}
          </select>
          <select
            value={severity}
            onChange={(e) => setSeverity(e.target.value as Severity | "")}
            className="rounded-md border border-border bg-background px-2 py-1.5 text-sm"
            aria-label="Filter by severity"
          >
            <option value="">All severities</option>
            <option value="HIGH">High</option>
            <option value="MEDIUM">Medium</option>
            <option value="LOW">Low</option>
          </select>
          <button
            type="button"
            onClick={() => void load(0)}
            className="rounded-md border border-border px-2 py-1.5 text-sm text-muted hover:text-foreground"
            aria-label="Refresh reports"
          >
            <ArrowClockwise size={15} />
          </button>
        </div>

        {error && <p className="text-sm text-red-500">{error}</p>}
        {loading && items.length === 0 && (
          <p className="text-sm text-muted">Loading reports…</p>
        )}
        {!loading && items.length === 0 && !error && (
          <p className="rounded-xl border border-dashed border-border py-10 text-center text-sm text-muted">
            No reports match these filters.
          </p>
        )}

        <ul className="space-y-2">
          {items.map((r) => (
            <li key={r.reportId}>
              <button
                type="button"
                onClick={() =>
                  setSelected({ kind: r.kind, id: r.reportId })
                }
                className={`w-full rounded-xl border p-3 text-left transition-colors ${
                  selected?.id === r.reportId
                    ? "border-accent bg-accent-soft/40"
                    : "border-border bg-surface hover:border-border-strong"
                }`}
              >
                <div className="flex flex-wrap items-center gap-2 text-xs">
                  <span className="rounded-full bg-surface-muted px-2 py-0.5 font-semibold text-foreground">
                    {KIND_LABELS[r.kind] ?? r.kind}
                  </span>
                  <span
                    className={`rounded-full px-2 py-0.5 font-semibold ${SEVERITY_STYLES[r.severity]}`}
                  >
                    {r.severity}
                  </span>
                  <span
                    className={`rounded-full px-2 py-0.5 font-semibold ${STATUS_STYLES[r.status]}`}
                  >
                    {r.status}
                  </span>
                  <span className="text-muted">{r.reason}</span>
                  <span className="ml-auto text-muted">{fmt(r.createdAt)}</span>
                </div>
                <p className="mt-1.5 truncate text-sm font-medium text-foreground">
                  {r.summary || "(no preview)"}
                </p>
                <p className="mt-0.5 text-xs text-muted">
                  Reporter:{" "}
                  {r.reporter?.displayName ?? r.reporter?.username ?? "unknown"}
                  {r.details ? ` — “${r.details.slice(0, 80)}”` : ""}
                </p>
              </button>
            </li>
          ))}
        </ul>

        {offset + limit < total && (
          <button
            type="button"
            onClick={() => void load(offset + limit)}
            disabled={loading}
            className="mt-4 w-full rounded-full border border-border py-2 text-sm font-semibold text-foreground hover:border-border-strong disabled:opacity-60"
          >
            {loading ? "Loading…" : `Load more (${total - offset - limit} left)`}
          </button>
        )}
      </div>

      <ReportDetailPanel
        key={selected ? `${selected.kind}:${selected.id}` : "none"}
        selection={selected}
        onDecided={() => void load(0)}
      />
    </div>
  );
}

function ReportDetailPanel({
  selection,
  onDecided,
}: {
  selection: { kind: ReportKind; id: string } | null;
  onDecided: () => void;
}) {
  const [detail, setDetail] = useState<ReportDetail | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [actionType, setActionType] = useState<EnforcementActionType | "">("");
  const [actionReason, setActionReason] = useState("");
  const [actionNotes, setActionNotes] = useState("");
  const [resolveReport, setResolveReport] = useState(true);
  const [actionMsg, setActionMsg] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    // Deferred — the resets call setState synchronously, which
    // set-state-in-effect rejects.
    queueMicrotask(() => {
      if (cancelled) return;
      setDetail(null);
      setError(null);
      setNote("");
      setActionType("");
      setActionReason("");
      setActionNotes("");
      setActionMsg(null);
      if (!selection) return;
      getModerationReportDetail(selection.kind, selection.id)
        .then((d) => {
          if (!cancelled) setDetail(d);
        })
        .catch((err) => {
          if (!cancelled) {
            setError(
              err instanceof ApiError ? err.message : "Couldn't load report.",
            );
          }
        });
    });
    return () => {
      cancelled = true;
    };
  }, [selection]);

  if (!selection) {
    return (
      <aside className="rounded-xl border border-dashed border-border p-6 text-sm text-muted">
        Select a report to review the content and record a decision.
      </aside>
    );
  }
  if (error) return <aside className="text-sm text-red-500">{error}</aside>;
  if (!detail) {
    return <aside className="text-sm text-muted">Loading report…</aside>;
  }

  const target = detail.target ?? {};
  const targetType = (target.type as string) ?? detail.kind;
  // Conversations have no content action — enforcement targets the
  // reported user instead.
  const effectiveTargetType =
    targetType === "CONVERSATION" ? "USER" : targetType;
  const effectiveTargetId =
    targetType === "CONVERSATION"
      ? ((target.reportedUser as { id?: string } | undefined)?.id ?? "")
      : ((target.id as string) ?? "");
  const availableActions = ACTIONS_FOR_TARGET[effectiveTargetType] ?? [];

  const decide = async (decision: "resolve" | "dismiss" | "escalate") => {
    if (!selection || busy) return;
    setBusy(true);
    try {
      await decideModerationReport(selection.kind, selection.id, decision, note || undefined);
      onDecided();
    } catch (err) {
      alert(err instanceof ApiError ? err.message : "Action failed.");
    } finally {
      setBusy(false);
    }
  };

  const applyAction = async () => {
    if (!actionType || busy) return;
    setBusy(true);
    setActionMsg(null);
    try {
      await applyModerationAction({
        actionType,
        targetType: effectiveTargetType,
        targetId: effectiveTargetId,
        reason: actionReason || undefined,
        notes: actionNotes || undefined,
        sourceReportType: SOURCE_FOR_KIND[selection!.kind] as
          | "COMMENT"
          | "REVIEW"
          | "MESSAGE"
          | "CONTENT",
        sourceReportId: selection!.id,
        resolveReport,
      });
      setActionMsg("Action recorded.");
      setActionType("");
      onDecided();
    } catch (err) {
      setActionMsg(
        err instanceof ApiError ? err.message : "Action failed.",
      );
    } finally {
      setBusy(false);
    }
  };

  const renderTarget = () => {
    const entries = Object.entries(target).filter(
      ([k, v]) =>
        ![
          "type",
          "missing",
          "participants",
          "recentMessages",
          "reporter",
        ].includes(k) && v !== null && v !== undefined && v !== "",
    );
    return (
      <dl className="space-y-1.5 text-sm">
        {entries.slice(0, 14).map(([k, v]) => (
          <div key={k} className="flex gap-2">
            <dt className="w-32 shrink-0 text-xs font-semibold uppercase tracking-wide text-muted">
              {k.replace(/([A-Z])/g, " $1")}
            </dt>
            <dd className="min-w-0 flex-1 break-words text-foreground">
              {typeof v === "object" ? JSON.stringify(v) : String(v)}
            </dd>
          </div>
        ))}
        {Array.isArray(target.recentMessages) && (
          <div className="mt-3">
            <p className="text-xs font-semibold uppercase tracking-wide text-muted">
              Recent messages (evidence)
            </p>
            <ul className="mt-1 max-h-56 space-y-1 overflow-y-auto rounded-lg bg-surface-muted p-2 text-xs">
              {(target.recentMessages as { content: string; sender?: { displayName?: string | null; username?: string | null } }[]).map(
                (m, i) => (
                  <li key={i} className="break-words text-foreground">
                    <span className="text-muted">
                      {m.sender?.displayName ?? m.sender?.username ?? "?"}:{" "}
                    </span>
                    {m.content}
                  </li>
                ),
              )}
            </ul>
          </div>
        )}
      </dl>
    );
  };

  return (
    <aside className="rounded-xl border border-border bg-surface p-5">
      <div className="flex items-center justify-between gap-2">
        <h2 className="text-sm font-semibold text-foreground">
          {KIND_LABELS[detail.kind] ?? detail.kind} report
        </h2>
        <span
          className={`rounded-full px-2 py-0.5 text-xs font-semibold ${STATUS_STYLES[detail.report.status]}`}
        >
          {detail.report.status}
        </span>
      </div>

      <dl className="mt-3 space-y-1 text-sm">
        <div className="flex gap-2">
          <dt className="w-24 text-xs font-semibold uppercase text-muted">Reason</dt>
          <dd className="text-foreground">{detail.report.reason}</dd>
        </div>
        {detail.report.details && (
          <div className="flex gap-2">
            <dt className="w-24 text-xs font-semibold uppercase text-muted">Details</dt>
            <dd className="text-foreground">{detail.report.details}</dd>
          </div>
        )}
        <div className="flex gap-2">
          <dt className="w-24 text-xs font-semibold uppercase text-muted">Reporter</dt>
          <dd className="text-foreground">
            {detail.report.reporter?.displayName ??
              detail.report.reporter?.username ??
              "unknown"}
          </dd>
        </div>
        {detail.reportStats && (
          <div className="flex gap-2">
            <dt className="w-24 text-xs font-semibold uppercase text-muted">Reports</dt>
            <dd className="text-foreground">
              {detail.reportStats.totalReports} total ·{" "}
              {detail.reportStats.openReports} open on this target
            </dd>
          </div>
        )}
      </dl>

      <h3 className="mt-4 text-xs font-semibold uppercase tracking-wide text-muted">
        Reported content
      </h3>
      <div className="mt-2 max-h-72 overflow-y-auto rounded-lg border border-border p-3">
        {renderTarget()}
      </div>

      {detail.report.status === "OPEN" && (
        <div className="mt-4 space-y-2 border-t border-border pt-4">
          <input
            value={note}
            onChange={(e) => setNote(e.target.value)}
            maxLength={2000}
            placeholder="Decision note (optional)"
            aria-label="Decision note"
            className="w-full rounded-md border border-border bg-background px-3 py-2 text-sm"
          />
          <div className="flex gap-2">
            <button
              type="button"
              onClick={() => void decide("resolve")}
              disabled={busy}
              className="flex-1 rounded-md bg-emerald-600 px-3 py-2 text-sm font-semibold text-white hover:bg-emerald-700 disabled:opacity-50"
            >
              Resolve
            </button>
            <button
              type="button"
              onClick={() => void decide("dismiss")}
              disabled={busy}
              className="flex-1 rounded-md border border-border px-3 py-2 text-sm font-semibold text-foreground hover:border-border-strong disabled:opacity-50"
            >
              Dismiss
            </button>
            <button
              type="button"
              onClick={() => void decide("escalate")}
              disabled={busy}
              className="flex-1 rounded-md border border-amber-500/50 px-3 py-2 text-sm font-semibold text-amber-600 hover:bg-amber-500/10 disabled:opacity-50 dark:text-amber-400"
            >
              Escalate
            </button>
          </div>
        </div>
      )}

      {availableActions.length > 0 && effectiveTargetId && (
        <div className="mt-4 space-y-2 border-t border-border pt-4">
          <h3 className="text-xs font-semibold uppercase tracking-wide text-muted">
            Enforcement action
          </h3>
          <select
            value={actionType}
            onChange={(e) =>
              setActionType(e.target.value as EnforcementActionType | "")
            }
            className="w-full rounded-md border border-border bg-background px-3 py-2 text-sm"
            aria-label="Enforcement action"
          >
            <option value="">Choose action…</option>
            {availableActions.map((a) => (
              <option key={a} value={a}>
                {ACTION_LABELS[a]}
              </option>
            ))}
          </select>
          <input
            value={actionReason}
            onChange={(e) => setActionReason(e.target.value)}
            maxLength={500}
            placeholder="Reason (required for suspensions)"
            aria-label="Action reason"
            className="w-full rounded-md border border-border bg-background px-3 py-2 text-sm"
          />
          <textarea
            value={actionNotes}
            onChange={(e) => setActionNotes(e.target.value)}
            maxLength={2000}
            rows={2}
            placeholder="Internal notes (optional)"
            aria-label="Action notes"
            className="w-full resize-none rounded-md border border-border bg-background px-3 py-2 text-sm"
          />
          <label className="flex items-center gap-2 text-sm text-foreground">
            <input
              type="checkbox"
              checked={resolveReport}
              onChange={(e) => setResolveReport(e.target.checked)}
            />
            Mark the linked report resolved
          </label>
          <button
            type="button"
            onClick={() => void applyAction()}
            disabled={!actionType || busy}
            className="w-full rounded-md bg-red-600 px-3 py-2 text-sm font-semibold text-white hover:bg-red-700 disabled:opacity-50"
          >
            Apply action
          </button>
          {actionMsg && (
            <p className="text-sm text-muted" role="status">
              {actionMsg}
            </p>
          )}
        </div>
      )}
    </aside>
  );
}

// ─── appeals tab ─────────────────────────────────────────────────────

function AppealsTab() {
  const [status, setStatus] = useState<"PENDING" | "">("PENDING");
  const [items, setItems] = useState<ModerationAppeal[]>([]);
  const [total, setTotal] = useState(0);
  const [offset, setOffset] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const limit = 25;

  const load = useCallback(
    async (off: number) => {
      setLoading(true);
      setError(null);
      try {
        const res = await listModerationAppeals({
          status: status || undefined,
          limit,
          offset: off,
        });
        setItems((prev) => (off === 0 ? res.items : [...prev, ...res.items]));
        setTotal(res.total);
        setOffset(off);
      } catch (err) {
        setError(
          err instanceof ApiError ? err.message : "Couldn't load appeals.",
        );
      } finally {
        setLoading(false);
      }
    },
    [status],
  );

  useEffect(() => {
    const timer = window.setTimeout(() => void load(0), 0);
    return () => window.clearTimeout(timer);
  }, [load]);

  const decide = async (id: string, decision: "GRANTED" | "DENIED") => {
    const note = window.prompt("Decision note (optional):") ?? undefined;
    try {
      await decideModerationAppeal(id, decision, note);
      void load(0);
    } catch (err) {
      alert(err instanceof ApiError ? err.message : "Decision failed.");
    }
  };

  return (
    <div>
      <div className="mb-4 flex gap-2">
        <select
          value={status}
          onChange={(e) => setStatus(e.target.value as "PENDING" | "")}
          className="rounded-md border border-border bg-background px-2 py-1.5 text-sm"
          aria-label="Filter appeals by status"
        >
          <option value="">All appeals</option>
          <option value="PENDING">Pending</option>
          <option value="GRANTED">Granted</option>
          <option value="DENIED">Denied</option>
        </select>
        <button
          type="button"
          onClick={() => void load(0)}
          className="rounded-md border border-border px-2 py-1.5 text-sm text-muted hover:text-foreground"
          aria-label="Refresh appeals"
        >
          <ArrowClockwise size={15} />
        </button>
      </div>

      {error && <p className="text-sm text-red-500">{error}</p>}
      {loading && items.length === 0 && (
        <p className="text-sm text-muted">Loading appeals…</p>
      )}
      {!loading && items.length === 0 && !error && (
        <p className="rounded-xl border border-dashed border-border py-10 text-center text-sm text-muted">
          No appeals.
        </p>
      )}

      <ul className="space-y-2">
        {items.map((a) => (
          <li
            key={a.id}
            className="rounded-xl border border-border bg-surface p-4"
          >
            <div className="flex flex-wrap items-center gap-2 text-xs">
              <span className="font-semibold text-foreground">
                {a.user.displayName ?? a.user.username ?? a.user.id}
              </span>
              <span
                className={`rounded-full px-2 py-0.5 font-semibold ${STATUS_STYLES[a.status as ReportStatus] ?? "bg-surface-muted text-muted"}`}
              >
                {a.status}
              </span>
              {a.action && (
                <span className="text-muted">
                  re: {a.action.actionType} on {a.action.targetType}
                </span>
              )}
              <span className="ml-auto text-muted">{fmt(a.createdAt)}</span>
            </div>
            <p className="mt-2 text-sm text-foreground">{a.reason}</p>
            {a.status === "PENDING" && (
              <div className="mt-3 flex gap-2">
                <button
                  type="button"
                  onClick={() => void decide(a.id, "GRANTED")}
                  className="rounded-md bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-700"
                >
                  Grant (reverse action)
                </button>
                <button
                  type="button"
                  onClick={() => void decide(a.id, "DENIED")}
                  className="rounded-md border border-border px-3 py-1.5 text-xs font-semibold text-foreground hover:border-border-strong"
                >
                  Deny
                </button>
              </div>
            )}
            {a.decisionNote && (
              <p className="mt-2 text-xs text-muted">Note: {a.decisionNote}</p>
            )}
          </li>
        ))}
      </ul>

      {offset + limit < total && (
        <button
          type="button"
          onClick={() => void load(offset + limit)}
          disabled={loading}
          className="mt-4 w-full rounded-full border border-border py-2 text-sm font-semibold text-foreground hover:border-border-strong disabled:opacity-60"
        >
          Load more
        </button>
      )}
    </div>
  );
}

// ─── audit tab ───────────────────────────────────────────────────────

function AuditTab() {
  const [items, setItems] = useState<ModerationAction[]>([]);
  const [cursor, setCursor] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async (cur?: string) => {
    setLoading(true);
    setError(null);
    try {
      const res = await listModerationActions({ limit: 50, cursor: cur });
      setItems((prev) => (cur ? [...prev, ...res.items] : res.items));
      setCursor(res.nextCursor);
    } catch (err) {
      setError(
        err instanceof ApiError ? err.message : "Couldn't load audit log.",
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    const timer = window.setTimeout(() => void load(), 0);
    return () => window.clearTimeout(timer);
  }, [load]);

  return (
    <div>
      {error && <p className="text-sm text-red-500">{error}</p>}
      {loading && items.length === 0 && (
        <p className="text-sm text-muted">Loading audit log…</p>
      )}
      {!loading && items.length === 0 && !error && (
        <p className="rounded-xl border border-dashed border-border py-10 text-center text-sm text-muted">
          No moderation actions recorded yet.
        </p>
      )}
      <ul className="space-y-2">
        {items.map((a) => (
          <li
            key={a.id}
            className="rounded-xl border border-border bg-surface p-3 text-sm"
          >
            <div className="flex flex-wrap items-center gap-2">
              <span className="font-semibold text-foreground">
                {a.actionType.replace(/_/g, " ")}
              </span>
              <span className="text-muted">
                {a.targetType} · {a.targetId.slice(0, 12)}…
              </span>
              <span className="ml-auto text-xs text-muted">
                {fmt(a.createdAt)}
              </span>
            </div>
            <p className="mt-1 text-xs text-muted">
              by {a.moderator?.displayName ?? a.moderator?.username ?? "system"}
              {a.previousState ? ` · was ${a.previousState}` : ""}
              {a.sourceReportId ? ` · report ${a.sourceReportId.slice(0, 8)}…` : ""}
            </p>
            {(a.reason || a.notes) && (
              <p className="mt-1 text-xs text-foreground">
                {[a.reason, a.notes].filter(Boolean).join(" — ")}
              </p>
            )}
          </li>
        ))}
      </ul>
      {cursor && (
        <button
          type="button"
          onClick={() => void load(cursor)}
          disabled={loading}
          className="mt-4 w-full rounded-full border border-border py-2 text-sm font-semibold text-foreground hover:border-border-strong disabled:opacity-60"
        >
          {loading ? "Loading…" : "Load more"}
        </button>
      )}
    </div>
  );
}

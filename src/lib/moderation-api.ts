/**
 * Admin moderation client — /admin/moderation/* endpoints are all
 * AdminGuard-protected (JWT + ADMIN_EMAILS). Types mirror the backend
 * DTOs in backend/src/modules/moderation/dto/moderation.dto.ts.
 */
import { apiRequest } from "./api";
import { getStoredToken } from "./token-storage";

export type ReportKind =
  | "COMMENT"
  | "REVIEW"
  | "REVIEW_REPLY"
  | "CONVERSATION"
  | "LISTING"
  | "STORE"
  | "CREATOR_POST"
  | "USER";

export type ReportStatus = "OPEN" | "RESOLVED" | "DISMISSED";
export type Severity = "LOW" | "MEDIUM" | "HIGH";
export type AppealStatus = "PENDING" | "GRANTED" | "DENIED";

export interface ModerationQueueItem {
  kind: ReportKind;
  reportId: string;
  status: ReportStatus;
  reason: string;
  details: string | null;
  severity: Severity;
  createdAt: string;
  targetType: string;
  targetId: string;
  summary: string;
  reportedUserId: string | null;
  reporter: {
    id: string;
    username: string | null;
    displayName: string | null;
  } | null;
  context?: Record<string, unknown>;
}

export interface ReportDetail {
  kind: ReportKind;
  report: {
    id: string;
    reason: string;
    details: string | null;
    status: ReportStatus;
    createdAt: string;
    reporter: {
      id: string;
      username: string | null;
      displayName: string | null;
      email?: string;
    } | null;
  };
  target: Record<string, unknown> & { type?: string; id?: string };
  reportStats?: { totalReports: number; openReports: number };
}

export interface ModerationAction {
  id: string;
  actionType: string;
  targetType: string;
  targetId: string;
  sourceReportType: string | null;
  sourceReportId: string | null;
  previousState: string | null;
  reason: string | null;
  notes: string | null;
  createdAt: string;
  moderator: {
    id: string | null;
    username: string | null;
    displayName: string | null;
  } | null;
}

export interface ModerationAppeal {
  id: string;
  reason: string;
  status: AppealStatus;
  decisionNote: string | null;
  decidedAt: string | null;
  createdAt: string;
  user: { id: string; username: string | null; displayName: string | null };
  action: {
    id: string;
    actionType: string;
    targetType: string;
    targetId: string;
    reason: string | null;
    createdAt: string;
  } | null;
}

export type EnforcementActionType =
  | "CONTENT_ARCHIVED"
  | "REVIEW_HIDDEN"
  | "REVIEW_RESTORED"
  | "REVIEW_REMOVED"
  | "COMMENT_REMOVED"
  | "COMMENT_RESTORED"
  | "STORE_SUSPENDED"
  | "STORE_RESTORED"
  | "VENDOR_SUSPENDED"
  | "VENDOR_RESTORED"
  | "USER_SUSPENDED"
  | "USER_UNSUSPENDED";

function auth() {
  return { token: getStoredToken() };
}

export async function listModerationReports(query: {
  status?: ReportStatus;
  type?: ReportKind;
  severity?: Severity;
  limit?: number;
  offset?: number;
}): Promise<{
  items: ModerationQueueItem[];
  total: number;
  nextOffset: number | null;
}> {
  const params = new URLSearchParams();
  if (query.status) params.set("status", query.status);
  if (query.type) params.set("type", query.type);
  if (query.severity) params.set("severity", query.severity);
  if (query.limit) params.set("limit", String(query.limit));
  if (query.offset) params.set("offset", String(query.offset));
  const qs = params.toString();
  return apiRequest(`/admin/moderation/reports${qs ? `?${qs}` : ""}`, auth());
}

export async function getModerationReportDetail(
  kind: ReportKind,
  id: string,
): Promise<ReportDetail> {
  return apiRequest(`/admin/moderation/reports/${kind}/${id}`, auth());
}

export async function decideModerationReport(
  kind: ReportKind,
  id: string,
  decision: "resolve" | "dismiss" | "escalate",
  note?: string,
): Promise<unknown> {
  return apiRequest(`/admin/moderation/reports/${kind}/${id}/${decision}`, {
    method: "POST",
    body: { note },
    ...auth(),
  });
}

export async function applyModerationAction(input: {
  actionType: EnforcementActionType;
  targetType: string;
  targetId: string;
  reason?: string;
  notes?: string;
  sourceReportType?: "COMMENT" | "REVIEW" | "MESSAGE" | "CONTENT";
  sourceReportId?: string;
  resolveReport?: boolean;
}): Promise<{ action: ModerationAction; previousState: string | null }> {
  return apiRequest("/admin/moderation/actions", {
    method: "POST",
    body: input,
    ...auth(),
  });
}

export async function listModerationActions(query: {
  targetType?: string;
  targetId?: string;
  limit?: number;
  cursor?: string;
}): Promise<{ items: ModerationAction[]; nextCursor: string | null }> {
  const params = new URLSearchParams();
  if (query.targetType) params.set("targetType", query.targetType);
  if (query.targetId) params.set("targetId", query.targetId);
  if (query.limit) params.set("limit", String(query.limit));
  if (query.cursor) params.set("cursor", query.cursor);
  const qs = params.toString();
  return apiRequest(`/admin/moderation/actions${qs ? `?${qs}` : ""}`, auth());
}

export async function listModerationAppeals(query: {
  status?: AppealStatus;
  limit?: number;
  offset?: number;
}): Promise<{
  items: ModerationAppeal[];
  total: number;
  nextOffset: number | null;
}> {
  const params = new URLSearchParams();
  if (query.status) params.set("status", query.status);
  if (query.limit) params.set("limit", String(query.limit));
  if (query.offset) params.set("offset", String(query.offset));
  const qs = params.toString();
  return apiRequest(`/admin/moderation/appeals${qs ? `?${qs}` : ""}`, auth());
}

export async function decideModerationAppeal(
  id: string,
  decision: "GRANTED" | "DENIED",
  note?: string,
): Promise<unknown> {
  return apiRequest(`/admin/moderation/appeals/${id}/decision`, {
    method: "POST",
    body: { decision, note },
    ...auth(),
  });
}

// ─── user-facing appeals ──────────────────────────────────────────────

export async function submitAppeal(input: {
  actionId?: string;
  reason: string;
}): Promise<{ appeal: { id: string; status: AppealStatus; createdAt: string } }> {
  return apiRequest("/moderation/appeals", {
    method: "POST",
    body: input,
    ...auth(),
  });
}

export async function listMyAppeals(): Promise<{
  items: {
    id: string;
    reason: string;
    status: AppealStatus;
    decisionNote: string | null;
    decidedAt: string | null;
    createdAt: string;
  }[];
}> {
  return apiRequest("/moderation/appeals/mine", auth());
}

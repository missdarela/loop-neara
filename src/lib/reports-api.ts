/**
 * Trust & safety reporting client — POST /reports covers listings,
 * stores, creator posts and users. Comments, reviews and conversations
 * keep their dedicated endpoints (engagement-api / reviews-api /
 * messages-api).
 */
import { apiRequest } from "./api";
import { getStoredToken } from "./token-storage";

export type ReportTargetType = "LISTING" | "STORE" | "CREATOR_POST" | "USER";

export type TrustReportReason =
  | "SPAM"
  | "HARASSMENT"
  | "INAPPROPRIATE"
  | "COPYRIGHT"
  | "OTHER";

export const TRUST_REPORT_REASONS: {
  value: TrustReportReason;
  label: string;
}[] = [
  { value: "SPAM", label: "Spam or scam" },
  { value: "HARASSMENT", label: "Harassment or abuse" },
  { value: "INAPPROPRIATE", label: "Inappropriate content" },
  { value: "COPYRIGHT", label: "Copyright or IP infringement" },
  { value: "OTHER", label: "Something else" },
];

export interface ContentReportResult {
  report: {
    id: string;
    targetType: ReportTargetType;
    targetId: string;
    reason: TrustReportReason;
    status: string;
    createdAt: string;
  };
}

export async function submitContentReport(input: {
  targetType: ReportTargetType;
  targetId: string;
  reason: TrustReportReason;
  details?: string;
}): Promise<ContentReportResult> {
  return apiRequest("/reports", {
    method: "POST",
    body: {
      targetType: input.targetType,
      targetId: input.targetId,
      reason: input.reason,
      details: input.details?.trim() || undefined,
    },
    token: getStoredToken(),
  });
}

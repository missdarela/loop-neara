/**
 * Auth API service — thin typed wrappers over the backend auth endpoints.
 * Backend: POST /api/auth/register, POST /api/auth/login, GET /api/auth/me.
 */

import { apiRequest } from "./api";
import type {
  AuthResponse,
  GoogleAuthInput,
  GoogleAuthResponse,
  LoginInput,
  MeResponse,
  RegisterInput,
  User,
} from "@/types/auth";

export function register(input: RegisterInput): Promise<AuthResponse> {
  return apiRequest<AuthResponse>("/auth/register", {
    method: "POST",
    body: input,
  });
}

/** Response of GET /auth/username-availability — always 200. */
export interface UsernameAvailabilityResult {
  username: string;
  valid: boolean;
  available: boolean;
}

/**
 * Live availability check for the registration / username-setup forms.
 * Public endpoint — `valid` is false for inputs that fail the rule,
 * `available` is false when the normalized handle is already taken.
 */
export function checkUsernameAvailability(
  username: string,
): Promise<UsernameAvailabilityResult> {
  return apiRequest<UsernameAvailabilityResult>(
    `/auth/username-availability?username=${encodeURIComponent(username)}`,
  );
}

export function login(input: LoginInput): Promise<AuthResponse> {
  return apiRequest<AuthResponse>("/auth/login", {
    method: "POST",
    body: input,
  });
}

/**
 * "Continue with Google" — sends the Google credential to the backend,
 * which verifies it and either returns a session ({ user, accessToken })
 * or { requiresIntent } when a brand-new account still needs the
 * SHOPPER/SELLER choice.
 */
export function googleAuth(input: GoogleAuthInput): Promise<GoogleAuthResponse> {
  return apiRequest<GoogleAuthResponse>("/auth/google", {
    method: "POST",
    body: input,
  });
}

/**

/** Fetch the current user for a stored token (session bootstrap on refresh). */
export async function getMe(token: string): Promise<User> {
  const response = await apiRequest<MeResponse>("/auth/me", { token });
  return response.user;
}

/**
 * Record the 18+ self-declaration for accounts created before the
 * requirement existed. Idempotent; the server stamps the timestamp.
 */
export function confirmAgeDeclaration(
  token: string,
): Promise<{ user: User }> {
  return apiRequest<{ user: User }>("/users/me/age-confirmation", {
    method: "POST",
    token,
  });
}

export interface DeleteAccountInput {
  /** Must match the account email — the explicit confirmation step. */
  confirmEmail: string;
  /** Required when the account registered with a password. */
  password?: string;
}

/**
 * Irreversible account deletion — anonymises the account and removes
 * personal content server-side. Outstanding sessions die immediately.
 */
export function deleteAccount(
  token: string,
  input: DeleteAccountInput,
): Promise<{ deleted: boolean }> {
  return apiRequest<{ deleted: boolean }>("/users/me", {
    method: "DELETE",
    body: input,
    token,
  });
}

/**
 * Redeem an emailed account-verification link. Public endpoint — the
 * token is the credential; no session required.
 */
export function confirmEmailVerification(
  token: string,
): Promise<{ verified: true }> {
  return apiRequest<{ verified: true }>("/auth/email-verification/confirm", {
    method: "POST",
    body: { token },
  });
}

export interface ResendVerificationResult {
  status: "sent" | "already-verified";
  /** Dev-only raw token when Resend isn't configured. */
  devToken?: string | null;
}

/**
 * Resend the account verification email to the signed-in user.
 * Rate limited server-side; truthful 'already-verified' when done.
 */
export function resendEmailVerification(
  token: string,
): Promise<ResendVerificationResult> {
  return apiRequest<ResendVerificationResult>(
    "/auth/email-verification/resend",
    { method: "POST", token },
  );
}

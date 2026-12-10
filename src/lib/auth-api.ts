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

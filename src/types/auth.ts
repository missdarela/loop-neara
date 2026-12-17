/**
 * Auth-related types mirroring the NestJS backend contract.
 * Backend source of truth: backend/src/modules/auth (AuthService.PublicUser,
 * AuthResponse, JwtStrategy.AuthenticatedUser).
 */

/**
 * Signup intent — steers onboarding/navigation only, never restricts
 * access. Seller capability comes from the Vendor record; SHOPPER is
 * the default for accounts that never picked one.
 */
export type PrimaryIntent = "SHOPPER" | "SELLER";

export interface User {
  id: string;
  email: string;
  username: string | null;
  firstName: string;
  lastName: string;
  displayName: string | null;
  avatarUrl: string | null;
  primaryIntent: PrimaryIntent;
  /** Server-stamped 18+ declaration time; null until confirmed. */
  ageConfirmedAt: string | null;
  /** Server-stamped email verification time; null until verified. */
  emailVerifiedAt: string | null;
  createdAt: string;
}

/** Response body of POST /api/auth/register and POST /api/auth/login. */
export interface AuthResponse {
  user: User;
  accessToken: string;
  /** Dev-only: raw verification token when Resend isn't configured. */
  devVerificationToken?: string;
}

/** Response body of GET /api/auth/me. */
export interface MeResponse {
  user: User;
}

export interface RegisterInput {
  email: string;
  /** Global username — required, shared across Shopper/Creator/Vendor identities. */
  username: string;
  password: string;
  firstName: string;
  lastName: string;
  primaryIntent?: PrimaryIntent;
  /** Must be true — the unchecked-by-default 18+ declaration. */
  ageConfirmed: boolean;
}

export interface LoginInput {
  email: string;
  password: string;
}

/** POST /api/auth/google body — the Google Identity Services credential (ID token). */
export interface GoogleAuthInput {
  idToken: string;
  primaryIntent?: PrimaryIntent;
  /** Required (true) only when the call creates a NEW account. */
  ageConfirmed?: boolean;
}

/** Response body of POST /api/auth/google — a session, or { requiresIntent } for a new account. */
export type GoogleAuthResponse =
  | (AuthResponse & { isNewUser: boolean })
  | { requiresIntent: true; email: string; displayName: string | null };

"use client";

/**
 * Frontend auth state for LOOP NEARA.
 *
 * status is one of:
 *  - "loading"        — checking whether a stored session is still valid
 *  - "authenticated"  — a valid session exists; `user` is populated
 *  - "unauthenticated"— no session, or the stored token was rejected
 */

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { ApiError } from "@/lib/api";
import * as authApi from "@/lib/auth-api";
import {
  clearStoredToken,
  getStoredToken,
  setStoredToken,
} from "@/lib/token-storage";
import type {
  GoogleAuthResponse,
  LoginInput,
  PrimaryIntent,
  RegisterInput,
  User,
} from "@/types/auth";

type AuthStatus = "loading" | "authenticated" | "unauthenticated";

interface AuthContextValue {
  status: AuthStatus;
  user: User | null;
  /** Non-null when the session check hit a recoverable error (e.g. backend down). */
  sessionError: string | null;
  register: (input: RegisterInput) => Promise<void>;
  login: (input: LoginInput) => Promise<void>;
  loginWithGoogle: (
    idToken: string,
    primaryIntent?: PrimaryIntent,
    ageConfirmed?: boolean,
  ) => Promise<GoogleAuthResponse>;
  logout: () => void;
  /** Re-run the session check (e.g. after a transient network error). */
  refreshSession: () => void;
}

const AuthContext = createContext<AuthContextValue | null>(null);

/**
 * Only same-origin, root-relative paths are safe post-login redirect targets.
 * Prevents open-redirect via /login?next=https://evil.example.
 */
export function safeRedirectPath(next: string | null | undefined): string {
  if (next && next.startsWith("/") && !next.startsWith("//")) {
    return next;
  }
  return "/account";
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [status, setStatus] = useState<AuthStatus>("loading");
  const [user, setUser] = useState<User | null>(null);
  const [sessionError, setSessionError] = useState<string | null>(null);
  // Prevents stale /auth/me responses from overriding a newer login.
  const requestIdRef = useRef(0);

  const checkSession = useCallback(async () => {
    const requestId = ++requestIdRef.current;
    // Yield so the state updates below run asynchronously — setState must not
    // run synchronously inside the mount effect (react-hooks/set-state-in-effect).
    await Promise.resolve();
    if (requestId !== requestIdRef.current) return;

    const token = getStoredToken();
    if (!token) {
      setUser(null);
      setSessionError(null);
      setStatus("unauthenticated");
      return;
    }

    // Already signed in? Revalidate in the background instead of flashing
    // "loading" — flipping status would unmount protected pages (and any
    // unsaved form state) for the duration of the /auth/me round-trip.
    setStatus((prev) => (prev === "authenticated" ? prev : "loading"));
    setSessionError(null);
    try {
      const me = await authApi.getMe(token);
      if (requestId !== requestIdRef.current) return;
      setUser(me);
      setStatus("authenticated");
    } catch (error) {
      if (requestId !== requestIdRef.current) return;
      if (error instanceof ApiError && (error.status === 401 || error.status === 403)) {
        // Token rejected — drop it so we don't retry forever.
        clearStoredToken();
        setSessionError(null);
      } else {
        // Transient failure (network/5xx) — keep the token for the next check.
        setSessionError(
          "We could not verify your session. Check your connection or try again.",
        );
      }
      setUser(null);
      setStatus("unauthenticated");
    }
  }, []);

  useEffect(() => {
    // Defer into a callback so the session check's state updates don't run
    // synchronously inside the effect body.
    const timer = window.setTimeout(() => void checkSession(), 0);
    return () => window.clearTimeout(timer);
  }, [checkSession]);

  const register = useCallback(async (input: RegisterInput) => {
    const { user: newUser, accessToken } = await authApi.register(input);
    setStoredToken(accessToken);
    requestIdRef.current += 1;
    setUser(newUser);
    setSessionError(null);
    setStatus("authenticated");
  }, []);

  const login = useCallback(async (input: LoginInput) => {
    const { user: loggedInUser, accessToken } = await authApi.login(input);
    setStoredToken(accessToken);
    requestIdRef.current += 1;
    setUser(loggedInUser);
    setSessionError(null);
    setStatus("authenticated");
  }, []);

  const loginWithGoogle = useCallback(
    async (
      idToken: string,
      primaryIntent?: PrimaryIntent,
      ageConfirmed?: boolean,
    ) => {
      const result = await authApi.googleAuth({
        idToken,
        primaryIntent,
        ageConfirmed,
      });
      if ("requiresIntent" in result) {
        return result;
      }
      setStoredToken(result.accessToken);
      requestIdRef.current += 1;
      setUser(result.user);
      setSessionError(null);
      setStatus("authenticated");
      return result;
    },
    [],
  );

  const logout = useCallback(() => {
    clearStoredToken();
    requestIdRef.current += 1;
    setUser(null);
    setSessionError(null);
    setStatus("unauthenticated");
  }, []);

  const refreshSession = useCallback(() => {
    void checkSession();
  }, [checkSession]);

  const value = useMemo<AuthContextValue>(
    () => ({
      status,
      user,
      sessionError,
      register,
      login,
      loginWithGoogle,
      logout,
      refreshSession,
    }),
    [
      status,
      user,
      sessionError,
      register,
      login,
      loginWithGoogle,
      logout,
      refreshSession,
    ],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error("useAuth must be used inside <AuthProvider>");
  }
  return context;
}

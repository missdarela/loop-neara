"use client";

import { useState, type FormEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ApiError } from "@/lib/api";
import { FyndLogo } from "../brand/FyndLogo";
import { safeRedirectPath, useAuth } from "./AuthContext";
import { GoogleSignInButton } from "./GoogleSignInButton";

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

interface FieldErrors {
  email?: string;
  password?: string;
}

const inputClass =
  "w-full rounded-md border border-white/15 bg-background px-3 py-2 text-sm text-foreground placeholder:text-muted focus:border-accent focus:outline-none";
const labelClass = "block text-sm font-medium text-foreground";
const errorClass = "mt-1 text-xs text-accent";

/** Map backend errors onto fields / a top-level message. */
function toLoginError(error: unknown): { fields: FieldErrors; form: string } {
  if (error instanceof ApiError) {
    if (error.status === 401) {
      return { fields: {}, form: "Invalid email or password." };
    }
    if (error.status === 400) {
      return {
        fields: { email: error.message },
        form: "Please fix the errors below.",
      };
    }
    return { fields: {}, form: error.message };
  }
  return { fields: {}, form: "Something went wrong. Please try again." };
}

export function LoginForm({ next }: { next?: string }) {
  const { login, loginWithGoogle } = useAuth();
  const router = useRouter();

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [fieldErrors, setFieldErrors] = useState<FieldErrors>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  /** Post-auth destination. */
  function continueAfterAuth() {
    router.replace(next ? safeRedirectPath(next) : "/account");
  }

  async function handleGoogleCredential(idToken: string) {
    setFormError(null);
    setSubmitting(true);
    try {
      await loginWithGoogle(idToken);
      continueAfterAuth();
    } catch (error) {
      setFormError(
        error instanceof ApiError
          ? error.message
          : "Google sign-in failed. Please try again.",
      );
    } finally {
      setSubmitting(false);
    }
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setFormError(null);

    const errors: FieldErrors = {};
    if (!email.trim()) errors.email = "Email is required.";
    else if (!EMAIL_PATTERN.test(email.trim()))
      errors.email = "Enter a valid email address.";
    if (!password) errors.password = "Password is required.";

    setFieldErrors(errors);
    if (Object.keys(errors).length > 0) return;

    setSubmitting(true);
    try {
      await login({ email: email.trim(), password });
      continueAfterAuth();
    } catch (error) {
      const { fields, form } = toLoginError(error);
      setFieldErrors(fields);
      setFormError(form);
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <form
      onSubmit={handleSubmit}
      noValidate
      className="flex w-full max-w-sm flex-col gap-5 rounded-lg border border-white/10 bg-surface p-6"
    >
      <div className="flex justify-center">
        <FyndLogo height={38} />
      </div>
      <h1 className="text-xl font-semibold text-foreground">Log in</h1>

      {formError ? (
        <p role="alert" className="rounded-md bg-accent/10 px-3 py-2 text-sm text-accent">
          {formError}
        </p>
      ) : null}

      <div>
        <label htmlFor="login-email" className={labelClass}>
          Email
        </label>
        <input
          id="login-email"
          type="email"
          autoComplete="email"
          value={email}
          onChange={(event) => setEmail(event.target.value)}
          disabled={submitting}
          className={`${inputClass} mt-1`}
        />
        {fieldErrors.email ? (
          <p className={errorClass}>{fieldErrors.email}</p>
        ) : null}
      </div>

      <div>
        <label htmlFor="login-password" className={labelClass}>
          Password
        </label>
        <input
          id="login-password"
          type="password"
          autoComplete="current-password"
          value={password}
          onChange={(event) => setPassword(event.target.value)}
          disabled={submitting}
          className={`${inputClass} mt-1`}
        />
        {fieldErrors.password ? (
          <p className={errorClass}>{fieldErrors.password}</p>
        ) : null}
      </div>

      <button
        type="submit"
        disabled={submitting}
        className="rounded-md bg-accent px-4 py-2 text-sm font-semibold text-background transition-colors hover:bg-accent-hover disabled:cursor-not-allowed disabled:opacity-60"
      >
        {submitting ? "Logging in…" : "Log in"}
      </button>

      <div className="flex items-center gap-3" aria-hidden="true">
        <span className="h-px flex-1 bg-border" />
        <span className="text-xs text-muted">or</span>
        <span className="h-px flex-1 bg-border" />
      </div>

      <GoogleSignInButton
        onCredential={(idToken) => void handleGoogleCredential(idToken)}
        onError={setFormError}
        disabled={submitting}
      />

      <p className="text-sm text-muted">
        Don&apos;t have an account?{" "}
        <Link href="/register" className="text-accent hover:text-accent-hover">
          Sign up
        </Link>
      </p>

      <p className="text-sm text-muted">
        Suspended or moderated?{" "}
        <Link href="/appeal" className="text-accent hover:text-accent-hover">
          File an appeal
        </Link>
      </p>
    </form>
  );
}

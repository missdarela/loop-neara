"use client";

import { useState, type FormEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ApiError } from "@/lib/api";
import { useUsernameAvailability } from "@/lib/use-username-availability";
import {
  normalizeUsername,
  USERNAME_MAX_LENGTH,
  USERNAME_PATTERN,
} from "@/lib/username";
import { FyndLogo } from "../brand/FyndLogo";
import { safeRedirectPath, useAuth } from "./AuthContext";
import { GoogleSignInButton } from "./GoogleSignInButton";
import { IntentPicker } from "./IntentPicker";
import { UsernameAvailabilityHint } from "./UsernameAvailabilityHint";
import type { PrimaryIntent } from "@/types/auth";

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const PASSWORD_MIN = 8;
const PASSWORD_MAX = 72; // backend DTO limit (bcrypt truncation boundary)

interface FieldErrors {
  firstName?: string;
  lastName?: string;
  username?: string;
  email?: string;
  password?: string;
  confirmPassword?: string;
  age?: string;
}

const inputClass =
  "w-full rounded-md border border-border bg-background px-3 py-2 text-sm text-foreground placeholder:text-muted focus:border-accent focus:outline-none";
const labelClass = "block text-sm font-medium text-foreground";
const errorClass = "mt-1 text-xs text-accent";

function toRegisterError(error: unknown): { fields: FieldErrors; form: string | null } {
  if (error instanceof ApiError) {
    if (error.status === 409) {
      // Both unique collisions are 409 — the message names which one.
      if (error.message.toLowerCase().includes("username")) {
        return {
          fields: { username: "That username is already taken." },
          form: null,
        };
      }
      return {
        fields: { email: "An account with this email already exists." },
        form: null,
      };
    }
    if (error.status === 400) {
      return { fields: {}, form: error.message };
    }
    return { fields: {}, form: error.message };
  }
  return { fields: {}, form: "Something went wrong. Please try again." };
}

export function RegisterForm({ next }: { next?: string }) {
  const { register, loginWithGoogle } = useAuth();
  const router = useRouter();

  const [firstName, setFirstName] = useState("");
  const [lastName, setLastName] = useState("");
  const [username, setUsername] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [ageConfirmed, setAgeConfirmed] = useState(false);
  // Google sign-up continuation: a brand-new Google account first gets
  // requiresIntent, then re-posts the same idToken with intent + age.
  const [googlePending, setGooglePending] = useState<{
    idToken: string;
    intent: PrimaryIntent | null;
  } | null>(null);
  const [fieldErrors, setFieldErrors] = useState<FieldErrors>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const usernameAvailability = useUsernameAvailability(username);

  function validateAccountFields(): boolean {
    const errors: FieldErrors = {};
    if (!firstName.trim()) errors.firstName = "First name is required.";
    if (!lastName.trim()) errors.lastName = "Last name is required.";
    const normalizedUsername = normalizeUsername(username);
    if (!normalizedUsername) errors.username = "Username is required.";
    else if (!USERNAME_PATTERN.test(normalizedUsername))
      errors.username =
        "3–20 characters: lowercase letters, numbers and underscores.";
    else if (usernameAvailability.status === "taken")
      errors.username = "That username is already taken.";
    if (!email.trim()) errors.email = "Email is required.";
    else if (!EMAIL_PATTERN.test(email.trim()))
      errors.email = "Enter a valid email address.";
    if (!password) errors.password = "Password is required.";
    else if (password.length < PASSWORD_MIN)
      errors.password = `Password must be at least ${PASSWORD_MIN} characters.`;
    else if (password.length > PASSWORD_MAX)
      errors.password = `Password must be at most ${PASSWORD_MAX} characters.`;
    if (confirmPassword !== password)
      errors.confirmPassword = "Passwords do not match.";
    if (!ageConfirmed)
      errors.age = "Please confirm that you are 18 years or older.";

    setFieldErrors(errors);
    return Object.keys(errors).length === 0;
  }

  /** Post-auth destination. */
  function continueAfterAuth() {
    router.replace(next ? safeRedirectPath(next) : "/account");
  }

  async function handleGoogleCredential(idToken: string) {
    setFormError(null);
    setSubmitting(true);
    try {
      const result = await loginWithGoogle(idToken, undefined, ageConfirmed);
      if ("requiresIntent" in result) {
        // New Google account — ask SHOPPER/SELLER, then re-post.
        setGooglePending({ idToken, intent: null });
        return;
      }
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

  async function handleGoogleIntentConfirm() {
    if (!googlePending?.intent) return;
    setFormError(null);
    setSubmitting(true);
    try {
      await loginWithGoogle(
        googlePending.idToken,
        googlePending.intent,
        ageConfirmed,
      );
      setGooglePending(null);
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
    if (!validateAccountFields()) return;
    setSubmitting(true);
    try {
      await register({
        firstName: firstName.trim(),
        lastName: lastName.trim(),
        username: normalizeUsername(username),
        email: email.trim(),
        password,
        ageConfirmed: true,
      });
      continueAfterAuth();
    } catch (error) {
      const { fields, form } = toRegisterError(error);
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
      className="flex w-full max-w-sm flex-col gap-5 rounded-lg border border-border bg-surface p-6"
    >
      <div className="flex justify-center">
        <FyndLogo height={38} />
      </div>
      <h1 className="text-xl font-semibold text-foreground">Create account</h1>

      {formError ? (
        <p role="alert" className="rounded-md bg-accent-soft px-3 py-2 text-sm text-danger">
          {formError}
        </p>
      ) : null}

      <div className="grid grid-cols-2 gap-4">
        <div>
          <label htmlFor="register-first-name" className={labelClass}>
            First name
          </label>
          <input
            id="register-first-name"
            type="text"
            autoComplete="given-name"
            value={firstName}
            onChange={(event) => setFirstName(event.target.value)}
            disabled={submitting}
            className={`${inputClass} mt-1`}
          />
          {fieldErrors.firstName ? (
            <p className={errorClass}>{fieldErrors.firstName}</p>
          ) : null}
        </div>
        <div>
          <label htmlFor="register-last-name" className={labelClass}>
            Last name
          </label>
          <input
            id="register-last-name"
            type="text"
            autoComplete="family-name"
            value={lastName}
            onChange={(event) => setLastName(event.target.value)}
            disabled={submitting}
            className={`${inputClass} mt-1`}
          />
          {fieldErrors.lastName ? (
            <p className={errorClass}>{fieldErrors.lastName}</p>
          ) : null}
        </div>
      </div>

      <div>
        <label htmlFor="register-username" className={labelClass}>
          Username
        </label>
        <div className="mt-1 flex items-center rounded-md border border-border bg-background px-3 focus-within:border-accent">
          <span className="text-sm text-muted">@</span>
          <input
            id="register-username"
            type="text"
            autoComplete="username"
            value={username}
            onChange={(event) =>
              setUsername(
                event.target.value.toLowerCase().replace(/[^a-z0-9_]/g, ""),
              )
            }
            disabled={submitting}
            maxLength={USERNAME_MAX_LENGTH}
            placeholder="yourname"
            className="w-full bg-transparent px-1 py-2 text-sm text-foreground placeholder:text-muted focus:outline-none"
          />
        </div>
        {fieldErrors.username ? (
          <p className={errorClass}>{fieldErrors.username}</p>
        ) : (
          <UsernameAvailabilityHint state={usernameAvailability} />
        )}
      </div>

      <div>
        <label htmlFor="register-email" className={labelClass}>
          Email
        </label>
        <input
          id="register-email"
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
        <label htmlFor="register-password" className={labelClass}>
          Password
        </label>
        <input
          id="register-password"
          type="password"
          autoComplete="new-password"
          value={password}
          onChange={(event) => setPassword(event.target.value)}
          disabled={submitting}
          className={`${inputClass} mt-1`}
        />
        <p className="mt-1 text-xs text-muted">
          {PASSWORD_MIN}–{PASSWORD_MAX} characters.
        </p>
        {fieldErrors.password ? (
          <p className={errorClass}>{fieldErrors.password}</p>
        ) : null}
      </div>

      <div>
        <label htmlFor="register-confirm-password" className={labelClass}>
          Confirm password
        </label>
        <input
          id="register-confirm-password"
          type="password"
          autoComplete="new-password"
          value={confirmPassword}
          onChange={(event) => setConfirmPassword(event.target.value)}
          disabled={submitting}
          className={`${inputClass} mt-1`}
        />
        {fieldErrors.confirmPassword ? (
          <p className={errorClass}>{fieldErrors.confirmPassword}</p>
        ) : null}
      </div>

      {googlePending ? (
        <div className="flex flex-col gap-4">
          <h2 className="text-base font-semibold text-foreground">
            One more step
          </h2>
          <p className="text-sm text-muted">What are you here to do?</p>
          <IntentPicker
            value={googlePending.intent}
            onChange={(intent) =>
              setGooglePending((p) => (p ? { ...p, intent } : p))
            }
            disabled={submitting}
          />
          <button
            type="button"
            onClick={() => void handleGoogleIntentConfirm()}
            disabled={!googlePending.intent || submitting}
            className="rounded-md bg-accent px-4 py-2 text-sm font-semibold text-accent-foreground transition-colors hover:bg-accent-hover disabled:cursor-not-allowed disabled:opacity-60"
          >
            {submitting ? "Creating account…" : "Continue"}
          </button>
          <button
            type="button"
            onClick={() => setGooglePending(null)}
            disabled={submitting}
            className="text-sm text-muted hover:text-foreground"
          >
            Back
          </button>
        </div>
      ) : (
        <>
          <div>
            <label className="flex items-start gap-3 text-sm text-foreground">
              <input
                type="checkbox"
                checked={ageConfirmed}
                onChange={(event) => {
                  setAgeConfirmed(event.target.checked);
                  if (event.target.checked) {
                    setFieldErrors((e) => ({ ...e, age: undefined }));
                  }
                }}
                disabled={submitting}
                className="mt-0.5 h-4 w-4 shrink-0 accent-accent"
              />
              <span>I confirm that I am 18 years or older.</span>
            </label>
            {fieldErrors.age ? (
              <p className={errorClass}>{fieldErrors.age}</p>
            ) : null}
          </div>

          <button
            type="submit"
            disabled={submitting}
            className="rounded-md bg-accent px-4 py-2 text-sm font-semibold text-accent-foreground transition-colors hover:bg-accent-hover disabled:cursor-not-allowed disabled:opacity-60"
          >
            {submitting ? "Creating account…" : "Create account"}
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
            Already have an account?{" "}
            <Link href="/login" className="text-accent hover:text-accent-hover">
              Log in
            </Link>
          </p>
        </>
      )}
    </form>
  );
}

"use client";

/**
 * Post-login username completion — existing accounts created before the
 * global username requirement (e.g. Google sign-ups, legacy shoppers)
 * land here from ProtectedRoute until they pick a handle. One username
 * serves Shopper, Creator and Vendor identities.
 */

import { useEffect, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { ApiError } from "@/lib/api";
import { useUsernameAvailability } from "@/lib/use-username-availability";
import { updateMyProfile } from "@/lib/users-api";
import {
  normalizeUsername,
  USERNAME_MAX_LENGTH,
  USERNAME_PATTERN,
} from "@/lib/username";
import { FyndLogo } from "../brand/FyndLogo";
import { safeRedirectPath, useAuth } from "./AuthContext";
import { UsernameAvailabilityHint } from "./UsernameAvailabilityHint";

export function UsernameSetup({ next }: { next?: string }) {
  const { user, refreshSession } = useAuth();
  const router = useRouter();

  const [username, setUsername] = useState("");
  const [fieldError, setFieldError] = useState<string | null>(null);
  const [formError, setFormError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const availability = useUsernameAvailability(username);

  // Accounts that already have a handle never need this page.
  useEffect(() => {
    if (user?.username) {
      router.replace(next ? safeRedirectPath(next) : "/account");
    }
  }, [user, next, router]);

  if (user?.username) return null;

  const canSubmit =
    USERNAME_PATTERN.test(normalizeUsername(username)) &&
    availability.status !== "taken" &&
    !submitting;

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setFormError(null);
    const normalized = normalizeUsername(username);
    if (!USERNAME_PATTERN.test(normalized)) {
      setFieldError(
        "3–20 characters: lowercase letters, numbers and underscores.",
      );
      return;
    }
    if (availability.status === "taken") {
      setFieldError("That username is already taken.");
      return;
    }
    setFieldError(null);
    setSubmitting(true);
    try {
      await updateMyProfile({ username: normalized });
      refreshSession(); // pull the new username into AuthContext
      router.replace(next ? safeRedirectPath(next) : "/account");
    } catch (error) {
      if (error instanceof ApiError && error.status === 409) {
        setFieldError("That username is already taken.");
      } else {
        setFormError(
          error instanceof ApiError
            ? error.message
            : "Something went wrong. Please try again.",
        );
      }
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
        <FyndLogo height={30} />
      </div>
      <div>
        <h1 className="text-xl font-semibold text-foreground">
          Pick your username
        </h1>
        <p className="mt-1 text-sm text-muted">
          One handle for everything on FYND — shopping, creating and selling.
        </p>
      </div>

      {formError ? (
        <p
          role="alert"
          className="rounded-md bg-accent-soft px-3 py-2 text-sm text-danger"
        >
          {formError}
        </p>
      ) : null}

      <div>
        <label
          htmlFor="setup-username"
          className="block text-sm font-medium text-foreground"
        >
          Username
        </label>
        <div className="mt-1 flex items-center rounded-md border border-border bg-background px-3 focus-within:border-accent">
          <span className="text-sm text-muted">@</span>
          <input
            id="setup-username"
            type="text"
            autoComplete="username"
            autoFocus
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
        {fieldError ? (
          <p className="mt-1 text-xs text-accent">{fieldError}</p>
        ) : (
          <UsernameAvailabilityHint state={availability} />
        )}
      </div>

      <button
        type="submit"
        disabled={!canSubmit}
        className="rounded-md bg-accent px-4 py-2 text-sm font-semibold text-accent-foreground transition-colors hover:bg-accent-hover disabled:cursor-not-allowed disabled:opacity-60"
      >
        {submitting ? "Saving…" : "Continue"}
      </button>
    </form>
  );
}

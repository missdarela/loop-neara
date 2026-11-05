"use client";

/**
 * Simple protected-area placeholder: shows the authenticated user's profile
 * fields and a log-out action. Replaced by the real account UI in later tasks.
 */

import { Storefront } from "@phosphor-icons/react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useAuth } from "./AuthContext";

export function AccountPanel() {
  const { user, logout } = useAuth();
  const router = useRouter();

  if (!user) return null; // ProtectedRoute guarantees authenticated

  function handleLogout() {
    logout();
    router.replace("/");
  }

  return (
    <section className="w-full max-w-sm rounded-lg border border-border bg-surface p-6">
      <h1 className="text-xl font-semibold text-foreground">Account</h1>
      <dl className="mt-4 space-y-3 text-sm">
        <div>
          <dt className="text-muted">Name</dt>
          <dd className="text-foreground">
            {user.displayName ?? `${user.firstName} ${user.lastName}`}
          </dd>
        </div>
        <div>
          <dt className="text-muted">Email</dt>
          <dd className="text-foreground">{user.email}</dd>
        </div>
        <div>
          <dt className="text-muted">Member since</dt>
          <dd className="text-foreground">
            {new Date(user.createdAt).toLocaleDateString()}
          </dd>
        </div>
        <div>
          <dt className="text-muted">Here to</dt>
          <dd className="text-foreground">
            {user.primaryIntent === "SELLER"
              ? "Sell products & services"
              : "Find products & services"}
          </dd>
        </div>
      </dl>

      {/* Vendor upgrade — same account, never a second login */}
      <Link
        href="/sell"
        className="mt-6 flex w-full items-center justify-center gap-2 rounded-full bg-accent px-4 py-3 text-sm font-bold text-accent-foreground transition-colors hover:bg-accent-hover focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
      >
        <Storefront size={18} weight="duotone" aria-hidden="true" />
        Sell on LOOP NEARA
      </Link>

      <button
        type="button"
        onClick={handleLogout}
        className="mt-3 w-full rounded-md border border-border px-4 py-2 text-sm font-semibold text-foreground transition-colors hover:border-accent hover:text-accent"
      >
        Log out
      </button>
    </section>
  );
}

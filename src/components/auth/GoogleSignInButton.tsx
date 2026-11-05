"use client";

/**
 * "Continue with Google" — Google Identity Services (GIS) button.
 *
 * Loads the official accounts.google.com/gsi/client script, renders the
 * standard Google button, and forwards the returned ID token (credential)
 * to the parent. The token is verified by the backend — nothing here is
 * trusted server-side until POST /auth/google checks it.
 *
 * Renders a disabled placeholder when NEXT_PUBLIC_GOOGLE_CLIENT_ID is
 * unset, and reports script-load / credential failures via onError.
 */

import { useEffect, useRef, useState } from "react";

const GIS_SCRIPT_SRC = "https://accounts.google.com/gsi/client";
const CLIENT_ID = process.env.NEXT_PUBLIC_GOOGLE_CLIENT_ID;

interface GoogleAccountsId {
  initialize: (config: {
    client_id: string;
    callback: (response: { credential?: string }) => void;
  }) => void;
  renderButton: (
    parent: HTMLElement,
    options: Record<string, string | number>,
  ) => void;
}

interface WindowWithGoogle extends Window {
  google?: { accounts: { id: GoogleAccountsId } };
}

export function GoogleSignInButton({
  onCredential,
  onError,
  disabled,
}: {
  onCredential: (idToken: string) => void;
  onError: (message: string) => void;
  disabled?: boolean;
}) {
  const containerRef = useRef<HTMLDivElement>(null);
  const [scriptReady, setScriptReady] = useState(false);
  // The latest callbacks — GIS calls the one registered at init time, so
  // keep it stable and delegate through refs to avoid re-initializing.
  const credentialRef = useRef(onCredential);
  const errorRef = useRef(onError);
  useEffect(() => {
    credentialRef.current = onCredential;
    errorRef.current = onError;
  }, [onCredential, onError]);

  // Surface a dev hint once — a missing client ID otherwise looks like
  // a silently broken button.
  useEffect(() => {
    if (!CLIENT_ID) {
      console.warn(
        "GoogleSignInButton: NEXT_PUBLIC_GOOGLE_CLIENT_ID is not set — " +
          "sign-in is disabled. Add it to .env and restart next dev.",
      );
    }
  }, []);

  // Load the GIS script once.
  useEffect(() => {
    if (!CLIENT_ID) return;
    const existing = document.querySelector<HTMLScriptElement>(
      `script[src="${GIS_SCRIPT_SRC}"]`,
    );
    if (existing) {
      if ((window as WindowWithGoogle).google?.accounts?.id) {
        // Script already loaded (e.g. page navigation) — defer so the
        // setState doesn't run synchronously inside the effect body.
        const timer = window.setTimeout(() => setScriptReady(true), 0);
        return () => window.clearTimeout(timer);
      }
      const onLoad = () => setScriptReady(true);
      existing.addEventListener("load", onLoad);
      return () => existing.removeEventListener("load", onLoad);
    }
    const script = document.createElement("script");
    script.src = GIS_SCRIPT_SRC;
    script.async = true;
    script.defer = true;
    script.onload = () => setScriptReady(true);
    script.onerror = () =>
      errorRef.current("Google sign-in couldn't load. Check your connection.");
    document.head.appendChild(script);
  }, []);

  // Initialize and render the official button once the script is ready.
  useEffect(() => {
    const gis = (window as WindowWithGoogle).google?.accounts?.id;
    const container = containerRef.current;
    if (!scriptReady || !gis || !container || !CLIENT_ID) return;

    gis.initialize({
      client_id: CLIENT_ID,
      callback: (response) => {
        if (response.credential) {
          credentialRef.current(response.credential);
        } else {
          errorRef.current("Google sign-in failed. Please try again.");
        }
      },
    });
    container.replaceChildren();
    gis.renderButton(container, {
      type: "standard",
      theme: "outline",
      size: "large",
      text: "continue_with",
      shape: "rectangular",
      width: container.offsetWidth || 320,
    });
  }, [scriptReady]);

  if (!CLIENT_ID) {
    // Feature not configured — render a disabled placeholder rather than
    // a broken button (the backend will 401 anyway without GOOGLE_CLIENT_ID).
    return (
      <button
        type="button"
        disabled
        title="Google sign-in is not configured"
        className="flex h-10 w-full items-center justify-center gap-2 rounded-md border border-border bg-surface-muted text-sm font-medium text-muted"
      >
        Continue with Google
      </button>
    );
  }

  return (
    <div className={disabled ? "pointer-events-none opacity-60" : undefined}>
      <div ref={containerRef} className="min-h-10 w-full" />
    </div>
  );
}

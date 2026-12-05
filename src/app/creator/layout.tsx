import type { Metadata } from "next";
import type { ReactNode } from "react";
import { ProtectedRoute } from "@/components/auth/ProtectedRoute";
import { CreatorStudioShell } from "@/components/creators/CreatorStudioShell";

export const metadata: Metadata = {
  title: "Creator Studio",
};

/**
 * /creator — Creator Studio. Any authenticated user may create and
 * manage creator content; this is deliberately NOT vendor-gated so
 * creators and vendors can coexist on one account.
 */
export default function CreatorLayout({ children }: { children: ReactNode }) {
  return (
    <ProtectedRoute>
      <CreatorStudioShell>{children}</CreatorStudioShell>
    </ProtectedRoute>
  );
}

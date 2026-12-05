import type { Metadata } from "next";
import type { ReactNode } from "react";
import { ProtectedRoute } from "@/components/auth/ProtectedRoute";
import { DashboardShell } from "@/components/dashboard/DashboardShell";
import { VendorDashboardProvider } from "@/components/dashboard/VendorDashboardContext";

export const metadata: Metadata = {
  title: "Vendor Dashboard",
};

/**
 * /dashboard — vendor-only area. requireVendor sends shoppers to /sell;
 * the session is never touched, so switching back to shopping is just
 * navigation.
 */
export default function DashboardLayout({ children }: { children: ReactNode }) {
  return (
    <ProtectedRoute requireVendor>
      <VendorDashboardProvider>
        <DashboardShell>{children}</DashboardShell>
      </VendorDashboardProvider>
    </ProtectedRoute>
  );
}

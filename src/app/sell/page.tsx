import type { Metadata } from "next";
import { ProtectedRoute } from "@/components/auth/ProtectedRoute";
import { SellPanel } from "@/components/vendors/SellPanel";

export const metadata: Metadata = {
  title: "Sell on LOOP NEARA",
};

export default function SellPage() {
  return (
    <ProtectedRoute>
      <main className="flex flex-1 items-center justify-center px-6 py-12">
        <SellPanel />
      </main>
    </ProtectedRoute>
  );
}

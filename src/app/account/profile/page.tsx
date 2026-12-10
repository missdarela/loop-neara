import type { Metadata } from "next";
import { ProfileEditor } from "@/components/account/ProfileEditor";
import { ProtectedRoute } from "@/components/auth/ProtectedRoute";

export const metadata: Metadata = {
  title: "Profile",
};

export default function AccountProfilePage() {
  return (
    <ProtectedRoute>
      <main className="flex-1 px-6 py-12">
        <ProfileEditor />
      </main>
    </ProtectedRoute>
  );
}

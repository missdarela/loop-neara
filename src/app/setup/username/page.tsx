import type { Metadata } from "next";
import { ProtectedRoute } from "@/components/auth/ProtectedRoute";
import { UsernameSetup } from "@/components/auth/UsernameSetup";

export const metadata: Metadata = {
  title: "Pick your username",
};

export default async function UsernameSetupPage({
  searchParams,
}: {
  searchParams: Promise<{ next?: string }>;
}) {
  const { next } = await searchParams;

  return (
    <ProtectedRoute>
      <main className="flex flex-1 items-center justify-center px-6 py-12">
        <UsernameSetup next={next} />
      </main>
    </ProtectedRoute>
  );
}

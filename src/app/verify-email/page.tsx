import type { Metadata } from "next";
import { VerifyEmail } from "@/components/auth/VerifyEmail";

export const metadata: Metadata = {
  title: "Verify email · FYND",
};

export default function VerifyEmailPage() {
  return (
    <main className="flex flex-1 items-center justify-center px-6 py-12">
      <VerifyEmail />
    </main>
  );
}

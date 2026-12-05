import type { Metadata } from "next";
import { VerifyContact } from "@/components/vendors/VerifyContact";

export const metadata: Metadata = {
  title: "Verify contact — LOOP NEARA",
};

export default function VerifyContactPage() {
  return (
    <main className="flex flex-1 items-center justify-center px-6 py-12">
      <VerifyContact />
    </main>
  );
}

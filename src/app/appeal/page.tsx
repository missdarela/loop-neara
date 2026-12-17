import type { Metadata } from "next";
import { AppealForm } from "@/components/safety/AppealForm";

export const metadata: Metadata = {
  title: "Appeal a decision",
};

export default function AppealPage() {
  return (
    <main className="mx-auto w-full max-w-2xl flex-1 px-6 py-12">
      <h1 className="mb-2 text-2xl font-bold">Appeal a moderation decision</h1>
      <p className="mb-8 text-sm text-muted">
        Suspended accounts and removed content can be appealed here. An
        authorised reviewer will look at your case.
      </p>
      <AppealForm />
    </main>
  );
}

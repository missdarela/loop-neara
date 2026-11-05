import type { Metadata } from "next";
import { Suspense } from "react";
import { SearchPage } from "@/components/search/SearchPage";

export const metadata: Metadata = {
  title: "Search",
  description: "Search products and services on LOOP NEARA.",
};

// SearchPage reads useSearchParams, which requires a Suspense boundary
// in Next.js — the whole page is client-side anyway.
export default function Search() {
  return (
    <Suspense>
      <SearchPage />
    </Suspense>
  );
}

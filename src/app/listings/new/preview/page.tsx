import type { Metadata } from "next";
import { ListingPreviewStep } from "@/components/listings/ListingPreviewStep";

export const metadata: Metadata = {
  title: "Create a listing — Preview & publish",
};

export default function CreateListingPreviewPage() {
  return <ListingPreviewStep />;
}

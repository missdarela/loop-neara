import type { Metadata } from "next";
import { ListingVideoStep } from "@/components/listings/ListingVideoStep";

export const metadata: Metadata = {
  title: "Create a listing — Video",
};

export default function CreateListingVideoPage() {
  return <ListingVideoStep />;
}

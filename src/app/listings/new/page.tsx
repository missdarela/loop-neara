import type { Metadata } from "next";
import { ListingTypeStep } from "@/components/listings/ListingTypeStep";

export const metadata: Metadata = {
  title: "Create a listing",
};

export default function CreateListingPage() {
  return <ListingTypeStep />;
}

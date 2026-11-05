import type { Metadata } from "next";
import { ListingLocationStep } from "@/components/listings/ListingLocationStep";

export const metadata: Metadata = {
  title: "Set Location – Create Listing – LOOP NEARA",
};

export default function CreateListingLocationPage() {
  return <ListingLocationStep />;
}

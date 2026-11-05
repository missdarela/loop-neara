import type { Metadata } from "next";
import { ListingPriceStep } from "@/components/listings/ListingPriceStep";

export const metadata: Metadata = {
  title: "Set your price – Create Listing – LOOP NEARA",
};

export default function CreateListingPricePage() {
  return <ListingPriceStep />;
}

import type { Metadata } from "next";
import { ListingDetailsStep } from "@/components/listings/ListingDetailsStep";

export const metadata: Metadata = {
  title: "Create a listing — Details",
};

export default function CreateListingDetailsPage() {
  return <ListingDetailsStep />;
}

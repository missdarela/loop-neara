import type { Metadata } from "next";
import { ListingCategoryStep } from "@/components/listings/ListingCategoryStep";

export const metadata: Metadata = {
  title: "Create a listing — Category",
};

export default function CreateListingCategoryPage() {
  return <ListingCategoryStep />;
}

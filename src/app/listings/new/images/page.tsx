import type { Metadata } from "next";
import { ListingImageStep } from "@/components/listings/ListingImageStep";

export const metadata: Metadata = {
  title: "Create a listing — Photos",
};

export default function CreateListingImagesPage() {
  return <ListingImageStep />;
}

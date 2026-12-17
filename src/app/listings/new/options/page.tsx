import type { Metadata } from "next";
import { ListingOptionsStep } from "@/components/listings/ListingOptionsStep";

export const metadata: Metadata = {
  title: "Create a listing · Details",
};

export default function CreateListingOptionsPage() {
  return <ListingOptionsStep />;
}

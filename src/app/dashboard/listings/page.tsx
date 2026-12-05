import type { Metadata } from "next";
import { ListingsManager } from "@/components/dashboard/ListingsManager";

export const metadata: Metadata = {
  title: "Listings — Vendor Dashboard",
};

export default function DashboardListingsPage() {
  return <ListingsManager />;
}

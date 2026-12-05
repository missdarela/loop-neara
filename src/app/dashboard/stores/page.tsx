import type { Metadata } from "next";
import { StoresList } from "@/components/dashboard/StoresList";

export const metadata: Metadata = {
  title: "Stores — Vendor Dashboard",
};

export default function DashboardStoresPage() {
  return <StoresList />;
}

import type { Metadata } from "next";
import { DashboardReviews } from "@/components/dashboard/DashboardReviews";

export const metadata: Metadata = {
  title: "Reviews · Vendor Dashboard",
};

export default function DashboardReviewsPage() {
  return <DashboardReviews />;
}

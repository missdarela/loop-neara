import { ProtectedRoute } from "@/components/auth/ProtectedRoute";
import { CreateListingProvider } from "@/components/listings/CreateListingContext";

/**
 * Wizard-scoped layout — mounts the shared draft provider so the listing
 * draft (type, video, …) survives client-side navigation between steps.
 *
 * Every wizard route requires a signed-in user with a Vendor account:
 * unauthenticated → /login?next=<this step>, non-vendor → /sell.
 */
export default function CreateListingLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <ProtectedRoute requireVendor>
      <CreateListingProvider>{children}</CreateListingProvider>
    </ProtectedRoute>
  );
}

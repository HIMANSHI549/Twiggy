import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { PageContainer } from "@/components/layout/page-container";
import { PageHeading } from "@/components/layout/page-heading";
import { OrderTrackingView } from "@/components/orders/order-tracking-view";
import { ErrorState } from "@/components/ui/error-state";
import { ApiRequestError, createApiClient } from "@/lib/api-client";
import { getSession, getSessionToken } from "@/lib/auth-server";
import { trackedOrderSchema } from "@/lib/cart-schemas";
import Link from "next/link";
import { Button } from "@/components/ui/button";

export const metadata: Metadata = {
  title: "Track order",
};

export const instant = false;

export default async function OrderDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const user = await getSession();
  if (!user) redirect("/login");
  const token = await getSessionToken();
  if (!token) redirect("/login");

  const { id } = await params;
  let order = null;
  let loadError: string | null = null;
  try {
    const response = await createApiClient().commerce.request<unknown>(
      `/api/orders/${encodeURIComponent(id)}/track`,
      { cache: "no-store" },
      `Bearer ${token}`,
    );
    order = trackedOrderSchema.parse(response).data;
  } catch (error) {
    if (error instanceof ApiRequestError && error.code === "ORDER_NOT_FOUND") {
      loadError = "Order was not found for your account.";
    } else {
      loadError = "Order tracking details could not be loaded right now.";
    }
  }

  return (
    <PageContainer className="py-16 sm:py-20">
      <PageHeading
        eyebrow="Order tracking"
        title="Track your order."
        description="Live status updates directly from the authenticated Commerce API."
      />
      <div className="mt-10">
        {loadError ? (
          <div className="space-y-4">
            <ErrorState title="Order unavailable" description={loadError} />
            <div className="flex flex-wrap gap-3">
              <Link href="/orders">
                <Button>Back to order history</Button>
              </Link>
              <Link href="/restaurants">
                <Button variant="secondary">Browse restaurants</Button>
              </Link>
            </div>
          </div>
        ) : (
          <OrderTrackingView orderId={id} initialOrder={order} />
        )}
      </div>
    </PageContainer>
  );
}

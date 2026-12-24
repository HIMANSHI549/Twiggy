import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { PageContainer } from "@/components/layout/page-container";
import { PageHeading } from "@/components/layout/page-heading";
import { OrderHistoryList } from "@/components/orders/order-history-list";
import { Button } from "@/components/ui/button";
import { getSession, getSessionToken } from "@/lib/auth-server";
import { createApiClient } from "@/lib/api-client";
import { orderListSchema, orderStatusSchema } from "@/lib/cart-schemas";

export const metadata: Metadata = {
  title: "Order history",
};

export const instant = false;

export default async function OrdersPage() {
  const user = await getSession();
  if (!user) redirect("/login");
  const token = await getSessionToken();
  if (!token) redirect("/login");

  let initialOrders;
  let initialError: string | null = null;
  try {
    const response = await createApiClient().commerce.request<unknown>(
      "/api/orders",
      { cache: "no-store" },
      `Bearer ${token}`,
    );
    const parsed = orderListSchema.parse(response);
    initialOrders = parsed.data.map((order) => ({
      id: order.id,
      status: orderStatusSchema.parse(order.status),
      total: order.total,
      createdAt: order.createdAt,
      restaurant: order.restaurant,
    }));
  } catch {
    initialError = "Order history could not be loaded.";
  }

  return (
    <PageContainer className="py-16 sm:py-20">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <PageHeading
          eyebrow="Order history"
          title="Your orders"
          description="Backend-generated order references and current statuses."
        />
        <div className="flex flex-wrap gap-3">
          <Link href="/restaurants">
            <Button variant="secondary" size="sm">Browse restaurants</Button>
          </Link>
          <Link href="/profile">
            <Button variant="secondary" size="sm">Profile</Button>
          </Link>
        </div>
      </div>
      <div className="mt-12">
        <OrderHistoryList
          initialOrders={initialOrders}
          initialError={initialError}
        />
      </div>
    </PageContainer>
  );
}

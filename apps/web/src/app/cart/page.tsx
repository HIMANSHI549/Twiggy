import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { CartPage } from "@/components/cart/cart-page";
import { PageContainer } from "@/components/layout/page-container";
import { PageHeading } from "@/components/layout/page-heading";
import { getSession } from "@/lib/auth-server";

export const metadata: Metadata = {
  title: "Your cart",
};

export const instant = false;

export default async function CartRoute() {
  const user = await getSession();
  if (!user) redirect("/login");
  return (
    <PageContainer className="py-16 sm:py-20">
      <PageHeading
        eyebrow="Your cart"
        title="Review your dishes."
        description="Quantities, prices and totals come from the authenticated Commerce API."
      />
      <div className="mt-12">
        <CartPage />
      </div>
    </PageContainer>
  );
}

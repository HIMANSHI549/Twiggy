import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { CheckoutPage } from "@/components/checkout/checkout-page";
import { PageContainer } from "@/components/layout/page-container";
import { PageHeading } from "@/components/layout/page-heading";
import { getSession } from "@/lib/auth-server";

export const metadata: Metadata = {
  title: "Checkout",
};

export const instant = false;

export default async function CheckoutRoute({ searchParams }: { searchParams: Promise<{ group?: string }> }) {
  const { group } = await searchParams;
  const user = await getSession();
  if (!user) redirect("/login");
  return (
    <PageContainer className="py-16 sm:py-20">
      <PageHeading
        eyebrow="Checkout"
        title="Review and confirm."
        description="The order preview and confirmation are generated and validated by the trusted backend."
      />
      <div className="mt-12">
        <CheckoutPage key={group ?? "personal"} groupId={group} />
      </div>
    </PageContainer>
  );
}

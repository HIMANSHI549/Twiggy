import type { Metadata } from "next";
import { notFound } from "next/navigation";
import Link from "next/link";
import { ArrowLeft, Clock3, Star } from "lucide-react";
import { PageContainer } from "@/components/layout/page-container";
import { PageHeading } from "@/components/layout/page-heading";
import { MenuList } from "@/components/restaurants/menu-list";
import { ErrorState } from "@/components/ui/error-state";
import { ApiRequestError } from "@/lib/api-client";
import { fetchMenu, fetchRestaurant } from "@/lib/restaurant-data";

export const metadata: Metadata = {
  title: "Restaurant details",
};

export const instant = false;

export default async function RestaurantDetailsPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  let restaurant;
  let menu;
  try {
    [restaurant, menu] = await Promise.all([
      fetchRestaurant(id),
      fetchMenu(id),
    ]);
  } catch (error) {
    if (
      error instanceof ApiRequestError &&
      error.code === "RESTAURANT_NOT_FOUND"
    ) {
      notFound();
    }
    return (
      <PageContainer className="py-16 sm:py-20">
        <PageHeading
          eyebrow={`Restaurant · ${id}`}
          title="Restaurant details unavailable"
          description="The restaurant or menu could not be loaded from the Commerce API."
        />
        <div className="mt-12">
          <ErrorState
            title="Unable to load restaurant"
            description="Please return to discovery and try again."
          />
          <Link
            href="/restaurants"
            className="mt-5 inline-flex items-center gap-2 text-sm font-semibold text-[#e75b38]"
          >
            <ArrowLeft size={16} />
            Back to discovery
          </Link>
        </div>
      </PageContainer>
    );
  }

  return (
    <PageContainer className="py-16 sm:py-20">
      <Link
        href="/restaurants"
        className="inline-flex items-center gap-2 text-sm font-semibold text-[#e75b38]"
      >
        <ArrowLeft size={16} />
        Back to discovery
      </Link>
      <div className="mt-8">
        <PageHeading
          eyebrow={`${restaurant.cuisine} · ${restaurant.city}`}
          title={restaurant.name}
          description={restaurant.description}
        />
      </div>
      <div className="mt-8 flex flex-wrap gap-4 text-sm text-[#746b64]">
        <span className="flex items-center gap-1.5">
          <Star size={16} className="fill-[#efb94b] text-[#efb94b]" />
          {restaurant.rating.toFixed(1)} rating
        </span>
        <span>Price band {restaurant.priceBand}</span>
        <span className="flex items-center gap-1.5">
          <Clock3 size={16} />
          {restaurant.openHours}
        </span>
        <span className={restaurant.isOpen ? "text-[#477b52]" : "text-[#b4422b]"}>
          {restaurant.isOpen ? "Open" : "Closed"}
        </span>
      </div>
      {!restaurant.isOpen ? (
        <div role="status" className="mt-8 rounded-2xl border border-[#efc8bc] bg-[#fff4f1] p-5 text-sm text-[#7d4d42]">
          This restaurant is currently closed. Menu details are shown for reference.
        </div>
      ) : null}
      {restaurant.isOpen ? (
        <Link href={`/groups?restaurant=${encodeURIComponent(restaurant.id)}`} className="mt-5 inline-block text-sm font-semibold text-[#b4422b] underline">Start a group order</Link>
      ) : null}
      <section className="mt-12">
        <h2 className="text-2xl font-semibold tracking-tight text-[#25211e]">
          Menu
        </h2>
        <p className="mt-2 text-sm text-[#746b64]">
          Dietary classifications and allergen information come from the
          Commerce API and remain subject to backend guardrails.
        </p>
        <div className="mt-6">
          <MenuList dishes={menu.data} restaurantOpen={restaurant.isOpen} />
        </div>
      </section>
    </PageContainer>
  );
}

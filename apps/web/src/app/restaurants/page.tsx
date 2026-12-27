import type { Metadata } from "next";
import { PageContainer } from "@/components/layout/page-container";
import { PageHeading } from "@/components/layout/page-heading";
import {
  DiscoveryEmpty,
  DiscoveryError,
} from "@/components/restaurants/discovery-state";
import { RestaurantFilters } from "@/components/restaurants/restaurant-filters";
import { WeatherRecommendations } from "@/components/restaurants/weather-recommendations";
import { RestaurantGrid } from "@/components/restaurants/restaurant-grid";
import { RestaurantPagination } from "@/components/restaurants/pagination";
import { fetchRestaurants } from "@/lib/restaurant-data";
import {
  restaurantSearchSchema,
  type RestaurantSearch,
} from "@/lib/restaurant-schemas";

export const metadata: Metadata = {
  title: "Restaurants",
};

export const instant = false;

type SearchParams = Record<string, string | string[] | undefined>;

function normalizedSearchParams(searchParams: SearchParams) {
  return Object.fromEntries(
    Object.entries(searchParams).map(([key, value]) => [
      key,
      Array.isArray(value) ? value[0] : value,
    ]),
  );
}

function queryFromSearch(search: RestaurantSearch) {
  const query = new URLSearchParams();
  for (const [key, value] of Object.entries(search)) {
    if (value !== undefined) query.set(key, String(value));
  }
  return query;
}

export default async function RestaurantsPage({
  searchParams,
}: {
  searchParams: Promise<SearchParams>;
}) {
  const raw = normalizedSearchParams(await searchParams);
  const parsed = restaurantSearchSchema.safeParse(raw);
  const search = parsed.success
    ? parsed.data
    : restaurantSearchSchema.parse({});
  const query = queryFromSearch(search);

  let result;
  try {
    result = await fetchRestaurants(search);
  } catch {
    return (
      <PageContainer className="py-16 sm:py-20">
        <PageHeading
          eyebrow="Restaurant discovery"
          title="Find something worth craving."
          description="Search the live restaurant catalogue using backend-supported filters."
        />
        <div className="mt-12">
          <RestaurantFilters initial={search} />
          <div className="mt-8">
            <DiscoveryError retryHref={`/restaurants?${query.toString()}`} />
          </div>
        </div>
      </PageContainer>
    );
  }

  return (
    <PageContainer className="py-16 sm:py-20">
      <PageHeading
        eyebrow="Restaurant discovery"
        title="Find something worth craving."
        description="Search the live restaurant catalogue using backend-supported filters."
      />
      {!parsed.success ? (
        <p role="alert" className="mt-5 text-sm text-[#b4422b]">
          Some filter values were invalid and were reset.
        </p>
      ) : null}
      <WeatherRecommendations initialCity={search.city} />
      <div className="mt-12">
        <RestaurantFilters initial={search} />
        <div className="mt-8">
          {result.data.length === 0 ? (
            <DiscoveryEmpty />
          ) : (
            <>
              <p className="mb-5 text-sm text-[#746b64]">
                {result.pagination.total} restaurant
                {result.pagination.total === 1 ? "" : "s"} found
              </p>
              <RestaurantGrid restaurants={result.data} />
              <RestaurantPagination
                page={search.page}
                totalPages={result.pagination.totalPages}
                query={query}
              />
            </>
          )}
        </div>
      </div>
    </PageContainer>
  );
}

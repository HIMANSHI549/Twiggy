import type { Restaurant } from "@/lib/types";
import { RestaurantCard } from "./restaurant-card";

export function RestaurantGrid({
  restaurants,
}: {
  restaurants: Restaurant[];
}) {
  return (
    <div className="grid gap-5 md:grid-cols-2 xl:grid-cols-3">
      {restaurants.map((restaurant) => (
        <RestaurantCard key={restaurant.id} restaurant={restaurant} />
      ))}
    </div>
  );
}

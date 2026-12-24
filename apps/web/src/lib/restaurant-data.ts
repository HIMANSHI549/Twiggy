import "server-only";
import { createApiClient } from "./api-client";
import {
  menuSchema,
  restaurantDetailSchema,
  restaurantListSchema,
  type RestaurantSearch,
} from "./restaurant-schemas";
import type {
  MenuResponse,
  RestaurantDetail,
  RestaurantListResponse,
} from "./types";

export async function fetchRestaurants(
  search: RestaurantSearch,
): Promise<RestaurantListResponse> {
  const query = new URLSearchParams();
  for (const [key, value] of Object.entries(search)) {
    if (value !== undefined) query.set(key, String(value));
  }
  const response = await createApiClient().commerce.request<unknown>(
    `/api/restaurants?${query.toString()}`,
    { cache: "no-store" },
  );
  return restaurantListSchema.parse(response) as RestaurantListResponse;
}

export async function fetchRestaurant(
  id: string,
): Promise<RestaurantDetail> {
  const response = await createApiClient().commerce.request<unknown>(
    `/api/restaurants/${encodeURIComponent(id)}`,
    { cache: "no-store" },
  );
  return restaurantDetailSchema.parse(response).data as RestaurantDetail;
}

export async function fetchMenu(id: string): Promise<MenuResponse> {
  const response = await createApiClient().commerce.request<unknown>(
    `/api/restaurants/${encodeURIComponent(id)}/menu?limit=100`,
    { cache: "no-store" },
  );
  return menuSchema.parse(response) as MenuResponse;
}

import fs from "node:fs";
import path from "node:path";
import dotenv from "dotenv";
import { PrismaClient } from "@prisma/client";

dotenv.config({ path: path.resolve(process.cwd(), "../../.env") });

const prisma = new PrismaClient();

type RestaurantSeed = {
  id: string;
  name: string;
  city: string;
  cuisine: string;
  description: string;
  lat: number;
  lng: number;
  rating: number;
  open_hours: string;
  is_open: boolean;
  price_band: number;
};

type DishSeed = {
  id: string;
  restaurant_id: string;
  name: string;
  veg_type: string;
  jain_friendly: boolean;
  spice_level: number;
  allergens: string[];
  price: number;
  prep_minutes: number;
  rating: number;
};

async function main() {
  const dataRoot = path.resolve(process.cwd(), "../../data");
  const restaurants = JSON.parse(
    fs.readFileSync(path.join(dataRoot, "restaurants/restaurants.json"), "utf8"),
  ) as RestaurantSeed[];
  const dishes = JSON.parse(
    fs.readFileSync(path.join(dataRoot, "dishes/dishes.json"), "utf8"),
  ) as DishSeed[];

  await prisma.$transaction([
    ...restaurants.map((restaurant) =>
      prisma.restaurant.upsert({
        where: { id: restaurant.id },
        create: {
          id: restaurant.id,
          name: restaurant.name,
          city: restaurant.city,
          cuisine: restaurant.cuisine,
          description: restaurant.description,
          latitude: restaurant.lat,
          longitude: restaurant.lng,
          rating: restaurant.rating,
          openHours: restaurant.open_hours,
          isOpen: restaurant.is_open,
          priceBand: restaurant.price_band,
        },
        update: {
          name: restaurant.name,
          city: restaurant.city,
          cuisine: restaurant.cuisine,
          description: restaurant.description,
          latitude: restaurant.lat,
          longitude: restaurant.lng,
          rating: restaurant.rating,
          openHours: restaurant.open_hours,
          isOpen: restaurant.is_open,
          priceBand: restaurant.price_band,
        },
      }),
    ),
  ]);

  await prisma.$transaction(
    dishes.map((dish) =>
      prisma.dish.upsert({
        where: { id: dish.id },
        create: {
          id: dish.id,
          restaurantId: dish.restaurant_id,
          name: dish.name,
          vegType: dish.veg_type,
          jainFriendly: dish.jain_friendly,
          veganStatus: "UNKNOWN",
          spiceLevel: dish.spice_level,
          allergens: dish.allergens ?? [],
          price: dish.price,
          prepMinutes: dish.prep_minutes,
          rating: dish.rating,
        },
        update: {
          restaurantId: dish.restaurant_id,
          name: dish.name,
          vegType: dish.veg_type,
          jainFriendly: dish.jain_friendly,
          veganStatus: "UNKNOWN",
          spiceLevel: dish.spice_level,
          allergens: dish.allergens ?? [],
          price: dish.price,
          prepMinutes: dish.prep_minutes,
          rating: dish.rating,
        },
      }),
    ),
  );

  console.log(`Imported ${restaurants.length} restaurants and ${dishes.length} dishes.`);
}

main()
  .catch((error) => {
    console.error(error);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });

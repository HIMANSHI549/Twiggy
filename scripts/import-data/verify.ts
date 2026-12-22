import fs from "node:fs";
import path from "node:path";

const root = path.resolve(process.cwd(), "data");
const restaurants = JSON.parse(fs.readFileSync(path.join(root, "restaurants/restaurants.json"), "utf8")) as Array<Record<string, unknown>>;
const dishes = JSON.parse(fs.readFileSync(path.join(root, "dishes/dishes.json"), "utf8")) as Array<Record<string, unknown>>;
const intents = JSON.parse(fs.readFileSync(path.join(root, "intents/intents.json"), "utf8")) as Array<Record<string, unknown>>;

const restaurantIds = new Set(restaurants.map((restaurant) => String(restaurant.id)));
const dishRestaurantIds = new Set(dishes.map((dish) => String(dish.restaurant_id)));

const orphanDishes = dishes.filter((dish) => !restaurantIds.has(String(dish.restaurant_id)));
const missingDishes = restaurants.filter((restaurant) => !dishRestaurantIds.has(String(restaurant.id)));

console.log(JSON.stringify({
  restaurantCount: restaurants.length,
  dishCount: dishes.length,
  intentCount: intents.length,
  closedRestaurantCount: restaurants.filter((restaurant) => restaurant.is_open === false).length,
  orphanDishCount: orphanDishes.length,
  restaurantsWithoutDishes: missingDishes.length,
}, null, 2));

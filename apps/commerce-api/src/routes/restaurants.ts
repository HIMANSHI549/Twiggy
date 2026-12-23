import { Router } from "express";
import { Prisma } from "@twiggy/database";
import { GuardrailError, assertDishAllergenSafe, assertDishDietCompatible } from "@twiggy/guardrails";
import { z } from "zod";
import { optionalAuthenticate } from "../middleware/authenticate.js";
import { HttpError } from "../errors.js";
import { prisma } from "@twiggy/database";
import { calculateDeliveryEta, parseCoordinates } from "../services/delivery-eta.js";

export const restaurantRouter = Router();

const dietSchema = z.enum(["veg", "vegan", "nonveg", "jain", "eggetarian"]);
const listQuerySchema = z.object({
  page: z.coerce.number().int().positive().default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
  city: z.string().trim().min(1).max(100).optional(),
  cuisine: z.string().trim().min(1).max(100).optional(),
  diet: dietSchema.optional(),
  minPrice: z.coerce.number().int().nonnegative().optional(),
  maxPrice: z.coerce.number().int().nonnegative().optional(),
  minRating: z.coerce.number().min(0).max(5).optional(),
  isOpen: z.enum(["true", "false"]).transform((value) => value === "true").optional(),
  available: z.enum(["true", "false"]).transform((value) => value === "true").optional(),
  latitude: z.coerce.number().min(-90).max(90).optional(),
  longitude: z.coerce.number().min(-180).max(180).optional(),
  maxEtaMinutes: z.coerce.number().int().positive().max(600).optional(),
}).superRefine((query, context) => {
  if ((query.latitude === undefined) !== (query.longitude === undefined)) {
    context.addIssue({
      code: "custom",
      message: "latitude and longitude must be provided together.",
      path: ["latitude"],
    });
  }
  if (query.maxEtaMinutes !== undefined && query.latitude === undefined) {
    context.addIssue({
      code: "custom",
      message: "Coordinates are required when filtering by maxEtaMinutes.",
      path: ["maxEtaMinutes"],
    });
  }
  if (query.minPrice !== undefined && query.maxPrice !== undefined && query.minPrice > query.maxPrice) {
    context.addIssue({
      code: "custom",
      message: "minPrice cannot be greater than maxPrice.",
      path: ["minPrice"],
    });
  }
  if (query.isOpen !== undefined && query.available !== undefined && query.isOpen !== query.available) {
    context.addIssue({
      code: "custom",
      message: "isOpen and available filters must agree when both are provided.",
      path: ["available"],
    });
  }
});

const menuQuerySchema = z.object({
  page: z.coerce.number().int().positive().default(1),
  limit: z.coerce.number().int().min(1).max(100).default(25),
  diet: dietSchema.optional(),
  minPrice: z.coerce.number().int().nonnegative().optional(),
  maxPrice: z.coerce.number().int().nonnegative().optional(),
  minRating: z.coerce.number().min(0).max(5).optional(),
  latitude: z.coerce.number().min(-90).max(90).optional(),
  longitude: z.coerce.number().min(-180).max(180).optional(),
}).superRefine((query, context) => {
  if ((query.latitude === undefined) !== (query.longitude === undefined)) {
    context.addIssue({
      code: "custom",
      message: "latitude and longitude must be provided together.",
      path: ["latitude"],
    });
  }
  if (query.minPrice !== undefined && query.maxPrice !== undefined && query.minPrice > query.maxPrice) {
    context.addIssue({
      code: "custom",
      message: "minPrice cannot be greater than maxPrice.",
      path: ["minPrice"],
    });
  }
});

function dishWhere(
  diet: z.infer<typeof dietSchema> | undefined,
  minPrice?: number,
  maxPrice?: number,
  minRating?: number,
): Prisma.DishWhereInput {
  const conditions: Prisma.DishWhereInput[] = [];
  if (diet === "veg") conditions.push({ vegType: "veg" });
  if (diet === "vegan") conditions.push({ veganStatus: "VERIFIED_VEGAN" });
  if (diet === "jain") conditions.push({ vegType: "veg", jainFriendly: true });
  if (diet === "eggetarian") conditions.push({ vegType: { in: ["veg", "egg"] } });
  if (minPrice !== undefined || maxPrice !== undefined) {
    conditions.push({
      price: {
        gte: minPrice,
        lte: maxPrice,
      },
    });
  }
  if (minRating !== undefined) conditions.push({ rating: { gte: minRating } });
  return { AND: conditions };
}

function pagination(page: number, limit: number, total: number) {
  return {
    page,
    limit,
    total,
    totalPages: Math.ceil(total / limit),
  };
}

restaurantRouter.get("/api/restaurants", async (req, res, next) => {
  try {
    const query = listQuerySchema.parse(req.query);
    const matchingDishes = dishWhere(query.diet, query.minPrice, query.maxPrice);
    const where: Prisma.RestaurantWhereInput = {
      city: query.city ? { equals: query.city, mode: "insensitive" } : undefined,
      cuisine: query.cuisine ? { equals: query.cuisine, mode: "insensitive" } : undefined,
      rating: query.minRating === undefined ? undefined : { gte: query.minRating },
      isOpen: query.available ?? query.isOpen,
      dishes: { some: matchingDishes },
    };

    const restaurants = await prisma.restaurant.findMany({
      where,
      orderBy: [{ rating: "desc" }, { id: "asc" }],
      include: {
        dishes: {
          where: matchingDishes,
          orderBy: [{ prepMinutes: "asc" }, { id: "asc" }],
          take: 1,
          select: { prepMinutes: true },
        },
      },
    });

    const destination =
      query.latitude === undefined || query.longitude === undefined
        ? undefined
        : { latitude: query.latitude, longitude: query.longitude };

    const withEta = restaurants.map(({ dishes, ...restaurant }) => ({
      ...restaurant,
      deliveryEta:
        destination && dishes[0]
          ? calculateDeliveryEta(
              { latitude: restaurant.latitude, longitude: restaurant.longitude },
              destination,
              dishes[0].prepMinutes,
            )
          : null,
    }));
    const filtered = query.maxEtaMinutes
      ? withEta.filter((restaurant) => restaurant.deliveryEta && restaurant.deliveryEta.totalMinutes <= query.maxEtaMinutes!)
      : withEta;
    const total = filtered.length;
    const start = (query.page - 1) * query.limit;
    res.json({
      data: filtered.slice(start, start + query.limit),
      pagination: pagination(query.page, query.limit, total),
    });
  } catch (error) {
    next(error);
  }
});

restaurantRouter.get("/api/restaurants/:id", async (req, res, next) => {
  try {
    const id = z.string().regex(/^R\d{3}$/).parse(req.params.id);
    const restaurant = await prisma.restaurant.findUnique({ where: { id } });
    if (!restaurant) throw new HttpError(404, "RESTAURANT_NOT_FOUND", "Restaurant was not found.");
    res.json({ data: restaurant });
  } catch (error) {
    next(error);
  }
});

restaurantRouter.get("/api/restaurants/:id/menu", optionalAuthenticate, async (req, res, next) => {
  try {
    const id = z.string().regex(/^R\d{3}$/).parse(req.params.id);
    const query = menuQuerySchema.parse(req.query);
    const restaurant = await prisma.restaurant.findUnique({
      where: { id },
      select: {
        id: true,
        cuisine: true,
        latitude: true,
        longitude: true,
        isOpen: true,
      },
    });
    if (!restaurant) throw new HttpError(404, "RESTAURANT_NOT_FOUND", "Restaurant was not found.");

    const profile = req.user
      ? await prisma.userProfile.findUnique({ where: { userId: req.user.userId } })
      : null;
    const diet = query.diet ?? (profile ? profile.diet.toLowerCase() as z.infer<typeof dietSchema> : undefined);
    const where: Prisma.DishWhereInput = {
      restaurantId: id,
      ...dishWhere(diet, query.minPrice, query.maxPrice, query.minRating),
    };
    const dishes = await prisma.dish.findMany({
      where,
      orderBy: [{ rating: "desc" }, { id: "asc" }],
    });

    const safeDishes = profile
      ? dishes.filter((dish) => {
          try {
            assertDishDietCompatible({ diet: profile.diet }, dish);
            assertDishAllergenSafe({ allergens: profile.allergens }, dish);
            return true;
          } catch (error) {
            if (error instanceof GuardrailError) return false;
            throw error;
          }
        })
      : dishes;

    const total = safeDishes.length;
    const start = (query.page - 1) * query.limit;
    const destination =
      query.latitude === undefined || query.longitude === undefined
        ? profile?.latitude != null && profile.longitude != null
          ? { latitude: profile.latitude, longitude: profile.longitude }
          : undefined
        : { latitude: query.latitude, longitude: query.longitude };
    const data = safeDishes.slice(start, start + query.limit).map((dish) => ({
      ...dish,
      deliveryEta:
        destination
          ? calculateDeliveryEta(
              { latitude: restaurant.latitude, longitude: restaurant.longitude },
              destination,
              dish.prepMinutes,
            )
          : null,
      orderable: restaurant.isOpen,
    }));
    res.json({
      restaurant: { id: restaurant.id, cuisine: restaurant.cuisine, isOpen: restaurant.isOpen },
      data,
      pagination: pagination(query.page, query.limit, total),
    });
  } catch (error) {
    next(error);
  }
});

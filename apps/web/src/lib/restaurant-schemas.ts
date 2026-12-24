import { z } from "zod";

export const restaurantSearchSchema = z.object({
  city: z.string().trim().min(1).max(100).optional(),
  cuisine: z.string().trim().min(1).max(100).optional(),
  diet: z.enum(["veg", "vegan", "nonveg", "jain", "eggetarian"]).optional(),
  maxPrice: z.coerce.number().int().nonnegative().optional(),
  minRating: z.coerce.number().min(0).max(5).optional(),
  isOpen: z.enum(["true", "false"]).optional(),
  page: z.coerce.number().int().positive().default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
});

export type RestaurantSearch = z.infer<typeof restaurantSearchSchema>;

const etaSchema = z.object({
  preparationMinutes: z.number().int().nonnegative(),
  distanceKm: z.number().nonnegative(),
  travelMinutes: z.number().int().nonnegative(),
  totalMinutes: z.number().int().nonnegative(),
}).nullable();

const paginationSchema = z.object({
  page: z.number().int().positive(),
  limit: z.number().int().positive(),
  total: z.number().int().nonnegative(),
  totalPages: z.number().int().nonnegative(),
});

export const restaurantListSchema = z.object({
  data: z.array(z.object({
    id: z.string(),
    name: z.string(),
    city: z.string(),
    cuisine: z.string(),
    description: z.string(),
    latitude: z.number(),
    longitude: z.number(),
    rating: z.number(),
    openHours: z.string(),
    isOpen: z.boolean(),
    priceBand: z.number().int(),
    deliveryEta: etaSchema,
  })),
  pagination: paginationSchema,
});

export const restaurantDetailSchema = z.object({
  data: z.object({
    id: z.string(),
    name: z.string(),
    city: z.string(),
    cuisine: z.string(),
    description: z.string(),
    latitude: z.number(),
    longitude: z.number(),
    rating: z.number(),
    openHours: z.string(),
    isOpen: z.boolean(),
    priceBand: z.number().int(),
    createdAt: z.string().optional(),
    updatedAt: z.string().optional(),
  }),
});

export const menuSchema = z.object({
  restaurant: z.object({
    id: z.string(),
    cuisine: z.string(),
    isOpen: z.boolean(),
  }),
  data: z.array(z.object({
    id: z.string(),
    restaurantId: z.string(),
    name: z.string(),
    vegType: z.string(),
    jainFriendly: z.boolean(),
    veganStatus: z.enum([
      "VERIFIED_VEGAN",
      "VERIFIED_NON_VEGAN",
      "UNKNOWN",
    ]),
    spiceLevel: z.number().int(),
    allergens: z.array(z.string()),
    price: z.number().int(),
    prepMinutes: z.number().int(),
    rating: z.number(),
    deliveryEta: etaSchema,
    orderable: z.boolean(),
  })),
  pagination: paginationSchema,
});

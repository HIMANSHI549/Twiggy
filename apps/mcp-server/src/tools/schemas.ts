import { z } from "zod";

const dietSchema = z.enum(["veg", "vegan", "nonveg", "jain", "eggetarian"]);
const veganStatusSchema = z.enum(["VERIFIED_VEGAN", "VERIFIED_NON_VEGAN", "UNKNOWN"]);
const coordinateFields = {
  latitude: z.number().min(-90).max(90).optional(),
  longitude: z.number().min(-180).max(180).optional(),
};

function coordinatesMustBePaired<T extends { latitude?: number; longitude?: number }>(
  value: T,
  context: z.RefinementCtx,
) {
  if ((value.latitude === undefined) !== (value.longitude === undefined)) {
    context.addIssue({
      code: "custom",
      message: "latitude and longitude must be supplied together.",
      path: ["latitude"],
    });
  }
}

export const searchRestaurantsInputSchema = z.object({
  city: z.string().trim().min(1).max(100).optional(),
  cuisine: z.string().trim().min(1).max(100).optional(),
  diet: dietSchema.optional(),
  maxPrice: z.number().int().nonnegative().optional(),
  minRating: z.number().min(0).max(5).optional(),
  ...coordinateFields,
  maxEtaMinutes: z.number().int().positive().max(600).optional(),
  page: z.number().int().positive().default(1),
  limit: z.number().int().min(1).max(100).default(20),
}).strict().superRefine((value, context) => {
  coordinatesMustBePaired(value, context);
  if (value.maxEtaMinutes !== undefined && value.latitude === undefined) {
    context.addIssue({
      code: "custom",
      message: "Coordinates are required when filtering by maxEtaMinutes.",
      path: ["maxEtaMinutes"],
    });
  }
});

export const getMenuInputSchema = z.object({
  restaurantId: z.string().regex(/^R\d{3}$/),
  diet: dietSchema.optional(),
  minPrice: z.number().int().nonnegative().optional(),
  maxPrice: z.number().int().nonnegative().optional(),
  minRating: z.number().min(0).max(5).optional(),
  ...coordinateFields,
  page: z.number().int().positive().default(1),
  limit: z.number().int().min(1).max(100).default(25),
}).strict().superRefine((value, context) => {
  coordinatesMustBePaired(value, context);
  if (value.minPrice !== undefined && value.maxPrice !== undefined && value.minPrice > value.maxPrice) {
    context.addIssue({
      code: "custom",
      message: "minPrice cannot be greater than maxPrice.",
      path: ["minPrice"],
    });
  }
});

export const addToCartInputSchema = z.object({
  dishId: z.string().regex(/^D\d{4}$/),
  quantity: z.number().int().min(1).max(99).default(1),
}).strict();

export const emptyInputSchema = z.object({}).strict();

export const placeOrderInputSchema = z.object({
  confirmationId: z.string().uuid(),
  additionalHighValueConfirmation: z.boolean().default(false),
}).strict();

export const orderIdInputSchema = z.object({
  orderId: z.string().min(1).max(64),
}).strict();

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

export const searchRestaurantsOutputSchema = z.object({
  data: z.array(z.object({
    id: z.string(),
    name: z.string(),
    city: z.string(),
    cuisine: z.string(),
    description: z.object({
      text: z.string(),
      trust: z.literal("untrusted"),
    }),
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

export const getMenuOutputSchema = z.object({
  restaurant: z.object({
    id: z.string(),
    cuisine: z.string(),
    isOpen: z.boolean(),
  }),
  data: z.array(z.object({
    dishId: z.string(),
    restaurantId: z.string(),
    name: z.string(),
    price: z.number().int(),
    cuisine: z.string(),
    dietaryCategory: z.string(),
    veganStatus: veganStatusSchema,
    spiceLevel: z.number().int(),
    allergens: z.array(z.string()),
    prepMinutes: z.number().int(),
    rating: z.number(),
    available: z.boolean(),
    deliveryEta: etaSchema,
  })),
  pagination: paginationSchema,
});

export const cartOutputSchema = z.object({
  id: z.string(),
  items: z.array(z.object({
    id: z.string(),
    dishId: z.string(),
    name: z.string(),
    quantity: z.number().int(),
    unitPrice: z.number().int(),
    lineTotal: z.number().int(),
    restaurant: z.object({
      id: z.string(),
      name: z.string(),
      city: z.string(),
      isOpen: z.boolean(),
    }),
    allergens: z.array(z.string()),
  })),
  subtotal: z.number().int(),
  deliveryFee: z.number().int(),
  total: z.number().int(),
  validationWarnings: z.array(z.object({
    dishId: z.string().optional(),
    code: z.string(),
    message: z.string(),
  })),
});

export const previewOrderOutputSchema = z.object({
  confirmationId: z.string().uuid(),
  expiresAt: z.string().datetime(),
  restaurant: z.object({ id: z.string(), name: z.string() }),
  items: z.array(z.object({
    dishId: z.string(),
    name: z.string(),
    quantity: z.number().int(),
    unitPrice: z.number().int(),
    lineTotal: z.number().int(),
  })),
  subtotal: z.number().int(),
  deliveryFee: z.number().int(),
  total: z.number().int(),
  deliveryAddress: z.string(),
  deliveryEta: etaSchema,
  requiresAdditionalConfirmation: z.boolean(),
});

export const orderOutputSchema = z.object({
  orderId: z.string(),
  status: z.enum(["PLACED", "ACCEPTED", "PREPARING", "OUT_FOR_DELIVERY", "DELIVERED", "CANCELLED"]),
  restaurant: z.object({ id: z.string(), name: z.string() }),
  items: z.array(z.object({
    dishId: z.string(),
    name: z.string(),
    quantity: z.number().int(),
    unitPrice: z.number().int(),
    lineTotal: z.number().int(),
  })),
  subtotal: z.number().int(),
  deliveryFee: z.number().int(),
  total: z.number().int(),
  deliveryAddress: z.string(),
  createdAt: z.string().datetime(),
});

export const highValueConfirmationOutputSchema = z.object({
  confirmationId: z.string().uuid(),
  additionalConfirmationConfirmed: z.boolean(),
  confirmedAt: z.string().datetime(),
});

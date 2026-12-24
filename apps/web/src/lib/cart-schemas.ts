import { z } from "zod";

export const addCartItemSchema = z.object({
  dishId: z.string().regex(/^D\d{4}$/),
  quantity: z.number().int().min(1).max(99).default(1),
}).strict();

export const updateCartItemSchema = z.object({
  quantity: z.number().int().min(1).max(99),
}).strict();

export const cartSchema = z.object({
  data: z.object({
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
  }),
});

export const previewSchema = z.object({
  data: z.object({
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
    deliveryEta: z.object({
      preparationMinutes: z.number().int(),
      distanceKm: z.number(),
      travelMinutes: z.number().int(),
      totalMinutes: z.number().int(),
    }).nullable(),
    requiresAdditionalConfirmation: z.boolean(),
  }),
});

export const orderSchema = z.object({
  data: z.object({
    id: z.string(),
    status: z.string(),
    subtotal: z.number().int(),
    deliveryFee: z.number().int(),
    total: z.number().int(),
    deliveryAddress: z.string(),
    createdAt: z.string().datetime(),
    restaurant: z.object({ id: z.string(), name: z.string() }),
    items: z.array(z.object({
      dishId: z.string(),
      name: z.string(),
      quantity: z.number().int(),
      unitPrice: z.number().int(),
    })),
  }),
});

export const orderListSchema = z.object({
  data: z.array(orderSchema.shape.data),
  pagination: z.object({
    page: z.number().int(),
    limit: z.number().int(),
    total: z.number().int(),
    totalPages: z.number().int(),
  }),
});

export const placedOrderSummarySchema = z.object({
  data: z.object({
    orderId: z.string(),
    status: z.string(),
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
  }),
});

export const orderStatusSchema = z.enum([
  "PLACED",
  "ACCEPTED",
  "PREPARING",
  "OUT_FOR_DELIVERY",
  "DELIVERED",
  "CANCELLED",
]);

export type OrderStatus = z.infer<typeof orderStatusSchema>;

export const trackedOrderSchema = z.object({
  data: z.object({
    id: z.string(),
    status: orderStatusSchema,
    subtotal: z.number().int(),
    deliveryFee: z.number().int(),
    total: z.number().int(),
    deliveryAddress: z.string(),
    createdAt: z.string().datetime(),
    updatedAt: z.string().datetime().optional(),
    deliveryEta: z.object({
      preparationMinutes: z.number().int(),
      distanceKm: z.number(),
      travelMinutes: z.number().int(),
      totalMinutes: z.number().int(),
    }).nullable().optional(),
    restaurant: z.object({ id: z.string(), name: z.string() }),
    items: z.array(z.object({
      dishId: z.string(),
      name: z.string(),
      quantity: z.number().int(),
      unitPrice: z.number().int(),
    })),
  }),
});

export type TrackedOrder = z.infer<typeof trackedOrderSchema>["data"];

export const checkoutConfirmationRequestSchema = z.object({
  confirmed: z.literal(true),
  additionalHighValueConfirmation: z.boolean().optional(),
}).strict();

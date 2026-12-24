import { z } from "zod";

const restaurantIdSchema = z.string().regex(/^R\d{3}$/);
const dishIdSchema = z.string().regex(/^D\d{4}$/);
const nonnegativeIntegerSchema = z.number().int().nonnegative();
const positiveIntegerSchema = z.number().int().positive();

const etaSchema = z.object({
  preparationMinutes: nonnegativeIntegerSchema,
  distanceKm: z.number().nonnegative(),
  travelMinutes: nonnegativeIntegerSchema,
  totalMinutes: nonnegativeIntegerSchema,
}).strict().nullable();

const paginationSchema = z.object({
  page: positiveIntegerSchema,
  limit: positiveIntegerSchema,
  total: nonnegativeIntegerSchema,
  totalPages: nonnegativeIntegerSchema,
}).strict().superRefine((value, context) => {
  if (value.totalPages !== Math.ceil(value.total / value.limit)) {
    context.addIssue({
      code: "custom",
      message: "totalPages is inconsistent with total and limit.",
      path: ["totalPages"],
    });
  }
});

const searchRestaurantsOutputSchema = z.object({
  data: z.array(z.object({
    id: restaurantIdSchema,
    name: z.string().trim().min(1),
    city: z.string().trim().min(1),
    cuisine: z.string().trim().min(1),
    description: z.object({
      text: z.string(),
      trust: z.literal("untrusted"),
    }).strict(),
    latitude: z.number().min(-90).max(90),
    longitude: z.number().min(-180).max(180),
    rating: z.number().min(0).max(5),
    openHours: z.string(),
    isOpen: z.boolean(),
    priceBand: nonnegativeIntegerSchema,
    deliveryEta: etaSchema,
  }).strict()),
  pagination: paginationSchema,
}).strict();

const getMenuOutputSchema = z.object({
  restaurant: z.object({
    id: restaurantIdSchema,
    cuisine: z.string().trim().min(1),
    isOpen: z.boolean(),
  }).strict(),
  data: z.array(z.object({
    dishId: dishIdSchema,
    restaurantId: restaurantIdSchema,
    name: z.string().trim().min(1),
    price: nonnegativeIntegerSchema,
    cuisine: z.string().trim().min(1),
    dietaryCategory: z.enum(["veg", "VEG", "egg", "EGG", "nonveg", "NONVEG"]),
    veganStatus: z.enum(["VERIFIED_VEGAN", "VERIFIED_NON_VEGAN", "UNKNOWN"]),
    spiceLevel: nonnegativeIntegerSchema,
    allergens: z.array(z.string()),
    prepMinutes: nonnegativeIntegerSchema,
    rating: z.number().min(0).max(5),
    available: z.boolean(),
    deliveryEta: etaSchema,
  }).strict()),
  pagination: paginationSchema,
}).strict();

const cartItemSchema = z.object({
  id: z.string().trim().min(1),
  dishId: dishIdSchema,
  name: z.string().trim().min(1),
  quantity: positiveIntegerSchema,
  unitPrice: nonnegativeIntegerSchema,
  lineTotal: nonnegativeIntegerSchema,
  restaurant: z.object({
    id: restaurantIdSchema,
    name: z.string().trim().min(1),
    city: z.string().trim().min(1),
    isOpen: z.boolean(),
  }).strict(),
  allergens: z.array(z.string()),
}).strict().superRefine((value, context) => {
  if (value.lineTotal !== value.quantity * value.unitPrice) {
    context.addIssue({
      code: "custom",
      message: "lineTotal is inconsistent with quantity and unitPrice.",
      path: ["lineTotal"],
    });
  }
});

const cartOutputSchema = z.object({
  id: z.string().trim().min(1),
  items: z.array(cartItemSchema),
  subtotal: nonnegativeIntegerSchema,
  deliveryFee: nonnegativeIntegerSchema,
  total: nonnegativeIntegerSchema,
  validationWarnings: z.array(z.object({
    dishId: dishIdSchema.optional(),
    code: z.string().trim().min(1),
    message: z.string().trim().min(1),
  }).strict()),
}).strict().superRefine((value, context) => {
  const itemSubtotal = value.items.reduce(
    (sum, item) => sum + item.lineTotal,
    0,
  );
  if (value.subtotal !== itemSubtotal) {
    context.addIssue({
      code: "custom",
      message: "subtotal is inconsistent with cart item totals.",
      path: ["subtotal"],
    });
  }
  if (value.total !== value.subtotal + value.deliveryFee) {
    context.addIssue({
      code: "custom",
      message: "total is inconsistent with subtotal and deliveryFee.",
      path: ["total"],
    });
  }
});

const previewOrderOutputSchema = z.object({
  confirmationId: z.string().uuid(),
  expiresAt: z.string().datetime(),
  restaurant: z.object({
    id: restaurantIdSchema,
    name: z.string().trim().min(1),
  }).strict(),
  items: z.array(z.object({
    dishId: dishIdSchema,
    name: z.string().trim().min(1),
    quantity: positiveIntegerSchema,
    unitPrice: nonnegativeIntegerSchema,
    lineTotal: nonnegativeIntegerSchema,
  }).strict().superRefine((value, context) => {
    if (value.lineTotal !== value.quantity * value.unitPrice) {
      context.addIssue({
        code: "custom",
        message: "lineTotal is inconsistent with quantity and unitPrice.",
        path: ["lineTotal"],
      });
    }
  })),
  subtotal: nonnegativeIntegerSchema,
  deliveryFee: nonnegativeIntegerSchema,
  total: nonnegativeIntegerSchema,
  deliveryAddress: z.string().trim().min(1),
  deliveryEta: etaSchema,
  requiresAdditionalConfirmation: z.boolean(),
}).strict().superRefine((value, context) => {
  const itemSubtotal = value.items.reduce(
    (sum, item) => sum + item.lineTotal,
    0,
  );
  if (value.subtotal !== itemSubtotal) {
    context.addIssue({
      code: "custom",
      message: "subtotal is inconsistent with item totals.",
      path: ["subtotal"],
    });
  }
  if (value.total !== value.subtotal + value.deliveryFee) {
    context.addIssue({
      code: "custom",
      message: "total is inconsistent with subtotal and deliveryFee.",
      path: ["total"],
    });
  }
});

const orderOutputSchema = z.object({
  orderId: z.string().trim().min(1),
  status: z.enum([
    "PLACED",
    "ACCEPTED",
    "PREPARING",
    "OUT_FOR_DELIVERY",
    "DELIVERED",
    "CANCELLED",
  ]),
  restaurant: z.object({
    id: restaurantIdSchema,
    name: z.string().trim().min(1),
  }).strict(),
  items: z.array(z.object({
    dishId: dishIdSchema,
    name: z.string().trim().min(1),
    quantity: positiveIntegerSchema,
    unitPrice: nonnegativeIntegerSchema,
    lineTotal: nonnegativeIntegerSchema,
  }).strict().superRefine((value, context) => {
    if (value.lineTotal !== value.quantity * value.unitPrice) {
      context.addIssue({
        code: "custom",
        message: "lineTotal is inconsistent with quantity and unitPrice.",
        path: ["lineTotal"],
      });
    }
  })),
  subtotal: nonnegativeIntegerSchema,
  deliveryFee: nonnegativeIntegerSchema,
  total: nonnegativeIntegerSchema,
  deliveryAddress: z.string().trim().min(1),
  createdAt: z.string().datetime(),
}).strict().superRefine((value, context) => {
  const itemSubtotal = value.items.reduce(
    (sum, item) => sum + item.lineTotal,
    0,
  );
  if (value.subtotal !== itemSubtotal) {
    context.addIssue({
      code: "custom",
      message: "subtotal is inconsistent with item totals.",
      path: ["subtotal"],
    });
  }
  if (value.total !== value.subtotal + value.deliveryFee) {
    context.addIssue({
      code: "custom",
      message: "total is inconsistent with subtotal and deliveryFee.",
      path: ["total"],
    });
  }
});

const cartEnvelopeSchema = z.object({
  data: cartOutputSchema,
}).strict();

const previewEnvelopeSchema = z.object({
  data: previewOrderOutputSchema,
}).strict();

const orderEnvelopeSchema = z.object({
  data: orderOutputSchema,
}).strict();

export const toolOutputSchemas = {
  search_restaurants: searchRestaurantsOutputSchema,
  get_menu: getMenuOutputSchema,
  add_to_cart: cartEnvelopeSchema,
  view_cart: cartEnvelopeSchema,
  preview_order: previewEnvelopeSchema,
  place_order: orderEnvelopeSchema,
  track_order: orderEnvelopeSchema,
  cancel_order: orderEnvelopeSchema,
} satisfies Record<string, z.ZodType<unknown>>;

export type KnownMcpToolName = keyof typeof toolOutputSchemas;

export function isKnownMcpToolName(value: string): value is KnownMcpToolName {
  return Object.hasOwn(toolOutputSchemas, value);
}

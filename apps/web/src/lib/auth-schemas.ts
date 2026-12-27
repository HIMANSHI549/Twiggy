import { z } from "zod";

export const loginSchema = z.object({
  email: z.string().trim().email("Enter a valid email address."),
  password: z.string().min(1, "Password is required."),
});

export const registerSchema = z.object({
  name: z.string().trim().min(1, "Name is required.").max(100),
  email: z.string().trim().email("Enter a valid email address."),
  password: z.string().min(8, "Password must be at least 8 characters.").max(128),
  confirmPassword: z.string(),
}).refine((value) => value.password === value.confirmPassword, {
  message: "Passwords must match.",
  path: ["confirmPassword"],
});

export const dietPreferenceSchema = z.enum(["veg", "vegan", "nonveg", "jain", "eggetarian"]);

export function normalizeDietPreference(value: string) {
  return dietPreferenceSchema.parse(value.toLowerCase());
}

export const profileSchema = z.object({
  diet: dietPreferenceSchema,
  allergens: z.array(
    z.string().trim().min(1).max(64),
  ).max(30),
  city: z.string().trim().max(100).nullable(),
  deliveryAddress: z.string().trim().max(500).nullable(),
  defaultBudget: z.number().int().positive().max(1_000_000).nullable(),
});

export type LoginFormValues = z.infer<typeof loginSchema>;
export type RegisterFormValues = z.infer<typeof registerSchema>;
export type ProfileFormValues = z.infer<typeof profileSchema>;

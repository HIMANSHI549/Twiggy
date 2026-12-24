import "server-only";
import { z } from "zod";

const serverEnvSchema = z.object({
  COMMERCE_API_URL: z.string().url().default("http://localhost:4000"),
  GENIE_API_URL: z.string().url().default("http://localhost:4002"),
  WEB_ORIGIN: z.string().url().default("http://localhost:3000"),
  SESSION_COOKIE_MAX_AGE_SECONDS: z.coerce.number().int().positive().default(604800),
});

export const serverEnv = serverEnvSchema.parse({
  COMMERCE_API_URL: process.env.COMMERCE_API_URL,
  GENIE_API_URL: process.env.GENIE_API_URL,
  WEB_ORIGIN: process.env.WEB_ORIGIN,
  SESSION_COOKIE_MAX_AGE_SECONDS:
    process.env.SESSION_COOKIE_MAX_AGE_SECONDS,
});

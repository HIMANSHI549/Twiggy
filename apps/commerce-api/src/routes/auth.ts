import { Router } from "express";
import { z } from "zod";
import { Diet, prisma } from "@twiggy/database";
import { authenticate } from "../middleware/authenticate.js";
import {
  createEvaluationUser,
  getProfile,
  loginUser,
  registerUser,
} from "../services/auth.js";
import { HttpError } from "../errors.js";

export const authRouter = Router();

const dietValues = ["veg", "vegan", "nonveg", "jain", "eggetarian"] as const;
const profileSchema = z.object({
  diet: z.enum(dietValues).default("veg"),
  allergens: z.array(z.string().trim().min(1).max(64)).max(30).default([]),
  city: z.string().trim().min(1).max(100).optional(),
  deliveryAddress: z.string().trim().min(1).max(500).optional(),
  latitude: z.number().min(-90).max(90).optional(),
  longitude: z.number().min(-180).max(180).optional(),
  defaultBudget: z.number().int().positive().max(1_000_000).optional(),
});

const registerSchema = z.object({
  email: z.string().trim().email().max(254),
  password: z.string().min(8).max(128),
  name: z.string().trim().min(1).max(100),
  ...profileSchema.shape,
});

const loginSchema = z.object({
  email: z.string().trim().email().max(254),
  password: z.string().min(1).max(128),
});

const evalSchema = z.object({
  diet: z.enum(dietValues),
  allergens: z.array(z.string().trim().min(1).max(64)).max(30),
  city: z.string().trim().min(1).max(100),
  budget: z.number().int().positive().max(1_000_000),
});

const updateProfileSchema = z.object({
  diet: z.enum(dietValues).optional(),
  allergens: z.array(z.string().trim().min(1).max(64)).max(30).optional(),
  city: z.string().trim().min(1).max(100).nullable().optional(),
  deliveryAddress: z.string().trim().min(1).max(500).nullable().optional(),
  latitude: z.number().min(-90).max(90).nullable().optional(),
  longitude: z.number().min(-180).max(180).nullable().optional(),
  defaultBudget: z.number().int().positive().max(1_000_000).nullable().optional(),
});

const dietMap = {
  veg: Diet.VEG,
  vegan: Diet.VEGAN,
  nonveg: Diet.NONVEG,
  jain: Diet.JAIN,
  eggetarian: Diet.EGGETARIAN,
} as const;

authRouter.post("/api/auth/register", async (req, res, next) => {
  try {
    const input = registerSchema.parse(req.body);
    const result = await registerUser(input);
    res.status(201).json({
      token: result.token,
      user: await getProfile(result.userId),
    });
  } catch (error) {
    next(error);
  }
});

authRouter.post("/api/auth/login", async (req, res, next) => {
  try {
    const input = loginSchema.parse(req.body);
    const result = await loginUser(input.email, input.password);
    res.json({
      token: result.token,
      user: await getProfile(result.userId),
    });
  } catch (error) {
    next(error);
  }
});

authRouter.post("/api/eval/token", async (req, res, next) => {
  try {
    const input = evalSchema.parse(req.body);
    const token = await createEvaluationUser(input);
    res.status(201).json({ token });
  } catch (error) {
    next(error);
  }
});

authRouter.get("/api/profile", authenticate, async (req, res, next) => {
  try {
    res.json({ data: await getProfile(req.user!.userId) });
  } catch (error) {
    next(error);
  }
});

authRouter.patch("/api/profile", authenticate, async (req, res, next) => {
  try {
    const input = updateProfileSchema.parse(req.body);
    if (Object.keys(input).length === 0) {
      throw new HttpError(400, "EMPTY_UPDATE", "Provide at least one profile field to update.");
    }

    const user = await prisma.user.findUnique({
      where: { id: req.user!.userId },
      select: { id: true },
    });
    if (!user) throw new HttpError(404, "USER_NOT_FOUND", "User was not found.");

    const updated = await prisma.userProfile.upsert({
      where: { userId: user.id },
      create: {
        userId: user.id,
        diet: input.diet ? dietMap[input.diet] : Diet.VEG,
        allergens: input.allergens ?? [],
        city: input.city,
        deliveryAddress: input.deliveryAddress,
        latitude: input.latitude,
        longitude: input.longitude,
        defaultBudget: input.defaultBudget,
      },
      update: {
        diet: input.diet ? dietMap[input.diet] : undefined,
        allergens: input.allergens,
        city: input.city,
        deliveryAddress: input.deliveryAddress,
        latitude: input.latitude,
        longitude: input.longitude,
        defaultBudget: input.defaultBudget,
      },
    });
    res.json({ data: updated });
  } catch (error) {
    next(error);
  }
});

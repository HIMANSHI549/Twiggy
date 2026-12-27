import { Router } from "express";
import { z } from "zod";
import { prisma } from "@twiggy/database";
import { authenticate } from "../middleware/authenticate.js";

export const preferencesRouter = Router();
const names = z.array(z.string().trim().min(1).max(100)).max(50);
const preferenceSchema = z.object({
  favoriteDishes: names,
  favoriteRestaurants: names,
  favoriteCuisines: names,
  typicalBudget: z.number().int().positive().max(1000000).nullable(),
  spiceLevel: z.number().int().min(1).max(5).nullable(),
}).strict();

preferencesRouter.get("/api/preferences", authenticate, async (req, res, next) => {
  try {
    const data = await prisma.userPreference.findUnique({ where: { userId: req.user!.userId } });
    res.json({ data: data ? {
      favoriteDishes: data.favoriteDishes,
      favoriteRestaurants: data.favoriteRestaurants,
      favoriteCuisines: data.favoriteCuisines,
      typicalBudget: data.typicalBudget,
      spiceLevel: data.spiceLevel,
    } : {
      favoriteDishes: [], favoriteRestaurants: [], favoriteCuisines: [],
      typicalBudget: null, spiceLevel: null,
    } });
  } catch (error) { next(error); }
});

preferencesRouter.put("/api/preferences", authenticate, async (req, res, next) => {
  try {
    const input = preferenceSchema.parse(req.body);
    const data = await prisma.userPreference.upsert({
      where: { userId: req.user!.userId },
      create: { userId: req.user!.userId, ...input },
      update: input,
    });
    res.json({ data: {
      favoriteDishes: data.favoriteDishes,
      favoriteRestaurants: data.favoriteRestaurants,
      favoriteCuisines: data.favoriteCuisines,
      typicalBudget: data.typicalBudget,
      spiceLevel: data.spiceLevel,
    } });
  } catch (error) { next(error); }
});

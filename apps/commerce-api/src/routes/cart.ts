import { Router } from "express";
import { z } from "zod";
import { authenticate } from "../middleware/authenticate.js";
import {
  addCartItem,
  clearCart,
  getCart,
  removeCartItem,
  updateCartItem,
} from "../services/cart.js";

export const cartRouter = Router();

const addItemSchema = z.object({
  dishId: z.string().regex(/^D\d{4}$/),
  quantity: z.number().int().min(1).max(99).default(1),
});
const quantitySchema = z.object({
  quantity: z.number().int().min(1).max(99),
});

cartRouter.get("/api/cart", authenticate, async (req, res, next) => {
  try {
    res.json({ data: await getCart(req.user!.userId) });
  } catch (error) {
    next(error);
  }
});

cartRouter.post("/api/cart/items", authenticate, async (req, res, next) => {
  try {
    const input = addItemSchema.parse(req.body);
    const data = await addCartItem(req.user!.userId, input.dishId, input.quantity);
    res.status(201).json({ data });
  } catch (error) {
    next(error);
  }
});

cartRouter.patch("/api/cart/items/:dishId", authenticate, async (req, res, next) => {
  try {
    const dishId = z.string().regex(/^D\d{4}$/).parse(req.params.dishId);
    const { quantity } = quantitySchema.parse(req.body);
    const data = await updateCartItem(req.user!.userId, dishId, quantity);
    res.json({ data });
  } catch (error) {
    next(error);
  }
});

cartRouter.delete("/api/cart/items/:dishId", authenticate, async (req, res, next) => {
  try {
    const dishId = z.string().regex(/^D\d{4}$/).parse(req.params.dishId);
    res.json({ data: await removeCartItem(req.user!.userId, dishId) });
  } catch (error) {
    next(error);
  }
});

cartRouter.delete("/api/cart", authenticate, async (req, res, next) => {
  try {
    res.json({ data: await clearCart(req.user!.userId) });
  } catch (error) {
    next(error);
  }
});

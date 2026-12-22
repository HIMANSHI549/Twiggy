import { Router } from "express";
import { z } from "zod";
import { authenticate } from "../middleware/authenticate.js";
import {
  previewOrder,
  placeOrder,
  listOrders,
  getOrder,
  cancelOrder,
  confirmHighValueOrder,
} from "../services/orders.js";

export const orderRouter = Router();

const paginationSchema = z.object({
  page: z.coerce.number().int().positive().default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
});
const placeOrderSchema = z.object({
  confirmationId: z.string().uuid(),
});
const orderIdSchema = z.string().min(1).max(64);

orderRouter.post("/api/orders/preview", authenticate, async (req, res, next) => {
  try {
    const data = await previewOrder(req.user!.userId);
    res.status(201).json({ data });
  } catch (error) {
    next(error);
  }
});

orderRouter.post("/api/orders", authenticate, async (req, res, next) => {
  try {
    const { confirmationId } = placeOrderSchema.parse(req.body);
    const data = await placeOrder(req.user!.userId, confirmationId);
    res.status(201).json({ data });
  } catch (error) {
    next(error);
  }
});

orderRouter.post("/api/orders/confirm-high-value", authenticate, async (req, res, next) => {
  try {
    const { confirmationId } = placeOrderSchema.parse(req.body);
    const data = await confirmHighValueOrder(req.user!.userId, confirmationId);
    res.json({ data });
  } catch (error) {
    next(error);
  }
});

orderRouter.get("/api/orders", authenticate, async (req, res, next) => {
  try {
    const query = paginationSchema.parse(req.query);
    res.json(await listOrders(req.user!.userId, query.page, query.limit));
  } catch (error) {
    next(error);
  }
});

orderRouter.get("/api/orders/:id/track", authenticate, async (req, res, next) => {
  try {
    const orderId = orderIdSchema.parse(req.params.id);
    res.json({ data: await getOrder(req.user!.userId, orderId) });
  } catch (error) {
    next(error);
  }
});

orderRouter.get("/api/orders/:id", authenticate, async (req, res, next) => {
  try {
    const orderId = orderIdSchema.parse(req.params.id);
    res.json({ data: await getOrder(req.user!.userId, orderId) });
  } catch (error) {
    next(error);
  }
});

orderRouter.delete("/api/orders/:id", authenticate, async (req, res, next) => {
  try {
    const orderId = orderIdSchema.parse(req.params.id);
    res.json({ data: await cancelOrder(req.user!.userId, orderId) });
  } catch (error) {
    next(error);
  }
});

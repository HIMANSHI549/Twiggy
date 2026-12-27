import { Router } from "express";
import { z } from "zod";
import { authenticate } from "../middleware/authenticate.js";
import { createGroup, joinGroup, listGroups, getGroup, setGroupItem, removeGroupItem } from "../services/group-orders.js";
import { previewOrder } from "../services/orders.js";

export const groupRouter = Router();
const id = z.string().min(1).max(64);
const dishId = z.string().regex(/^D\d{4}$/);
const restaurantId = z.string().regex(/^R\d{3}$/);

groupRouter.get("/api/groups", authenticate, async (req, res, next) => {
  try { res.json({ data: await listGroups(req.user!.userId) }); } catch (error) { next(error); }
});
groupRouter.post("/api/groups", authenticate, async (req, res, next) => {
  try {
    const input = z.object({ restaurantId }).strict().parse(req.body);
    res.status(201).json({ data: await createGroup(req.user!.userId, input.restaurantId) });
  } catch (error) { next(error); }
});
groupRouter.post("/api/groups/join", authenticate, async (req, res, next) => {
  try {
    const input = z.object({ inviteToken: id }).strict().parse(req.body);
    res.json({ data: await joinGroup(req.user!.userId, input.inviteToken) });
  } catch (error) { next(error); }
});
groupRouter.get("/api/groups/:id", authenticate, async (req, res, next) => {
  try { res.json({ data: await getGroup(req.user!.userId, id.parse(req.params.id)) }); } catch (error) { next(error); }
});
groupRouter.put("/api/groups/:id/items/:dishId", authenticate, async (req, res, next) => {
  try {
    const quantity = z.number().int().min(1).max(99).parse(req.body.quantity);
    res.json({ data: await setGroupItem(req.user!.userId, id.parse(req.params.id), dishId.parse(req.params.dishId), quantity) });
  } catch (error) { next(error); }
});
groupRouter.delete("/api/groups/:id/items/:dishId", authenticate, async (req, res, next) => {
  try {
    res.json({ data: await removeGroupItem(req.user!.userId, id.parse(req.params.id), dishId.parse(req.params.dishId)) });
  } catch (error) { next(error); }
});
groupRouter.post("/api/groups/:id/preview", authenticate, async (req, res, next) => {
  try { res.status(201).json({ data: await previewOrder(req.user!.userId, id.parse(req.params.id)) }); } catch (error) { next(error); }
});

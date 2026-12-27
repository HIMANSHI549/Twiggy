import express from "express";
import cors from "cors";
import helmet from "helmet";
import { rateLimit } from "express-rate-limit";
import { allowedOrigins, jwtSecret } from "./config.js";
import { authRouter } from "./routes/auth.js";
import { restaurantRouter } from "./routes/restaurants.js";
import { cartRouter } from "./routes/cart.js";
import { orderRouter } from "./routes/orders.js";
import { preferencesRouter } from "./routes/preferences.js";
import { groupRouter } from "./routes/groups.js";
import { errorHandler } from "./middleware/errors.js";

export function createApp() {
  jwtSecret();
  const app = express();
  app.disable("x-powered-by");
  app.use(helmet());
  app.use(cors({
    origin(origin, callback) {
      if (!origin || allowedOrigins().includes(origin)) {
        callback(null, true);
      } else {
        callback(new Error("Origin is not allowed by CORS."));
      }
    },
    methods: ["GET", "POST", "PATCH", "PUT", "DELETE", "OPTIONS"],
    allowedHeaders: ["Content-Type", "Authorization"],
  }));
  app.use(express.json({ limit: "64kb" }));

  const sensitiveLimit = rateLimit({
    windowMs: 15 * 60 * 1000,
    limit: process.env.NODE_ENV === "test" ? 1000 : 30,
    standardHeaders: "draft-8",
    legacyHeaders: false,
  });
  app.use("/api/auth", sensitiveLimit);
  app.use("/api/eval/token", sensitiveLimit);
  app.use(authRouter);
  app.use(restaurantRouter);
  app.use(cartRouter);
  app.use(orderRouter);
  app.use(preferencesRouter);
  app.use(groupRouter);

  app.get("/health", (_req, res) => res.json({ status: "ok" }));
  app.use((_req, res) => {
    res.status(404).json({ error: { code: "NOT_FOUND", message: "Route was not found." } });
  });
  app.use(errorHandler);
  return app;
}

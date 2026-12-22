import type { RequestHandler } from "express";
import jwt, { type JwtPayload } from "jsonwebtoken";
import { prisma } from "@twiggy/database";
import { jwtSecret } from "../config.js";
import { HttpError } from "../errors.js";

export const authenticate: RequestHandler = async (req, _res, next) => {
  const authorization = req.header("authorization");
  const match = authorization?.match(/^Bearer\s+([^\s]+)$/i);
  if (!match) {
    next(new HttpError(401, "UNAUTHENTICATED", "A bearer token is required."));
    return;
  }

  let userId: string;
  try {
    const decoded = jwt.verify(match[1], jwtSecret());
    if (typeof decoded === "string" || typeof (decoded as JwtPayload).sub !== "string") {
      throw new Error("Missing token subject.");
    }
    userId = (decoded as JwtPayload).sub as string;
  } catch {
    next(new HttpError(401, "INVALID_TOKEN", "The bearer token is invalid or expired."));
    return;
  }

  try {
    const user = await prisma.user.findUnique({ where: { id: userId }, select: { id: true } });
    if (!user) {
      next(new HttpError(401, "INVALID_TOKEN", "The token's user no longer exists."));
      return;
    }
    req.user = { userId: user.id };
    next();
  } catch (error) {
    next(error);
  }
};

export const optionalAuthenticate: RequestHandler = (req, _res, next) => {
  const authorization = req.header("authorization");
  if (!authorization) {
    next();
    return;
  }
  authenticate(req, _res, next);
};

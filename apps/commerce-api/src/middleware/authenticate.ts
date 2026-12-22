import type { RequestHandler } from "express";
import jwt, { type JwtPayload } from "jsonwebtoken";
import { jwtSecret } from "../config.js";
import { HttpError } from "../errors.js";

export const authenticate: RequestHandler = (req, _res, next) => {
  const authorization = req.header("authorization");
  const match = authorization?.match(/^Bearer\s+([^\s]+)$/i);
  if (!match) {
    next(new HttpError(401, "UNAUTHENTICATED", "A bearer token is required."));
    return;
  }

  try {
    const decoded = jwt.verify(match[1], jwtSecret());
    if (typeof decoded === "string" || typeof (decoded as JwtPayload).sub !== "string") {
      throw new HttpError(401, "INVALID_TOKEN", "The bearer token is invalid.");
    }
    req.user = { userId: (decoded as JwtPayload).sub as string };
    next();
  } catch (error) {
    if (error instanceof HttpError) {
      next(error);
      return;
    }
    next(new HttpError(401, "INVALID_TOKEN", "The bearer token is invalid or expired."));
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

import type { RequestHandler } from "express";

export const authenticateGenie: RequestHandler = (req, res, next) => {
  const authorization = req.header("authorization");
  if (!authorization || !/^Bearer\s+[^\s]+$/i.test(authorization)) {
    res.status(401).json({
      error: {
        code: "UNAUTHENTICATED",
        message: "A bearer token is required.",
      },
    });
    return;
  }

  req.genieAuth = { authorization };
  next();
};

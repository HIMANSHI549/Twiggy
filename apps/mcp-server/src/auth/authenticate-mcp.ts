import type { RequestHandler } from "express";
import { commerceApiBaseUrl } from "../config.js";

export const authenticateMcp: RequestHandler = async (req, res, next) => {
  const authorization = req.header("authorization");
  if (!authorization || !/^Bearer\s+[^\s]+$/i.test(authorization)) {
    res.status(401).json({
      error: { code: "UNAUTHENTICATED", message: "A bearer token is required." },
    });
    return;
  }

  try {
    const response = await fetch(new URL("api/profile", commerceApiBaseUrl()), {
      method: "GET",
      headers: { Authorization: authorization, Accept: "application/json" },
      signal: AbortSignal.timeout(5000),
    });
    if (response.status === 401) {
      res.status(401).json({
        error: { code: "INVALID_TOKEN", message: "The bearer token is invalid or expired." },
      });
      return;
    }
    if (!response.ok) {
      res.status(503).json({
        error: { code: "AUTHENTICATION_SERVICE_ERROR", message: "Authentication could not be verified." },
      });
      return;
    }

    const profileResponse: unknown = await response.json();
    const userId =
      typeof profileResponse === "object" &&
      profileResponse !== null &&
      "data" in profileResponse &&
      typeof profileResponse.data === "object" &&
      profileResponse.data !== null &&
      "id" in profileResponse.data &&
      typeof profileResponse.data.id === "string"
        ? profileResponse.data.id
        : undefined;
    if (!userId) {
      res.status(502).json({
        error: { code: "INVALID_AUTH_RESPONSE", message: "Authentication service returned an invalid response." },
      });
      return;
    }

    req.mcpAuth = {
      userId,
      authorization,
      executionId: req.header("x-execution-id") ?? undefined,
    };
    next();
  } catch {
    res.status(503).json({
      error: { code: "AUTHENTICATION_SERVICE_UNAVAILABLE", message: "Authentication service is unavailable." },
    });
  }
};

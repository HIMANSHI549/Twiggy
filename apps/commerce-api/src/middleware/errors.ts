import type { ErrorRequestHandler } from "express";
import { ZodError } from "zod";
import { GuardrailError } from "@twiggy/guardrails";
import { HttpError } from "../errors.js";

export const errorHandler: ErrorRequestHandler = (error, _req, res, _next) => {
  if (error instanceof ZodError) {
    res.status(400).json({
      error: {
        code: "VALIDATION_ERROR",
        message: "Request validation failed.",
        details: error.issues.map((issue) => ({
          path: issue.path.join("."),
          message: issue.message,
        })),
      },
    });
    return;
  }

  if (error instanceof GuardrailError) {
    res.status(409).json({ error: { code: error.code, message: error.message } });
    return;
  }

  if (error instanceof HttpError) {
    res.status(error.statusCode).json({
      error: { code: error.code, message: error.message },
    });
    return;
  }

  if (
    typeof error === "object" &&
    error !== null &&
    "code" in error &&
    error.code === "P2002"
  ) {
    res.status(409).json({
      error: { code: "RESOURCE_CONFLICT", message: "A resource with that value already exists." },
    });
    return;
  }

  if (
    typeof error === "object" &&
    error !== null &&
    "code" in error &&
    error.code === "P2034"
  ) {
    res.status(409).json({
      error: {
        code: "TRANSACTION_CONFLICT",
        message: "The resource changed concurrently. Retry the request.",
      },
    });
    return;
  }

  console.error("Unhandled API error", error);
  res.status(500).json({
    error: { code: "INTERNAL_ERROR", message: "An unexpected server error occurred." },
  });
};

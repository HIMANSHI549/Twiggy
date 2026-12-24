import { NextResponse } from "next/server";
import { ZodError } from "zod";
import { ApiRequestError } from "./api-client";

export function apiErrorResponse(error: unknown): NextResponse {
  if (error instanceof ApiRequestError) {
    return NextResponse.json(
      { error: { code: error.code, message: error.message } },
      { status: statusForCode(error.code) },
    );
  }
  if (error instanceof SyntaxError) {
    return NextResponse.json(
      {
        error: {
          code: "INVALID_REQUEST",
          message: "The request body must be valid JSON.",
        },
      },
      { status: 400 },
    );
  }
  if (error instanceof ZodError) {
    console.error("Invalid backend payload received", error.issues);
    return NextResponse.json(
      {
        error: {
          code: "INVALID_BACKEND_RESPONSE",
          message: "The backend returned an unexpected response.",
        },
      },
      { status: 502 },
    );
  }
  console.error("Frontend BFF service error", error);
  return NextResponse.json(
    {
      error: {
        code: "SERVICE_UNAVAILABLE",
        message: "The service is temporarily unavailable.",
      },
    },
    { status: 503 },
  );
}

function statusForCode(code: string): number {
  if (
    code === "UNAUTHENTICATED" ||
    code === "INVALID_CREDENTIALS" ||
    code === "INVALID_TOKEN"
  ) {
    return 401;
  }
  if (
    code === "VALIDATION_ERROR" ||
    code === "INVALID_CONFIRMATION_REQUEST" ||
    code === "INVALID_REQUEST" ||
    code === "INVALID_QUANTITY"
  ) {
    return 400;
  }
  if (
    code === "DISH_NOT_FOUND" ||
    code === "CART_ITEM_NOT_FOUND" ||
    code === "RESTAURANT_NOT_FOUND" ||
    code === "ORDER_NOT_FOUND" ||
    code === "CONFIRMATION_NOT_FOUND"
  ) {
    return 404;
  }
  if (
    code === "RESOURCE_CONFLICT" ||
    code === "PROFILE_REQUIRED" ||
    code === "DELIVERY_ADDRESS_REQUIRED" ||
    code === "CART_EMPTY" ||
    code === "CART_RESTAURANT_MISMATCH" ||
    code === "DIETARY_RESTRICTION" ||
    code === "VEGAN_INFORMATION_UNVERIFIED" ||
    code === "ALLERGEN" ||
    code === "ALLERGEN_INFORMATION_MISSING" ||
    code === "BUDGET_EXCEEDED" ||
    code === "RESTAURANT_CLOSED" ||
    code === "DISH_UNAVAILABLE" ||
    code === "CART_CHANGED_AFTER_PREVIEW" ||
    code === "NO_ORDER_PREVIEW" ||
    code === "ORDER_PREVIEW_EXPIRED" ||
    code === "ADDITIONAL_CONFIRMATION_REQUIRED" ||
    code === "ADDITIONAL_CONFIRMATION_NOT_REQUIRED" ||
    code === "CONFIRMATION_EXPIRED" ||
    code === "CONFIRMATION_ALREADY_USED" ||
    code === "CONFIRMATION_NO_LONGER_VALID" ||
    code === "ORDER_SNAPSHOT_STALE" ||
    code === "ORDER_SNAPSHOT_INVALID" ||
    code === "ORDER_CONFIRMATION_NOT_FOUND" ||
    code === "ORDER_CONFIRMATION_EXPIRED" ||
    code === "ORDER_CONFIRMATION_ALREADY_USED" ||
    code === "ORDER_CONFIRMATION_STALE" ||
    code === "ORDER_CONFIRMATION_FAILED" ||
    code === "ORDER_CANNOT_BE_CANCELLED"
  ) {
    return 409;
  }
  return 502;
}

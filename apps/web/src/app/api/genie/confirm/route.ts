import { connection, NextResponse } from "next/server";
import { createApiClient } from "@/lib/api-client";
import { getSession, getSessionToken } from "@/lib/auth-server";
import { placedOrderSummarySchema } from "@/lib/cart-schemas";
import { validateSameOrigin } from "@/lib/csrf";
import { genieConfirmationRequestSchema } from "@/lib/genie-schemas";
import { apiErrorResponse } from "@/lib/route-error";

export const instant = false;

export async function POST(request: Request) {
  await connection();
  if (!validateSameOrigin(request)) {
    return NextResponse.json(
      { error: { code: "CSRF_REJECTED", message: "The request origin was rejected." } },
      { status: 403 },
    );
  }

  try {
    const user = await getSession();
    if (!user) {
      return NextResponse.json(
        { error: { code: "UNAUTHENTICATED", message: "Sign in to continue." } },
        { status: 401 },
      );
    }
    const token = await getSessionToken();
    if (!token) {
      return NextResponse.json(
        { error: { code: "UNAUTHENTICATED", message: "Sign in to continue." } },
        { status: 401 },
      );
    }
    const body: unknown = await request.json();
    const parsed = genieConfirmationRequestSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: { code: "INVALID_CONFIRMATION_REQUEST", message: "Explicit confirmation is required." } },
        { status: 400 },
      );
    }
    const response = await createApiClient().genie.request<unknown>(
      "/api/genie/orders/confirm",
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(parsed.data),
        cache: "no-store",
      },
      `Bearer ${token}`,
    );
    return NextResponse.json(placedOrderSummarySchema.parse(response));
  } catch (error) {
    return apiErrorResponse(error);
  }
}

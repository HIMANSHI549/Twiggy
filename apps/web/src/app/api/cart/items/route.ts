import { connection, NextResponse } from "next/server";
import { createApiClient } from "@/lib/api-client";
import { getSessionToken } from "@/lib/auth-server";
import { addCartItemSchema, cartSchema } from "@/lib/cart-schemas";
import { validateSameOrigin } from "@/lib/csrf";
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
  const token = await getSessionToken();
  if (!token) {
    return NextResponse.json(
      { error: { code: "UNAUTHENTICATED", message: "Sign in to continue." } },
      { status: 401 },
    );
  }
  try {
    const parsed = addCartItemSchema.safeParse(await request.json());
    if (!parsed.success) {
      return NextResponse.json(
        { error: { code: "INVALID_REQUEST", message: "The cart request is invalid." } },
        { status: 400 },
      );
    }
    const response = await createApiClient().commerce.request<unknown>(
      "/api/cart/items",
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(parsed.data),
        cache: "no-store",
      },
      `Bearer ${token}`,
    );
    return NextResponse.json(cartSchema.parse(response), { status: 201 });
  } catch (error) {
    return apiErrorResponse(error);
  }
}

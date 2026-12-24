import { connection, NextResponse } from "next/server";
import { createApiClient } from "@/lib/api-client";
import { getSessionToken } from "@/lib/auth-server";
import { cartSchema } from "@/lib/cart-schemas";
import { validateSameOrigin } from "@/lib/csrf";
import { apiErrorResponse } from "@/lib/route-error";

export const instant = false;

export async function GET() {
  await connection();
  const token = await getSessionToken();
  if (!token) {
    return NextResponse.json(
      { error: { code: "UNAUTHENTICATED", message: "Sign in to continue." } },
      { status: 401 },
    );
  }
  try {
    const response = await createApiClient().commerce.request<unknown>(
      "/api/cart",
      { cache: "no-store" },
      `Bearer ${token}`,
    );
    return NextResponse.json(cartSchema.parse(response));
  } catch (error) {
    return apiErrorResponse(error);
  }
}

export async function DELETE(request: Request) {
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
    const response = await createApiClient().commerce.request<unknown>(
      "/api/cart",
      {
        method: "DELETE",
        cache: "no-store",
      },
      `Bearer ${token}`,
    );
    return NextResponse.json(cartSchema.parse(response));
  } catch (error) {
    return apiErrorResponse(error);
  }
}

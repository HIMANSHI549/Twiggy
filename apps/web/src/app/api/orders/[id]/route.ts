import { connection, NextResponse } from "next/server";
import { createApiClient } from "@/lib/api-client";
import { getSessionToken } from "@/lib/auth-server";
import { trackedOrderSchema } from "@/lib/cart-schemas";
import { validateSameOrigin } from "@/lib/csrf";
import { apiErrorResponse } from "@/lib/route-error";

export const instant = false;

export async function DELETE(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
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
  const { id } = await context.params;
  if (!/^[A-Za-z0-9_-]{1,64}$/.test(id)) {
    return NextResponse.json(
      { error: { code: "INVALID_REQUEST", message: "The order reference is invalid." } },
      { status: 400 },
    );
  }
  try {
    const response = await createApiClient().commerce.request<unknown>(
      `/api/orders/${encodeURIComponent(id)}`,
      { method: "DELETE", cache: "no-store" },
      `Bearer ${token}`,
    );
    return NextResponse.json(trackedOrderSchema.parse(response));
  } catch (error) {
    return apiErrorResponse(error);
  }
}

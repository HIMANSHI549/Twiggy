import { connection, NextResponse } from "next/server";
import { createApiClient } from "@/lib/api-client";
import { getSessionToken } from "@/lib/auth-server";
import { trackedOrderSchema } from "@/lib/cart-schemas";
import { apiErrorResponse } from "@/lib/route-error";

export const instant = false;

const orderIdPattern = /^[A-Za-z0-9_-]{1,64}$/;

export async function GET(
  _request: Request,
  context: { params: Promise<{ id: string }> },
) {
  await connection();
  const token = await getSessionToken();
  if (!token) {
    return NextResponse.json(
      { error: { code: "UNAUTHENTICATED", message: "Sign in to continue." } },
      { status: 401 },
    );
  }
  try {
    const { id } = await context.params;
    if (!orderIdPattern.test(id)) {
      return NextResponse.json(
        { error: { code: "INVALID_REQUEST", message: "The order reference is invalid." } },
        { status: 400 },
      );
    }
    const response = await createApiClient().commerce.request<unknown>(
      `/api/orders/${encodeURIComponent(id)}/track`,
      { cache: "no-store" },
      `Bearer ${token}`,
    );
    return NextResponse.json(trackedOrderSchema.parse(response));
  } catch (error) {
    return apiErrorResponse(error);
  }
}

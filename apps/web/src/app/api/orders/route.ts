import { connection, NextResponse } from "next/server";
import { createApiClient } from "@/lib/api-client";
import { getSessionToken } from "@/lib/auth-server";
import { orderListSchema } from "@/lib/cart-schemas";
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
      "/api/orders",
      { cache: "no-store" },
      `Bearer ${token}`,
    );
    const parsed = orderListSchema.parse(response);
    return NextResponse.json(parsed);
  } catch (error) {
    return apiErrorResponse(error);
  }
}

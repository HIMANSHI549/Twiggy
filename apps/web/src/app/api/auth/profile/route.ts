import { connection, NextResponse } from "next/server";
import { createApiClient } from "@/lib/api-client";
import { getSessionToken } from "@/lib/auth-server";
import { validateSameOrigin } from "@/lib/csrf";
import { apiErrorResponse } from "@/lib/route-error";
import type { ApiEnvelope, AuthenticatedUser, UserProfile } from "@/lib/types";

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
    const response = await createApiClient().commerce.request<
      ApiEnvelope<AuthenticatedUser>
    >("/api/profile", { cache: "no-store" }, `Bearer ${token}`);
    return NextResponse.json({ data: response.data });
  } catch (error) {
    return apiErrorResponse(error);
  }
}

export async function PATCH(request: Request) {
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
    const body: unknown = await request.json();
    const response = await createApiClient().commerce.request<
      ApiEnvelope<UserProfile>
    >(
      "/api/profile",
      {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
        cache: "no-store",
      },
      `Bearer ${token}`,
    );
    return NextResponse.json({ data: response.data });
  } catch (error) {
    return apiErrorResponse(error);
  }
}

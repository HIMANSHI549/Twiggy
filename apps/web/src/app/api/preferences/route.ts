import { connection, NextResponse } from "next/server";
import { createApiClient } from "@/lib/api-client";
import { getSessionToken } from "@/lib/auth-server";
import { validateSameOrigin } from "@/lib/csrf";
import { apiErrorResponse } from "@/lib/route-error";

export const instant = false;

export async function GET() {
  await connection();
  const token = await getSessionToken();
  if (!token) return NextResponse.json({ error: { message: "Sign in to continue." } }, { status: 401 });
  try {
    return NextResponse.json(await createApiClient().commerce.request(
      "/api/preferences", { cache: "no-store" }, `Bearer ${token}`,
    ));
  } catch (error) { return apiErrorResponse(error); }
}

export async function PUT(request: Request) {
  await connection();
  if (!validateSameOrigin(request)) {
    return NextResponse.json({ error: { message: "The request origin was rejected." } }, { status: 403 });
  }
  const token = await getSessionToken();
  if (!token) return NextResponse.json({ error: { message: "Sign in to continue." } }, { status: 401 });
  try {
    const body = await request.json();
    return NextResponse.json(await createApiClient().commerce.request(
      "/api/preferences", {
        method: "PUT", headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body), cache: "no-store",
      }, `Bearer ${token}`,
    ));
  } catch (error) { return apiErrorResponse(error); }
}

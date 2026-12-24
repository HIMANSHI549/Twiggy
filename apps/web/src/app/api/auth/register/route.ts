import { connection, NextResponse } from "next/server";
import {
  authenticateWithCommerce,
  setSessionCookie,
} from "@/lib/auth-server";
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

  try {
    const body: unknown = await request.json();
    const response = await authenticateWithCommerce(
      "/api/auth/register",
      body,
    );
    await setSessionCookie(response.token);
    return NextResponse.json({ data: response.user }, { status: 201 });
  } catch (error) {
    return apiErrorResponse(error);
  }
}

import { connection, NextResponse } from "next/server";
import { getSession } from "@/lib/auth-server";
import { validateSameOrigin } from "@/lib/csrf";
import { createCheckoutPreview } from "@/lib/checkout-server";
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
    if (!(await getSession())) {
      return NextResponse.json(
        { error: { code: "UNAUTHENTICATED", message: "Sign in to continue." } },
        { status: 401 },
      );
    }
    const preview = await createCheckoutPreview();
    return NextResponse.json({ data: preview });
  } catch (error) {
    return apiErrorResponse(error);
  }
}

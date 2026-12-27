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
    const body: unknown = await request.json().catch(() => ({}));
    const groupId = typeof body === "object" && body !== null && "groupOrderId" in body ? body.groupOrderId : undefined;
    if (groupId !== undefined && (typeof groupId !== "string" || !/^[A-Za-z0-9_-]{1,64}$/.test(groupId))) {
      return NextResponse.json({ error: { message: "Invalid group reference." } }, { status: 400 });
    }
    const preview = await createCheckoutPreview(typeof groupId === "string" ? groupId : undefined);
    return NextResponse.json({ data: preview });
  } catch (error) {
    return apiErrorResponse(error);
  }
}

import { connection, NextResponse } from "next/server";
import { getSession } from "@/lib/auth-server";
import { checkoutConfirmationRequestSchema } from "@/lib/cart-schemas";
import { validateSameOrigin } from "@/lib/csrf";
import { confirmCheckout } from "@/lib/checkout-server";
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
    const body: unknown = await request.json();
    const parsed = checkoutConfirmationRequestSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: { code: "INVALID_CONFIRMATION_REQUEST", message: "Explicit confirmation is required." } },
        { status: 400 },
      );
    }
    const order = await confirmCheckout(
      parsed.data.additionalHighValueConfirmation === true,
    );
    return NextResponse.json({ data: order });
  } catch (error) {
    return apiErrorResponse(error);
  }
}

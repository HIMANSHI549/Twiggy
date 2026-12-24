import { connection, NextResponse } from "next/server";
import { clearSessionCookie } from "@/lib/auth-server";
import { clearCheckoutState } from "@/lib/checkout-server";
import { validateSameOrigin } from "@/lib/csrf";

export const instant = false;

export async function POST(request: Request) {
  await connection();
  if (!validateSameOrigin(request)) {
    return NextResponse.json(
      { error: { code: "CSRF_REJECTED", message: "The request origin was rejected." } },
      { status: 403 },
    );
  }
  await clearCheckoutState();
  await clearSessionCookie();
  return NextResponse.json({ data: { authenticated: false } });
}

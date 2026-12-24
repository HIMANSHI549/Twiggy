import { connection, NextResponse } from "next/server";
import { getSession } from "@/lib/auth-server";
import { apiErrorResponse } from "@/lib/route-error";

export const instant = false;

export async function GET() {
  await connection();
  try {
    const user = await getSession();
    if (!user) {
      return NextResponse.json(
        { error: { code: "UNAUTHENTICATED", message: "Sign in to continue." } },
        { status: 401 },
      );
    }
    return NextResponse.json({ data: user });
  } catch (error) {
    return apiErrorResponse(error);
  }
}

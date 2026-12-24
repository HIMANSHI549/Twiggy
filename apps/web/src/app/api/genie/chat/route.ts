import { connection, NextResponse } from "next/server";
import { createApiClient } from "@/lib/api-client";
import { getSession, getSessionToken } from "@/lib/auth-server";
import { validateSameOrigin } from "@/lib/csrf";
import { genieChatRequestSchema } from "@/lib/genie-schemas";
import { redactGenieSseStream } from "@/lib/genie-sse-server";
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
    const user = await getSession();
    if (!user) {
      return NextResponse.json(
        { error: { code: "UNAUTHENTICATED", message: "Sign in to continue." } },
        { status: 401 },
      );
    }
    const token = await getSessionToken();
    if (!token) {
      return NextResponse.json(
        { error: { code: "UNAUTHENTICATED", message: "Sign in to continue." } },
        { status: 401 },
      );
    }

    const parsed = genieChatRequestSchema.safeParse(await request.json());
    if (!parsed.success) {
      return NextResponse.json(
        { error: { code: "INVALID_REQUEST", message: "The chat request is invalid." } },
        { status: 400 },
      );
    }

    const response = await createApiClient().genie.stream(
      "/api/genie/chat",
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(parsed.data),
        cache: "no-store",
      },
      `Bearer ${token}`,
    );
    if (!response.body) {
      return NextResponse.json(
        { error: { code: "GENIE_STREAM_UNAVAILABLE", message: "The chat stream was unavailable." } },
        { status: 502 },
      );
    }
    return new Response(redactGenieSseStream(response.body), {
      status: response.status,
      headers: {
        "Content-Type": "text/event-stream",
        "Cache-Control": "no-cache, no-transform",
        "X-Accel-Buffering": "no",
      },
    });
  } catch (error) {
    return apiErrorResponse(error);
  }
}

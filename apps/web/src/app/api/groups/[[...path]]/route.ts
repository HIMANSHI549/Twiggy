import { connection, NextResponse } from "next/server";
import { createApiClient } from "@/lib/api-client";
import { getSessionToken } from "@/lib/auth-server";
import { validateSameOrigin } from "@/lib/csrf";
import { apiErrorResponse } from "@/lib/route-error";

export const instant = false;
type Context = { params: Promise<{ path?: string[] }> };

async function handle(request: Request, context: Context) {
  await connection();
  if (request.method !== "GET" && !validateSameOrigin(request)) {
    return NextResponse.json({ error: { message: "Request origin rejected." } }, { status: 403 });
  }
  const token = await getSessionToken();
  if (!token) return NextResponse.json({ error: { message: "Sign in to continue." } }, { status: 401 });
  const { path = [] } = await context.params;
  const validId = (value: string) => /^[A-Za-z0-9_-]{1,64}$/.test(value);
  const allowed = (request.method === "GET" && (path.length === 0 || (path.length === 1 && validId(path[0]))))
    || (request.method === "POST" && (path.length === 0 || (path.length === 1 && path[0] === "join")))
    || (["PUT", "DELETE"].includes(request.method) && path.length === 3 && validId(path[0]) && path[1] === "items" && /^D\d{4}$/.test(path[2]));
  if (!allowed) return NextResponse.json({ error: { message: "Invalid group request." } }, { status: 400 });
  try {
    const body = request.method === "POST" || request.method === "PUT" ? await request.text() : undefined;
    return NextResponse.json(await createApiClient().commerce.request(
      "/api/groups" + (path.length ? "/" + path.map(encodeURIComponent).join("/") : ""),
      { method: request.method, cache: "no-store", headers: { "Content-Type": "application/json" }, body },
      `Bearer ${token}`,
    ));
  } catch (error) { return apiErrorResponse(error); }
}
export const GET = handle;
export const POST = handle;
export const PUT = handle;
export const DELETE = handle;

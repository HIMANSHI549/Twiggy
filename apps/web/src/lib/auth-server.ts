import "server-only";
import { cookies } from "next/headers";
import { createApiClient, ApiRequestError } from "./api-client";
import { serverEnv } from "./env";
import type {
  AuthenticatedUser,
  AuthResponse,
  SessionResponse,
} from "./types";

export const SESSION_COOKIE_NAME = "twiggy_session";

export async function getSessionToken(): Promise<string | null> {
  const store = await cookies();
  return store.get(SESSION_COOKIE_NAME)?.value ?? null;
}

export async function getSession(): Promise<AuthenticatedUser | null> {
  const token = await getSessionToken();
  if (!token) return null;

  try {
    const response = await createApiClient().commerce.request<SessionResponse>(
      "/api/profile",
      { cache: "no-store" },
      `Bearer ${token}`,
    );
    return response.data;
  } catch (error) {
    if (
      error instanceof ApiRequestError &&
      ["UNAUTHENTICATED", "INVALID_TOKEN"].includes(error.code)
    ) {
      await clearSessionCookie();
      return null;
    }
    throw error;
  }
}

export async function setSessionCookie(token: string): Promise<void> {
  const store = await cookies();
  store.set(SESSION_COOKIE_NAME, token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: serverEnv.SESSION_COOKIE_MAX_AGE_SECONDS,
  });
}

export async function clearSessionCookie(): Promise<void> {
  const store = await cookies();
  store.set(SESSION_COOKIE_NAME, "", {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: 0,
  });
}

export async function authenticateWithCommerce(
  path: "/api/auth/login" | "/api/auth/register",
  body: unknown,
): Promise<AuthResponse> {
  return createApiClient().commerce.request<AuthResponse>(
    path,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
      cache: "no-store",
    },
  );
}

import "server-only";
import { cookies } from "next/headers";
import { createHash, randomUUID } from "node:crypto";
import { createApiClient, ApiRequestError } from "./api-client";
import { getSessionToken } from "./auth-server";
import { orderSchema, previewSchema } from "./cart-schemas";
import type { OrderPreview, PlacedOrder } from "./types";

export const CHECKOUT_COOKIE_NAME = "twiggy_checkout";

interface CheckoutState {
  authorizationFingerprint: string;
  confirmationId: string;
  expiresAt: string;
  preview: OrderPreview;
}

type CommercePreview = Omit<OrderPreview, "confirmationId"> & {
  confirmationId: string;
};

const checkoutStates = new Map<string, CheckoutState>();

const terminalConfirmationCodes = new Set([
  "CONFIRMATION_NOT_FOUND",
  "CONFIRMATION_EXPIRED",
  "CONFIRMATION_ALREADY_USED",
  "CONFIRMATION_NO_LONGER_VALID",
  "ORDER_SNAPSHOT_STALE",
  "ORDER_SNAPSHOT_INVALID",
  "CART_CHANGED_AFTER_PREVIEW",
]);

function pruneExpiredCheckoutStates(
  now = Date.now(),
  excludeToken?: string | null,
): void {
  for (const [token, state] of checkoutStates.entries()) {
    if (token === excludeToken) continue;
    if (new Date(state.expiresAt).getTime() <= now) {
      checkoutStates.delete(token);
    }
  }
}

function fingerprint(authorization: string): string {
  return createHash("sha256").update(authorization).digest("hex");
}

async function checkoutToken(): Promise<string | null> {
  const store = await cookies();
  return store.get(CHECKOUT_COOKIE_NAME)?.value ?? null;
}

async function setCheckoutToken(token: string): Promise<void> {
  const store = await cookies();
  store.set(CHECKOUT_COOKIE_NAME, token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: 900,
  });
}

export async function clearCheckoutCookie(): Promise<void> {
  const store = await cookies();
  store.set(CHECKOUT_COOKIE_NAME, "", {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: 0,
  });
}

export async function clearCheckoutState(): Promise<void> {
  const opaque = await checkoutToken();
  if (opaque) checkoutStates.delete(opaque);
  await clearCheckoutCookie();
}

export async function createCheckoutPreview(groupOrderId?: string): Promise<OrderPreview> {
  pruneExpiredCheckoutStates();
  const token = await getSessionToken();
  if (!token) throw new ApiRequestError("UNAUTHENTICATED", "Sign in to continue.");
  const authorization = `Bearer ${token}`;
  const response = await createApiClient().commerce.request<
    { data: CommercePreview }
  >(
    groupOrderId ? "/api/groups/" + encodeURIComponent(groupOrderId) + "/preview" : "/api/orders/preview",
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: "{}",
      cache: "no-store",
    },
    authorization,
  );
  const { confirmationId, ...rawPreview } = response.data;
  if (!confirmationId || typeof confirmationId !== "string") {
    throw new ApiRequestError(
      "INVALID_BACKEND_RESPONSE",
      "The order preview response was invalid.",
    );
  }
  const preview = previewSchema.parse({ data: rawPreview }).data;
  const previousToken = await checkoutToken();
  if (previousToken) checkoutStates.delete(previousToken);
  const opaqueToken = randomUUID();
  checkoutStates.set(opaqueToken, {
    authorizationFingerprint: fingerprint(authorization),
    confirmationId,
    expiresAt: preview.expiresAt,
    preview,
  });
  await setCheckoutToken(opaqueToken);
  return preview;
}

export async function getCheckoutPreview(): Promise<OrderPreview | null> {
  pruneExpiredCheckoutStates();
  const token = await getSessionToken();
  const opaque = await checkoutToken();
  if (!token || !opaque) return null;
  const state = checkoutStates.get(opaque);
  if (
    !state ||
    state.authorizationFingerprint !== fingerprint(`Bearer ${token}`)
  ) {
    return null;
  }
  if (new Date(state.expiresAt).getTime() <= Date.now()) {
    checkoutStates.delete(opaque);
    return null;
  }
  return state.preview;
}

export async function confirmCheckout(
  additionalHighValueConfirmation: boolean,
): Promise<PlacedOrder> {
  const token = await getSessionToken();
  const opaque = await checkoutToken();
  pruneExpiredCheckoutStates(Date.now(), opaque);
  if (!token || !opaque) {
    throw new ApiRequestError("NO_ORDER_PREVIEW", "Create a fresh order preview.");
  }
  const state = checkoutStates.get(opaque);
  if (
    !state ||
    state.authorizationFingerprint !== fingerprint(`Bearer ${token}`)
  ) {
    await clearCheckoutCookie();
    throw new ApiRequestError("NO_ORDER_PREVIEW", "Create a fresh order preview.");
  }
  if (new Date(state.expiresAt).getTime() <= Date.now()) {
    checkoutStates.delete(opaque);
    await clearCheckoutCookie();
    throw new ApiRequestError("ORDER_PREVIEW_EXPIRED", "The order preview expired.");
  }
  if (
    state.preview.requiresAdditionalConfirmation &&
    !additionalHighValueConfirmation
  ) {
    throw new ApiRequestError(
      "ADDITIONAL_CONFIRMATION_REQUIRED",
      "Orders over ₹2,000 require a separate confirmation before placement.",
    );
  }

  const authorization = `Bearer ${token}`;
  const api = createApiClient().commerce;
  let response: { data: unknown };
  try {
    if (
      state.preview.requiresAdditionalConfirmation &&
      additionalHighValueConfirmation
    ) {
      await api.request(
        "/api/orders/confirm-high-value",
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ confirmationId: state.confirmationId }),
          cache: "no-store",
        },
        authorization,
      );
    }
    response = await api.request<{ data: unknown }>(
      "/api/orders",
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ confirmationId: state.confirmationId }),
        cache: "no-store",
      },
      authorization,
    );
  } catch (error) {
    if (
      error instanceof ApiRequestError &&
      terminalConfirmationCodes.has(error.code)
    ) {
      checkoutStates.delete(opaque);
      await clearCheckoutCookie();
    }
    throw error;
  }
  checkoutStates.delete(opaque);
  await clearCheckoutCookie();
  const parsed = orderSchema.safeParse(response);
  if (!parsed.success) {
    throw new ApiRequestError(
      "ORDER_CONFIRMATION_FAILED",
      "The order response was invalid.",
    );
  }
  const order = parsed.data.data;
  return {
    orderId: order.id,
    status: order.status,
    restaurant: order.restaurant,
    items: order.items.map((item) => ({
      ...item,
      lineTotal: item.quantity * item.unitPrice,
    })),
    subtotal: order.subtotal,
    deliveryFee: order.deliveryFee,
    total: order.total,
    deliveryAddress: order.deliveryAddress,
    createdAt: order.createdAt,
  };
}

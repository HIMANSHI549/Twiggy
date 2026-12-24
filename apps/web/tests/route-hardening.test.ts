import { beforeEach, describe, expect, it, vi } from "vitest";
import { ZodError } from "zod";
import { ApiRequestError } from "@/lib/api-client";

const cookieMap = new Map<string, string>();
const mockCommerceRequest = vi.fn();
const mockGenieRequest = vi.fn();

vi.mock("next/headers", () => ({
  cookies: async () => ({
    get: (name: string) => {
      const value = cookieMap.get(name);
      return value === undefined ? undefined : { name, value };
    },
    set: (name: string, value: string, options?: { maxAge?: number }) => {
      if (options?.maxAge === 0 || value === "") {
        cookieMap.delete(name);
      } else {
        cookieMap.set(name, value);
      }
    },
  }),
}));

vi.mock("next/server", async () => {
  const actual = await vi.importActual<typeof import("next/server")>("next/server");
  return {
    ...actual,
    connection: async () => undefined,
  };
});

vi.mock("@/lib/api-client", async () => {
  const actual = await vi.importActual<typeof import("@/lib/api-client")>("@/lib/api-client");
  return {
    ...actual,
    createApiClient: () => ({
      commerce: { request: mockCommerceRequest },
      genie: { request: mockGenieRequest, stream: vi.fn() },
    }),
  };
});

import { apiErrorResponse } from "@/lib/route-error";
import {
  CHECKOUT_COOKIE_NAME,
  confirmCheckout,
  createCheckoutPreview,
} from "@/lib/checkout-server";
import { GET as getOrders } from "@/app/api/orders/route";
import { POST as confirmCheckoutRoute } from "@/app/api/checkout/confirm/route";
import { POST as confirmGenieRoute } from "@/app/api/genie/confirm/route";

function makeSameOriginRequest(body: string): Request {
  const headerValues: Record<string, string> = {
    origin: "http://localhost:3000",
    "sec-fetch-site": "same-origin",
    "content-type": "application/json",
  };
  return {
    headers: {
      get: (name: string) => headerValues[name.toLowerCase()] ?? null,
    },
    json: async () => JSON.parse(body),
  } as unknown as Request;
}

describe("BFF error mapping and confirmation hardening", () => {
  beforeEach(() => {
    cookieMap.clear();
    mockCommerceRequest.mockReset();
    mockGenieRequest.mockReset();
  });

  it("maps Commerce, guardrail, JSON and Zod errors to appropriate HTTP statuses", () => {
    expect(apiErrorResponse(new ApiRequestError("DIETARY_RESTRICTION", "blocked")).status).toBe(409);
    expect(apiErrorResponse(new ApiRequestError("BUDGET_EXCEEDED", "over")).status).toBe(409);
    expect(apiErrorResponse(new ApiRequestError("CONFIRMATION_EXPIRED", "expired")).status).toBe(409);
    expect(apiErrorResponse(new ApiRequestError("DISH_NOT_FOUND", "missing")).status).toBe(404);
    expect(apiErrorResponse(new ApiRequestError("UNAUTHENTICATED", "login")).status).toBe(401);
    expect(apiErrorResponse(new ApiRequestError("INVALID_QUANTITY", "bad")).status).toBe(400);
    expect(apiErrorResponse(new SyntaxError("bad json")).status).toBe(400);
    expect(apiErrorResponse(new ZodError([])).status).toBe(502);
  });

  it("strips confirmationId from GET /api/orders BFF responses", async () => {
    cookieMap.set("twiggy_session", "user-jwt");
    mockCommerceRequest.mockResolvedValueOnce({
      data: [{
        id: "order-1",
        status: "PLACED",
        subtotal: 300,
        deliveryFee: 0,
        total: 300,
        deliveryAddress: "123 Main St",
        confirmationId: "11111111-2222-3333-4444-555555555555",
        createdAt: "2026-12-24T10:00:00.000Z",
        restaurant: { id: "R001", name: "Test Kitchen" },
        items: [{ dishId: "D0001", name: "Dosa", quantity: 1, unitPrice: 300 }],
      }],
      pagination: { page: 1, limit: 20, total: 1, totalPages: 1 },
    });
    const res = await getOrders();
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.data[0]).not.toHaveProperty("confirmationId");
    expect(body.data[0].id).toBe("order-1");
  });

  it("rejects malformed or non-strict POST /api/checkout/confirm payloads", async () => {
    cookieMap.set("twiggy_session", "user-jwt");
    mockCommerceRequest.mockResolvedValue({ data: { id: "u1" } });

    const badJson = await confirmCheckoutRoute(makeSameOriginRequest("{not-json"));
    expect(badJson.status).toBe(400);

    const extraKey = await confirmCheckoutRoute(makeSameOriginRequest(
      JSON.stringify({ confirmed: true, confirmationId: "11111111-2222-3333-4444-555555555555" }),
    ));
    expect(extraKey.status).toBe(400);

    const unconfirmed = await confirmCheckoutRoute(makeSameOriginRequest(
      JSON.stringify({ confirmed: false }),
    ));
    expect(unconfirmed.status).toBe(400);
  });

  it("strips unexpected confirmationId from POST /api/genie/confirm responses", async () => {
    cookieMap.set("twiggy_session", "user-jwt");
    mockCommerceRequest.mockResolvedValueOnce({ data: { id: "u1" } });
    mockGenieRequest.mockResolvedValueOnce({
      data: {
        orderId: "order-g1",
        status: "PLACED",
        confirmationId: "11111111-2222-3333-4444-555555555555",
        restaurant: { id: "R001", name: "Test Kitchen" },
        items: [{ dishId: "D0001", name: "Dosa", quantity: 1, unitPrice: 300, lineTotal: 300 }],
        subtotal: 300,
        deliveryFee: 0,
        total: 300,
        deliveryAddress: "123 Main St",
        createdAt: "2026-12-24T10:00:00.000Z",
      },
    });
    const res = await confirmGenieRoute(makeSameOriginRequest(JSON.stringify({
      conversationId: "b8f21b8d-50ee-4ca7-a484-bdc0d66e4896",
      confirmed: true,
      additionalHighValueConfirmation: false,
    })));
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.data).not.toHaveProperty("confirmationId");
    expect(body.data.orderId).toBe("order-g1");
  });

  it("enforces high-value step, prevents reuse and clears checkout cookie in checkout-server", async () => {
    cookieMap.set("twiggy_session", "user-jwt");
    const confirmationId = "b8f21b8d-50ee-4ca7-a484-bdc0d66e4896";
    mockCommerceRequest.mockResolvedValueOnce({
      data: {
        confirmationId,
        expiresAt: "2099-01-01T00:00:00.000Z",
        restaurant: { id: "R001", name: "Big Feast" },
        items: [{ dishId: "D0001", name: "Thali", quantity: 5, unitPrice: 500, lineTotal: 2500 }],
        subtotal: 2500,
        deliveryFee: 0,
        total: 2500,
        deliveryAddress: "123 Main St",
        deliveryEta: null,
        requiresAdditionalConfirmation: true,
      },
    });

    const preview = await createCheckoutPreview();
    expect(preview).not.toHaveProperty("confirmationId");
    expect(cookieMap.has(CHECKOUT_COOKIE_NAME)).toBe(true);

    // Without additional high-value confirmation, must refuse BEFORE hitting Commerce API
    await expect(confirmCheckout(false)).rejects.toMatchObject({
      code: "ADDITIONAL_CONFIRMATION_REQUIRED",
    });
    expect(mockCommerceRequest).toHaveBeenCalledTimes(1);

    // With additional confirmation, calls confirm-high-value then orders, then clears cookie & state
    mockCommerceRequest
      .mockResolvedValueOnce({ data: { confirmed: true } })
      .mockResolvedValueOnce({
        data: {
          id: "order-hv",
          status: "PLACED",
          subtotal: 2500,
          deliveryFee: 0,
          total: 2500,
          deliveryAddress: "123 Main St",
          confirmationId,
          createdAt: "2026-12-24T10:00:00.000Z",
          restaurant: { id: "R001", name: "Big Feast" },
          items: [{ dishId: "D0001", name: "Thali", quantity: 5, unitPrice: 500 }],
        },
      });

    const placed = await confirmCheckout(true);
    expect(placed.orderId).toBe("order-hv");
    expect(placed).not.toHaveProperty("confirmationId");
    expect(cookieMap.has(CHECKOUT_COOKIE_NAME)).toBe(false);

    // Second attempt must fail as NO_ORDER_PREVIEW
    await expect(confirmCheckout(true)).rejects.toMatchObject({
      code: "NO_ORDER_PREVIEW",
    });
  });

  it("clears expired previews and terminal confirmation failures", async () => {
    cookieMap.set("twiggy_session", "user-jwt");
    mockCommerceRequest.mockResolvedValueOnce({
      data: {
        confirmationId: "b8f21b8d-50ee-4ca7-a484-bdc0d66e4896",
        expiresAt: "2000-01-01T00:00:00.000Z",
        restaurant: { id: "R001", name: "Old Kitchen" },
        items: [{ dishId: "D0001", name: "Dosa", quantity: 1, unitPrice: 300, lineTotal: 300 }],
        subtotal: 300,
        deliveryFee: 0,
        total: 300,
        deliveryAddress: "123 Main St",
        deliveryEta: null,
        requiresAdditionalConfirmation: false,
      },
    });
    await createCheckoutPreview();
    await expect(confirmCheckout(false)).rejects.toMatchObject({
      code: "ORDER_PREVIEW_EXPIRED",
    });
    expect(cookieMap.has(CHECKOUT_COOKIE_NAME)).toBe(false);

    // Terminal Commerce error clears stored preview
    mockCommerceRequest
      .mockResolvedValueOnce({
        data: {
          confirmationId: "c8f21b8d-50ee-4ca7-a484-bdc0d66e4896",
          expiresAt: "2099-01-01T00:00:00.000Z",
          restaurant: { id: "R001", name: "Stale Kitchen" },
          items: [{ dishId: "D0001", name: "Dosa", quantity: 1, unitPrice: 300, lineTotal: 300 }],
          subtotal: 300,
          deliveryFee: 0,
          total: 300,
          deliveryAddress: "123 Main St",
          deliveryEta: null,
          requiresAdditionalConfirmation: false,
        },
      })
      .mockRejectedValueOnce(new ApiRequestError("CART_CHANGED_AFTER_PREVIEW", "Cart changed."));
    await createCheckoutPreview();
    await expect(confirmCheckout(false)).rejects.toMatchObject({
      code: "CART_CHANGED_AFTER_PREVIEW",
    });
    expect(cookieMap.has(CHECKOUT_COOKIE_NAME)).toBe(false);
  });
});

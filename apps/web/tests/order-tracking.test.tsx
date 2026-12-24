import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { OrderHistoryList } from "@/components/orders/order-history-list";
import { OrderStatusTimeline } from "@/components/orders/order-status-timeline";
import { OrderTrackingView } from "@/components/orders/order-tracking-view";
import type { TrackedOrder } from "@/lib/cart-schemas";

const cookieMap = new Map<string, string>();
const mockCommerceRequest = vi.fn();

vi.mock("next/headers", () => ({
  cookies: async () => ({
    get: (name: string) => {
      const value = cookieMap.get(name);
      return value === undefined ? undefined : { name, value };
    },
    set: (name: string, value: string, options?: { maxAge?: number }) => {
      if (options?.maxAge === 0 || value === "") cookieMap.delete(name);
      else cookieMap.set(name, value);
    },
  }),
}));

vi.mock("next/server", async () => {
  const actual = await vi.importActual<typeof import("next/server")>("next/server");
  return { ...actual, connection: async () => undefined };
});

vi.mock("@/lib/api-client", async () => {
  const actual = await vi.importActual<typeof import("@/lib/api-client")>("@/lib/api-client");
  return {
    ...actual,
    createApiClient: () => ({
      commerce: { request: mockCommerceRequest },
      genie: { request: vi.fn(), stream: vi.fn() },
    }),
  };
});

import { GET as getTrackedOrder } from "@/app/api/orders/[id]/track/route";

const baseOrder: TrackedOrder = {
  id: "order-track-1",
  status: "PREPARING",
  subtotal: 686,
  deliveryFee: 0,
  total: 686,
  deliveryAddress: "42 Indiranagar, Bengaluru",
  createdAt: "2026-12-24T12:00:00.000Z",
  restaurant: { id: "R001", name: "Test Kitchen" },
  items: [{
    dishId: "D0001",
    name: "Masala Dosa",
    quantity: 2,
    unitPrice: 343,
  }],
};

describe("OrderHistoryList", () => {
  beforeEach(() => {
    vi.unstubAllGlobals();
  });

  it("shows loading and then empty state when there are no orders", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValueOnce({
      ok: true,
      status: 200,
      json: async () => ({ data: [] }),
    }));
    render(<OrderHistoryList />);
    expect(screen.getByText("Loading your orders…")).toBeInTheDocument();
    expect(await screen.findByText("No orders yet")).toBeInTheDocument();
  });

  it("renders order cards with Track order links", () => {
    render(
      <OrderHistoryList
        initialOrders={[{
          id: "order-track-1",
          status: "PLACED",
          total: 686,
          createdAt: "2026-12-24T12:00:00.000Z",
          restaurant: { id: "R001", name: "Test Kitchen" },
        }]}
      />,
    );
    expect(screen.getByText("Test Kitchen")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Track order" })).toHaveAttribute(
      "href",
      "/orders/order-track-1",
    );
  });

  it("shows error state and retries loading orders", async () => {
    const fetchMock = vi.fn().mockResolvedValueOnce({
      ok: true,
      status: 200,
      json: async () => ({
        data: [{
          id: "order-retry-1",
          status: "ACCEPTED",
          total: 400,
          createdAt: "2026-12-24T12:00:00.000Z",
          restaurant: { id: "R001", name: "Retry Kitchen" },
        }],
      }),
    });
    vi.stubGlobal("fetch", fetchMock);
    render(<OrderHistoryList initialError="Order history could not be loaded." />);
    expect(screen.getByText("Order history could not be loaded.")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Retry" }));
    expect(await screen.findByText("Retry Kitchen")).toBeInTheDocument();
  });
});

describe("OrderStatusTimeline", () => {
  it("highlights the current status for active orders", () => {
    render(<OrderStatusTimeline status="PREPARING" />);
    expect(screen.getByText("Preparing your food (current)")).toBeInTheDocument();
    expect(screen.getByText("Order placed")).toBeInTheDocument();
    expect(screen.getByText("Delivered")).toBeInTheDocument();
  });

  it("renders cancelled status cleanly", () => {
    render(<OrderStatusTimeline status="CANCELLED" />);
    expect(screen.getByText("Order cancelled")).toBeInTheDocument();
  });
});

describe("OrderTrackingView", () => {
  beforeEach(() => {
    vi.unstubAllGlobals();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("renders order details and omits ETA when backend does not provide it", () => {
    render(<OrderTrackingView orderId={baseOrder.id} initialOrder={baseOrder} />);
    expect(screen.getByText("Test Kitchen")).toBeInTheDocument();
    expect(screen.getByText("Masala Dosa")).toBeInTheDocument();
    expect(screen.getByText("42 Indiranagar, Bengaluru")).toBeInTheDocument();
    expect(screen.queryByText(/ETA/i)).not.toBeInTheDocument();
  });

  it("displays ETA when backend provides it", () => {
    render(
      <OrderTrackingView
        orderId={baseOrder.id}
        initialOrder={{
          ...baseOrder,
          deliveryEta: {
            preparationMinutes: 15,
            distanceKm: 3.2,
            travelMinutes: 12,
            totalMinutes: 27,
          },
        }}
      />,
    );
    expect(screen.getByText("27 min ETA")).toBeInTheDocument();
  });

  it("polls for updates, stops on terminal status and cleans up on unmount", async () => {
    vi.useFakeTimers();
    const fetchMock = vi.fn().mockResolvedValueOnce({
      ok: true,
      status: 200,
      json: async () => ({ data: { ...baseOrder, status: "DELIVERED" } }),
    });
    vi.stubGlobal("fetch", fetchMock);

    const { unmount } = render(
      <OrderTrackingView
        orderId={baseOrder.id}
        initialOrder={baseOrder}
        pollIntervalMs={5000}
      />,
    );

    await act(async () => {
      await vi.advanceTimersByTimeAsync(5000);
    });
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(screen.getByText("Automatic updates stopped because this order is complete.")).toBeInTheDocument();

    // Terminal status must NOT schedule more polls
    await act(async () => {
      await vi.advanceTimersByTimeAsync(15000);
    });
    expect(fetchMock).toHaveBeenCalledTimes(1);
    unmount();
  });

  it("handles unauthorized 401 responses safely", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValueOnce({
      ok: false,
      status: 401,
      json: async () => ({ error: { code: "UNAUTHENTICATED", message: "Sign in." } }),
    }));
    render(<OrderTrackingView orderId={baseOrder.id} />);
    expect(await screen.findByText(/Your session expired/i)).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Log in" })).toBeInTheDocument();
  });

  it("handles unavailable orders and allows retry", async () => {
    const fetchMock = vi.fn()
      .mockResolvedValueOnce({
        ok: false,
        status: 404,
        json: async () => ({ error: { code: "ORDER_NOT_FOUND", message: "Order was not found." } }),
      })
      .mockResolvedValueOnce({
        ok: true,
        status: 200,
        json: async () => ({ data: baseOrder }),
      });
    vi.stubGlobal("fetch", fetchMock);
    render(<OrderTrackingView orderId={baseOrder.id} />);
    expect(await screen.findByText("Order was not found.")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Retry" }));
    await waitFor(() => {
      expect(screen.getByText("Test Kitchen")).toBeInTheDocument();
    });
  });
});

describe("GET /api/orders/[id]/track BFF", () => {
  beforeEach(() => {
    cookieMap.clear();
    mockCommerceRequest.mockReset();
  });

  it("rejects unauthenticated and invalid order ID requests", async () => {
    const unauth = await getTrackedOrder(new Request("http://localhost:3000/api/orders/x/track"), {
      params: Promise.resolve({ id: "order-1" }),
    });
    expect(unauth.status).toBe(401);

    cookieMap.set("twiggy_session", "user-jwt");
    const badId = await getTrackedOrder(new Request("http://localhost:3000/api/orders/x/track"), {
      params: Promise.resolve({ id: "bad/id!!" }),
    });
    expect(badId.status).toBe(400);
  });

  it("strips confirmationId from tracked order response", async () => {
    cookieMap.set("twiggy_session", "user-jwt");
    mockCommerceRequest.mockResolvedValueOnce({
      data: {
        ...baseOrder,
        confirmationId: "11111111-2222-3333-4444-555555555555",
      },
    });
    const res = await getTrackedOrder(new Request("http://localhost:3000/api/orders/x/track"), {
      params: Promise.resolve({ id: baseOrder.id }),
    });
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.data).not.toHaveProperty("confirmationId");
    expect(body.data.status).toBe("PREPARING");
  });
});

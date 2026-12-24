"use client";

import { CheckCircle2, Circle, XCircle } from "lucide-react";
import type { OrderStatus } from "@/lib/cart-schemas";

export const ORDER_STATUS_SEQUENCE: ReadonlyArray<{
  status: Exclude<OrderStatus, "CANCELLED">;
  label: string;
}> = [
  { status: "PLACED", label: "Order placed" },
  { status: "ACCEPTED", label: "Accepted by restaurant" },
  { status: "PREPARING", label: "Preparing your food" },
  { status: "OUT_FOR_DELIVERY", label: "Out for delivery" },
  { status: "DELIVERED", label: "Delivered" },
];

export function isTerminalOrderStatus(status: OrderStatus): boolean {
  return status === "DELIVERED" || status === "CANCELLED";
}

export function formatOrderStatus(status: OrderStatus): string {
  switch (status) {
    case "PLACED":
      return "Placed";
    case "ACCEPTED":
      return "Accepted";
    case "PREPARING":
      return "Preparing";
    case "OUT_FOR_DELIVERY":
      return "Out for delivery";
    case "DELIVERED":
      return "Delivered";
    case "CANCELLED":
      return "Cancelled";
  }
}

export function statusBadgeClass(status: OrderStatus): string {
  if (status === "CANCELLED") {
    return "bg-[#fff1e9] text-[#b4422b]";
  }
  if (status === "DELIVERED") {
    return "bg-[#edf6ee] text-[#477b52]";
  }
  return "bg-[#f4ede6] text-[#25211e]";
}

export function OrderStatusTimeline({ status }: { status: OrderStatus }) {
  if (status === "CANCELLED") {
    return (
      <div
        role="status"
        className="flex items-start gap-3 rounded-2xl border border-[#efc8bc] bg-[#fff4f1] p-4 text-[#7d4d42]"
      >
        <XCircle size={20} className="mt-0.5 shrink-0 text-[#b4422b]" />
        <div>
          <p className="text-sm font-semibold">Order cancelled</p>
          <p className="mt-1 text-xs">
            This order was cancelled and will not receive further status updates.
          </p>
        </div>
      </div>
    );
  }

  const activeIndex = ORDER_STATUS_SEQUENCE.findIndex(
    (step) => step.status === status,
  );

  return (
    <ol className="space-y-4" aria-label="Order status timeline">
      {ORDER_STATUS_SEQUENCE.map((step, index) => {
        const isCompleted = index < activeIndex || status === "DELIVERED";
        const isCurrent = index === activeIndex && status !== "DELIVERED";
        return (
          <li
            key={step.status}
            aria-current={isCurrent ? "step" : undefined}
            className="flex items-center gap-3"
          >
            {isCompleted ? (
              <CheckCircle2
                size={20}
                className="shrink-0 text-[#477b52]"
                aria-hidden="true"
              />
            ) : isCurrent ? (
              <span
                className="grid h-5 w-5 shrink-0 place-items-center rounded-full border-2 border-[#e75b38] bg-[#fff4f1]"
                aria-hidden="true"
              >
                <span className="h-2 w-2 rounded-full bg-[#e75b38]" />
              </span>
            ) : (
              <Circle
                size={20}
                className="shrink-0 text-[#d1c5b8]"
                aria-hidden="true"
              />
            )}
            <span
              className={
                isCurrent
                  ? "text-sm font-semibold text-[#e75b38]"
                  : isCompleted
                    ? "text-sm font-semibold text-[#25211e]"
                    : "text-sm text-[#8a8179]"
              }
            >
              {step.label}
              {isCurrent ? " (current)" : ""}
            </span>
          </li>
        );
      })}
    </ol>
  );
}

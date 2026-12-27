import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { GroupDetail } from "@/components/groups/group-detail";
import type { GroupView } from "@/lib/group-types";

const push = vi.hoisted(() => vi.fn());
vi.mock("next/navigation", () => ({ useRouter: () => ({ push }) }));

const group: GroupView = {
  id: "group-1", status: "OPEN", organizer: true, order: null, restaurant: null,
  members: [{ id: "a", name: "A" }, { id: "b", name: "B" }],
  items: [
    { ownerId: "a", ownerName: "A", mine: true, dishId: "D0001", name: "Dosa", quantity: 1, unitPrice: 100, lineTotal: 100 },
    { ownerId: "b", ownerName: "B", mine: false, dishId: "D0002", name: "Idli", quantity: 2, unitPrice: 50, lineTotal: 100 },
  ], total: 200,
};

describe("group checkout navigation", () => {
  it("opens the existing combined checkout for a populated cart", () => {
    render(<GroupDetail initialGroup={group} dishes={[]} />);
    expect(screen.getByText("Total INR 200")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Review and checkout" }));
    expect(push).toHaveBeenCalledWith("/checkout?group=group-1");
  });
  it("explains why an empty cart cannot be reviewed", () => {
    render(<GroupDetail initialGroup={{ ...group, items: [], total: 0 }} dishes={[]} />);
    expect(screen.getByRole("button", { name: "Review and checkout" })).toBeDisabled();
    expect(screen.getByText("Add dishes before reviewing the combined order.")).toBeInTheDocument();
  });
  it("explains the organizer checkout workflow to participants", () => {
    render(<GroupDetail initialGroup={{ ...group, organizer: false }} dishes={[]} />);
    expect(screen.getByText("The organizer can review and confirm the combined order.")).toBeInTheDocument();
  });
});

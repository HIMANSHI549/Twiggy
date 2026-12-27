import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { GroupDetail } from "@/components/groups/group-detail";
import type { GroupView } from "@/lib/group-types";

const push = vi.hoisted(() => vi.fn());
vi.mock("next/navigation", () => ({ useRouter: () => ({ push }) }));

describe("open group organizer checkout", () => {
  it("shows checkout for the organizer with the two-item shared cart", () => {
    const group: GroupView = {
      id: "group-test", status: "OPEN", organizer: true, organizerName: "Organizer",
      order: null, restaurant: null, members: [{ id: "a", name: "Organizer" }, { id: "b", name: "Member" }],
      items: [
        { ownerId: "a", ownerName: "Organizer", mine: true, dishId: "D0001", name: "Rasmalai (Large)", quantity: 1, unitPrice: 151, lineTotal: 151 },
        { ownerId: "b", ownerName: "Member", mine: false, dishId: "D0002", name: "Gulab Jamun (Large)", quantity: 1, unitPrice: 126, lineTotal: 126 },
      ], total: 277,
    };
    render(<GroupDetail initialGroup={group} dishes={[]} />);
    expect(screen.getByText("Total INR 277")).toBeInTheDocument();
    const checkout = screen.getByRole("button", { name: "Review and checkout" });
    expect(checkout).toBeEnabled();
    fireEvent.click(checkout);
    expect(push).toHaveBeenCalledWith("/checkout?group=group-test");
  });
});

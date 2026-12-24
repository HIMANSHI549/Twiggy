import { fireEvent, render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  push: vi.fn(),
}));

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: mocks.push }),
}));

import { RestaurantFilters } from "@/components/restaurants/restaurant-filters";

describe("RestaurantFilters", () => {
  beforeEach(() => {
    mocks.push.mockReset();
  });

  it("applies supported filters to the URL", () => {
    render(<RestaurantFilters initial={{ page: 1, limit: 20 }} />);
    fireEvent.change(screen.getByLabelText("Cuisine"), {
      target: { value: "South Indian" },
    });
    fireEvent.change(screen.getByLabelText("City"), {
      target: { value: "Bengaluru" },
    });
    fireEvent.change(screen.getByLabelText("Dietary compatibility"), {
      target: { value: "vegan" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Apply filters" }));
    expect(mocks.push).toHaveBeenCalledWith(
      "/restaurants?cuisine=South+Indian&city=Bengaluru&diet=vegan&page=1",
    );
  });

  it("clears filters", () => {
    render(
      <RestaurantFilters
        initial={{
          page: 2,
          limit: 20,
          cuisine: "South Indian",
          city: "Bengaluru",
        }}
      />,
    );
    fireEvent.click(screen.getByRole("button", { name: "Clear filters" }));
    expect(mocks.push).toHaveBeenCalledWith("/restaurants");
  });
});

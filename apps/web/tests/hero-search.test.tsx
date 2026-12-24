import { fireEvent, render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  push: vi.fn(),
}));

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: mocks.push }),
}));

import { HeroSearch } from "@/components/home/hero-search";

describe("HeroSearch", () => {
  beforeEach(() => {
    mocks.push.mockReset();
  });

  it("navigates to the supported cuisine filter", async () => {
    render(<HeroSearch />);
    fireEvent.change(screen.getByLabelText("Search by cuisine"), {
      target: { value: "South Indian" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Explore food" }));
    await vi.waitFor(() => {
      expect(mocks.push).toHaveBeenCalledWith(
        "/restaurants?cuisine=South+Indian",
      );
    });
  });
});

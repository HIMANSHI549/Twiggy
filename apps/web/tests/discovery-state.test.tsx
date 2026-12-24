import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import {
  DiscoveryEmpty,
  DiscoveryError,
} from "@/components/restaurants/discovery-state";

describe("restaurant discovery states", () => {
  it("renders API error with a retry link", () => {
    render(<DiscoveryError retryHref="/restaurants?city=Bengaluru" />);
    expect(screen.getByText("Restaurant discovery is unavailable")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Retry" })).toHaveAttribute(
      "href",
      "/restaurants?city=Bengaluru",
    );
  });

  it("renders an empty result state", () => {
    render(<DiscoveryEmpty />);
    expect(screen.getByText("No restaurants match")).toBeInTheDocument();
  });
});

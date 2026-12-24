import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { RestaurantCard } from "@/components/restaurants/restaurant-card";

const restaurant = {
  id: "R001",
  name: "Test Restaurant",
  city: "Bengaluru",
  cuisine: "South Indian",
  description: "Test description",
  latitude: 12.97,
  longitude: 77.59,
  rating: 4.5,
  openHours: "09:00-22:00",
  isOpen: true,
  priceBand: 2,
  deliveryEta: null,
};

describe("RestaurantCard", () => {
  it("renders real backend fields and handles missing ETA", () => {
    render(<RestaurantCard restaurant={restaurant} />);
    expect(screen.getByText("Test Restaurant")).toBeInTheDocument();
    expect(screen.getByText("South Indian · Bengaluru")).toBeInTheDocument();
    expect(screen.getByText("4.5")).toBeInTheDocument();
    expect(screen.getByText("Price band 2")).toBeInTheDocument();
    expect(screen.getByText("Delivery estimate unavailable")).toBeInTheDocument();
  });

  it("shows closed availability", () => {
    render(
      <RestaurantCard
        restaurant={{ ...restaurant, isOpen: false }}
      />,
    );
    expect(screen.getByText("Closed")).toBeInTheDocument();
  });
});

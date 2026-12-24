import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

const refreshMock = vi.fn();

vi.mock("@/components/auth/auth-provider", () => ({
  useAuth: () => ({ refresh: refreshMock }),
}));

import { ProfileForm } from "@/components/profile/profile-form";

const user = {
  id: "user-test",
  email: "test@example.com",
  name: "Test User",
  createdAt: "2026-12-24T00:00:00.000Z",
  profile: {
    id: "profile-test",
    userId: "user-test",
    diet: "veg" as const,
    allergens: [],
    city: null,
    deliveryAddress: null,
    latitude: null,
    longitude: null,
    defaultBudget: null,
    createdAt: "2026-12-24T00:00:00.000Z",
    updatedAt: "2026-12-24T00:00:00.000Z",
  },
};

describe("ProfileForm", () => {
  it("saves backend-supported profile preferences", async () => {
    refreshMock.mockReset();
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({ data: user.profile }),
    });
    vi.stubGlobal("fetch", fetchMock);
    render(<ProfileForm user={user} />);
    fireEvent.change(screen.getByLabelText("Dietary preference"), {
      target: { value: "vegan" },
    });
    fireEvent.change(screen.getByLabelText("City"), {
      target: { value: "Bengaluru" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Save preferences" }));
    await waitFor(() => {
      expect(screen.getByText("Profile preferences saved.")).toBeInTheDocument();
    });
    expect(fetchMock).toHaveBeenCalledWith("/api/auth/profile", expect.objectContaining({
      method: "PATCH",
    }));
    expect(refreshMock).toHaveBeenCalledOnce();
  });
});

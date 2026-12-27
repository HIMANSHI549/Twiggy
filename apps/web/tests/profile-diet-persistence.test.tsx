import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { ProfileForm } from "@/components/profile/profile-form";

const refresh = vi.fn().mockResolvedValue(undefined);
vi.mock("@/components/auth/auth-provider", () => ({ useAuth: () => ({ refresh }) }));

const user = {
  id: "test-user", name: "Test User", email: "test@example.invalid", createdAt: "2026-01-01",
  profile: {
    id: "test-profile", userId: "test-user", diet: "VEG" as "VEG" | "VEGAN" | "JAIN",
    allergens: [], city: null, deliveryAddress: null, latitude: null, longitude: null,
    defaultBudget: null, createdAt: "2026-01-01", updatedAt: "2026-01-01",
  },
};
afterEach(() => { vi.unstubAllGlobals(); refresh.mockClear(); });

describe("dietary preference persistence", () => {
  it("saves a selection and restores the API value after refresh and a new login", async () => {
    let stored: "VEG" | "VEGAN" | "JAIN" = "VEG";
    const fetchMock = vi.fn(async (_url: string, options: RequestInit) => {
      const body = JSON.parse(String(options.body)) as { diet: string };
      stored = body.diet.toUpperCase() as typeof stored;
      return { ok: true, json: async () => ({ data: { ...user.profile, diet: stored } }) };
    });
    vi.stubGlobal("fetch", fetchMock);
    const first = render(<ProfileForm user={user} />);
    expect(screen.getByLabelText("Dietary preference")).toHaveValue("veg");
    fireEvent.change(screen.getByLabelText("Dietary preference"), { target: { value: "vegan" } });
    fireEvent.click(screen.getByRole("button", { name: "Save preferences" }));
    await screen.findByText("Profile preferences saved.");
    expect(JSON.parse(String(fetchMock.mock.calls[0][1].body)).diet).toBe("vegan");
    expect(stored).toBe("VEGAN");
    first.unmount();

    const refreshed = render(<ProfileForm user={{ ...user, profile: { ...user.profile, diet: stored } }} />);
    await waitFor(() => expect(screen.getByLabelText("Dietary preference")).toHaveValue("vegan"));
    refreshed.unmount();

    render(<ProfileForm user={{ ...user, profile: { ...user.profile, diet: stored } }} />);
    await waitFor(() => expect(screen.getByLabelText("Dietary preference")).toHaveValue("vegan"));
    fireEvent.change(screen.getByLabelText("Dietary preference"), { target: { value: "jain" } });
    fireEvent.click(screen.getByRole("button", { name: "Save preferences" }));
    await waitFor(() => expect(stored).toBe("JAIN"));
    expect(JSON.parse(String(fetchMock.mock.calls[1][1].body)).diet).toBe("jain");
  });
});

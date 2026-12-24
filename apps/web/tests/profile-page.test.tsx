import { describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  redirect: vi.fn(() => {
    throw new Error("redirect");
  }),
  getSession: vi.fn(),
}));

vi.mock("next/navigation", () => ({
  redirect: mocks.redirect,
}));

vi.mock("@/lib/auth-server", () => ({
  getSession: mocks.getSession,
}));

import ProfilePage from "@/app/profile/page";

describe("ProfilePage", () => {
  it("redirects unauthenticated users to login", async () => {
    mocks.getSession.mockResolvedValue(null);
    await expect(ProfilePage()).rejects.toThrow("redirect");
    expect(mocks.redirect).toHaveBeenCalledWith("/login");
  });
});

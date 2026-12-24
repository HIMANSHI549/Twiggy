import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import {
  AuthProvider,
  useAuth,
} from "@/components/auth/auth-provider";

function Probe() {
  const { status, user, logout } = useAuth();
  return (
    <div>
      <span>{status}</span>
      <span>{user?.name ?? "no-user"}</span>
      <button type="button" onClick={() => void logout()}>logout</button>
    </div>
  );
}

const user = {
  id: "user-test",
  email: "test@example.com",
  name: "Test User",
  createdAt: "2026-12-24T00:00:00.000Z",
  profile: null,
};

describe("AuthProvider", () => {
  it("loads an authenticated session and handles logout", async () => {
    const fetchMock = vi.fn()
      .mockResolvedValueOnce({
        ok: true,
        json: async () => ({ data: user }),
      })
      .mockResolvedValueOnce({
        ok: true,
        json: async () => ({ data: { authenticated: false } }),
      });
    vi.stubGlobal("fetch", fetchMock);
    render(
      <AuthProvider>
        <Probe />
      </AuthProvider>,
    );

    expect(await screen.findByText("authenticated")).toBeInTheDocument();
    expect(screen.getByText("Test User")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "logout" }));
    await waitFor(() => {
      expect(screen.getByText("unauthenticated")).toBeInTheDocument();
    });
    expect(fetchMock).toHaveBeenNthCalledWith(2, "/api/auth/logout", {
      method: "POST",
    });
  });

  it("treats an expired or invalid session as unauthenticated", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue({
      ok: false,
      json: async () => ({
        error: { code: "UNAUTHENTICATED", message: "Sign in to continue." },
      }),
    }));
    render(
      <AuthProvider>
        <Probe />
      </AuthProvider>,
    );
    expect(await screen.findByText("unauthenticated")).toBeInTheDocument();
    expect(screen.getByText("no-user")).toBeInTheDocument();
  });
});

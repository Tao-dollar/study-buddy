import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import type { ReactNode } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  navigate: vi.fn(),
  cancelQueries: vi.fn(),
  clear: vi.fn(),
  getSession: vi.fn(),
  signOut: vi.fn(),
  from: vi.fn(),
  toastError: vi.fn(),
  toastWarning: vi.fn(),
  applyTheme: vi.fn(),
  adminStatus: { data: { isAdmin: false }, error: null },
}));

vi.mock("@tanstack/react-router", async () => {
  const React = await import("react");
  return {
    Link: ({ children }: { children: ReactNode }) => React.createElement("a", null, children),
    useNavigate: () => mocks.navigate,
  };
});

vi.mock("@tanstack/react-query", () => ({
  useQuery: () => mocks.adminStatus,
  useQueryClient: () => ({
    cancelQueries: mocks.cancelQueries,
    clear: mocks.clear,
  }),
}));

vi.mock("@/lib/admin.functions", () => ({
  getAdminStatus: vi.fn(),
}));

vi.mock("@/integrations/supabase/client", () => ({
  supabase: {
    auth: {
      getSession: mocks.getSession,
      signOut: mocks.signOut,
    },
    from: mocks.from,
  },
}));

vi.mock("sonner", () => ({
  toast: {
    error: mocks.toastError,
    warning: mocks.toastWarning,
  },
}));

vi.mock("@/lib/theme", () => ({
  applyTheme: mocks.applyTheme,
}));

import { AppHeader } from "./app-header";

describe("AppHeader sign out", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.adminStatus = { data: { isAdmin: false }, error: null };
    mocks.getSession.mockResolvedValue({
      data: { session: { user: { id: "user-1" } } },
      error: null,
    });
    mocks.signOut.mockResolvedValue({ error: null });
    mocks.cancelQueries.mockResolvedValue(undefined);
    mocks.from.mockReturnValue({
      delete: () => ({
        eq: () => ({
          eq: () => Promise.resolve({ error: new Error("permission denied") }),
        }),
      }),
    });

    const subscription = {
      endpoint: "https://push.example/endpoint",
      unsubscribe: vi.fn().mockResolvedValue(true),
    };
    Object.defineProperty(window, "PushManager", { configurable: true, value: {} });
    Object.defineProperty(navigator, "serviceWorker", {
      configurable: true,
      value: {
        getRegistration: vi.fn().mockResolvedValue({
          pushManager: {
            getSubscription: vi.fn().mockResolvedValue(subscription),
          },
        }),
      },
    });
  });

  it("signs out even when removing the saved push subscription fails", async () => {
    render(<AppHeader />);

    fireEvent.click(screen.getByRole("button", { name: /sign out/i }));

    await waitFor(() => expect(mocks.signOut).toHaveBeenCalled());
    expect(mocks.navigate).toHaveBeenCalledWith({
      to: "/auth",
      search: { redirect: undefined },
      replace: true,
    });
    expect(mocks.toastWarning).toHaveBeenCalledWith(
      "Signed out, but background notification cleanup failed.",
    );
  });

  it("only shows the admin link when the server confirms the user is an admin", () => {
    mocks.adminStatus = { data: { isAdmin: true }, error: null };
    const { rerender } = render(<AppHeader />);

    expect(screen.getByText("Admin")).toBeInTheDocument();

    mocks.adminStatus = { data: { isAdmin: false }, error: null };
    rerender(<AppHeader />);
    expect(screen.queryByText("Admin")).not.toBeInTheDocument();
  });
});

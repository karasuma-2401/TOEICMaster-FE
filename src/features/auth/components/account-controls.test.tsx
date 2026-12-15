// @vitest-environment jsdom

import { act, cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { refreshSessionLocked } from "@/shared/api/http";
import { AccountControls } from "./account-controls";

const toast = vi.hoisted(() => ({ success: vi.fn() }));
vi.mock("@/shared/ui/toast", () => ({ toast }));

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe("AccountControls", () => {
  it("shows the signed-in user and logs out", async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(
        Response.json({
          status: "authenticated",
          user: { id: "id", displayName: "Linh", email: "linh@example.com" },
        }),
      )
      .mockResolvedValueOnce(new Response(null, { status: 204 }));
    vi.stubGlobal("fetch", fetchMock);
    const user = userEvent.setup();
    render(<AccountControls />);

    expect(await screen.findByText("Hello, Linh")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Sign out" }));
    expect(
      await screen.findByRole("link", { name: "Sign in" }),
    ).toBeInTheDocument();
    expect(fetchMock.mock.calls[1][0]).toBe("/api/auth/logout");
    expect(toast.success).toHaveBeenCalledWith("Signed out.");
  });

  it.each(["account controls", "default caller"] as const)(
    "shares the refresh without Web Locks when %s starts first",
    async (firstCaller) => {
      vi.stubGlobal("navigator", { locks: undefined });
      const user = { id: "id", displayName: "Linh", email: "linh@example.com" };
      const refresh = Promise.withResolvers<void>();
      let rotated = false;
      const fetchMock = vi.fn(async (path: string, _init?: RequestInit) => {
        if (path === "/api/auth/session") {
          return Response.json(
            rotated
              ? { status: "authenticated", user }
              : { status: "refresh_required" },
          );
        }
        if (path === "/api/auth/refresh") {
          await refresh.promise;
          rotated = true;
          return Response.json({ user });
        }
        throw new Error(`Unexpected request: ${path}`);
      });
      vi.stubGlobal("fetch", fetchMock);

      const first =
        firstCaller === "default caller" ? refreshSessionLocked() : undefined;
      await act(async () => {
        render(<AccountControls />);
      });
      const pending = first ?? refreshSessionLocked();
      refresh.resolve();

      await expect(pending).resolves.toBeUndefined();
      expect(await screen.findByText("Hello, Linh")).toBeInTheDocument();
      const refreshCalls = fetchMock.mock.calls.filter(
        ([path]) => path === "/api/auth/refresh",
      );
      expect(refreshCalls).toEqual([
        ["/api/auth/refresh", expect.objectContaining({ method: "POST" })],
      ]);
    },
  );
});

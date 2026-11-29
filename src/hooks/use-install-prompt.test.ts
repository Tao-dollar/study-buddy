import { act, renderHook } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import { useInstallPrompt } from "./use-install-prompt";

function installPromptEvent(outcome: "accepted" | "dismissed") {
  const event = new Event("beforeinstallprompt", { cancelable: true }) as Event & {
    prompt: ReturnType<typeof vi.fn>;
    userChoice: Promise<{ outcome: "accepted" | "dismissed"; platform: string }>;
  };
  event.prompt = vi.fn().mockResolvedValue(undefined);
  event.userChoice = Promise.resolve({ outcome, platform: "web" });
  return event;
}

describe("useInstallPrompt", () => {
  it("returns dismissed after the user declines installation", async () => {
    const { result } = renderHook(() => useInstallPrompt());
    const event = installPromptEvent("dismissed");
    act(() => {
      window.dispatchEvent(event);
    });

    expect(result.current.canPrompt).toBe(true);
    await act(async () => {
      await expect(result.current.install()).resolves.toBe("dismissed");
    });

    expect(event.defaultPrevented).toBe(true);
    expect(event.prompt).toHaveBeenCalledOnce();
    expect(result.current.canPrompt).toBe(false);
    expect(result.current.installed).toBe(false);
  });

  it("keeps the deferred prompt available when a route hook remounts", async () => {
    const firstRoute = renderHook(() => useInstallPrompt());
    const event = installPromptEvent("dismissed");
    act(() => {
      window.dispatchEvent(event);
    });
    firstRoute.unmount();

    const nextRoute = renderHook(() => useInstallPrompt());
    expect(nextRoute.result.current.canPrompt).toBe(true);
    await act(async () => {
      await expect(nextRoute.result.current.install()).resolves.toBe("dismissed");
    });

    expect(nextRoute.result.current.canPrompt).toBe(false);
    expect(nextRoute.result.current.installed).toBe(false);
  });

  it("reports unavailable when the browser has no install prompt", async () => {
    const { result } = renderHook(() => useInstallPrompt());

    await expect(result.current.install()).resolves.toBe("unavailable");
  });

  it("reports installed when the user accepts installation", async () => {
    const { result } = renderHook(() => useInstallPrompt());
    const event = installPromptEvent("accepted");
    act(() => {
      window.dispatchEvent(event);
    });

    await act(async () => {
      await expect(result.current.install()).resolves.toBe("installed");
    });

    expect(result.current.canPrompt).toBe(false);
    expect(result.current.installed).toBe(true);
  });
});

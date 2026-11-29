import { describe, expect, it } from "vitest";

import { applyAppearance, applyTheme } from "@/lib/theme";

describe("applyTheme", () => {
  it("applies dark and light mode to the document root", () => {
    document.head.innerHTML = '<meta name="theme-color" content="#f6f4ee">';

    applyTheme("dark");
    expect(document.documentElement).toHaveClass("dark");
    expect(document.documentElement).toHaveAttribute("data-theme", "dark");
    expect(document.documentElement.style.colorScheme).toBe("dark");
    expect(document.querySelector('meta[name="theme-color"]')).toHaveAttribute(
      "content",
      "#18332e",
    );

    applyTheme("light");
    expect(document.documentElement).not.toHaveClass("dark");
    expect(document.documentElement).toHaveAttribute("data-theme", "light");
    expect(document.documentElement.style.colorScheme).toBe("light");
  });

  it("applies sepia, high-contrast, text-size, and reduced-motion preferences", () => {
    document.head.innerHTML = '<meta name="theme-color" content="#f6f4ee">';

    applyAppearance({ theme: "sepia", textSize: "large", reduceMotion: true });
    expect(document.documentElement).toHaveAttribute("data-theme", "sepia");
    expect(document.documentElement).toHaveAttribute("data-text-size", "large");
    expect(document.documentElement).toHaveAttribute("data-reduce-motion", "true");
    expect(document.documentElement.style.colorScheme).toBe("light");
    expect(document.querySelector('meta[name="theme-color"]')).toHaveAttribute(
      "content",
      "#f1e6d2",
    );

    applyAppearance({ theme: "high-contrast" });
    expect(document.documentElement).toHaveAttribute("data-theme", "high-contrast");
    expect(document.documentElement.style.colorScheme).toBe("dark");
    expect(document.querySelector('meta[name="theme-color"]')).toHaveAttribute(
      "content",
      "#000000",
    );
  });

  it("uses the device color preference when the system theme is selected", () => {
    applyAppearance({ theme: "system" });

    expect(document.documentElement).toHaveAttribute("data-theme-preference", "system");
    expect(document.documentElement).toHaveAttribute("data-theme", "light");
  });
});

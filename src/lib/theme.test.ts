import { describe, expect, it } from "vitest";

import { applyTheme } from "@/lib/theme";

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
});

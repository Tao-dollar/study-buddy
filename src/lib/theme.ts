export type AppTheme = "system" | "light" | "dark" | "sepia" | "high-contrast";
export type TextSize = "small" | "medium" | "large";

let systemThemeQuery: MediaQueryList | null = null;
let systemThemeHandler: (() => void) | null = null;

export function isAppTheme(value: string): value is AppTheme {
  return ["system", "light", "dark", "sepia", "high-contrast"].includes(value);
}

export function isTextSize(value: string): value is TextSize {
  return ["small", "medium", "large"].includes(value);
}

function applyResolvedTheme(theme: Exclude<AppTheme, "system">): void {
  const root = document.documentElement;
  root.classList.toggle("dark", theme === "dark");
  root.dataset["theme"] = theme;
  root.style.colorScheme = theme === "dark" || theme === "high-contrast" ? "dark" : "light";

  const themeColor = document.querySelector<HTMLMetaElement>('meta[name="theme-color"]');
  const colors: Record<Exclude<AppTheme, "system">, string> = {
    light: "#f6f4ee",
    dark: "#18332e",
    sepia: "#f1e6d2",
    "high-contrast": "#000000",
  };
  themeColor?.setAttribute("content", colors[theme]);
}

export function applyAppearance({
  theme,
  textSize = "medium",
  reduceMotion = false,
}: {
  theme: AppTheme;
  textSize?: TextSize;
  reduceMotion?: boolean;
}): void {
  const root = document.documentElement;
  root.dataset["themePreference"] = theme;
  root.dataset["textSize"] = textSize;
  root.dataset["reduceMotion"] = String(reduceMotion);

  if (systemThemeQuery && systemThemeHandler) {
    systemThemeQuery.removeEventListener("change", systemThemeHandler);
  }
  systemThemeQuery = null;
  systemThemeHandler = null;

  if (theme === "system" && typeof window.matchMedia === "function") {
    systemThemeQuery = window.matchMedia("(prefers-color-scheme: dark)");
    systemThemeHandler = () => {
      applyResolvedTheme(systemThemeQuery?.matches ? "dark" : "light");
    };
    systemThemeQuery.addEventListener("change", systemThemeHandler);
    systemThemeHandler();
    return;
  }

  applyResolvedTheme(theme === "system" ? "light" : theme);
}

export function applyTheme(theme: AppTheme): void {
  applyAppearance({ theme });
}

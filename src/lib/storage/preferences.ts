export type ThemePreference = "light" | "dark" | "system";

const themeKey = "freeielts.theme";

export function getThemePreference(): ThemePreference {
  if (typeof localStorage === "undefined") {
    return "system";
  }
  const value = localStorage.getItem(themeKey);
  return value === "light" || value === "dark" || value === "system"
    ? value
    : "system";
}

export function setThemePreference(preference: ThemePreference): void {
  if (typeof localStorage !== "undefined") {
    localStorage.setItem(themeKey, preference);
  }
}

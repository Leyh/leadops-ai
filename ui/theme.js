"use strict";

const themePreferenceKey = "leadops-theme";
const systemTheme = window.matchMedia("(prefers-color-scheme: dark)");
const themeOptions = document.querySelectorAll('.appearance input[name="color-theme"]');
let themePreference = "system";

try {
  const saved = localStorage.getItem(themePreferenceKey);
  if (saved === "light" || saved === "dark") themePreference = saved;
} catch {}

function applyTheme() {
  const theme = themePreference === "system"
    ? (systemTheme.matches ? "dark" : "light")
    : themePreference;
  const root = document.documentElement;
  root.dataset.theme = theme;
  document.querySelector('meta[name="theme-color"]').content =
    getComputedStyle(root).getPropertyValue("--bg").trim();
}

for (const option of themeOptions) {
  option.checked = option.value === themePreference;
  option.addEventListener("change", () => {
    themePreference = option.value;
    applyTheme();
    try { localStorage.setItem(themePreferenceKey, themePreference); } catch {}
  });
}
applyTheme();
systemTheme.addEventListener("change", () => {
  if (themePreference === "system") applyTheme();
});

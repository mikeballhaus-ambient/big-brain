import { computed, ref } from "vue";

const STORAGE_KEY = "big-brain-theme";

export type ThemeMode = "light" | "dark" | "system";

const mode = ref<ThemeMode>("system");

function systemPrefersDark(): boolean {
  return window.matchMedia("(prefers-color-scheme: dark)").matches;
}

function effectiveDark(theme: ThemeMode): boolean {
  if (theme === "dark") return true;
  if (theme === "light") return false;
  return systemPrefersDark();
}

export function applyThemeClass(dark: boolean) {
  document.documentElement.classList.toggle("bb-dark", dark);
  document.documentElement.style.colorScheme = dark ? "dark" : "light";
}

export function initTheme() {
  const stored = localStorage.getItem(STORAGE_KEY);
  if (stored === "light" || stored === "dark" || stored === "system") {
    mode.value = stored;
  }
  applyThemeClass(effectiveDark(mode.value));

  window
    .matchMedia("(prefers-color-scheme: dark)")
    .addEventListener("change", () => {
      if (mode.value === "system") {
        applyThemeClass(effectiveDark("system"));
      }
    });
}

export function useTheme() {
  const isDark = computed(() => effectiveDark(mode.value));

  function setMode(next: ThemeMode) {
    mode.value = next;
    localStorage.setItem(STORAGE_KEY, next);
    applyThemeClass(effectiveDark(next));
  }

  function toggleLightDark() {
    setMode(isDark.value ? "light" : "dark");
  }

  return { mode, isDark, setMode, toggleLightDark };
}
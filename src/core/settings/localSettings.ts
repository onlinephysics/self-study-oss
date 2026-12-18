import type { AiSettings } from "../types";

const AI_STORAGE_KEY = "self-study-ai-v1";
const THEME_STORAGE_KEY = "self-study-theme";

export const DEFAULT_AI_SETTINGS: AiSettings = {
  apiKey: null,
  alias: "flash",
  resolvedFlash: null,
  resolvedPro: null,
};

export function loadAiSettings(): AiSettings {
  try {
    const raw = localStorage.getItem(AI_STORAGE_KEY);
    if (!raw) return { ...DEFAULT_AI_SETTINGS };
    const parsed = JSON.parse(raw) as Partial<AiSettings>;
    return {
      apiKey: typeof parsed.apiKey === "string" && parsed.apiKey.trim() ? parsed.apiKey.trim() : null,
      alias: parsed.alias === "pro" ? "pro" : "flash",
      resolvedFlash: typeof parsed.resolvedFlash === "string" ? parsed.resolvedFlash : null,
      resolvedPro: typeof parsed.resolvedPro === "string" ? parsed.resolvedPro : null,
    };
  } catch {
    return { ...DEFAULT_AI_SETTINGS };
  }
}

export function saveAiSettings(settings: AiSettings): void {
  try {
    localStorage.setItem(AI_STORAGE_KEY, JSON.stringify(settings));
  } catch {
    // storage unavailable; keep in memory only
  }
}

export function clearAiSettings(): void {
  try {
    localStorage.removeItem(AI_STORAGE_KEY);
  } catch {
    // ignore
  }
}

export type Theme = "light" | "dark";

export function loadTheme(): Theme {
  try {
    const saved = localStorage.getItem(THEME_STORAGE_KEY);
    if (saved === "dark" || saved === "light") return saved;
  } catch {
    // ignore
  }
  return "light";
}

export function applyTheme(theme: Theme): void {
  document.documentElement.dataset.theme = theme;
  try {
    localStorage.setItem(THEME_STORAGE_KEY, theme);
  } catch {
    // ignore
  }
}

export function getResolvedModel(settings: AiSettings): string | null {
  if (!settings.apiKey) return null;
  if (settings.alias === "pro") return settings.resolvedPro || settings.resolvedFlash;
  return settings.resolvedFlash || settings.resolvedPro;
}

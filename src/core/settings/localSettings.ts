import type { AiSettings } from "../types";
import { isOutdatedLegacyModel, normalizeModelId } from "../ai/modelCatalog";

const AI_STORAGE_KEY = "self-study-ai-v2";
const LEGACY_AI_STORAGE_KEY = "self-study-ai-v1";
const THEME_STORAGE_KEY = "self-study-theme";

export const DEFAULT_AI_SETTINGS: AiSettings = {
  apiKey: null,
  modelId: null,
  deepModelId: null,
  availableChatModels: [],
  availableModelIds: [],
};

function sanitizeModelId(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const trimmed = value.trim();
  if (!trimmed) return null;
  // Drop legacy zero-free picks (gemini-flash-latest / gemini-pro-latest …) so the
  // picker re-resolves against the current free tier on next Refresh.
  if (isOutdatedLegacyModel(trimmed)) return null;
  return normalizeModelId(trimmed);
}

export function loadAiSettings(): AiSettings {
  try {
    const rawV2 = localStorage.getItem(AI_STORAGE_KEY);
    const raw = rawV2 ?? localStorage.getItem(LEGACY_AI_STORAGE_KEY);
    if (!raw) return { ...DEFAULT_AI_SETTINGS };

    const parsed = JSON.parse(raw) as Record<string, unknown>;
    const apiKey =
      typeof parsed.apiKey === "string" && parsed.apiKey.trim() ? parsed.apiKey.trim() : null;

    const modelId = sanitizeModelId(parsed.modelId) ?? sanitizeModelId(parsed.resolvedFlash);
    const deepModelId = sanitizeModelId(parsed.deepModelId) ?? sanitizeModelId(parsed.resolvedPro);

    const availableChatModelsRaw = Array.isArray(parsed.availableChatModels)
      ? parsed.availableChatModels
      : [];
    const availableChatModels = availableChatModelsRaw
      .map((entry) => {
        if (!entry || typeof entry !== "object") return null;
        const record = entry as Record<string, unknown>;
        const id = sanitizeModelId(record.id);
        if (!id && typeof record.id !== "string") return null;
        const normalizedId = id ?? normalizeModelId(String(record.id));
        if (!normalizedId) return null;
        return {
          id: normalizedId,
          displayName:
            typeof record.displayName === "string" && record.displayName.trim()
              ? record.displayName.trim()
              : normalizedId,
        };
      })
      .filter((entry): entry is { id: string; displayName: string } => entry !== null)
      .slice(0, 200);

    const availableModelIdsRaw = Array.isArray(parsed.availableModelIds) ? parsed.availableModelIds : [];
    const availableModelIds = availableModelIdsRaw
      .map((entry) => (typeof entry === "string" ? normalizeModelId(entry) : ""))
      .filter(Boolean)
      .slice(0, 300);

    return {
      apiKey,
      modelId,
      deepModelId,
      availableChatModels,
      availableModelIds,
    };
  } catch {
    return { ...DEFAULT_AI_SETTINGS };
  }
}

export function saveAiSettings(settings: AiSettings): void {
  try {
    localStorage.setItem(
      AI_STORAGE_KEY,
      JSON.stringify({
        apiKey: settings.apiKey,
        modelId: settings.modelId,
        deepModelId: settings.deepModelId,
        availableChatModels: settings.availableChatModels ?? [],
        availableModelIds: settings.availableModelIds ?? [],
      }),
    );
    localStorage.removeItem(LEGACY_AI_STORAGE_KEY);
  } catch {
    // storage unavailable; keep in memory only
  }
}

export function clearAiSettings(): void {
  try {
    localStorage.removeItem(AI_STORAGE_KEY);
    localStorage.removeItem(LEGACY_AI_STORAGE_KEY);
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

/** Primary chat model for routine conversation. */
export function getResolvedModel(settings: AiSettings): string | null {
  if (!settings.apiKey) return null;
  return settings.modelId || settings.deepModelId || null;
}

export function getDeepModel(settings: AiSettings): string | null {
  if (!settings.apiKey) return null;
  return settings.deepModelId || settings.modelId || null;
}

/** Ordered fallback chain: selected daily model, then deep model (deduped). */
export function getModelFallbackChain(settings: AiSettings): string[] {
  const chain: string[] = [];
  for (const candidate of [settings.modelId, settings.deepModelId]) {
    if (candidate && !chain.includes(candidate)) chain.push(candidate);
  }
  return chain;
}

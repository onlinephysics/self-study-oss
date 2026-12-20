import type { AiSettings } from "../types";
import {
  buildModelFallbackChain,
  getActiveCooldowns,
  isOutdatedLegacyModel,
  normalizeModelId,
  type ActiveCooldown,
  type ModelChainEntry,
} from "../ai/modelCatalog";
import { isCooldownActive } from "../../lib/quota";

const AI_STORAGE_KEY = "self-study-ai-v2";
const LEGACY_AI_STORAGE_KEY = "self-study-ai-v1";
const THEME_STORAGE_KEY = "self-study-theme";

export const DEFAULT_AI_SETTINGS: AiSettings = {
  apiKey: null,
  modelId: null,
  deepModelId: null,
  availableChatModels: [],
  availableModelIds: [],
  modelCooldowns: {},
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

function sanitizeCooldowns(value: unknown, nowMs: number): Record<string, string> {
  if (!value || typeof value !== "object" || Array.isArray(value)) return {};
  const result: Record<string, string> = {};
  for (const [rawId, rawUntil] of Object.entries(value as Record<string, unknown>)) {
    if (typeof rawUntil !== "string") continue;
    const id = normalizeModelId(rawId);
    if (!id) continue;
    const parsed = Date.parse(rawUntil);
    if (!Number.isFinite(parsed) || !isCooldownActive(rawUntil, nowMs)) continue;
    result[id] = new Date(parsed).toISOString();
  }
  return result;
}

export function loadAiSettings(): AiSettings {
  try {
    const rawV2 = localStorage.getItem(AI_STORAGE_KEY);
    const raw = rawV2 ?? localStorage.getItem(LEGACY_AI_STORAGE_KEY);
    if (!raw) return { ...DEFAULT_AI_SETTINGS, modelCooldowns: {} };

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
      modelCooldowns: sanitizeCooldowns(parsed.modelCooldowns, Date.now()),
    };
  } catch {
    return { ...DEFAULT_AI_SETTINGS, modelCooldowns: {} };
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
        modelCooldowns: settings.modelCooldowns ?? {},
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

/** Ordered, cooldown-filtered call chain (daily first, then deep fallback chain). */
export function getModelFallbackChain(settings: AiSettings, nowMs?: number): ModelChainEntry[] {
  return buildModelFallbackChain({
    dailyId: settings.modelId,
    deepId: settings.deepModelId,
    availableChatModels: settings.availableChatModels ?? [],
    cooldowns: settings.modelCooldowns,
    nowMs,
  });
}

/** First model that will actually be called right now (after blacklist filtering). */
export function getResolvedModel(settings: AiSettings, nowMs?: number): string | null {
  if (!settings.apiKey) return null;
  return getModelFallbackChain(settings, nowMs)[0]?.id ?? null;
}

/** Effective deep-chain model (selected deep, or next non-blacklisted fallback, e.g. Hydrogen). */
export function getEffectiveDeepModel(settings: AiSettings, nowMs?: number): string | null {
  if (!settings.apiKey) return null;
  const chain = getModelFallbackChain(settings, nowMs);
  const daily = normalizeModelId(settings.modelId ?? "");
  return chain.find((entry) => entry.id !== daily)?.id ?? chain[0]?.id ?? null;
}

export function getDeepModel(settings: AiSettings, nowMs?: number): string | null {
  if (!settings.apiKey) return null;
  return getEffectiveDeepModel(settings, nowMs) ?? getResolvedModel(settings, nowMs);
}

export function getActiveModelCooldowns(settings: AiSettings, nowMs?: number): ActiveCooldown[] {
  return getActiveCooldowns(settings.modelCooldowns, settings.availableChatModels, nowMs);
}

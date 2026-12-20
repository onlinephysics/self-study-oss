import {
  isChatCapableModel,
  normalizeModelId,
  pickDailyModel,
  pickDeepModel,
  rankChatModels,
  type RankedChatModel,
} from "./modelCatalog";

export interface GoogleModelInfo {
  id: string;
  displayName: string;
  methods: string[];
}

export interface ResolvedModels {
  /** Daily chat model (high free quota). */
  daily: string;
  /** Deep reasoning model (scarce free quota). */
  deep: string;
}

export class AiError extends Error {
  readonly status?: number;
  readonly kind: "auth" | "network" | "rate_limit" | "model" | "response" | "unknown";

  constructor(message: string, kind: AiError["kind"], status?: number) {
    super(message);
    this.name = "AiError";
    this.kind = kind;
    this.status = status;
  }
}

const API_BASE = "https://generativelanguage.googleapis.com/v1beta";

function extractErrorMessage(data: unknown): string {
  if (!data || typeof data !== "object") return "";
  const err = (data as { error?: { message?: string } }).error;
  return typeof err?.message === "string" ? err.message : "";
}

function mapHttpError(status: number, message: string): AiError {
  const lower = message.toLowerCase();
  if (status === 400 || status === 401 || status === 403 || lower.includes("api key") || lower.includes("api_key")) {
    return new AiError("API key-টা ঠিক মনে হচ্ছে না — Google AI Studio থেকে আবার কপি করে বসাও।", "auth", status);
  }
  if (status === 429) {
    return new AiError("একটু বেশি দ্রুত চেষ্টা হয়ে গেছে — একটু পরে আবার বলো।", "rate_limit", status);
  }
  if (status === 404) {
    return new AiError("এই মডেলটা এখন পাওয়া যাচ্ছে না — সেটিংস থেকে কী আবার যাচাই করো।", "model", status);
  }
  return new AiError(
    message ? `Google AI Studio একটু সমস্যা জানাচ্ছে: ${message.slice(0, 180)}` : "Google AI Studio-তে সমস্যা হচ্ছে — আবার চেষ্টা করো।",
    "unknown",
    status,
  );
}

async function parseJsonSafe(res: Response): Promise<unknown> {
  try {
    return await res.json();
  } catch {
    return null;
  }
}

/** Lists available models for a Google AI Studio key. This doubles as key verification. */
export async function listGoogleModels(apiKey: string, signal?: AbortSignal): Promise<GoogleModelInfo[]> {
  const trimmed = apiKey.trim();
  if (!trimmed) throw new AiError("আগে Google AI Studio-র ফ্রি API key বসাও।", "auth");

  let res: Response;
  try {
    res = await fetch(`${API_BASE}/models?pageSize=1000`, {
      method: "GET",
      headers: { "x-goog-api-key": trimmed },
      signal,
    });
  } catch (error) {
    if ((error as { name?: string })?.name === "AbortError") throw error;
    throw new AiError("নেটওয়ার্কে সমস্যা হচ্ছে — ইন্টারনেট দেখে আবার চেষ্টা করো।", "network");
  }

  const data = await parseJsonSafe(res);
  if (!res.ok) throw mapHttpError(res.status, extractErrorMessage(data));

  const rawModels = (data as { models?: Array<Record<string, unknown>> } | null)?.models ?? [];
  return rawModels
    .map((model) => {
      const name = typeof model.name === "string" ? model.name : "";
      const id = name.replace(/^models\//, "");
      const methods = Array.isArray(model.supportedGenerationMethods)
        ? (model.supportedGenerationMethods as unknown[]).filter((m): m is string => typeof m === "string")
        : [];
      const displayName = typeof model.displayName === "string" ? model.displayName : id;
      return { id, displayName, methods };
    })
    .filter((model) => model.id.length > 0);
}

export function isChatModel(model: GoogleModelInfo): boolean {
  return isChatCapableModel(model);
}

/** @deprecated Use pickDailyModel/pickDeepModel from modelCatalog. Kept for internal compat tests. */
export function resolveModelAliases(models: GoogleModelInfo[]): ResolvedModels & { flash: string; pro: string } {
  const daily = pickDailyModel(models);
  const deep = pickDeepModel(models);
  if (!daily || !deep) {
    throw new AiError("এই কী-তে কোনো Gemini/Gemma চ্যাট মডেল পাওয়া গেল না।", "model");
  }
  return { daily, deep, flash: daily, pro: deep };
}

export function buildAvailableChatModels(models: GoogleModelInfo[]): RankedChatModel[] {
  return rankChatModels(models);
}

export interface VerifyKeyResult {
  daily: string;
  deep: string;
  /** Backward-compatible aliases: flash = daily, pro = deep. */
  flash: string;
  pro: string;
  chatModels: RankedChatModel[];
  allModelIds: string[];
  modelCount: number;
}

export async function verifyGoogleKey(apiKey: string, signal?: AbortSignal): Promise<VerifyKeyResult> {
  const models = await listGoogleModels(apiKey, signal);
  const resolved = resolveModelAliases(models);
  const chatModels = buildAvailableChatModels(models);
  return {
    daily: resolved.daily,
    deep: resolved.deep,
    flash: resolved.flash,
    pro: resolved.pro,
    chatModels,
    allModelIds: models.map((m) => normalizeModelId(m.id)),
    modelCount: chatModels.length,
  };
}

export interface GenerateJsonOptions {
  apiKey: string;
  model: string;
  systemInstruction: string;
  userPrompt: string;
  temperature?: number;
  maxOutputTokens?: number;
  signal?: AbortSignal;
}

/** Calls Google AI Studio generateContent in JSON mode and returns the text payload. */
export async function generateGeminiJson(opts: GenerateJsonOptions): Promise<string> {
  const url = `${API_BASE}/models/${encodeURIComponent(opts.model)}:generateContent`;
  const body = {
    systemInstruction: { parts: [{ text: opts.systemInstruction }] },
    contents: [{ role: "user", parts: [{ text: opts.userPrompt }] }],
    generationConfig: {
      temperature: opts.temperature ?? 0.55,
      maxOutputTokens: opts.maxOutputTokens ?? 1200,
      responseMimeType: "application/json",
    },
  };

  let res: Response;
  try {
    res = await fetch(url, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-goog-api-key": opts.apiKey.trim(),
      },
      body: JSON.stringify(body),
      signal: opts.signal,
    });
  } catch (error) {
    if ((error as { name?: string })?.name === "AbortError") throw error;
    throw new AiError("নেটওয়ার্কে সমস্যা হচ্ছে — ইন্টারনেট দেখে আবার চেষ্টা করো।", "network");
  }

  const data = await parseJsonSafe(res);
  if (!res.ok) throw mapHttpError(res.status, extractErrorMessage(data));

  const candidate = (data as { candidates?: Array<Record<string, unknown>> } | null)?.candidates?.[0];
  if (!candidate) {
    const block = (data as { promptFeedback?: { blockReason?: string } } | null)?.promptFeedback?.blockReason;
    throw new AiError(
      block
        ? "উত্তরটা একটু আটকে গেছে — আরেকভাবে বলো তো।"
        : "উত্তর পাওয়া গেল না — আবার চেষ্টা করো।",
      "response",
    );
  }
  const content = candidate.content as { parts?: Array<{ text?: string }> } | undefined;
  const text = (content?.parts ?? [])
    .map((part) => (typeof part.text === "string" ? part.text : ""))
    .join("")
    .trim();
  if (!text) throw new AiError("উত্তরটা খালি এলো — আবার চেষ্টা করো।", "response");
  return text;
}

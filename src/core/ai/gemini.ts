export interface GoogleModelInfo {
  id: string;
  displayName: string;
  methods: string[];
}

export interface ResolvedModels {
  flash: string;
  pro: string;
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

function isChatModel(model: GoogleModelInfo): boolean {
  if (!model.methods.includes("generateContent")) return false;
  const id = model.id.toLowerCase();
  if (!id.includes("gemini")) return false;
  if (/(embedding|tts|image|live|audio|realtime|nanobanana|imagen|veo)/.test(id)) return false;
  return true;
}

function versionScore(id: string): number {
  const m = /gemini-(\d+(?:\.\d+)?)/.exec(id);
  return m ? Number(m[1]) : 0;
}

function pickByPreference(models: GoogleModelInfo[], exact: string[], pattern: RegExp, fallback: RegExp): string {
  const chat = models.filter(isChatModel);
  for (const id of exact) {
    if (chat.some((m) => m.id === id)) return id;
  }
  const candidates = chat
    .filter((m) => pattern.test(m.id) && !/-preview|-exp|-experimental/i.test(m.id))
    .sort((a, b) => versionScore(b.id) - versionScore(a.id) || b.id.localeCompare(a.id));
  if (candidates.length > 0) return candidates[0].id;

  const relaxed = chat
    .filter((m) => pattern.test(m.id))
    .sort((a, b) => versionScore(b.id) - versionScore(a.id));
  if (relaxed.length > 0) return relaxed[0].id;

  const anyFallback = chat
    .filter((m) => fallback.test(m.id))
    .sort((a, b) => versionScore(b.id) - versionScore(a.id));
  if (anyFallback.length > 0) return anyFallback[0].id;

  if (chat.length > 0) return chat[0].id;
  throw new AiError("এই কী-তে কোনো Gemini চ্যাট মডেল পাওয়া গেল না।", "model");
}

export function resolveModelAliases(models: GoogleModelInfo[]): ResolvedModels {
  return {
    flash: pickByPreference(
      models,
      ["gemini-flash-latest", "gemini-flash-lite-latest"],
      /flash(?!-image)/i,
      /gemini/i,
    ),
    pro: pickByPreference(models, ["gemini-pro-latest"], /pro/i, /gemini/i),
  };
}

export interface VerifyKeyResult {
  flash: string;
  pro: string;
  modelCount: number;
}

export async function verifyGoogleKey(apiKey: string, signal?: AbortSignal): Promise<VerifyKeyResult> {
  const models = await listGoogleModels(apiKey, signal);
  const resolved = resolveModelAliases(models);
  return { ...resolved, modelCount: models.filter(isChatModel).length };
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

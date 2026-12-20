/**
 * Curated Google AI Studio free-tier model catalog.
 *
 * Source: owner-provided AI Studio rate-limit screenshot/PDF (2026-12-20,
 * "Gemini API Rate Limit · Free tier", Project: Development, 1 Day) cross-checked
 * with models.dev capability metadata. Free-tier quotas change often — this file
 * is only an ordering/badging aid. The live picker is always built from the
 * models actually returned for the user's own API key.
 */

export interface CuratedModelEntry {
  /** Exact API model id (without the `models/` prefix). */
  id: string;
  displayName: string;
  /** Bangla one-liner shown in Settings. */
  note: string;
  rpdLabel: string;
  rpmLabel: string;
  tpmLabel: string;
  /** Daily = enough quota for routine chat; Deep = scarce quota, better quality. */
  role: "daily" | "deep" | "quota" | "none";
  vision: "yes" | "unknown" | "no";
}

export const CURATED_CHAT_MODELS: CuratedModelEntry[] = [
  {
    id: "gemini-3.5-flash-lite",
    displayName: "Gemini 3.5 Flash Lite",
    note: "দৈনিক রুটিন চ্যাটের ডিফল্ট — ভালো কোয়ালিটি, অনেক quota",
    rpdLabel: "500 RPD",
    rpmLabel: "15 RPM",
    tpmLabel: "250K TPM",
    role: "daily",
    vision: "yes",
  },
  {
    id: "gemini-3.1-flash-lite",
    displayName: "Gemini 3.1 Flash Lite",
    note: "দৈনিক চ্যাটের বিকল্প",
    rpdLabel: "500 RPD",
    rpmLabel: "15 RPM",
    tpmLabel: "250K TPM",
    role: "daily",
    vision: "yes",
  },
  {
    id: "gemini-4-hydrogen",
    displayName: "Gemini 4 Hydrogen",
    note: "গভীর কাজের জন্য — quota কম, মাঝে মাঝে ব্যবহার করো",
    rpdLabel: "20 RPD",
    rpmLabel: "5 RPM",
    tpmLabel: "250K TPM",
    role: "deep",
    vision: "yes",
  },
  {
    id: "gemini-helium",
    displayName: "Gemini Helium",
    note: "নতুন টেক্সট মডেল — গভীর কাজে পরীক্ষা করে দেখতে পারো",
    rpdLabel: "20 RPD",
    rpmLabel: "5 RPM",
    tpmLabel: "250K TPM",
    role: "deep",
    vision: "unknown",
  },
  {
    id: "gemini-3.8-flash",
    displayName: "Gemini 3.8 Flash",
    note: "3.5 Lite-এর চেয়ে ভালো কোয়ালিটি হতে পারে — quota শেষ হলে থামবে",
    rpdLabel: "20 RPD",
    rpmLabel: "5 RPM",
    tpmLabel: "250K TPM",
    role: "deep",
    vision: "yes",
  },
  {
    id: "gemini-3.6-flash",
    displayName: "Gemini 3.6 Flash",
    note: "ভালো কোয়ালিটির ফ্ল্যাশ — quota সীমিত",
    rpdLabel: "20 RPD",
    rpmLabel: "5 RPM",
    tpmLabel: "250K TPM",
    role: "deep",
    vision: "yes",
  },
  {
    id: "gemini-3-flash",
    displayName: "Gemini 3 Flash",
    note: "পুরোনো ফ্ল্যাশ — কোয়ালিটি ভালো, quota সীমিত",
    rpdLabel: "20 RPD",
    rpmLabel: "5 RPM",
    tpmLabel: "250K TPM",
    role: "deep",
    vision: "unknown",
  },
  {
    id: "gemini-2.5-flash-lite",
    displayName: "Gemini 2.5 Flash Lite",
    note: "হালকা পুরোনো লাইট মডেল",
    rpdLabel: "20 RPD",
    rpmLabel: "10 RPM",
    tpmLabel: "250K TPM",
    role: "deep",
    vision: "yes",
  },
  {
    id: "gemma-4-26b-a4b-it",
    displayName: "Gemma 4 26B A4B IT",
    note: "দিনে অনেকবার — কিন্তু TPM কম, লম্বা চ্যাটে আটকাতে পারে",
    rpdLabel: "14.4K RPD",
    rpmLabel: "30 RPM",
    tpmLabel: "16K TPM",
    role: "quota",
    vision: "yes",
  },
  {
    id: "gemma-4-31b-it",
    displayName: "Gemma 4 31B IT",
    note: "দিনে অনেকবার — কিন্তু TPM কম, লম্বা চ্যাটে আটকাতে পারে",
    rpdLabel: "14.4K RPD",
    rpmLabel: "30 RPM",
    tpmLabel: "16K TPM",
    role: "quota",
    vision: "yes",
  },
];

/** Chat models that showed 0 RPD on the free tier in the 2026-12-20 screenshot. */
export const ZERO_FREE_CHAT_MODEL_IDS = [
  "gemini-pro-latest",
  "gemini-flash-latest",
  "gemini-flash-lite-latest",
  "gemini-3.1-pro",
  "gemini-3.1-pro-preview",
  "gemini-3.1-pro-preview-customtools",
  "gemini-2-flash",
  "gemini-2-flash-lite",
  "gemini-4-neon",
  "gemini-4-carbon",
  "gemini-omni-1.2-flash",
] as const;

export function normalizeModelId(id: string): string {
  return id.trim().toLowerCase().replace(/^models\//, "");
}

const curatedById = new Map(CURATED_CHAT_MODELS.map((entry) => [entry.id, entry]));
const zeroFreeSet = new Set<string>(ZERO_FREE_CHAT_MODEL_IDS.map((id) => normalizeModelId(id)));

export function findCuratedModel(id: string): CuratedModelEntry | null {
  const normalized = normalizeModelId(id);
  return curatedById.get(normalized) ?? null;
}

export function isZeroFreeTierModel(id: string): boolean {
  const normalized = normalizeModelId(id);
  if (zeroFreeSet.has(normalized)) return true;
  // Preview Pro variants were also 0 on the free screenshot.
  return /^gemini-3(\.\d+)?-pro(-preview)?($|-customtools$)/.test(normalized);
}

/** Legacy aliases chosen by the pre-2026-12-20 picker; never auto-select these. */
export function isOutdatedLegacyModel(id: string | null | undefined): boolean {
  if (!id) return true;
  const normalized = normalizeModelId(id);
  return (
    normalized === "gemini-flash-latest" ||
    normalized === "gemini-flash-lite-latest" ||
    normalized === "gemini-pro-latest" ||
    isZeroFreeTierModel(normalized)
  );
}

const NON_CHAT_FRAGMENTS = [
  "embedding",
  "tts",
  "image",
  "live",
  "audio",
  "realtime",
  "nanobanana",
  "imagen",
  "veo",
  "transcribe",
  "robotics",
  "decision",
  "lyria",
  "genie",
  "computer-use",
];

export interface MinimalModelInfo {
  id: string;
  displayName?: string;
  methods?: string[];
}

export function isChatCapableModel(model: MinimalModelInfo): boolean {
  const id = normalizeModelId(model.id);
  if (!id) return false;
  if (NON_CHAT_FRAGMENTS.some((fragment) => id.includes(fragment))) return false;
  if (!id.startsWith("gemini-") && !id.startsWith("gemma-")) return false;
  if (model.methods && model.methods.length > 0 && !model.methods.includes("generateContent")) return false;
  return true;
}

export function isVisionCapableModel(model: MinimalModelInfo): boolean {
  const curated = findCuratedModel(model.id);
  if (curated) return curated.vision === "yes";
  const id = normalizeModelId(model.id);
  if (NON_CHAT_FRAGMENTS.some((fragment) => id.includes(fragment))) return false;
  // All modern Gemini Flash text models support image/PDF input per models.dev;
  // the Helium text-out model is intentionally left as unknown above.
  return /^gemini-/.test(id) || /^gemma-4/.test(id);
}

export function hasLiveTalkModel(ids: string[]): boolean {
  return ids.some((raw) => {
    const id = normalizeModelId(raw);
    return id === "gemini-live-1" || /live/.test(id) && /(gemini-4-live|gemini-3\.8-live|gemini-3-flash-live|native-audio)/.test(id);
  });
}

export function hasTranscribeModel(ids: string[]): boolean {
  return ids.some((raw) => /transcribe/.test(normalizeModelId(raw)));
}

export function hasTranscribeLiveModel(ids: string[]): boolean {
  return ids.some((raw) => {
    const id = normalizeModelId(raw);
    return id === "gemini-transcribe-live-1" || id === "gemini-3.5-transcribe-live";
  });
}

export interface RankedChatModel {
  id: string;
  displayName: string;
  curated: CuratedModelEntry | null;
  zeroFree: boolean;
  vision: boolean;
}

function modelVersionScore(id: string): number {
  const normalized = normalizeModelId(id);
  const m = /gemini-(\d+(?:\.\d+)?)/.exec(normalized);
  return m ? Number(m[1]) : 0;
}

/** Curated free models first (catalog order), zero-free models last, then newest first. */
export function rankChatModels(models: MinimalModelInfo[]): RankedChatModel[] {
  const chat = models.filter(isChatCapableModel);
  const seen = new Set<string>();
  const ranked: RankedChatModel[] = [];

  for (const model of chat) {
    const id = normalizeModelId(model.id);
    if (!id || seen.has(id)) continue;
    seen.add(id);
    ranked.push({
      id,
      displayName: model.displayName?.trim() || findCuratedModel(id)?.displayName || id,
      curated: findCuratedModel(id),
      zeroFree: isZeroFreeTierModel(id),
      vision: isVisionCapableModel({ id, displayName: model.displayName, methods: model.methods }),
    });
  }

  const sansCuratedPenalty = (model: RankedChatModel): number => (model.zeroFree ? 1000 : 100);

  ranked.sort((a, b) => {
    const ai = a.curated ? CURATED_CHAT_MODELS.findIndex((e) => e.id === a.curated!.id) : sansCuratedPenalty(a);
    const bi = b.curated ? CURATED_CHAT_MODELS.findIndex((e) => e.id === b.curated!.id) : sansCuratedPenalty(b);
    if (ai !== bi) return ai - bi;
    const scoreDiff = modelVersionScore(b.id) - modelVersionScore(a.id);
    if (scoreDiff !== 0) return scoreDiff;
    return a.id.localeCompare(b.id);
  });

  return ranked;
}

function firstPresent(ranked: RankedChatModel[], preferredIds: string[]): string | null {
  const byId = new Map(ranked.map((m) => [m.id, m]));
  for (const id of preferredIds) {
    if (byId.has(normalizeModelId(id))) return normalizeModelId(id);
  }
  return null;
}

export function pickDailyModel(models: MinimalModelInfo[]): string | null {
  const ranked = rankChatModels(models);
  const preferred = firstPresent(ranked, [
    "gemini-3.5-flash-lite",
    "gemini-3.1-flash-lite",
    "gemini-3.8-flash",
    "gemini-3.6-flash",
    "gemini-3-flash",
    "gemini-2.5-flash-lite",
    "gemma-4-26b-a4b-it",
    "gemma-4-31b-it",
    "gemini-4-hydrogen",
    "gemini-helium",
  ]);
  if (preferred) return preferred;
  const firstFree = ranked.find((m) => !m.zeroFree);
  return firstFree?.id ?? ranked[0]?.id ?? null;
}

export function pickDeepModel(models: MinimalModelInfo[]): string | null {
  const ranked = rankChatModels(models);
  const preferred = firstPresent(ranked, [
    "gemini-4-hydrogen",
    "gemini-helium",
    "gemini-3.8-flash",
    "gemini-3.6-flash",
    "gemini-3-flash",
    "gemini-2.5-flash-lite",
    "gemma-4-31b-it",
    "gemma-4-26b-a4b-it",
  ]);
  if (preferred) return preferred;
  return pickDailyModel(models);
}

export function modelOptionLabel(model: RankedChatModel): string {
  const curated = model.curated;
  const parts = [model.displayName, `(${model.id})`];
  if (curated) parts.push(`· ${curated.rpdLabel}`);
  else if (model.zeroFree) parts.push("· Free tier-এ 0 RPD");
  return parts.join(" ");
}

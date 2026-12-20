import { useState, type FormEvent } from "react";
import type { AiSettings } from "../core/types";
import { verifyGoogleKey } from "../core/ai/gemini";
import {
  buildModelFallbackChain,
  findCuratedModel,
  getActiveCooldowns,
  hasLiveTalkModel,
  hasTranscribeLiveModel,
  hasTranscribeModel,
  isZeroFreeTierModel,
  modelOptionLabel,
  normalizeModelId,
  type RankedChatModel,
} from "../core/ai/modelCatalog";
import { formatQuotaResetBn } from "../lib/quota";
import { Icon } from "./Icon";

interface Props {
  settings: AiSettings;
  variant: "first-run" | "settings";
  onConnected: (settings: AiSettings) => void;
  onModelChange?: (modelId: string) => void;
  onDeepModelChange?: (modelId: string) => void;
  onRefreshModels?: () => Promise<void> | void;
}

function toRankedChoices(settings: AiSettings): RankedChatModel[] {
  return (settings.availableChatModels ?? []).map((model) => ({
    id: model.id,
    displayName: model.displayName || model.id,
    curated: findCuratedModel(model.id),
    zeroFree: isZeroFreeTierModel(model.id),
    vision: findCuratedModel(model.id)?.vision === "yes",
  }));
}

export function AiKeyForm({
  settings,
  variant,
  onConnected,
  onModelChange,
  onDeepModelChange,
  onRefreshModels,
}: Props) {
  const [keyInput, setKeyInput] = useState("");
  const [showKey, setShowKey] = useState(false);
  const [busy, setBusy] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [editing, setEditing] = useState(!settings.apiKey);

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    const trimmed = keyInput.trim();
    if (!trimmed) {
      setError("আগে Google AI Studio থেকে ফ্রি API key কপি করে এখানে বসাও।");
      return;
    }
    setBusy(true);
    setError("");
    setSuccess("");
    try {
      const result = await verifyGoogleKey(trimmed);
      const next: AiSettings = {
        ...settings,
        apiKey: trimmed,
        modelId: result.daily,
        deepModelId: result.deep,
        availableChatModels: result.chatModels.map((m) => ({ id: m.id, displayName: m.displayName })),
        availableModelIds: result.allModelIds,
        modelCooldowns: {},
      };
      onConnected(next);
      setKeyInput("");
      setSuccess(`কী যুক্ত হয়েছে — দৈনিক: ${result.daily} · গভীর: ${result.deep}`);
      setEditing(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : "কী যাচাই করা গেল না — আবার চেষ্টা করো।");
    } finally {
      setBusy(false);
    }
  }

  async function handleRefresh() {
    if (!onRefreshModels || refreshing) return;
    setRefreshing(true);
    setError("");
    setSuccess("");
    try {
      await onRefreshModels();
      setSuccess("মডেল তালিকা হালনাগাদ হয়েছে।");
    } catch (err) {
      setError(err instanceof Error ? err.message : "মডেল তালিকা আপডেট করা গেল না।");
    } finally {
      setRefreshing(false);
    }
  }

  const connected = Boolean(settings.apiKey);
  const showForm = variant === "first-run" ? true : !connected || editing;
  const choices = toRankedChoices(settings);
  const dailyModel = settings.modelId;
  const deepModel = settings.deepModelId;
  const dailyCurated = dailyModel ? findCuratedModel(dailyModel) : null;
  const deepCurated = deepModel ? findCuratedModel(deepModel) : null;
  const dailyZeroFree = dailyModel ? isZeroFreeTierModel(dailyModel) : false;
  const deepZeroFree = deepModel ? isZeroFreeTierModel(deepModel) : false;
  const hasList = choices.length > 0;
  const nowMs = Date.now();
  const activeCooldowns = getActiveCooldowns(
    settings.modelCooldowns,
    settings.availableChatModels ?? [],
    nowMs,
  );
  const cooldownById = new Map(activeCooldowns.map((entry) => [entry.id, entry.until]));
  const effectiveChain = buildModelFallbackChain({
    dailyId: dailyModel,
    deepId: deepModel,
    availableChatModels: settings.availableChatModels ?? [],
    cooldowns: settings.modelCooldowns,
    nowMs,
  });
  const effectiveDaily = effectiveChain[0]?.id ?? null;
  const dailySelectedNorm = normalizeModelId(dailyModel ?? "");
  const effectiveDeep = effectiveChain.find((entry) => entry.id !== dailySelectedNorm)?.id ?? effectiveChain[0]?.id ?? null;
  const displayNameFor = (id: string | null): string => {
    if (!id) return "—";
    const known = choices.find((c) => c.id === id)?.displayName;
    return known || findCuratedModel(id)?.displayName || id;
  };
  const allIds = settings.availableModelIds ?? [];
  const liveReady = allIds.length > 0 && hasLiveTalkModel(allIds);
  const transcribeReady = allIds.length > 0 && hasTranscribeModel(allIds);
  const transcribeLiveReady = allIds.length > 0 && hasTranscribeLiveModel(allIds);

  return (
    <section
      className={`rounded-xl border ${
        variant === "first-run" ? "border-strong bg-surface" : "border-hairline bg-surface"
      } p-4 sm:p-5`}
      aria-label="Google AI Studio কী সেটআপ"
    >
      <div className="flex items-start justify-between gap-3">
        <div className="flex items-start gap-2.5">
          <span className="mt-0.5 inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-md border border-hairline bg-canvas text-ink">
            <Icon name="key" size={16} />
          </span>
          <div>
            <h2 className="text-[15px] font-semibold tracking-tight text-ink">
              {connected && variant === "settings" ? "Google AI Studio যুক্ত আছে" : "Google AI Studio-র ফ্রি কী যুক্ত করো"}
            </h2>
            <p className="mt-1 max-w-[62ch] text-[12.5px] leading-relaxed text-ink-secondary">
              {connected && variant === "settings" && !editing
                ? "তোমার কী শুধু এই ডিভাইসে থাকে — কোনো সার্ভারে যায় না।"
                : "Google AI Studio থেকে একটা ফ্রি API key নিয়ে এখানে বসাও। কী শুধু তোমার এই ব্রাউজারে (localStorage) থাকে; Self Study OSS-এর কোনো সার্ভারে যায় না।"}
            </p>
          </div>
        </div>
        {connected && variant === "settings" && (
          <span className="inline-flex shrink-0 items-center gap-1.5 rounded-full border border-status-mastered/25 bg-status-mastered/10 px-2.5 py-1 text-[11px] font-medium text-ink">
            <span className="h-1.5 w-1.5 rounded-full bg-status-mastered" aria-hidden="true" />
            যুক্ত
          </span>
        )}
      </div>

      {connected && variant === "settings" && !editing && (
        <div className="mt-4 space-y-4">
          <div className="rounded-lg border border-hairline bg-canvas p-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-[12.5px] text-ink-secondary">কী</span>
              <span className="font-mono text-[11.5px] text-ink">••••••••{settings.apiKey ? settings.apiKey.slice(-4) : ""}</span>
            </div>
            <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
              <span className="text-[12.5px] text-ink-secondary">দৈনিক চ্যাটে এখন ব্যবহার হচ্ছে</span>
              <span className="font-mono text-[11px] break-all text-ink">
                {effectiveDaily || "কোনো মডেল এখন খোলা নেই"}
              </span>
            </div>
            <div className="mt-1 flex flex-wrap items-center justify-between gap-2">
              <span className="text-[12.5px] text-ink-secondary">গভীর কাজের জন্য এখন</span>
              <span className="font-mono text-[11px] break-all text-ink">{effectiveDeep || "—"}</span>
            </div>
          </div>

          {!hasList ? (
            <div className="rounded-lg border border-status-pending/30 bg-status-pending/10 p-3 text-[12.5px] leading-relaxed text-ink-secondary">
              <p>
                পুরোনো সেভ থেকে মডেল তালিকা নেই — একবার রিফ্রেশ করলে এই কী-র সব ফ্রি মডেল দেখতে পাবে এবং সঠিক ডিফল্ট
                সেট হবে।
              </p>
            </div>
          ) : (
            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <label htmlFor="daily-model-select" className="block text-[12px] font-medium text-ink-secondary">
                  দৈনিক চ্যাট / রুটিন
                </label>
                <select
                  id="daily-model-select"
                  value={dailyModel ?? ""}
                  onChange={(e) => onModelChange?.(e.target.value)}
                  className="mt-1.5 w-full rounded-md border border-hairline bg-canvas px-2.5 py-2 text-[12.5px] text-ink focus:border-strong focus:outline-none"
                >
                  <option value="">মডেল বেছে নাও</option>
                  {choices.map((model) => {
                    const until = cooldownById.get(model.id);
                    return (
                      <option key={`daily-${model.id}`} value={model.id}>
                        {modelOptionLabel(model)}
                        {until ? ` · বন্ধ (${formatQuotaResetBn(until)})` : ""}
                      </option>
                    );
                  })}
                </select>
                {dailyCurated && (
                  <p className="mt-1.5 text-[11.5px] leading-relaxed text-ink-muted">
                    {dailyCurated.note} · {dailyCurated.rpdLabel} · {dailyCurated.tpmLabel}
                  </p>
                )}
                {dailyZeroFree && (
                  <p className="mt-1.5 text-[11.5px] leading-relaxed text-status-pending">
                    এই মডেলের free tier quota নেই (0 RPD) — দৈনিকের জন্য উপরের ফ্রি মডেল বেছে নাও।
                  </p>
                )}
              </div>

              <div>
                <label htmlFor="deep-model-select" className="block text-[12px] font-medium text-ink-secondary">
                  গভীর কাজ (ঐচ্ছিক)
                </label>
                <select
                  id="deep-model-select"
                  value={deepModel ?? ""}
                  onChange={(e) => onDeepModelChange?.(e.target.value)}
                  className="mt-1.5 w-full rounded-md border border-hairline bg-canvas px-2.5 py-2 text-[12.5px] text-ink focus:border-strong focus:outline-none"
                >
                  <option value="">দৈনিক মডেলই ব্যবহার হবে</option>
                  {choices.map((model) => {
                    const until = cooldownById.get(model.id);
                    return (
                      <option key={`deep-${model.id}`} value={model.id}>
                        {modelOptionLabel(model)}
                        {until ? ` · বন্ধ (${formatQuotaResetBn(until)})` : ""}
                      </option>
                    );
                  })}
                </select>
                {deepCurated && !deepZeroFree && (
                  <p className="mt-1.5 text-[11.5px] leading-relaxed text-ink-muted">
                    {deepCurated.note} · {deepCurated.rpdLabel} · {deepCurated.tpmLabel}
                  </p>
                )}
                {deepZeroFree && (
                  <p className="mt-1.5 text-[11.5px] leading-relaxed text-status-pending">
                    এই মডেলের free tier quota নেই — গভীর কাজে ব্যর্থ হতে পারে।
                  </p>
                )}
              </div>
            </div>
          )}

          {activeCooldowns.length > 0 && (
            <div className="space-y-1 rounded-lg border border-status-pending/30 bg-status-pending/10 p-3 text-[12px] leading-relaxed text-ink-secondary">
              {activeCooldowns.map((entry) => (
                <p key={entry.id}>
                  <span className="font-medium text-ink">{entry.displayName}</span> — দৈনিক quota শেষ;{" "}
                  {formatQuotaResetBn(entry.until)} পর্যন্ত বন্ধ রাখা হয়েছে।
                </p>
              ))}
              <p>
                {effectiveChain.length > 0
                  ? `এখন স্বয়ংক্রিয়ভাবে ${displayNameFor(effectiveChain[0].id)} দিয়ে চলছে — পুরোনো মডেলে বারবার চেষ্টা হবে না।`
                  : "এই মুহূর্তে সব মডেল বন্ধ — উপরের সময়ের পরে আবার চেষ্টা করো।"}
              </p>
            </div>
          )}

          <p className="text-[11.5px] leading-relaxed text-ink-muted">
            500 RPD-এর Lite মডেল দৈনিক কথার জন্য; গভীর ডিফল্ট Helium, quota শেষ হলে Hydrogen → 3.8 Flash → 2.5 Flash
            Lite → Gemma (শেষে)। কোনো মডেলের দৈনিক quota শেষ হলে সেটা পরের reset পর্যন্ত বন্ধ থাকে এবং অ্যাপ নিজে থেকেই
            পরের মডেলে চলে যায়।
          </p>

          {allIds.length > 0 && (
            <div className="flex flex-wrap gap-1.5" aria-label="ভবিষ্যতের মডেল প্রস্তুতি">
              <span
                className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] font-medium ${
                  liveReady
                    ? "border-status-mastered/25 bg-status-mastered/10 text-ink"
                    : "border-hairline bg-canvas text-ink-secondary"
                }`}
              >
                লাইভ কথা {liveReady ? "এই কী-তে আছে" : "এই কী-তে নেই"}
              </span>
              <span
                className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] font-medium ${
                  transcribeReady
                    ? "border-status-mastered/25 bg-status-mastered/10 text-ink"
                    : "border-hairline bg-canvas text-ink-secondary"
                }`}
              >
                ট্রান্সক্রাইব {transcribeReady ? "আছে" : "নেই"}
              </span>
              <span
                className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] font-medium ${
                  transcribeLiveReady
                    ? "border-status-mastered/25 bg-status-mastered/10 text-ink"
                    : "border-hairline bg-canvas text-ink-secondary"
                }`}
              >
                লাইভ ট্রান্সক্রাইব {transcribeLiveReady ? "আছে" : "নেই"}
                <span className="font-mono text-[10px]">(ভবিষ্যৎ)</span>
              </span>
            </div>
          )}

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={refreshing}
              onClick={() => void handleRefresh()}
              className="inline-flex items-center gap-1.5 rounded-md border border-hairline bg-canvas px-3 py-1.5 text-[12.5px] font-medium text-ink transition-colors duration-100 hover:border-strong hover:bg-surface-hover disabled:opacity-60"
            >
              <Icon name="refresh" size={14} />
              {refreshing ? "মডেল আপডেট হচ্ছে…" : "মডেল তালিকা রিফ্রেশ করো"}
            </button>
            <button
              type="button"
              onClick={() => {
                setEditing(true);
                setSuccess("");
                setError("");
              }}
              className="rounded-md border border-hairline bg-canvas px-3 py-1.5 text-[12.5px] font-medium text-ink transition-colors duration-100 hover:border-strong hover:bg-surface-hover"
            >
              কী বদলাও
            </button>
            <a
              href="https://aistudio.google.com/app/apikey"
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1.5 text-[12.5px] font-medium text-ink-secondary underline decoration-hairline underline-offset-4 transition-colors duration-100 hover:text-ink"
            >
              Google AI Studio খোলো
              <Icon name="arrow_outward" size={13} />
            </a>
          </div>
          {error && (
            <p
              role="alert"
              className="rounded-md border border-status-pending/30 bg-status-pending/10 p-2.5 text-[12.5px] leading-relaxed text-ink-secondary"
            >
              {error}
            </p>
          )}
          {success && (
            <p
              role="status"
              className="rounded-md border border-status-mastered/30 bg-status-mastered/10 p-2.5 text-[12.5px] leading-relaxed text-ink-secondary"
            >
              {success}
            </p>
          )}
        </div>
      )}

      {showForm && (
        <form onSubmit={handleSubmit} className="mt-4 space-y-3">
          <div>
            <label htmlFor={`ai-key-${variant}`} className="block text-[12px] font-medium text-ink-secondary">
              Google AI Studio API key
            </label>
            <div className="mt-1.5 flex flex-col gap-2 sm:flex-row">
              <div className="relative flex-1">
                <input
                  id={`ai-key-${variant}`}
                  type={showKey ? "text" : "password"}
                  value={keyInput}
                  onChange={(e) => {
                    setKeyInput(e.target.value);
                    if (error) setError("");
                  }}
                  placeholder="AIza..."
                  autoComplete="off"
                  spellCheck={false}
                  disabled={busy}
                  className="w-full rounded-md border border-hairline bg-canvas px-3 py-2 pr-16 font-mono text-[12.5px] text-ink placeholder:text-ink-muted focus:border-strong focus:outline-none disabled:opacity-60"
                />
                <button
                  type="button"
                  onClick={() => setShowKey((v) => !v)}
                  className="absolute top-1/2 right-2 -translate-y-1/2 rounded px-2 py-1 text-[11.5px] font-medium text-ink-secondary hover:text-ink"
                  aria-label={showKey ? "কী লুকাও" : "কী দেখাও"}
                >
                  {showKey ? "লুকাও" : "দেখাও"}
                </button>
              </div>
              <button
                type="submit"
                disabled={busy}
                className="inline-flex shrink-0 items-center justify-center gap-1.5 rounded-md border border-transparent bg-ink-primary-bg px-4 py-2 text-[13px] font-medium text-ink-primary-text transition-colors duration-100 hover:bg-ink-primary-hover active:scale-[0.985] disabled:cursor-not-allowed disabled:opacity-60"
              >
                <Icon name="check_circle" size={15} />
                {busy ? "যাচাই হচ্ছে…" : "যাচাই করে যুক্ত করো"}
              </button>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
            <a
              href="https://aistudio.google.com/app/apikey"
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1.5 text-[12.5px] font-medium text-ink underline decoration-hairline underline-offset-4 hover:decoration-strong"
            >
              Google AI Studio থেকে ফ্রি key নাও
              <Icon name="arrow_outward" size={13} />
            </a>
            {variant === "settings" && connected && (
              <button
                type="button"
                onClick={() => {
                  setEditing(false);
                  setError("");
                  setKeyInput("");
                }}
                className="text-[12.5px] font-medium text-ink-secondary hover:text-ink"
              >
                বাতিল
              </button>
            )}
          </div>
          <p className="flex items-start gap-1.5 text-[11.5px] leading-relaxed text-ink-muted">
            <Icon name="lock" size={13} className="mt-0.5 shrink-0" />
            কী শুধু এই ব্রাউজারের localStorage-এ থাকে; ভল্টের Markdown ফাইলে বা কোনো সার্ভারে যায় না।
          </p>
          {error && (
            <p
              role="alert"
              className="rounded-md border border-status-pending/30 bg-status-pending/10 p-2.5 text-[12.5px] leading-relaxed text-ink-secondary"
            >
              {error}
            </p>
          )}
          {success && (
            <p
              role="status"
              className="rounded-md border border-status-mastered/30 bg-status-mastered/10 p-2.5 text-[12.5px] leading-relaxed text-ink-secondary"
            >
              {success}
            </p>
          )}
        </form>
      )}
    </section>
  );
}

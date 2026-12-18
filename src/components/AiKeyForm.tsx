import { useState, type FormEvent } from "react";
import type { AiSettings } from "../core/types";
import { verifyGoogleKey } from "../core/ai/gemini";
import { Icon } from "./Icon";

interface Props {
  settings: AiSettings;
  variant: "first-run" | "settings";
  onConnected: (settings: AiSettings) => void;
  onAliasChange?: (alias: "flash" | "pro") => void;
}

export function AiKeyForm({ settings, variant, onConnected, onAliasChange }: Props) {
  const [keyInput, setKeyInput] = useState("");
  const [showKey, setShowKey] = useState(false);
  const [busy, setBusy] = useState(false);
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
        resolvedFlash: result.flash,
        resolvedPro: result.pro,
      };
      onConnected(next);
      setKeyInput("");
      setSuccess(`কী যুক্ত হয়েছে — Flash: ${result.flash} · Pro: ${result.pro}`);
      setEditing(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : "কী যাচাই করা গেল না — আবার চেষ্টা করো।");
    } finally {
      setBusy(false);
    }
  }

  const connected = Boolean(settings.apiKey);
  const showForm = variant === "first-run" ? true : !connected || editing;
  const activeModel =
    settings.alias === "pro" ? settings.resolvedPro || settings.resolvedFlash : settings.resolvedFlash || settings.resolvedPro;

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
        <div className="mt-4 space-y-3">
          <div className="rounded-lg border border-hairline bg-canvas p-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-[12.5px] text-ink-secondary">কী</span>
              <span className="font-mono text-[11.5px] text-ink">••••••••{settings.apiKey ? settings.apiKey.slice(-4) : ""}</span>
            </div>
            <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
              <span className="text-[12.5px] text-ink-secondary">এখন ব্যবহার হচ্ছে</span>
              <span className="font-mono text-[11px] break-all text-ink">
                {activeModel || "মডেল পাওয়া যায়নি"}
              </span>
            </div>
          </div>

          <div>
            <p className="text-[12px] font-medium text-ink-secondary">কোন মডেল অ্যালিয়াস ব্যবহার করবে?</p>
            <div className="mt-2 grid gap-2 sm:grid-cols-2">
              {(
                [
                  {
                    value: "flash" as const,
                    title: "Flash",
                    note: "দ্রুত কথা, রুটিন, ছোট প্রশ্নের জন্য",
                    model: settings.resolvedFlash,
                  },
                  {
                    value: "pro" as const,
                    title: "Pro",
                    note: "গভীর হিসাব আর লম্বা পড়ার জন্য (একটু ধীর)",
                    model: settings.resolvedPro,
                  },
                ] as const
              ).map((option) => {
                const active = settings.alias === option.value;
                return (
                  <button
                    key={option.value}
                    type="button"
                    aria-pressed={active}
                    onClick={() => onAliasChange?.(option.value)}
                    className={`rounded-lg border p-3 text-left transition-colors duration-100 active:scale-[0.99] ${
                      active
                        ? "border-strong bg-canvas text-ink"
                        : "border-hairline bg-canvas/60 text-ink-secondary hover:border-strong hover:text-ink"
                    }`}
                  >
                    <span className="flex items-center justify-between gap-2">
                      <span className="text-[13.5px] font-semibold text-ink">{option.title}</span>
                      <span
                        className={`h-2 w-2 rounded-full ${active ? "bg-status-mastered" : "bg-hairline"}`}
                        aria-hidden="true"
                      />
                    </span>
                    <span className="mt-1 block text-[12px] leading-relaxed">{option.note}</span>
                    {option.model && (
                      <span className="mt-1.5 block truncate font-mono text-[10.5px] text-ink-muted">{option.model}</span>
                    )}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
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

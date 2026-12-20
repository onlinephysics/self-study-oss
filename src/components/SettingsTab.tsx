import { useState } from "react";
import type { AiSettings, AppSnapshot } from "../core/types";
import type { Theme } from "../core/settings/localSettings";
import { toBanglaDigits } from "../lib/date";
import { AiKeyForm } from "./AiKeyForm";
import { Icon } from "./Icon";

interface Props {
  snapshot: AppSnapshot;
  aiSettings: AiSettings;
  storageVersion: string;
  storageKind: string;
  theme: Theme;
  onKeyConnected: (settings: AiSettings) => void;
  onModelChange: (modelId: string) => void;
  onDeepModelChange: (modelId: string) => void;
  onRefreshModels: () => Promise<void>;
  onThemeChange: (theme: Theme) => void;
  onClearAllData: () => Promise<void>;
}

export function SettingsTab({
  snapshot,
  aiSettings,
  storageVersion,
  storageKind,
  theme,
  onKeyConnected,
  onModelChange,
  onDeepModelChange,
  onRefreshModels,
  onThemeChange,
  onClearAllData,
}: Props) {
  const [confirming, setConfirming] = useState(false);
  const [clearing, setClearing] = useState(false);

  async function handleClear() {
    setClearing(true);
    try {
      await onClearAllData();
      setConfirming(false);
    } finally {
      setClearing(false);
    }
  }

  return (
    <div className="mx-auto max-w-3xl space-y-5">
      <div>
        <p className="font-mono text-[10.5px] font-medium tracking-wide text-ink-secondary uppercase">সেটিংস</p>
        <h1 className="mt-1 text-2xl font-semibold tracking-tight text-ink sm:text-3xl">তোমার অ্যাপ, তোমার নিয়ম</h1>
        <p className="mt-2 max-w-[60ch] text-[14px] leading-relaxed text-ink-secondary">
          এখানে এজেন্টের কী, থিম আর লোকাল ডেটা নিয়ন্ত্রণ করো। সবকিছু তোমার ডিভাইসেই থাকে।
        </p>
      </div>

      <AiKeyForm
        settings={aiSettings}
        variant="settings"
        onConnected={onKeyConnected}
        onModelChange={onModelChange}
        onDeepModelChange={onDeepModelChange}
        onRefreshModels={onRefreshModels}
      />

      <section className="rounded-xl border border-hairline bg-surface p-4 sm:p-5" aria-label="থিম">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-[15px] font-semibold tracking-tight text-ink">থিম</h2>
            <p className="mt-1 text-[12.5px] text-ink-secondary">শান্ত Warm Paper, অথবা Soft Graphite গাঢ় মোড।</p>
          </div>
          <div className="flex gap-1.5" role="group" aria-label="থিম বেছে নাও">
            {(
              [
                { value: "light" as const, label: "হালকা", icon: "sun" as const },
                { value: "dark" as const, label: "গাঢ়", icon: "moon" as const },
              ] as const
            ).map((option) => {
              const active = theme === option.value;
              return (
                <button
                  key={option.value}
                  type="button"
                  aria-pressed={active}
                  onClick={() => onThemeChange(option.value)}
                  className={`inline-flex items-center gap-1.5 rounded-md border px-3 py-1.5 text-[12.5px] font-medium transition-colors duration-100 ${
                    active
                      ? "border-strong bg-surface-hover text-ink"
                      : "border-hairline bg-canvas text-ink-secondary hover:border-strong hover:text-ink"
                  }`}
                >
                  <Icon name={option.icon} size={14} />
                  {option.label}
                </button>
              );
            })}
          </div>
        </div>
      </section>

      <section className="rounded-xl border border-hairline bg-surface p-4 sm:p-5" aria-label="লোকাল স্টোরেজ">
        <h2 className="text-[15px] font-semibold tracking-tight text-ink">লোকাল স্টোরেজ ও ভল্ট</h2>
        <p className="mt-1 text-[12.5px] leading-relaxed text-ink-secondary">
          তোমার রুটিন, টপিক আর এই একটাই চ্যাট ব্রাউজারের OPFS-এ SQLite (study.db) দিয়ে সেভ থাকে; রুটিনের একটা Markdown
          কপি থাকে <span className="font-mono text-[11.5px]">SelfStudyVault/notes/routine-plan.md</span>-এ। কোনো
          সার্ভারে কিছু যায় না।
        </p>
        <dl className="mt-4 grid gap-2 text-[12.5px] sm:grid-cols-2">
          <div className="rounded-lg border border-hairline bg-canvas p-3">
            <dt className="text-ink-secondary">স্টোরেজ</dt>
            <dd className="mt-0.5 font-medium text-ink">
              {storageKind === "web-sqlite-opfs" ? "OPFS + SQLite (sqlite-wasm)" : storageKind}
            </dd>
          </div>
          <div className="rounded-lg border border-hairline bg-canvas p-3">
            <dt className="text-ink-secondary">SQLite সংস্করণ</dt>
            <dd className="mt-0.5 font-mono text-[12px] text-ink">{storageVersion || "—"}</dd>
          </div>
          <div className="rounded-lg border border-hairline bg-canvas p-3">
            <dt className="text-ink-secondary">সংরক্ষিত টপিক</dt>
            <dd className="mt-0.5 font-medium text-ink">{toBanglaDigits(snapshot.topics.length)}টা</dd>
          </div>
          <div className="rounded-lg border border-hairline bg-canvas p-3">
            <dt className="text-ink-secondary">রুটিন</dt>
            <dd className="mt-0.5 font-medium text-ink">{snapshot.plan ? "সাজানো আছে" : "এখনো নেই"}</dd>
          </div>
        </dl>
      </section>

      <section className="rounded-xl border border-hairline bg-surface p-4 sm:p-5" aria-label="সব ডেটা মুছুন">
        <h2 className="text-[15px] font-semibold tracking-tight text-ink">সব লোকাল ডেটা মুছুন</h2>
        <p className="mt-1 max-w-[62ch] text-[12.5px] leading-relaxed text-ink-secondary">
          এই ডিভাইস থেকে টপিক, রুটিন, একটাই চ্যাট আর API key মুছে একদম শুরু থেকে শুরু করবে। এটা আর ফেরানো যাবে না।
        </p>
        {!confirming ? (
          <button
            type="button"
            onClick={() => setConfirming(true)}
            className="mt-3 inline-flex items-center gap-1.5 rounded-md border border-hairline bg-canvas px-3.5 py-2 text-[12.5px] font-medium text-ink transition-colors duration-100 hover:border-strong hover:bg-surface-hover"
          >
            <Icon name="trash" size={14} />
            সব মুছে নতুন করে শুরু করো
          </button>
        ) : (
          <div className="mt-3 flex flex-wrap items-center gap-2 rounded-lg border border-status-pending/30 bg-status-pending/10 p-3">
            <p className="text-[12.5px] text-ink-secondary">তুমি নিশ্চিত? টপিক, রুটিন, চ্যাট আর কী সব মুছে যাবে।</p>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                disabled={clearing}
                onClick={() => void handleClear()}
                className="inline-flex items-center gap-1.5 rounded-md border border-transparent bg-ink-primary-bg px-3 py-1.5 text-[12px] font-medium text-ink-primary-text hover:bg-ink-primary-hover disabled:opacity-60"
              >
                <Icon name="trash" size={13} />
                {clearing ? "মোছা হচ্ছে…" : "হ্যাঁ, সব মুছো"}
              </button>
              <button
                type="button"
                disabled={clearing}
                onClick={() => setConfirming(false)}
                className="rounded-md border border-hairline bg-canvas px-3 py-1.5 text-[12px] font-medium text-ink hover:border-strong"
              >
                বাতিল
              </button>
            </div>
          </div>
        )}
      </section>

      <p className="text-[11.5px] leading-relaxed text-ink-muted">
        Self Study OSS · প্রাথমিক ডেভেলপমেন্ট (Phase 1 — Agent mode + Routine Creator) · MIT ওপেন-সোর্স · কোনো
        টেলিমেট্রি বা অ্যাপ-ব্যবহারের নজরদারি নেই।
      </p>
    </div>
  );
}

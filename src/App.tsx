import { useCallback, useEffect, useMemo, useState } from "react";
import { AgentTab } from "./components/AgentTab";
import { ExamDateModal } from "./components/ExamDateModal";
import { Icon } from "./components/Icon";
import { LibraryTab } from "./components/LibraryTab";
import { Logo } from "./components/Logo";
import { RoutineTab } from "./components/RoutineTab";
import { SettingsTab } from "./components/SettingsTab";
import { TodayTab } from "./components/TodayTab";
import { TopicsModal } from "./components/TopicsModal";
import {
  applyStructuredChanges,
  createId,
  makeEmptySnapshot,
  processUserMessage,
  type ProcessResult,
} from "./core/agent/agentCore";
import type { AgentEngine } from "./core/agent/engine";
import { GeminiAgentEngine } from "./core/agent/geminiEngine";
import { buildAvailableChatModels, listGoogleModels } from "./core/ai/gemini";
import { isOutdatedLegacyModel, normalizeModelId, pickDailyModel, pickDeepModel } from "./core/ai/modelCatalog";
import { MockAgentEngine } from "./core/agent/mockEngine";
import { parseTopicLines } from "./core/parsing/topicParser";
import { SAMPLE_HSC_TOPICS_TEXT } from "./core/samples/sampleTopics";
import { PACE_MODE_LABELS } from "./core/scheduler/routineEngine";
import {
  applyTheme,
  clearAiSettings,
  DEFAULT_AI_SETTINGS,
  getActiveModelCooldowns,
  getModelFallbackChain,
  getResolvedModel,
  loadAiSettings,
  loadTheme,
  saveAiSettings,
  type Theme,
} from "./core/settings/localSettings";
import { formatQuotaResetBn, getNextQuotaResetISO } from "./lib/quota";
import { WebStorage } from "./core/storage/webStorage";
import type { AiSettings, AppSnapshot, ChatMessage, PaceMode, Topic } from "./core/types";
import { formatWeekdayDate, toBanglaDigits, todayISO } from "./lib/date";
import type { IconName } from "./lib/icons";

type TabId = "agent" | "today" | "routine" | "library" | "settings";

const TABS: Array<{ id: TabId; label: string; icon: IconName }> = [
  { id: "agent", label: "এজেন্ট", icon: "message" },
  { id: "today", label: "আজ", icon: "calendar" },
  { id: "routine", label: "রুটিন", icon: "route" },
  { id: "library", label: "লাইব্রেরি", icon: "menu_book" },
  { id: "settings", label: "সেটিংস", icon: "tune" },
];

const templateEngine: AgentEngine = {
  interpret: async () => ({ reply: "" }),
  explain: async () => "",
};

function localAssistantMessage(text: string): ChatMessage {
  return { id: createId("msg"), role: "assistant", text, createdAt: new Date().toISOString() };
}

export default function App() {
  const [booting, setBooting] = useState(true);
  const [bootError, setBootError] = useState<string | null>(null);
  const [storage, setStorage] = useState<WebStorage | null>(null);
  const [storageVersion, setStorageVersion] = useState("");
  const [snapshot, setSnapshot] = useState<AppSnapshot>(() => makeEmptySnapshot());
  const [aiSettings, setAiSettings] = useState<AiSettings>(() => loadAiSettings());
  const [theme, setTheme] = useState<Theme>(() => loadTheme());
  const [activeTab, setActiveTab] = useState<TabId>("agent");
  const [thinking, setThinking] = useState(false);
  const [pendingUserText, setPendingUserText] = useState<string | null>(null);
  const [modal, setModal] = useState<"topics" | "examDate" | null>(null);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [focusTick, setFocusTick] = useState(0);

  const mockMode = useMemo(() => new URLSearchParams(window.location.search).get("mock") === "1", []);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const webStorage = new WebStorage();
        const loaded = await webStorage.load();
        if (cancelled) return;
        setStorage(webStorage);
        setStorageVersion(loaded.version);
        setSnapshot(loaded.snapshot);
        setBooting(false);
      } catch (error) {
        if (cancelled) return;
        setBootError(error instanceof Error ? error.message : String(error));
        setBooting(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    applyTheme(theme);
  }, [theme]);

  const engineReady = mockMode || Boolean(aiSettings.apiKey && getResolvedModel(aiSettings));

  function handleModelQuotaExhausted(modelId: string) {
    const until = getNextQuotaResetISO();
    setAiSettings((previous) => {
      const next: AiSettings = {
        ...previous,
        modelCooldowns: {
          ...(previous.modelCooldowns ?? {}),
          [modelId]: until,
        },
      };
      saveAiSettings(next);
      return next;
    });
  }

  function getEngine(): AgentEngine | null {
    if (mockMode) return new MockAgentEngine();
    if (!aiSettings.apiKey) return null;
    const chain = getModelFallbackChain(aiSettings).map((entry) => entry.id);
    if (chain.length === 0) return null;
    return new GeminiAgentEngine(aiSettings.apiKey, chain, {
      onQuotaExhausted: handleModelQuotaExhausted,
    });
  }

  const commitSnapshot = useCallback(
    (next: AppSnapshot) => {
      setSnapshot(next);
      if (storage) {
        storage.save(next).catch((error: unknown) => {
          setSaveError(error instanceof Error ? error.message : "ডেটা সেভ করা গেল না।");
        });
      }
    },
    [storage],
  );

  async function handleSend(text: string) {
    if (thinking || !text.trim()) return;
    const engine = getEngine();
    if (!engine) return;
    setThinking(true);
    setPendingUserText(text);
    try {
      const result = await processUserMessage({
        snapshot,
        userText: text,
        today: todayISO(),
        engine,
      });
      commitSnapshot(result.snapshot);
    } catch (error) {
      const message = error instanceof Error ? error.message : "একটু সমস্যা হলো — আবার চেষ্টা করো।";
      const next: AppSnapshot = {
        ...snapshot,
        messages: [
          ...snapshot.messages,
          { id: createId("msg"), role: "user", text, createdAt: new Date().toISOString() },
          localAssistantMessage(`দুঃখিত, একটু সমস্যা হলো — ${message}`),
        ],
      };
      commitSnapshot(next);
    } finally {
      setPendingUserText(null);
      setThinking(false);
    }
  }

  async function runStructured(
    action: (engine: AgentEngine) => Promise<ProcessResult>,
  ): Promise<void> {
    if (thinking) return;
    setThinking(true);
    try {
      const engine = getEngine() ?? templateEngine;
      const result = await action(engine);
      commitSnapshot(result.snapshot);
    } finally {
      setThinking(false);
    }
  }

  async function handleSaveTopics(topics: Topic[]) {
    setModal(null);
    await runStructured((engine) => {
      const examReady = Boolean(snapshot.profile.examDate);
      const fallback = !examReady
        ? topics.length > 0
          ? `টপিক লিস্ট সেভ হলো — ${toBanglaDigits(topics.length)}টা টপিক যোগ আছে। এখন পরীক্ষার তারিখটা দাও, তারপর একটা শান্ত রুটিন সাজিয়ে দেব।`
          : "কোনো টপিক পাওয়া গেল না — আবার লিখে সেভ করো।"
        : "টপিক লিস্ট হালনাগাদ করে দিয়েছি।";
      return applyStructuredChanges({
        snapshot,
        today: todayISO(),
        engine,
        nextTopics: topics,
        userNote: `টপিক লিস্ট হালনাগাদ করা হলো (${toBanglaDigits(topics.length)}টা টপিক)`,
        fallbackReply: fallback,
      });
    });
  }

  async function handleExamDateSave(dateISO: string) {
    setModal(null);
    await runStructured((engine) => {
      const hasTopics = snapshot.topics.length > 0;
      const nextProfile = { ...snapshot.profile, examDate: dateISO };
      const fallback = hasTopics
        ? `পরীক্ষার তারিখ ${formatWeekdayDate(dateISO, false)} সেভ হলো।`
        : `পরীক্ষার তারিখ ${formatWeekdayDate(dateISO, false)} সেভ হলো — এখন কোন কোন টপিক পড়তে হবে সেটা যোগ করো, তারপর রুটিন সাজিয়ে দেব।`;
      return applyStructuredChanges({
        snapshot,
        today: todayISO(),
        engine,
        nextProfile,
        userNote: `পরীক্ষার তারিখ ${formatWeekdayDate(dateISO, false)} সেট করা হলো`,
        fallbackReply: fallback,
      });
    });
  }

  async function handleLoadSample() {
    const parsed = parseTopicLines(SAMPLE_HSC_TOPICS_TEXT, "sample");
    await runStructured((engine) => {
      const hasExam = Boolean(snapshot.profile.examDate);
      const fallback = hasExam
        ? "নমুনা টপিক লিস্ট যোগ হলো — রুটিনও সাজিয়ে দিচ্ছি।"
        : "নমুনা HSC টপিক লিস্ট যোগ হলো — এখন পরীক্ষার তারিখটা দাও, তারপর একটা শান্ত রুটিন সাজিয়ে দেব।";
      return applyStructuredChanges({
        snapshot,
        today: todayISO(),
        engine,
        nextTopics: parsed.topics,
        userNote: "নমুনা HSC টপিক লিস্ট যোগ করা হলো",
        fallbackReply: fallback,
      });
    });
  }

  async function handleModeChange(mode: PaceMode) {
    if (!snapshot.plan || snapshot.plan.mode === mode) return;
    await runStructured((engine) =>
      applyStructuredChanges({
        snapshot,
        today: todayISO(),
        engine,
        requestedMode: mode,
        userNote: `রুটিনের গতি ${PACE_MODE_LABELS[mode]} মোডে বদলানো হলো`,
        fallbackReply: "মোড বদলানো হলো।",
      }),
    );
  }

  function handleKeyConnected(next: AiSettings) {
    setAiSettings(next);
    saveAiSettings(next);
  }

  function handleModelChange(modelId: string) {
    const next: AiSettings = { ...aiSettings, modelId: modelId ? normalizeModelId(modelId) : null };
    setAiSettings(next);
    saveAiSettings(next);
  }

  function handleDeepModelChange(modelId: string) {
    const next: AiSettings = { ...aiSettings, deepModelId: modelId ? normalizeModelId(modelId) : null };
    setAiSettings(next);
    saveAiSettings(next);
  }

  async function handleRefreshModels() {
    if (!aiSettings.apiKey) {
      throw new Error("আগে Google AI Studio কী যুক্ত করো, তারপর মডেল রিফ্রেশ হবে।");
    }
    const models = await listGoogleModels(aiSettings.apiKey);
    const chatModels = buildAvailableChatModels(models);
    const chatIds = new Set(chatModels.map((m) => m.id));
    const currentDaily = aiSettings.modelId && chatIds.has(aiSettings.modelId) && !isOutdatedLegacyModel(aiSettings.modelId)
      ? aiSettings.modelId
      : null;
    const currentDeep = aiSettings.deepModelId && chatIds.has(aiSettings.deepModelId) && !isOutdatedLegacyModel(aiSettings.deepModelId)
      ? aiSettings.deepModelId
      : null;
    const next: AiSettings = {
      ...aiSettings,
      modelId: currentDaily ?? pickDailyModel(models),
      deepModelId: currentDeep ?? pickDeepModel(models),
      availableChatModels: chatModels.map((m) => ({ id: m.id, displayName: m.displayName })),
      availableModelIds: models.map((m) => normalizeModelId(m.id)),
    };
    setAiSettings(next);
    saveAiSettings(next);
  }

  function handleThemeChange(next: Theme) {
    setTheme(next);
  }

  function handleToggleTheme() {
    setTheme((current) => (current === "dark" ? "light" : "dark"));
  }

  async function handleClearAllData() {
    try {
      if (storage) await storage.clearAll();
    } catch (error) {
      setSaveError(error instanceof Error ? error.message : "ডেটা মোছা গেল না।");
      return;
    }
    clearAiSettings();
    setAiSettings({ ...DEFAULT_AI_SETTINGS });
    const fresh = makeEmptySnapshot();
    setSnapshot(fresh);
    if (storage) {
      try {
        await storage.save(fresh);
      } catch {
        // ignore
      }
    }
    setActiveTab("agent");
    setModal(null);
  }

  function goAgentAndFocus() {
    setActiveTab("agent");
    setFocusTick((tick) => tick + 1);
  }

  if (booting) {
    return (
      <div className="flex min-h-dvh items-center justify-center bg-canvas px-4">
        <div className="text-center">
          <span className="inline-flex h-12 w-12 items-center justify-center rounded-xl border border-strong bg-surface text-ink">
            <Logo size={26} />
          </span>
          <p className="mt-4 text-[15px] font-semibold tracking-tight text-ink">Self Study OSS</p>
          <p className="mt-1 text-[12.5px] text-ink-secondary">তোমার রুটিন হালকা করে লোড হচ্ছে…</p>
        </div>
      </div>
    );
  }

  if (bootError) {
    return (
      <div className="flex min-h-dvh items-center justify-center bg-canvas px-4">
        <div className="w-full max-w-lg rounded-xl border border-strong bg-surface p-5 sm:p-6">
          <span className="inline-flex h-10 w-10 items-center justify-center rounded-lg border border-hairline bg-canvas text-ink">
            <Icon name="info" size={20} />
          </span>
          <h1 className="mt-3 text-lg font-semibold tracking-tight text-ink">অ্যাপ চালু করা গেল না</h1>
          <p className="mt-2 text-[13px] leading-relaxed text-ink-secondary">{bootError}</p>
          <button
            type="button"
            onClick={() => window.location.reload()}
            className="mt-4 inline-flex items-center gap-1.5 rounded-md border border-transparent bg-ink-primary-bg px-4 py-2 text-[13px] font-medium text-ink-primary-text hover:bg-ink-primary-hover"
          >
            <Icon name="refresh" size={15} />
            আবার চেষ্টা করো
          </button>
        </div>
      </div>
    );
  }

  const activeCooldowns = getActiveModelCooldowns(aiSettings);
  const currentChain = getModelFallbackChain(aiSettings);
  const effectiveChatModel = currentChain[0] ?? null;
  const quotaNotice =
    !mockMode && aiSettings.apiKey && activeCooldowns.length > 0
      ? effectiveChatModel
        ? `${activeCooldowns.map((c) => c.displayName).join(", ")}-এর দৈনিক quota শেষ — ${formatQuotaResetBn(
            activeCooldowns[0].until,
          )} পর্যন্ত বন্ধ; এখন স্বয়ংক্রিয়ভাবে ${effectiveChatModel.displayName} দিয়ে চলছে।`
        : `আজকের মতো সব মডেলের দৈনিক quota শেষ — ${formatQuotaResetBn(
            activeCooldowns[0].until,
          )}-এ আবার চেষ্টা করো।`
      : null;
  const composerDisabledPlaceholder = !aiSettings.apiKey
    ? undefined
    : !effectiveChatModel && activeCooldowns.length > 0
      ? "সব মডেলের quota শেষ — পরে চেষ্টা করো…"
      : !effectiveChatModel
        ? "সেটিংসে মডেল রিফ্রেশ করো…"
        : undefined;

  const today = todayISO();

  return (
    <div className="min-h-dvh bg-canvas text-ink">
      <header className="sticky top-0 z-30 border-b border-hairline bg-canvas">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-3 px-4 sm:px-6">
          <button
            type="button"
            onClick={() => setActiveTab("agent")}
            className="inline-flex min-w-0 items-center gap-2.5 text-ink"
            aria-label="Self Study OSS — এজেন্ট"
          >
            <Logo size={26} className="shrink-0" />
            <span className="truncate text-[15px] font-semibold tracking-tight">Self Study OSS</span>
            <span className="hidden items-center gap-1.5 rounded-full border border-hairline bg-surface px-2.5 py-1 text-[11px] font-medium tracking-wide text-ink-secondary sm:inline-flex">
              <span className="h-1.5 w-1.5 rounded-full bg-status-mastered" aria-hidden="true" />
              রুটিন সঙ্গী
            </span>
          </button>

          <nav className="hidden items-center gap-0.5 md:flex" aria-label="প্রধান নেভিগেশন">
            {TABS.map((tab) => {
              const active = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setActiveTab(tab.id)}
                  aria-current={active ? "page" : undefined}
                  className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-[13.5px] font-medium transition-colors duration-100 ${
                    active ? "bg-surface text-ink" : "text-ink-secondary hover:bg-surface hover:text-ink"
                  }`}
                >
                  <Icon name={tab.icon} size={15} />
                  {tab.label}
                </button>
              );
            })}
          </nav>

          <div className="flex shrink-0 items-center gap-2">
            <span
              className="hidden items-center gap-1.5 rounded-full border border-hairline bg-surface px-2.5 py-1 text-[11px] font-medium text-ink-secondary sm:inline-flex"
              title="Google AI Studio কী-এর অবস্থা"
            >
              <span
                className={`h-1.5 w-1.5 rounded-full ${engineReady ? "bg-status-mastered" : "bg-status-pending"}`}
                aria-hidden="true"
              />
              {mockMode ? "ডেমো মোড" : engineReady ? "কী যুক্ত" : "কী নেই"}
            </span>
            <button
              type="button"
              onClick={handleToggleTheme}
              aria-label={theme === "dark" ? "হালকা থিমে যাও" : "গাঢ় থিমে যাও"}
              className="inline-flex h-9 w-9 items-center justify-center rounded-md border border-hairline bg-surface text-ink transition-colors duration-100 hover:border-strong hover:bg-surface-hover active:scale-[0.985]"
            >
              <Icon name={theme === "dark" ? "sun" : "moon"} size={17} />
            </button>
          </div>
        </div>

        <nav className="border-t border-hairline md:hidden" aria-label="প্রধান নেভিগেশন (মোবাইল)">
          <div className="mx-auto flex max-w-6xl items-center gap-0.5 overflow-x-auto px-2 py-1.5">
            {TABS.map((tab) => {
              const active = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setActiveTab(tab.id)}
                  aria-current={active ? "page" : undefined}
                  className={`inline-flex shrink-0 items-center gap-1 rounded-md px-2 py-1.5 text-[12px] font-medium transition-colors duration-100 ${
                    active ? "bg-surface text-ink" : "text-ink-secondary hover:bg-surface hover:text-ink"
                  }`}
                >
                  <Icon name={tab.icon} size={13} />
                  {tab.label}
                </button>
              );
            })}
          </div>
        </nav>
      </header>

      {saveError && (
        <div className="border-b border-status-pending/30 bg-status-pending/10">
          <div className="mx-auto flex max-w-6xl items-start justify-between gap-3 px-4 py-2.5 text-[12.5px] text-ink-secondary sm:px-6">
            <span className="flex items-start gap-2">
              <Icon name="info" size={14} className="mt-0.5 shrink-0 text-ink" />
              সেভ করতে একটু সমস্যা হচ্ছে: {saveError}
            </span>
            <button
              type="button"
              onClick={() => setSaveError(null)}
              className="shrink-0 font-medium text-ink underline underline-offset-4"
            >
              ঠিক আছে
            </button>
          </div>
        </div>
      )}

      <main className="mx-auto max-w-6xl px-4 py-4 sm:px-6 sm:py-6">
        {activeTab === "agent" && (
          <AgentTab
            snapshot={snapshot}
            aiSettings={aiSettings}
            mockMode={mockMode}
            thinking={thinking}
            pendingUserText={pendingUserText}
            engineReady={engineReady}
            focusTick={focusTick}
            quotaNotice={quotaNotice}
            disabledPlaceholder={composerDisabledPlaceholder}
            onSend={(text) => void handleSend(text)}
            onOpenTopicsModal={() => setModal("topics")}
            onOpenExamDateModal={() => setModal("examDate")}
            onLoadSample={() => void handleLoadSample()}
            onOpenRoutine={() => setActiveTab("routine")}
            onOpenLibrary={() => setActiveTab("library")}
            onModeChange={(mode) => void handleModeChange(mode)}
            onKeyConnected={handleKeyConnected}
          />
        )}

        {activeTab === "today" && (
          <TodayTab
            plan={snapshot.plan}
            today={today}
            onGoRoutine={() => setActiveTab("routine")}
            onGoAgent={goAgentAndFocus}
          />
        )}

        {activeTab === "routine" && (
          <RoutineTab
            plan={snapshot.plan}
            today={today}
            busy={thinking}
            onGoAgent={goAgentAndFocus}
            onChangeRequest={goAgentAndFocus}
            onModeChange={(mode) => void handleModeChange(mode)}
          />
        )}

        {activeTab === "library" && (
          <LibraryTab
            snapshot={snapshot}
            onOpenTopicsModal={() => setModal("topics")}
            onLoadSample={() => void handleLoadSample()}
            busy={thinking}
          />
        )}

        {activeTab === "settings" && (
          <SettingsTab
            snapshot={snapshot}
            aiSettings={aiSettings}
            storageVersion={storageVersion}
            storageKind={storage?.kind ?? "web-sqlite-opfs"}
            theme={theme}
            onKeyConnected={handleKeyConnected}
            onModelChange={handleModelChange}
            onDeepModelChange={handleDeepModelChange}
            onRefreshModels={handleRefreshModels}
            onThemeChange={handleThemeChange}
            onClearAllData={handleClearAllData}
          />
        )}
      </main>

      {modal === "topics" && (
        <TopicsModal
          initialTopics={snapshot.topics}
          onClose={() => setModal(null)}
          onSave={(topics) => void handleSaveTopics(topics)}
        />
      )}
      {modal === "examDate" && (
        <ExamDateModal
          initialDate={snapshot.profile.examDate}
          today={today}
          onClose={() => setModal(null)}
          onSave={(date) => void handleExamDateSave(date)}
        />
      )}
    </div>
  );
}

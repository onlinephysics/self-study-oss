import { useEffect, useMemo, useRef, useState, type KeyboardEvent } from "react";
import type { AiSettings, AppSnapshot, ChatMessage, PaceMode } from "../core/types";
import { formatShortDate, todayISO, toBanglaDigits } from "../lib/date";
import { AiKeyForm } from "./AiKeyForm";
import { Icon } from "./Icon";
import { Logo } from "./Logo";
import { PlanCard } from "./PlanCard";

interface Props {
  snapshot: AppSnapshot;
  aiSettings: AiSettings;
  mockMode: boolean;
  thinking: boolean;
  pendingUserText: string | null;
  engineReady: boolean;
  focusTick: number;
  quotaNotice?: string | null;
  disabledPlaceholder?: string;
  onSend: (text: string) => void;
  onOpenTopicsModal: () => void;
  onOpenExamDateModal: () => void;
  onLoadSample: () => void;
  onOpenRoutine: () => void;
  onOpenLibrary: () => void;
  onModeChange: (mode: PaceMode) => void;
  onKeyConnected: (settings: AiSettings) => void;
}

function TopicsSummaryCard({
  count,
  subjects,
  onOpenLibrary,
}: {
  count: number;
  subjects: string[];
  onOpenLibrary: () => void;
}) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-hairline bg-surface px-3.5 py-3">
      <div className="flex min-w-0 items-start gap-2.5">
        <span className="mt-0.5 text-ink-secondary">
          <Icon name="menu_book" size={16} />
        </span>
        <div className="min-w-0">
          <p className="text-[13px] font-medium text-ink">{toBanglaDigits(count)}টা টপিক যোগ আছে</p>
          <p className="mt-0.5 truncate text-[11.5px] text-ink-secondary">{subjects.join(" · ")}</p>
        </div>
      </div>
      <button
        type="button"
        onClick={onOpenLibrary}
        className="inline-flex shrink-0 items-center gap-1.5 rounded-md border border-hairline bg-canvas px-3 py-1.5 text-[12px] font-medium text-ink hover:border-strong hover:bg-surface-hover"
      >
        লাইব্রেরিতে দেখো
        <Icon name="arrow_forward" size={13} />
      </button>
    </div>
  );
}

export function AgentTab({
  snapshot,
  aiSettings,
  mockMode,
  thinking,
  pendingUserText,
  engineReady,
  focusTick,
  quotaNotice,
  disabledPlaceholder,
  onSend,
  onOpenTopicsModal,
  onOpenExamDateModal,
  onLoadSample,
  onOpenRoutine,
  onOpenLibrary,
  onModeChange,
  onKeyConnected,
}: Props) {
  const [text, setText] = useState("");
  const scrollRef = useRef<HTMLDivElement>(null);
  const bottomRef = useRef<HTMLDivElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const today = todayISO();

  const lastPlanCardMessageId = useMemo(() => {
    for (let i = snapshot.messages.length - 1; i >= 0; i--) {
      const message = snapshot.messages[i];
      if (message.card?.type === "plan") return message.id;
    }
    return null;
  }, [snapshot.messages]);

  useEffect(() => {
    if (focusTick > 0) textareaRef.current?.focus();
  }, [focusTick]);

  useEffect(() => {
    if (snapshot.messages.length > 1 || thinking || pendingUserText) {
      bottomRef.current?.scrollIntoView({ block: "end" });
    }
  }, [snapshot.messages.length, thinking, pendingUserText]);

  const inputEnabled = engineReady || mockMode;
  const canSend = inputEnabled && !thinking && text.trim().length > 0;

  function submit() {
    const trimmed = text.trim();
    if (!trimmed || !canSend) return;
    setText("");
    onSend(trimmed);
    if (textareaRef.current) textareaRef.current.style.height = "auto";
  }

  function handleKeyDown(event: KeyboardEvent<HTMLTextAreaElement>) {
    if (event.key === "Enter" && !event.shiftKey && !event.nativeEvent.isComposing) {
      event.preventDefault();
      submit();
    }
  }

  function renderMessage(message: ChatMessage) {
    if (message.role === "user") {
      return (
        <div key={message.id} className="flex justify-end">
          <div className="chat-text max-w-[88%] rounded-2xl rounded-tr-md bg-ink-primary-bg px-4 py-2.5 text-ink-primary-text sm:max-w-[78%]">
            {message.text}
          </div>
        </div>
      );
    }

    const isLatestPlanCard = message.id === lastPlanCardMessageId && snapshot.plan !== null;
    const planForCard = isLatestPlanCard && message.card?.type === "plan" ? snapshot.plan : null;

    return (
      <div key={message.id} className="gentle-rise flex items-start gap-2.5">
        <span className="mt-0.5 inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-md border border-hairline bg-surface text-ink">
          <Logo size={16} />
        </span>
        <div className="min-w-0 max-w-[92%] flex-1 sm:max-w-[88%]">
          <div className="chat-text inline-block rounded-2xl rounded-tl-md border border-hairline bg-surface px-4 py-3 text-ink">
            {message.text}
          </div>
          {planForCard && (
            <div className="mt-2.5">
              <PlanCard
                plan={planForCard}
                today={today}
                onOpenRoutine={onOpenRoutine}
                onChangeRequest={() => textareaRef.current?.focus()}
                onModeChange={onModeChange}
                busy={thinking}
              />
            </div>
          )}
          {message.card?.type === "topics" && (
            <div className="mt-2.5">
              <TopicsSummaryCard
                count={message.card.count}
                subjects={message.card.subjects}
                onOpenLibrary={onOpenLibrary}
              />
            </div>
          )}
        </div>
      </div>
    );
  }

  const examDate = snapshot.profile.examDate;

  return (
    <div className="mx-auto max-w-3xl">
      <div className="agent-shell flex flex-col overflow-hidden rounded-xl border border-strong bg-canvas">
        {/* Agent chat header */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-hairline bg-surface px-4 py-2.5">
          <div className="flex items-center gap-2.5">
            <span className="inline-flex h-7 w-7 items-center justify-center rounded-md border border-strong bg-canvas text-ink">
              <Icon name="message" size={15} />
            </span>
            <div>
              <p className="text-[13.5px] leading-tight font-semibold text-ink">এজেন্ট</p>
              <p className="text-[11px] leading-tight text-ink-secondary">
                একটাই কথা, একটাই চ্যাট — এখানেই রুটিন বানাও, বদলাও, সব।
              </p>
            </div>
          </div>
          <span className="inline-flex items-center gap-1.5 rounded-full border border-hairline bg-canvas px-2.5 py-1 font-mono text-[10.5px] text-ink-secondary">
            <span
              className={`h-1.5 w-1.5 rounded-full ${thinking ? "bg-status-pending" : "bg-status-mastered"}`}
              aria-hidden="true"
            />
            {thinking ? "ভাবছে…" : "এক চ্যাট"}
          </span>
        </div>

        {/* Chat scroll area */}
        <div ref={scrollRef} className="chat-scroll flex-1 overflow-y-auto px-3.5 py-4 sm:px-5" role="log" aria-live="polite">
          <div className="space-y-4">
            {mockMode && (
              <div className="flex items-start gap-2 rounded-lg border border-status-pending/30 bg-status-pending/10 px-3 py-2.5 text-[12px] leading-relaxed text-ink-secondary">
                <Icon name="info" size={14} className="mt-0.5 shrink-0 text-ink" />
                <span>
                  ডেমো মোড (কী ছাড়া পরীক্ষা) — উত্তরগুলো স্থানীয় নিয়মভিত্তিক। আসল এজেন্টের জন্য সেটিংসে Google AI
                  Studio কী যুক্ত করো।
                </span>
              </div>
            )}

            {quotaNotice && (
              <div className="flex items-start gap-2 rounded-lg border border-status-pending/30 bg-status-pending/10 px-3 py-2.5 text-[12px] leading-relaxed text-ink-secondary">
                <Icon name="info" size={14} className="mt-0.5 shrink-0 text-ink" />
                <span>{quotaNotice}</span>
              </div>
            )}

            {!mockMode && !aiSettings.apiKey && (
              <AiKeyForm
                settings={aiSettings}
                variant="first-run"
                onConnected={onKeyConnected}
              />
            )}

            {snapshot.messages.map(renderMessage)}

            {pendingUserText && (
              <div className="flex justify-end">
                <div className="chat-text max-w-[88%] rounded-2xl rounded-tr-md bg-ink-primary-bg px-4 py-2.5 text-ink-primary-text sm:max-w-[78%]">
                  {pendingUserText}
                </div>
              </div>
            )}

            {thinking && (
              <div className="flex items-start gap-2.5">
                <span className="mt-0.5 inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-md border border-hairline bg-surface text-ink">
                  <Logo size={16} />
                </span>
                <div
                  className="inline-flex items-center gap-2 rounded-2xl rounded-tl-md border border-hairline bg-surface px-4 py-3"
                  role="status"
                  aria-label="সঙ্গী ভাবছে"
                >
                  <span className="inline-flex items-center gap-1">
                    <span className="typing-dot h-1.5 w-1.5 rounded-full bg-ink-secondary" />
                    <span className="typing-dot h-1.5 w-1.5 rounded-full bg-ink-secondary" />
                    <span className="typing-dot h-1.5 w-1.5 rounded-full bg-ink-secondary" />
                  </span>
                  <span className="text-[12.5px] text-ink-secondary">একটু ভাবছি…</span>
                </div>
              </div>
            )}

            <div ref={bottomRef} />
          </div>
        </div>

        {/* Quick actions + composer */}
        <div className="border-t border-hairline bg-surface px-3.5 pt-2.5 pb-3 sm:px-5">
          <div className="mb-2.5 flex gap-1.5 overflow-x-auto pb-0.5">
            <button
              type="button"
              disabled={thinking}
              onClick={onOpenTopicsModal}
              className="inline-flex shrink-0 items-center gap-1.5 rounded-full border border-hairline bg-canvas px-3 py-1.5 text-[12px] font-medium text-ink-secondary transition-colors duration-100 hover:border-strong hover:text-ink disabled:opacity-60"
            >
              <Icon name="menu_book" size={13} />
              টপিক লিস্ট
            </button>
            {snapshot.topics.length === 0 && (
              <button
                type="button"
                disabled={thinking}
                onClick={onLoadSample}
                className="inline-flex shrink-0 items-center gap-1.5 rounded-full border border-hairline bg-canvas px-3 py-1.5 text-[12px] font-medium text-ink-secondary transition-colors duration-100 hover:border-strong hover:text-ink disabled:opacity-60"
              >
                <Icon name="auto_awesome" size={13} />
                নমুনা দিয়ে শুরু করো
              </button>
            )}
            <button
              type="button"
              disabled={thinking}
              onClick={onOpenExamDateModal}
              className="inline-flex shrink-0 items-center gap-1.5 rounded-full border border-hairline bg-canvas px-3 py-1.5 text-[12px] font-medium text-ink-secondary transition-colors duration-100 hover:border-strong hover:text-ink disabled:opacity-60"
            >
              <Icon name="calendar" size={13} />
              {examDate ? `পরীক্ষা · ${formatShortDate(examDate)}` : "পরীক্ষার তারিখ"}
            </button>
            {snapshot.plan && (
              <button
                type="button"
                disabled={thinking}
                onClick={onOpenRoutine}
                className="inline-flex shrink-0 items-center gap-1.5 rounded-full border border-hairline bg-canvas px-3 py-1.5 text-[12px] font-medium text-ink-secondary transition-colors duration-100 hover:border-strong hover:text-ink disabled:opacity-60"
              >
                <Icon name="route" size={13} />
                রুটিন দেখো
              </button>
            )}
          </div>

          <div className="flex items-end gap-2">
            <label htmlFor="agent-composer" className="sr-only">
              এজেন্টকে বার্তা লেখো
            </label>
            <textarea
              id="agent-composer"
              ref={textareaRef}
              value={text}
              onChange={(e) => {
                setText(e.target.value);
                e.target.style.height = "auto";
                e.target.style.height = `${Math.min(132, e.target.scrollHeight)}px`;
              }}
              onKeyDown={handleKeyDown}
              rows={1}
              disabled={!inputEnabled || thinking}
              placeholder={
                !inputEnabled
                  ? (disabledPlaceholder ?? "আগে কী যুক্ত করো…")
                  : thinking
                    ? "সঙ্গী ভাবছে…"
                    : "যা মনে আসে বলো…"
              }
              className="max-h-[132px] min-h-[46px] flex-1 resize-none rounded-xl border border-hairline bg-canvas px-3.5 py-3 text-[14.5px] leading-relaxed text-ink placeholder:text-ink-muted focus:border-strong focus:outline-none disabled:cursor-not-allowed disabled:opacity-70"
            />
            <button
              type="button"
              onClick={submit}
              disabled={!canSend}
              aria-label="বার্তা পাঠাও"
              className="inline-flex h-[46px] w-[46px] shrink-0 items-center justify-center rounded-xl border border-transparent bg-ink-primary-bg text-ink-primary-text transition-colors duration-100 hover:bg-ink-primary-hover active:scale-[0.985] disabled:cursor-not-allowed disabled:opacity-40"
            >
              <Icon name="send" size={17} />
            </button>
          </div>
          <p className="mt-2 flex flex-wrap items-center justify-between gap-x-3 gap-y-1 text-[11px] leading-relaxed text-ink-muted">
            <span>ঘড়ির বাঁধন নেই, দোষারোপ নেই — যেমন: “আজ আমার জ্বর”।</span>
            <span className="inline-flex items-center gap-1">
              <Icon name="lock" size={11} />
              সব কথা তোমার ডিভাইসেই থাকে
            </span>
          </p>
        </div>
      </div>
    </div>
  );
}

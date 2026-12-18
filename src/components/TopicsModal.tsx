import { useEffect, useMemo, useRef, useState } from "react";
import type { Topic } from "../core/types";
import { parseTopicLines, topicsToText } from "../core/parsing/topicParser";
import { SAMPLE_HSC_TOPICS_TEXT, SAMPLE_SSC_TOPICS_TEXT } from "../core/samples/sampleTopics";
import { toBanglaDigits } from "../lib/date";
import { Icon } from "./Icon";

interface Props {
  initialTopics: Topic[];
  onClose: () => void;
  onSave: (topics: Topic[]) => void;
}

export function TopicsModal({ initialTopics, onClose, onSave }: Props) {
  const [text, setText] = useState(() => (initialTopics.length ? topicsToText(initialTopics) : ""));
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    textareaRef.current?.focus();
    function onKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") onClose();
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [onClose]);

  const parsed = useMemo(() => parseTopicLines(text, "edited"), [text]);
  const subjects = useMemo(() => [...new Set(parsed.topics.map((t) => t.subject))], [parsed.topics]);

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4"
      style={{ background: "var(--overlay)" }}
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="topics-modal-title"
        className="gentle-rise flex max-h-[92dvh] w-full max-w-2xl flex-col rounded-xl border border-strong bg-canvas"
      >
        <div className="flex items-start justify-between gap-3 border-b border-hairline px-4 py-3.5 sm:px-5">
          <div>
            <h2 id="topics-modal-title" className="text-[16px] font-semibold tracking-tight text-ink">
              তোমার টপিক লিস্ট
            </h2>
            <p className="mt-1 text-[12px] leading-relaxed text-ink-secondary">
              প্রতি লাইনে একটা টপিক: <span className="font-mono text-[11px]">বিষয় | অধ্যায় | টপিক | কঠিনতা</span>{" "}
              (কঠিনতা ১ সহজ, ২ মাঝারি, ৩ কঠিন — না দিলে ২ ধরা হবে)।
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="বন্ধ করো"
            className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-md border border-hairline bg-surface text-ink-secondary hover:border-strong hover:text-ink"
          >
            <Icon name="x" size={16} />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto px-4 py-4 sm:px-5">
          <label htmlFor="topics-textarea" className="sr-only">
            টপিক লিস্ট
          </label>
          <textarea
            id="topics-textarea"
            ref={textareaRef}
            value={text}
            onChange={(e) => setText(e.target.value)}
            rows={12}
            spellCheck={false}
            placeholder={"পদার্থবিজ্ঞান ১ম পত্র | অধ্যায় ১ · ভৌত জগৎ | মাত্রা ও একক | 1\nরসায়ন ১ম পত্র | অধ্যায় ২ · ইলেকট্রন বিন্যাস | হুন্ডের নীতি | 2"}
            className="min-h-[240px] w-full rounded-lg border border-hairline bg-surface p-3 text-[13.5px] leading-[1.9] text-ink placeholder:text-ink-muted focus:border-strong focus:outline-none"
          />

          <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap gap-1.5">
              <button
                type="button"
                onClick={() => setText(SAMPLE_HSC_TOPICS_TEXT)}
                className="rounded-md border border-hairline bg-surface px-2.5 py-1.5 text-[12px] font-medium text-ink-secondary hover:border-strong hover:text-ink"
              >
                নমুনা HSC বসাও
              </button>
              <button
                type="button"
                onClick={() => setText(SAMPLE_SSC_TOPICS_TEXT)}
                className="rounded-md border border-hairline bg-surface px-2.5 py-1.5 text-[12px] font-medium text-ink-secondary hover:border-strong hover:text-ink"
              >
                নমুনা SSC বসাও
              </button>
              {text && (
                <button
                  type="button"
                  onClick={() => setText("")}
                  className="rounded-md px-2.5 py-1.5 text-[12px] font-medium text-ink-muted hover:text-ink"
                >
                  সব মুছো
                </button>
              )}
            </div>
            <p className="font-mono text-[11px] text-ink-secondary" aria-live="polite">
              {toBanglaDigits(parsed.topics.length)}টা টপিক · {toBanglaDigits(subjects.length)}টা বিষয়
            </p>
          </div>

          {parsed.errors.length > 0 && (
            <div className="mt-3 rounded-md border border-status-pending/30 bg-status-pending/10 p-2.5 text-[12px] leading-relaxed text-ink-secondary">
              {parsed.errors.slice(0, 5).map((err) => (
                <p key={err}>{err}</p>
              ))}
            </div>
          )}
        </div>

        <div className="flex flex-wrap items-center justify-end gap-2 border-t border-hairline px-4 py-3 sm:px-5">
          <button
            type="button"
            onClick={onClose}
            className="rounded-md border border-hairline bg-surface px-3.5 py-2 text-[13px] font-medium text-ink transition-colors duration-100 hover:border-strong hover:bg-surface-hover"
          >
            বাতিল
          </button>
          <button
            type="button"
            disabled={parsed.topics.length === 0}
            onClick={() => onSave(parsed.topics)}
            className="inline-flex items-center gap-1.5 rounded-md border border-transparent bg-ink-primary-bg px-4 py-2 text-[13px] font-medium text-ink-primary-text transition-colors duration-100 hover:bg-ink-primary-hover active:scale-[0.985] disabled:cursor-not-allowed disabled:opacity-50"
          >
            <Icon name="check" size={15} />
            টপিক সেভ করো
          </button>
        </div>
      </div>
    </div>
  );
}

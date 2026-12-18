import { useEffect, useMemo, useRef, useState } from "react";
import { addDaysISO, diffDaysISO, formatWeekdayDate, isValidISODate, toBanglaDigits } from "../lib/date";
import { Icon } from "./Icon";

interface Props {
  initialDate?: string;
  today: string;
  onClose: () => void;
  onSave: (dateISO: string) => void;
}

export function ExamDateModal({ initialDate, today, onClose, onSave }: Props) {
  const [date, setDate] = useState(initialDate ?? "");
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    inputRef.current?.focus();
    function onKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") onClose();
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [onClose]);

  const minDate = useMemo(() => addDaysISO(today, 1), [today]);
  const valid = isValidISODate(date);
  const daysLeft = valid ? diffDaysISO(today, date) : NaN;
  const tooEarly = valid && daysLeft <= 0;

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
        aria-labelledby="exam-date-title"
        className="gentle-rise w-full max-w-md rounded-xl border border-strong bg-canvas p-4 sm:p-5"
      >
        <div className="flex items-start justify-between gap-3">
          <div>
            <h2 id="exam-date-title" className="text-[16px] font-semibold tracking-tight text-ink">
              পরীক্ষার তারিখ
            </h2>
            <p className="mt-1 text-[12.5px] leading-relaxed text-ink-secondary">
              কবে পরীক্ষা? এই তারিখের আগেই সব টপিক শেষ করে রিভিশনের সময় রাখার চেষ্টা করব — ঘড়ির কোনো বাধ্যবাধকতা নেই।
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

        <div className="mt-4">
          <label htmlFor="exam-date-input" className="block text-[12px] font-medium text-ink-secondary">
            তারিখ বেছে নাও
          </label>
          <input
            id="exam-date-input"
            ref={inputRef}
            type="date"
            min={minDate}
            value={date}
            onChange={(e) => setDate(e.target.value)}
            className="mt-1.5 w-full rounded-md border border-hairline bg-surface px-3 py-2.5 text-[14px] text-ink focus:border-strong focus:outline-none"
          />

          <div className="mt-3 flex flex-wrap gap-1.5">
            {[30, 60, 90].map((offset) => (
              <button
                key={offset}
                type="button"
                onClick={() => setDate(addDaysISO(today, offset))}
                className="rounded-md border border-hairline bg-surface px-2.5 py-1.5 text-[12px] font-medium text-ink-secondary hover:border-strong hover:text-ink"
              >
                {toBanglaDigits(offset)} দিন পর
              </button>
            ))}
          </div>

          {valid && !tooEarly && (
            <p className="mt-3 rounded-md border border-hairline bg-surface p-2.5 text-[12.5px] text-ink-secondary">
              <span className="font-medium text-ink">{formatWeekdayDate(date, false)}</span> — আজ থেকে{" "}
              {toBanglaDigits(daysLeft)} দিন বাকি।
            </p>
          )}
          {tooEarly && (
            <p className="mt-3 rounded-md border border-status-pending/30 bg-status-pending/10 p-2.5 text-[12.5px] text-ink-secondary">
              আজ বা তার আগের তারিখ দিলে রুটিন সাজানো যাবে না — একটু ভবিষ্যতের তারিখ বেছে নাও।
            </p>
          )}
        </div>

        <div className="mt-4 flex items-center justify-end gap-2">
          <button
            type="button"
            onClick={onClose}
            className="rounded-md border border-hairline bg-surface px-3.5 py-2 text-[13px] font-medium text-ink hover:border-strong hover:bg-surface-hover"
          >
            বাতিল
          </button>
          <button
            type="button"
            disabled={!valid || tooEarly}
            onClick={() => onSave(date)}
            className="inline-flex items-center gap-1.5 rounded-md border border-transparent bg-ink-primary-bg px-4 py-2 text-[13px] font-medium text-ink-primary-text transition-colors duration-100 hover:bg-ink-primary-hover active:scale-[0.985] disabled:cursor-not-allowed disabled:opacity-50"
          >
            <Icon name="check" size={15} />
            তারিখ সেভ করো
          </button>
        </div>
      </div>
    </div>
  );
}

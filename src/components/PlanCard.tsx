import { BN_WEEKDAYS, diffDaysISO, formatShortDate, formatWeekdayDate, toBanglaDigits } from "../lib/date";
import { PACE_MODE_LABELS } from "../core/scheduler/routineEngine";
import type { PaceMode, RoutinePlan } from "../core/types";
import { Icon } from "./Icon";

interface Props {
  plan: RoutinePlan;
  today: string;
  onOpenRoutine?: () => void;
  onChangeRequest?: () => void;
  onModeChange?: (mode: PaceMode) => void;
  busy?: boolean;
  hideOpenRoutine?: boolean;
  variant?: "chat" | "page";
}

const MODES: PaceMode[] = ["balanced", "intensive", "catch_up"];

export function PlanCard({
  plan,
  today,
  onOpenRoutine,
  onChangeRequest,
  onModeChange,
  busy = false,
  hideOpenRoutine = false,
  variant = "chat",
}: Props) {
  const daysLeft = Math.max(0, diffDaysISO(today, plan.examDate));
  const studyDays = Math.max(1, plan.learningDays + plan.revisionDays);
  const learningPct = Math.round((plan.learningDays / studyDays) * 100);
  const revisionPct = 100 - learningPct;

  return (
    <section
      className={`rounded-xl border border-strong bg-surface ${variant === "chat" ? "p-4 sm:p-5" : "p-4 sm:p-6"}`}
      aria-label="রুটিনের সারসংক্ষেপ"
    >
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <p className="inline-flex items-center gap-1.5 font-mono text-[10.5px] font-medium tracking-wide text-ink-secondary uppercase">
            <Icon name="auto_awesome" size={13} />
            {variant === "chat" ? "তোমার রুটিন প্রস্তুত" : "রুটিনের সারসংক্ষেপ"}
          </p>
          <h3 className="mt-1.5 text-[17px] leading-snug font-semibold tracking-tight text-ink sm:text-lg">
            পরীক্ষা {formatWeekdayDate(plan.examDate, false)} · বাকি {toBanglaDigits(daysLeft)} দিন
          </h3>
        </div>
        <span className="rounded-full border border-hairline bg-canvas px-2.5 py-1 text-[11px] font-medium text-ink-secondary">
          {PACE_MODE_LABELS[plan.mode]} মোড
        </span>
      </div>

      <div className="mt-4 grid grid-cols-2 gap-2.5 sm:grid-cols-4">
        <div className="rounded-lg border border-hairline bg-canvas p-3">
          <p className="text-[11.5px] text-ink-secondary">মোট টপিক</p>
          <p className="mt-1 text-[19px] leading-none font-semibold text-ink">
            {toBanglaDigits(plan.totalTopics)}
          </p>
        </div>
        <div className="rounded-lg border border-hairline bg-canvas p-3">
          <p className="text-[11.5px] text-ink-secondary">নতুন শেখার দিন</p>
          <p className="mt-1 text-[19px] leading-none font-semibold text-ink">
            {toBanglaDigits(plan.learningDays)}
          </p>
        </div>
        <div className="rounded-lg border border-hairline bg-canvas p-3">
          <p className="text-[11.5px] text-ink-secondary">রিভিশন রানওয়ে</p>
          <p className="mt-1 text-[19px] leading-none font-semibold text-ink">
            {toBanglaDigits(plan.revisionDays)}{" "}
            <span className="text-[12px] font-normal text-ink-secondary">দিন</span>
          </p>
        </div>
        <div className="rounded-lg border border-hairline bg-canvas p-3">
          <p className="text-[11.5px] text-ink-secondary">দিনে গড়ে</p>
          <p className="mt-1 text-[19px] leading-none font-semibold text-ink">
            ~{toBanglaDigits(plan.avgNewPerDay)}
            <span className="text-[12px] font-normal text-ink-secondary"> টপিক</span>
          </p>
        </div>
      </div>

      <div className="mt-4">
        <div className="flex h-2 w-full overflow-hidden rounded-full border border-hairline bg-canvas">
          <div className="h-full bg-strong" style={{ width: `${learningPct}%` }} />
          <div className="h-full bg-ink-primary-bg" style={{ width: `${revisionPct}%` }} />
        </div>
        <div className="mt-2 flex flex-wrap items-center justify-between gap-x-4 gap-y-1 text-[11.5px] text-ink-secondary">
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2 w-2 rounded-full bg-strong" aria-hidden="true" />
            নতুন শেখা · {toBanglaDigits(plan.learningDays)} দিন (শেষ {formatShortDate(plan.learningEndDate)})
          </span>
          {plan.revisionDays > 0 && plan.revisionStartDate && (
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2 w-2 rounded-full bg-ink-primary-bg" aria-hidden="true" />
              রিভিশন রানওয়ে · {toBanglaDigits(plan.revisionDays)} দিন{plan.revisionPasses > 1 ? " (দুই বার)" : ""} (
              {formatShortDate(plan.revisionStartDate)} থেকে)
            </span>
          )}
        </div>
      </div>

      {onModeChange && (
        <div className="mt-4 flex flex-wrap items-center justify-between gap-2">
          <p className="text-[11.5px] text-ink-secondary">গতি বদলাতে চাইলে:</p>
          <div className="flex flex-wrap gap-1.5" role="group" aria-label="রুটিনের গতি">
            {MODES.map((mode) => {
              const active = plan.mode === mode;
              return (
                <button
                  key={mode}
                  type="button"
                  disabled={busy}
                  aria-pressed={active}
                  onClick={() => {
                    if (!active) onModeChange(mode);
                  }}
                  className={`rounded-md border px-3 py-1.5 text-[12px] font-medium transition-colors duration-100 active:scale-[0.985] disabled:opacity-60 ${
                    active
                      ? "border-strong bg-surface-hover text-ink"
                      : "border-hairline bg-canvas text-ink-secondary hover:border-strong hover:text-ink"
                  }`}
                >
                  {PACE_MODE_LABELS[mode]}
                </button>
              );
            })}
          </div>
        </div>
      )}

      {(plan.weeklyOffDays.length > 0 || plan.anchors.length > 0) && (
        <div className="mt-3 flex flex-wrap gap-1.5">
          {plan.weeklyOffDays.map((d) => (
            <span
              key={`off-${d}`}
              className="inline-flex items-center gap-1.5 rounded-full border border-hairline bg-canvas px-2.5 py-1 text-[11.5px] text-ink-secondary"
            >
              বিশ্রাম · {BN_WEEKDAYS[d]}
            </span>
          ))}
          {plan.anchors.slice(0, 4).map((anchor) => (
            <span
              key={anchor.date}
              className="inline-flex items-center gap-1.5 rounded-full border border-hairline bg-canvas px-2.5 py-1 text-[11.5px] text-ink-secondary"
            >
              সুরক্ষিত · {formatShortDate(anchor.date)} {anchor.label}
            </span>
          ))}
          {plan.anchors.length > 4 && (
            <span className="inline-flex items-center rounded-full border border-hairline bg-canvas px-2.5 py-1 text-[11.5px] text-ink-secondary">
              +{toBanglaDigits(plan.anchors.length - 4)}টা
            </span>
          )}
        </div>
      )}

      {plan.warnings.length > 0 && (
        <div className="mt-3 flex items-start gap-2 rounded-lg border border-status-pending/30 bg-status-pending/10 p-3 text-[12.5px] leading-relaxed text-ink-secondary">
          <Icon name="info" size={15} className="mt-0.5 shrink-0 text-ink" />
          <div className="space-y-1">
            {plan.warnings.map((warning) => (
              <p key={warning}>{warning}</p>
            ))}
          </div>
        </div>
      )}

      {(onOpenRoutine || onChangeRequest) && (
        <div className="mt-4 flex flex-wrap items-center gap-2">
          {!hideOpenRoutine && onOpenRoutine && (
            <button
              type="button"
              onClick={onOpenRoutine}
              className="inline-flex items-center gap-1.5 rounded-md border border-transparent bg-ink-primary-bg px-3.5 py-2 text-[12.5px] font-medium text-ink-primary-text transition-colors duration-100 hover:bg-ink-primary-hover active:scale-[0.985]"
            >
              <Icon name="route" size={14} />
              পুরো রুটিন দেখো
            </button>
          )}
          {onChangeRequest && (
            <button
              type="button"
              onClick={onChangeRequest}
              className="inline-flex items-center gap-1.5 rounded-md border border-hairline bg-canvas px-3.5 py-2 text-[12.5px] font-medium text-ink transition-colors duration-100 hover:border-strong hover:bg-surface-hover active:scale-[0.985]"
            >
              <Icon name="message" size={14} />
              পরিবর্তন চাই
            </button>
          )}
        </div>
      )}
    </section>
  );
}

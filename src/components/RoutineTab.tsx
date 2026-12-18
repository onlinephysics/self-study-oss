import { BN_WEEKDAYS_SHORT, formatShortDate, toBanglaDigits, weekdayOfISO } from "../lib/date";
import { PACE_MODE_LABELS } from "../core/scheduler/routineEngine";
import type { PaceMode, RoutineDay, RoutinePlan, TopicDifficulty } from "../core/types";
import { Icon } from "./Icon";
import { PlanCard } from "./PlanCard";

interface Props {
  plan: RoutinePlan | null;
  today: string;
  busy: boolean;
  onGoAgent: () => void;
  onChangeRequest: () => void;
  onModeChange: (mode: PaceMode) => void;
}

function difficultyDotClass(difficulty: TopicDifficulty): string {
  if (difficulty === 3) return "bg-status-pending";
  if (difficulty === 1) return "bg-status-mastered";
  return "bg-status-new";
}

function difficultyLabel(difficulty: TopicDifficulty): string {
  if (difficulty === 3) return "কঠিন";
  if (difficulty === 1) return "সহজ";
  return "মাঝারি";
}

function KindBadge({ day }: { day: RoutineDay }) {
  const map: Record<RoutineDay["kind"], string> = {
    learning: "নতুন শেখা",
    revision: "রিভিশন রানওয়ে",
    buffer: "হালকা বাফার",
    off: "বিশ্রাম",
    anchor: "সুরক্ষিত দিন",
  };
  return (
    <span className="inline-flex shrink-0 items-center rounded-full border border-hairline bg-canvas px-2.5 py-0.5 text-[11px] font-medium text-ink-secondary">
      {map[day.kind]}
    </span>
  );
}

function DayCard({ day, isToday }: { day: RoutineDay; isToday: boolean }) {
  const weekday = BN_WEEKDAYS_SHORT[weekdayOfISO(day.date)] ?? "";
  const dateText = `${weekday}, ${formatShortDate(day.date)}`;

  return (
    <article
      className={`rounded-lg border p-3.5 sm:p-4 ${
        isToday ? "border-strong bg-canvas" : day.kind === "learning" ? "border-hairline bg-canvas" : "border-hairline bg-surface"
      }`}
      aria-label={`${dateText} — ${day.kind}`}
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <h3 className="text-[13px] font-medium text-ink">{dateText}</h3>
          {isToday && (
            <span className="inline-flex items-center gap-1 rounded-full border border-strong bg-ink-primary-bg px-2 py-0.5 text-[10.5px] font-medium text-ink-primary-text">
              আজ
            </span>
          )}
        </div>
        <KindBadge day={day} />
      </div>

      {day.kind === "off" && (
        <p className="mt-2 text-[12.5px] leading-relaxed text-ink-secondary">
          আজ কোনো পড়া নেই — বিশ্রাম নাও, রুটিন নিজে সামলে নেবে।
        </p>
      )}

      {day.kind === "anchor" && (
        <p className="mt-2 text-[12.5px] leading-relaxed text-ink-secondary">
          <span className="font-medium text-ink">{day.label || "সংরক্ষিত দিন"}</span> — এই দিনটা তোমার, রুটিন কোনো টপিক
          চাপায়নি।
        </p>
      )}

      {day.kind === "buffer" && (
        <p className="mt-2 text-[12.5px] leading-relaxed text-ink-secondary">
          হালকা বাফার — নতুন টপিক নেই, একটু শ্বাস নেওয়ার বা আগের কিছু ঝালিয়ে নেওয়ার দিন।
        </p>
      )}

      {day.newTopics.length > 0 && (
        <ul className="mt-2.5 space-y-2 border-t border-hairline pt-2.5">
          {day.newTopics.map((topic, index) => (
            <li key={`${topic.topicId}-${index}`} className="flex items-start gap-2.5">
              <span
                className={`mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full ${difficultyDotClass(topic.difficulty)}`}
                title={difficultyLabel(topic.difficulty)}
                aria-label={difficultyLabel(topic.difficulty)}
              />
              <div className="min-w-0">
                <p className="text-[13.5px] leading-snug font-medium text-ink">{topic.title}</p>
                <p className="mt-0.5 text-[11px] leading-snug text-ink-secondary">
                  {topic.subject}
                  {topic.chapter ? ` · ${topic.chapter}` : ""}
                </p>
              </div>
            </li>
          ))}
        </ul>
      )}

      {day.revisionTopics.length > 0 && (
        <div className="mt-2.5 border-t border-hairline pt-2.5">
          <p className="text-[11.5px] text-ink-secondary">
            {toBanglaDigits(day.revisionTopics.length)}টা টপিক ঝালিয়ে নাও
            {day.revisionTopics.length > 1 ? " — একটার পর একটা, তাড়াহুড়ো নেই।" : "।"}
          </p>
          <ul className="mt-2 grid gap-x-4 gap-y-1.5 sm:grid-cols-2">
            {day.revisionTopics.map((topic, index) => (
              <li key={`${topic.topicId}-${index}`} className="flex items-start gap-2">
                <span className={`mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full ${difficultyDotClass(topic.difficulty)}`} aria-hidden="true" />
                <span className="min-w-0 text-[12.5px] leading-snug text-ink">
                  {topic.title}
                  <span className="block text-[10.5px] text-ink-muted">{topic.subject}</span>
                </span>
              </li>
            ))}
          </ul>
        </div>
      )}
    </article>
  );
}

function chunkDays(days: RoutineDay[], size = 7): RoutineDay[][] {
  const chunks: RoutineDay[][] = [];
  for (let i = 0; i < days.length; i += size) chunks.push(days.slice(i, i + size));
  return chunks;
}

export function RoutineTab({ plan, today, busy, onGoAgent, onChangeRequest, onModeChange }: Props) {
  if (!plan) {
    return (
      <div className="mx-auto max-w-3xl">
        <div className="rounded-xl border border-hairline bg-surface p-8 text-center sm:p-12">
          <span className="inline-flex h-11 w-11 items-center justify-center rounded-lg border border-strong bg-canvas text-ink">
            <Icon name="route" size={22} />
          </span>
          <h1 className="mt-4 text-xl font-semibold tracking-tight text-ink sm:text-2xl">এখনো কোনো রুটিন নেই</h1>
          <p className="mx-auto mt-2 max-w-[52ch] text-[14px] leading-relaxed text-ink-secondary">
            এজেন্টের সঙ্গে কথা বলে তোমার টপিক আর পরীক্ষার তারিখ থেকে একটা শান্ত, টপিকভিত্তিক রুটিন বানাও — ঘড়ির কোনো
            বাঁধন ছাড়া।
          </p>
          <button
            type="button"
            onClick={onGoAgent}
            className="mt-5 inline-flex items-center gap-1.5 rounded-md border border-transparent bg-ink-primary-bg px-4 py-2.5 text-[13px] font-medium text-ink-primary-text transition-colors duration-100 hover:bg-ink-primary-hover active:scale-[0.985]"
          >
            <Icon name="message" size={15} />
            এজেন্টের সঙ্গে কথা বলো
          </button>
        </div>
      </div>
    );
  }

  const weeks = chunkDays(plan.days, 7);

  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <PlanCard
        plan={plan}
        today={today}
        variant="page"
        busy={busy}
        hideOpenRoutine
        onChangeRequest={onChangeRequest}
        onModeChange={onModeChange}
      />

      <section aria-label="দিনভিত্তিক রুটিন টাইমলাইন">
        <div className="flex flex-wrap items-end justify-between gap-2">
          <div>
            <p className="font-mono text-[10.5px] font-medium tracking-wide text-ink-secondary uppercase">টাইমলাইন</p>
            <h2 className="mt-1 text-lg font-semibold tracking-tight text-ink sm:text-xl">দিন ধরে ধরে তোমার রুটিন</h2>
          </div>
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-ink-secondary">
            <span className="inline-flex items-center gap-1.5">
              <span className="h-1.5 w-1.5 rounded-full bg-status-mastered" aria-hidden="true" /> সহজ
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-1.5 w-1.5 rounded-full bg-status-new" aria-hidden="true" /> মাঝারি
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-1.5 w-1.5 rounded-full bg-status-pending" aria-hidden="true" /> কঠিন
            </span>
            <span className="font-mono text-[10.5px] text-ink-muted">{PACE_MODE_LABELS[plan.mode]} মোড</span>
          </div>
        </div>

        <div className="mt-4 space-y-5">
          {weeks.map((week, index) => {
            const first = week[0];
            const last = week[week.length - 1];
            return (
              <div key={first.date}>
                <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                  <p className="font-mono text-[11px] font-medium tracking-wide text-ink-secondary uppercase">
                    সপ্তাহ {toBanglaDigits(index + 1)} · {formatShortDate(first.date)} – {formatShortDate(last.date)}
                  </p>
                  <p className="font-mono text-[10.5px] text-ink-muted">
                    {toBanglaDigits(week.reduce((sum, d) => sum + d.newTopics.length, 0))} নতুন ·{" "}
                    {toBanglaDigits(week.reduce((sum, d) => sum + d.revisionTopics.length, 0))} রিভিশন
                  </p>
                </div>
                <div className="space-y-2.5">
                  {week.map((day) => (
                    <DayCard key={day.date} day={day} isToday={day.date === today} />
                  ))}
                </div>
              </div>
            );
          })}
        </div>

        <div className="mt-6 flex flex-wrap items-center justify-between gap-3 rounded-lg border border-hairline bg-surface p-4">
          <p className="max-w-[52ch] text-[12.5px] leading-relaxed text-ink-secondary">
            রুটিন বদলাতে চাইলে এজেন্টকে সহজ বাংলায় বলো — “আজ আমার জ্বর”, “শুক্রবারে বিশ্রাম দরকার”, “পরীক্ষার তারিখ বদলেছে”।
          </p>
          <button
            type="button"
            onClick={onChangeRequest}
            className="inline-flex items-center gap-1.5 rounded-md border border-hairline bg-canvas px-3.5 py-2 text-[12.5px] font-medium text-ink transition-colors duration-100 hover:border-strong hover:bg-surface-hover"
          >
            <Icon name="message" size={14} />
            এজেন্টকে বলো
          </button>
        </div>
      </section>
    </div>
  );
}

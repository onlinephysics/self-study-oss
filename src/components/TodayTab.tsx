import type { RoutinePlan } from "../core/types";
import { formatWeekdayDate } from "../lib/date";
import { Icon } from "./Icon";

interface Props {
  plan: RoutinePlan | null;
  today: string;
  onGoRoutine: () => void;
  onGoAgent: () => void;
}

export function TodayTab({ plan, today, onGoRoutine, onGoAgent }: Props) {
  const todayPlan = plan?.days.find((day) => day.date === today) ?? null;

  return (
    <div className="mx-auto max-w-3xl space-y-5">
      <div>
        <p className="font-mono text-[10.5px] font-medium tracking-wide text-ink-secondary uppercase">আজ</p>
        <h1 className="mt-1 text-2xl font-semibold tracking-tight text-ink sm:text-3xl">আজকের টপিক</h1>
        <p className="mt-2 text-[14px] leading-relaxed text-ink-secondary">{formatWeekdayDate(today)}</p>
      </div>

      <div className="rounded-xl border border-hairline bg-surface p-5 sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="inline-flex items-center gap-1.5 font-mono text-[10.5px] font-medium tracking-wide text-ink-secondary uppercase">
            <Icon name="calendar" size={13} />
            পরের ধাপ · Phase 2
          </p>
          <span className="rounded-full border border-hairline bg-canvas px-2.5 py-1 text-[11px] text-ink-secondary">
            শীঘ্রই আসছে
          </span>
        </div>
        <h2 className="mt-3 text-lg font-semibold tracking-tight text-ink">আজকের রুটিন লুপ এখনো তৈরি হচ্ছে</h2>
        <p className="mt-2 max-w-[60ch] text-[13.5px] leading-relaxed text-ink-secondary">
          পরের ধাপে এখানে থাকবে “পরবর্তী টপিক” কার্ড, আজকের ছোট টপিক লিস্ট আর দিন শেষ করার শান্ত অনুভূতি — ঘড়ির
          কাউন্টডাউন বা লাল “overdue” ছাড়া। ততদিনে রুটিন ট্যাবে পুরো টাইমলাইন দেখে নাও।
        </p>

        {todayPlan && plan && (
          <div className="mt-4 rounded-lg border border-hairline bg-canvas p-3.5">
            <p className="font-mono text-[10.5px] font-medium tracking-wide text-ink-secondary uppercase">
              রুটিনে আজকের ঝলক
            </p>
            {todayPlan.kind === "learning" ? (
              <ul className="mt-2 space-y-1.5">
                {todayPlan.newTopics.map((topic, index) => (
                  <li key={`${topic.topicId}-${index}`} className="text-[13.5px] leading-snug text-ink">
                    {topic.title}
                    <span className="ml-2 text-[11px] text-ink-secondary">{topic.subject}</span>
                  </li>
                ))}
              </ul>
            ) : todayPlan.kind === "revision" ? (
              <p className="mt-1.5 text-[13px] text-ink-secondary">
                আজ রিভিশন রানওয়ে — {todayPlan.revisionTopics.length}টা টপিক ঝালিয়ে নেওয়ার দিন।
              </p>
            ) : (
              <p className="mt-1.5 text-[13px] text-ink-secondary">
                {todayPlan.kind === "off"
                  ? "আজ বিশ্রামের দিন — কোনো পড়া নেই।"
                  : todayPlan.kind === "anchor"
                    ? `${todayPlan.label || "সংরক্ষিত দিন"} — আজ রুটিনে কোনো পড়া নেই।`
                    : "আজ হালকা বাফার — নতুন টপিক নেই।"}
              </p>
            )}
          </div>
        )}

        <div className="mt-5 flex flex-wrap gap-2">
          <button
            type="button"
            onClick={onGoRoutine}
            className="inline-flex items-center gap-1.5 rounded-md border border-transparent bg-ink-primary-bg px-3.5 py-2 text-[12.5px] font-medium text-ink-primary-text transition-colors duration-100 hover:bg-ink-primary-hover active:scale-[0.985]"
          >
            <Icon name="route" size={14} />
            পুরো রুটিন দেখো
          </button>
          <button
            type="button"
            onClick={onGoAgent}
            className="inline-flex items-center gap-1.5 rounded-md border border-hairline bg-canvas px-3.5 py-2 text-[12.5px] font-medium text-ink transition-colors duration-100 hover:border-strong hover:bg-surface-hover"
          >
            <Icon name="message" size={14} />
            এজেন্টের সঙ্গে কথা বলো
          </button>
        </div>
      </div>
    </div>
  );
}

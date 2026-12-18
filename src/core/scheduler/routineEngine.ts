import { addDaysISO, diffDaysISO, isValidISODate, weekdayOfISO } from "../../lib/date";
import type {
  Anchor,
  PaceMode,
  RoutineDay,
  RoutineGenerationResult,
  RoutinePlan,
  RoutineTopicItem,
  StudentProfile,
  Topic,
} from "../types";

export interface GenerateRoutineInput {
  topics: Topic[];
  examDate: string;
  startDate: string;
  mode: PaceMode;
  weeklyOffDays?: number[];
  anchors?: Anchor[];
  now?: string;
  planId?: string;
}

export const PACE_MODE_LABELS: Record<PaceMode, string> = {
  balanced: "ব্যালান্সড",
  intensive: "ইনটেনসিভ",
  catch_up: "ক্যাচ-আপ",
};

function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}

function toItem(topic: Topic): RoutineTopicItem {
  return {
    topicId: topic.id,
    subject: topic.subject,
    chapter: topic.chapter,
    title: topic.title,
    difficulty: topic.difficulty,
  };
}

/**
 * Round-robin across subjects, preserving each subject's internal order.
 * This keeps a day from being filled with only one heavy subject.
 */
export function interleaveTopics(topics: Topic[]): Topic[] {
  const order: string[] = [];
  const groups = new Map<string, Topic[]>();
  for (const topic of topics) {
    if (!groups.has(topic.subject)) {
      groups.set(topic.subject, []);
      order.push(topic.subject);
    }
    groups.get(topic.subject)!.push(topic);
  }
  const result: Topic[] = [];
  let index = 0;
  while (result.length < topics.length) {
    for (const subject of order) {
      const list = groups.get(subject)!;
      if (index < list.length) result.push(list[index]);
    }
    index += 1;
  }
  return result;
}

export function revisionReserveForMode(mode: PaceMode, availableDays: number): number {
  if (availableDays <= 1) return 0;
  let target: number;
  if (mode === "balanced") target = Math.round(availableDays * 0.22);
  else if (mode === "intensive") target = Math.round(availableDays * 0.32);
  else target = Math.round(availableDays * 0.12);

  const maxReserve = mode === "balanced" ? 15 : mode === "intensive" ? 25 : 8;
  const minReserve = mode === "intensive" && availableDays >= 4 ? 2 : 1;
  const upper = Math.min(maxReserve, availableDays - 1);
  return clamp(target, Math.min(minReserve, upper), upper);
}

function normaliseWeeklyOffDays(days: number[] | undefined): number[] {
  if (!days?.length) return [];
  return [...new Set(days.filter((d) => Number.isInteger(d) && d >= 0 && d <= 6))].sort((a, b) => a - b);
}

function normaliseAnchors(anchors: Anchor[] | undefined, examDate: string, startDate: string): Anchor[] {
  if (!anchors?.length) return [];
  const map = new Map<string, Anchor>();
  for (const anchor of anchors) {
    if (!isValidISODate(anchor.date)) continue;
    if (anchor.date < startDate || anchor.date >= examDate) continue;
    map.set(anchor.date, { date: anchor.date, label: anchor.label?.trim() || "সংরক্ষিত দিন" });
  }
  return [...map.values()].sort((a, b) => a.date.localeCompare(b.date));
}

export function generateRoutine(input: GenerateRoutineInput): RoutineGenerationResult {
  const { topics, examDate, startDate, mode } = input;

  if (!topics.length) {
    return { ok: false, error: "প্রথমে অন্তত একটা টপিক বা অধ্যায় দরকার — একটু লিখে বা টপিক লিস্ট দিয়ে জানাও।" };
  }
  if (!isValidISODate(examDate)) {
    return { ok: false, error: "পরীক্ষার তারিখটা ঠিকঠাক বোঝা গেল না — যেমন ১৮ ফেব্রুয়ারি ২০২৭ লিখে জানাও।" };
  }
  if (!isValidISODate(startDate)) {
    return { ok: false, error: "আজকের তারিখটা ঠিকঠাক পাওয়া গেল না।" };
  }
  const totalDays = diffDaysISO(startDate, examDate);
  if (totalDays <= 0) {
    return {
      ok: false,
      error: "পরীক্ষার তারিখ আজ বা তার আগে দেখাচ্ছে — ভবিষ্যতের তারিখ দাও, তাহলে রুটিন সাজাতে পারব।",
    };
  }

  const weeklyOffDays = normaliseWeeklyOffDays(input.weeklyOffDays);
  const anchors = normaliseAnchors(input.anchors, examDate, startDate);
  const anchorMap = new Map(anchors.map((a) => [a.date, a]));

  const dayMap = new Map<string, RoutineDay>();
  const activeDates: string[] = [];

  for (let offset = 0; offset < totalDays; offset++) {
    const date = addDaysISO(startDate, offset);
    const weekday = weekdayOfISO(date);
    const anchor = anchorMap.get(date);

    if (anchor) {
      dayMap.set(date, {
        date,
        kind: "anchor",
        label: anchor.label,
        newTopics: [],
        revisionTopics: [],
      });
    } else if (weeklyOffDays.includes(weekday)) {
      dayMap.set(date, {
        date,
        kind: "off",
        label: "সাপ্তাহিক বিশ্রামের দিন",
        newTopics: [],
        revisionTopics: [],
      });
    } else {
      activeDates.push(date);
    }
  }

  if (!activeDates.length) {
    return {
      ok: false,
      error:
        "পরীক্ষার আগে পড়ার মতো কোনো দিন নেই — পরীক্ষার তারিখ বা বিশ্রামের দিনগুলো একটু দেখে নাও, তারপর আবার চেষ্টা করি।",
    };
  }

  const revisionDays = Math.min(revisionReserveForMode(mode, activeDates.length), activeDates.length - 1);
  const learningDates = activeDates.slice(0, activeDates.length - revisionDays);
  const revisionDates = activeDates.slice(activeDates.length - revisionDays);

  const ordered = interleaveTopics(topics);
  const totalTopics = ordered.length;

  // Place new topics across learning days so they span the whole learning window.
  const learningBuckets = new Map<string, Topic[]>();
  for (const date of learningDates) learningBuckets.set(date, []);
  for (let i = 0; i < ordered.length; i++) {
    const dayIndex = Math.min(learningDates.length - 1, Math.floor((i * learningDates.length) / ordered.length));
    learningBuckets.get(learningDates[dayIndex])!.push(ordered[i]);
  }

  // Revision passes before the exam.
  const revisionPasses = mode === "intensive" ? 2 : 1;
  const reviewOrder =
    mode === "catch_up" ? [...ordered].sort((a, b) => b.difficulty - a.difficulty) : [...ordered];
  const revisionBuckets = new Map<string, RoutineTopicItem[]>();
  for (const date of revisionDates) revisionBuckets.set(date, []);

  if (revisionDates.length > 0) {
    const reviewSequence: Topic[] = [];
    for (let pass = 0; pass < revisionPasses; pass++) reviewSequence.push(...reviewOrder);
    for (let i = 0; i < reviewSequence.length; i++) {
      const dayIndex = Math.min(
        revisionDates.length - 1,
        Math.floor((i * revisionDates.length) / reviewSequence.length),
      );
      revisionBuckets.get(revisionDates[dayIndex])!.push(toItem(reviewSequence[i]));
    }
  }

  for (const date of learningDates) {
    const newTopics = learningBuckets.get(date)!.map(toItem);
    dayMap.set(date, {
      date,
      kind: newTopics.length > 0 ? "learning" : "buffer",
      label: newTopics.length > 0 ? undefined : "হালকা বাফার · একটু শ্বাস নেওয়ার দিন",
      newTopics,
      revisionTopics: [],
    });
  }

  for (const date of revisionDates) {
    const revisionTopics = revisionBuckets.get(date) ?? [];
    dayMap.set(date, {
      date,
      kind: "revision",
      label: "রিভিশন রানওয়ে",
      newTopics: [],
      revisionTopics,
    });
  }

  const days: RoutineDay[] = [];
  for (let offset = 0; offset < totalDays; offset++) {
    const date = addDaysISO(startDate, offset);
    const day = dayMap.get(date);
    if (day) days.push(day);
  }

  const maxTopicsInADay = days.reduce((max, d) => Math.max(max, d.newTopics.length), 0);
  const warnings: string[] = [];
  if (revisionDays === 0) {
    warnings.push("পরীক্ষার আগে আলাদা রিভিশনের সময় নেই — পরীক্ষার তারিখ বা টপিক সংখ্যা একটু দেখে নাও।");
  }
  if (maxTopicsInADay > 12) {
    warnings.push(
      `সময় খুব কম — কিছু দিনে ${maxTopicsInADay}টা করে নতুন টপিক পড়ছে। ছোট করে পড়া বা কিছু টপিক পরে করার কথা ভাবো; চাপ নিয়ে নয়।`,
    );
  } else if (maxTopicsInADay > 8) {
    warnings.push(
      `কিছু দিনে ${maxTopicsInADay}টা করে নতুন টপিক পড়ছে — সময় কম। চাইলে পরীক্ষার তারিখ দেখে নাও বা টপিকগুলো ছোট করে ভাগ করো।`,
    );
  }

  const plan: RoutinePlan = {
    id: input.planId ?? `plan-${Date.now()}`,
    mode,
    createdAt: input.now ?? new Date().toISOString(),
    startDate,
    examDate,
    topics,
    days,
    learningEndDate: learningDates[learningDates.length - 1],
    revisionStartDate: revisionDates[0] ?? null,
    learningDays: learningDates.length,
    revisionDays,
    revisionPasses,
    totalTopics,
    avgNewPerDay: Math.round((totalTopics / Math.max(1, learningDates.length)) * 10) / 10,
    maxTopicsInADay,
    anchors,
    weeklyOffDays,
    warnings,
  };

  return { ok: true, plan };
}

/** Regenerate a plan from a profile + topics, keeping the plan id stable. */
export function generateRoutineFromProfile(
  profile: StudentProfile,
  topics: Topic[],
  startDate: string,
  mode: PaceMode,
  previousPlanId?: string,
  now?: string,
): RoutineGenerationResult {
  if (!profile.examDate) {
    return { ok: false, error: "পরীক্ষার তারিখটা আগে জানাও — তারপর রুটিন সাজিয়ে দেব।" };
  }
  return generateRoutine({
    topics,
    examDate: profile.examDate,
    startDate,
    mode,
    weeklyOffDays: profile.weeklyOffDays,
    anchors: profile.anchors,
    planId: previousPlanId,
    now,
  });
}

export function countRevisionTopics(plan: RoutinePlan): number {
  return plan.days.reduce(
    (sum, day) => sum + day.newTopics.length + day.revisionTopics.length * (day.kind === "revision" ? 1 : 0),
    0,
  );
}

export function daysUntilExam(plan: RoutinePlan, today: string): number {
  return diffDaysISO(today, plan.examDate);
}

/** Human-friendly Bangla summary used by cards and deterministic agent fallbacks. */
export function describePlanSummary(plan: RoutinePlan): string {
  const parts: string[] = [];
  parts.push(`${plan.totalTopics}টা টপিক`);
  parts.push(`${plan.learningDays} দিনে নতুন শেখা`);
  if (plan.revisionDays > 0) {
    parts.push(`শেষ ${plan.revisionDays} দিন শুধু রিভিশন${plan.revisionPasses > 1 ? " (দুই বার)" : ""}`);
  } else {
    parts.push("রিভিশনের আলাদা সময় নেই");
  }
  if (plan.weeklyOffDays.length > 0) {
    parts.push("সাপ্তাহিক বিশ্রামের দিন রাখা আছে");
  }
  if (plan.anchors.length > 0) {
    parts.push(`${plan.anchors.length}টা সুরক্ষিত দিন রাখা আছে`);
  }
  return `${parts.join(" · ")}। ঘড়ির কোনো বাঁধন নেই — দিনে গড়ে প্রায় ${plan.avgNewPerDay}টা নতুন টপিক, শেষ হলে দিন তোমার।`;
}

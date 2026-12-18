import {
  BN_MONTHS,
  BN_WEEKDAYS,
  diffDaysISO,
  formatShortDate,
  normalizeDigits,
  parseFlexibleDate,
  parseISODate,
  parsePaceModeFromText,
  parseWeeklyOffDaysFromText,
  toBanglaDigits,
  todayISO,
} from "../../lib/date";
import type {
  Anchor,
  AppSnapshot,
  ChatCard,
  ChatMessage,
  PaceMode,
  RoutineGenerationResult,
  RoutinePlan,
  StudentProfile,
  Topic,
  TopicDifficulty,
} from "../types";
import { describeEngineError, type AgentEngine, type AgentTurnRaw } from "./engine";
import { createWelcomeMessage as createWelcomeMessageValue } from "./welcome";
import { PACE_MODE_LABELS, describePlanSummary, generateRoutineFromProfile } from "../scheduler/routineEngine";

export function createId(prefix: string): string {
  const random = Math.random().toString(36).slice(2, 7);
  return `${prefix}-${Date.now().toString(36)}-${random}`;
}

export function createWelcomeMessage(): ChatMessage {
  return createWelcomeMessageValue();
}

interface SanitizedTurn {
  reply: string;
  intent: string;
  profilePatch: Partial<StudentProfile>;
  topicsAdd: Array<{ subject: string; chapter?: string; title: string; difficulty: TopicDifficulty }>;
  topicsRemoveTitles: string[];
  routineMode: PaceMode | null;
}

function asRecord(value: unknown): Record<string, unknown> | null {
  if (value && typeof value === "object" && !Array.isArray(value)) return value as Record<string, unknown>;
  return null;
}

function asTrimmedString(value: unknown, maxLength = 800): string | undefined {
  if (typeof value !== "string") return undefined;
  const trimmed = value.trim();
  if (!trimmed) return undefined;
  return trimmed.slice(0, maxLength);
}

function sanitizeDifficulty(value: unknown): TopicDifficulty {
  if (typeof value === "number") {
    if (value <= 1) return 1;
    if (value >= 3) return 3;
    return 2;
  }
  const text = normalizeDigits(String(value ?? "")).trim();
  if (text === "1" || text === "সহজ") return 1;
  if (text === "3" || text === "কঠিন") return 3;
  return 2;
}

function sanitizeMode(value: unknown): PaceMode | null {
  if (value === "balanced" || value === "intensive" || value === "catch_up") return value;
  if (typeof value === "string") {
    const normalized = value.toLowerCase().replace(/[-\s]/g, "_");
    if (normalized === "balanced") return "balanced";
    if (normalized === "intensive") return "intensive";
    if (normalized === "catch_up" || normalized === "catchup") return "catch_up";
  }
  return null;
}

function sanitizeAnchors(value: unknown, today: string): Anchor[] | undefined {
  if (!Array.isArray(value)) return undefined;
  const anchors: Anchor[] = [];
  for (const raw of value) {
    const record = asRecord(raw);
    if (!record) continue;
    const rawDate = typeof record.date === "string" ? record.date : "";
    const parsed = parseFlexibleDate(rawDate, today) ?? (rawDate ? rawDate : null);
    if (!parsed || !parseISODate(parsed)) continue;
    const label = asTrimmedString(record.label, 80) ?? "সংরক্ষিত দিন";
    anchors.push({ date: parsed, label });
  }
  return anchors.slice(0, 50);
}

function sanitizeProfilePatch(value: unknown, today: string): Partial<StudentProfile> {
  const patch: Partial<StudentProfile> = {};
  const record = asRecord(value);
  if (!record) return patch;

  const classGoal = asTrimmedString(record.classGoal ?? record.class_goal, 120);
  if (classGoal) patch.classGoal = classGoal;

  const rawExam = record.examDate ?? record.exam_date;
  if (typeof rawExam === "string" && rawExam.trim()) {
    const parsed = parseFlexibleDate(rawExam, today) ?? (parseISODate(rawExam.trim()) ? rawExam.trim() : null);
    if (parsed && diffDaysISO(today, parsed) > 0) patch.examDate = parsed;
  }

  const constraintsText = asTrimmedString(record.constraintsText ?? record.constraints_text, 600);
  if (constraintsText) patch.constraintsText = constraintsText;

  const energyRaw = record.energyPeak ?? record.energy_peak;
  if (energyRaw === "morning" || energyRaw === "afternoon" || energyRaw === "night") {
    patch.energyPeak = energyRaw;
  }

  const feelings = asTrimmedString(record.feelings, 600);
  if (feelings) patch.feelings = feelings;

  const trigger = asTrimmedString(record.doomscrollTrigger ?? record.doomscroll_trigger, 600);
  if (trigger) patch.doomscrollTrigger = trigger;

  const rawOffDays = record.weeklyOffDays ?? record.weekly_off_days;
  if (Array.isArray(rawOffDays)) {
    const days = [
      ...new Set(
        rawOffDays
          .map((d) => Number(d))
          .filter((d) => Number.isInteger(d) && d >= 0 && d <= 6),
      ),
    ].sort((a, b) => a - b);
    patch.weeklyOffDays = days;
  }

  const anchors = sanitizeAnchors(record.anchors, today);
  if (anchors) patch.anchors = anchors;

  return patch;
}

function sanitizeTopicsAdd(value: unknown): SanitizedTurn["topicsAdd"] {
  if (!Array.isArray(value)) return [];
  const drafts: SanitizedTurn["topicsAdd"] = [];
  for (const raw of value) {
    if (typeof raw === "string") {
      const title = raw.trim();
      if (title) drafts.push({ subject: "সাধারণ", title, difficulty: 2 });
      continue;
    }
    const record = asRecord(raw);
    if (!record) continue;
    const title = asTrimmedString(record.title, 200);
    if (!title) continue;
    const subject = asTrimmedString(record.subject, 100) ?? "সাধারণ";
    const chapter = asTrimmedString(record.chapter, 160);
    drafts.push({ subject, chapter, title, difficulty: sanitizeDifficulty(record.difficulty) });
  }
  return drafts.slice(0, 100);
}

export function sanitizeTurn(raw: AgentTurnRaw, today: string): SanitizedTurn {
  const reply = asTrimmedString(raw.reply, 2000) ?? "";
  const intent = asTrimmedString(raw.intent, 40) ?? "chat";
  const profilePatch = sanitizeProfilePatch(raw.profilePatch, today);
  const topicsAdd = sanitizeTopicsAdd(raw.topicsAdd);
  const topicsRemoveTitles = Array.isArray(raw.topicsRemoveTitles)
    ? raw.topicsRemoveTitles
        .map((v) => asTrimmedString(v, 200))
        .filter((v): v is string => Boolean(v))
        .slice(0, 100)
    : [];
  const routineMode = sanitizeMode(raw.routineMode);
  return { reply, intent, profilePatch, topicsAdd, topicsRemoveTitles, routineMode };
}

function mergeProfile(profile: StudentProfile, patch: Partial<StudentProfile>): StudentProfile {
  const next: StudentProfile = { ...profile };
  if (patch.classGoal !== undefined) next.classGoal = patch.classGoal;
  if (patch.examDate !== undefined) next.examDate = patch.examDate;
  if (patch.constraintsText !== undefined) next.constraintsText = patch.constraintsText;
  if (patch.energyPeak !== undefined) next.energyPeak = patch.energyPeak;
  if (patch.feelings !== undefined) next.feelings = patch.feelings;
  if (patch.doomscrollTrigger !== undefined) next.doomscrollTrigger = patch.doomscrollTrigger;
  if (patch.weeklyOffDays !== undefined) next.weeklyOffDays = [...patch.weeklyOffDays];
  if (patch.anchors !== undefined) next.anchors = patch.anchors.map((a) => ({ ...a }));
  return next;
}

function arraysEqualNumbers(a: number[] | undefined, b: number[] | undefined): boolean {
  const aa = [...(a ?? [])].sort((x, y) => x - y);
  const bb = [...(b ?? [])].sort((x, y) => x - y);
  return aa.length === bb.length && aa.every((v, i) => v === bb[i]);
}

function anchorsEqual(a: Anchor[] | undefined, b: Anchor[] | undefined): boolean {
  const aa = a ?? [];
  const bb = b ?? [];
  if (aa.length !== bb.length) return false;
  return aa.every((item, index) => item.date === bb[index].date && item.label === bb[index].label);
}

function scheduleProfileChanged(prev: StudentProfile, next: StudentProfile): boolean {
  return (
    prev.examDate !== next.examDate ||
    !arraysEqualNumbers(prev.weeklyOffDays, next.weeklyOffDays) ||
    !anchorsEqual(prev.anchors, next.anchors)
  );
}

export interface PlanChangeResult {
  planGenerated: boolean;
  planChanged: boolean;
  error: string | null;
}

export function describePlanChanges(previous: RoutinePlan | null, next: RoutinePlan): string {
  if (!previous) return "প্রথম রুটিন তৈরি হয়েছে।";
  const changes: string[] = [];
  if (previous.examDate !== next.examDate) {
    changes.push(
      `পরীক্ষার তারিখ ${formatShortDate(previous.examDate)} → ${formatShortDate(next.examDate)}`,
    );
  }
  if (previous.mode !== next.mode) {
    changes.push(`মোড ${PACE_MODE_LABELS[previous.mode]} → ${PACE_MODE_LABELS[next.mode]}`);
  }
  if (previous.totalTopics !== next.totalTopics) {
    changes.push(
      `টপিক সংখ্যা ${toBanglaDigits(previous.totalTopics)} → ${toBanglaDigits(next.totalTopics)}`,
    );
  }
  const prevOffs = [...(previous.weeklyOffDays ?? [])].sort((a, b) => a - b);
  const nextOffs = [...(next.weeklyOffDays ?? [])].sort((a, b) => a - b);
  if (!arraysEqualNumbers(prevOffs, nextOffs)) {
    const added = nextOffs.filter((d) => !prevOffs.includes(d));
    const removed = prevOffs.filter((d) => !nextOffs.includes(d));
    const parts: string[] = [];
    if (added.length) parts.push(`${added.map((d) => BN_WEEKDAYS[d]).join(", ")} বিশ্রামের দিন হলো`);
    if (removed.length) parts.push(`${removed.map((d) => BN_WEEKDAYS[d]).join(", ")} আবার পড়ার দিন হলো`);
    const allOff = nextOffs.length ? `এখন বিশ্রামের দিন: ${nextOffs.map((d) => BN_WEEKDAYS[d]).join(", ")}` : "এখন সাপ্তাহিক বিশ্রামের দিন নেই";
    changes.push(`${parts.join("; ") || "সাপ্তাহিক বিশ্রামের দিন বদলেছে"} (${allOff})`);
  }
  if (!anchorsEqual(previous.anchors, next.anchors)) {
    changes.push(
      `সুরক্ষিত দিন ${toBanglaDigits(previous.anchors.length)} → ${toBanglaDigits(next.anchors.length)}`,
    );
  }
  if (previous.learningDays !== next.learningDays) {
    changes.push(
      `নতুন শেখার দিন ${toBanglaDigits(previous.learningDays)} → ${toBanglaDigits(next.learningDays)}`,
    );
  }
  if (previous.revisionDays !== next.revisionDays) {
    changes.push(
      `রিভিশন রানওয়ে ${toBanglaDigits(previous.revisionDays)} → ${toBanglaDigits(next.revisionDays)} দিন`,
    );
  }
  if (changes.length === 0) return "টপিকের ভাগ আর দিনের হিসাব একটু সমন্বয় করেছি।";
  return `${changes.join("; ")}।`;
}

export function composeDeterministicPlanReply(
  plan: RoutinePlan,
  isNew: boolean,
  changeSummary: string,
  daysLeft: number,
): string {
  const warningText = plan.warnings.length ? `\n\n${plan.warnings.join(" ")}` : "";
  if (isNew) {
    return `তোমার ${toBanglaDigits(plan.totalTopics)}টা টপিকের জন্য একটা শান্ত রুটিন সাজিয়ে দিলাম — ${toBanglaDigits(
      plan.learningDays,
    )} দিনে নতুন শেখা, শেষ ${toBanglaDigits(plan.revisionDays)} দিন শুধু রিভিশন${
      plan.revisionPasses > 1 ? " (দুই বার)" : ""
    }, পরীক্ষা থেকে বাকি ${toBanglaDigits(Math.max(0, daysLeft))} দিন। ঘড়ির কোনো বাঁধন নেই, দিনে গড়ে প্রায় ${toBanglaDigits(
      plan.avgNewPerDay,
    )}টা নতুন টপিক।${warningText}`;
  }
  const summary = changeSummary.replace(/।\s*$/, "");
  return `${
    summary || "রুটিনটা একটু হালনাগাদ করেছি"
  }। পরীক্ষার তারিখ আর রিভিশনের সুযোগ ঠিক রেখে বাকি দিনগুলোতে টপিকগুলো আবার ভাগ করে দিয়েছি — কোনো চাপ নেই।${warningText}`;
}

interface PlanSyncResult {
  snapshot: AppSnapshot;
  planGenerated: boolean;
  planChanged: boolean;
  error: string | null;
  previousPlan: RoutinePlan | null;
}

/**
 * Given a snapshot whose profile/topics/mode may have changed, generates or
 * recalculates the routine deterministically. Pure/synchronous so it is easy
 * to test without any AI/network.
 */
export function syncRoutinePlan(
  snapshot: AppSnapshot,
  previousPlanSnapshot: RoutinePlan | null,
  today: string,
  requestedMode?: PaceMode | null,
): PlanSyncResult {
  const base: AppSnapshot = { ...snapshot, plan: previousPlanSnapshot };
  const targetMode: PaceMode = requestedMode ?? previousPlanSnapshot?.mode ?? "balanced";
  const ready = snapshot.topics.length > 0 && Boolean(snapshot.profile.examDate);

  if (!previousPlanSnapshot && ready) {
    const result: RoutineGenerationResult = generateRoutineFromProfile(
      snapshot.profile,
      snapshot.topics,
      today,
      targetMode,
      undefined,
      new Date().toISOString(),
    );
    if (result.ok && result.plan) {
      return { snapshot: { ...base, plan: result.plan }, planGenerated: true, planChanged: false, error: null, previousPlan: null };
    }
    return {
      snapshot: base,
      planGenerated: false,
      planChanged: false,
      error: result.error ?? "রুটিনটা এই মুহূর্তে সাজানো গেল না।",
      previousPlan: null,
    };
  }

  if (previousPlanSnapshot && ready) {
    const result = generateRoutineFromProfile(
      snapshot.profile,
      snapshot.topics,
      today,
      targetMode,
      previousPlanSnapshot.id,
      new Date().toISOString(),
    );
    if (result.ok && result.plan) {
      return {
        snapshot: { ...base, plan: result.plan },
        planGenerated: false,
        planChanged: true,
        error: null,
        previousPlan: previousPlanSnapshot,
      };
    }
    return {
      snapshot: base,
      planGenerated: false,
      planChanged: false,
      error: result.error ?? "রুটিনটা হালনাগাদ করা গেল না।",
      previousPlan: previousPlanSnapshot,
    };
  }

  return { snapshot: base, planGenerated: false, planChanged: false, error: null, previousPlan: previousPlanSnapshot };
}

export interface ProcessUserMessageInput {
  snapshot: AppSnapshot;
  userText: string;
  today?: string;
  engine: AgentEngine;
  /** Fallback mode when no routine exists yet. */
  fallbackMode?: PaceMode;
}

export interface ProcessResult {
  snapshot: AppSnapshot;
  planGenerated: boolean;
  planChanged: boolean;
}

function makeMessage(role: ChatMessage["role"], text: string, card?: ChatCard): ChatMessage {
  return { id: createId("msg"), role, text, createdAt: new Date().toISOString(), card };
}

function appendAssistant(snapshot: AppSnapshot, text: string, card?: ChatCard): AppSnapshot {
  return { ...snapshot, messages: [...snapshot.messages, makeMessage("assistant", text, card)] };
}

export async function processUserMessage(input: ProcessUserMessageInput): Promise<ProcessResult> {
  const today = input.today ?? todayISO();
  const trimmed = input.userText.trim();
  if (!trimmed) {
    return { snapshot: input.snapshot, planGenerated: false, planChanged: false };
  }

  const userMessage = makeMessage("user", trimmed);
  let working: AppSnapshot = { ...input.snapshot, messages: [...input.snapshot.messages, userMessage] };
  const previousPlan = input.snapshot.plan;

  let raw: AgentTurnRaw;
  try {
    raw = await input.engine.interpret({
      today,
      profile: input.snapshot.profile,
      topics: input.snapshot.topics,
      plan: input.snapshot.plan,
      messages: input.snapshot.messages,
      userText: trimmed,
    });
  } catch (error) {
    const message = describeEngineError(error);
    const text = `দুঃখিত, এই মুহূর্তে এআইয়ের সঙ্গে কথা বলা গেল না — ${message}`;
    working = appendAssistant(working, text);
    return { snapshot: working, planGenerated: false, planChanged: false };
  }

  const clean = sanitizeTurn(raw, today);

  // Deterministic fallbacks for clear-cut patterns, in case the model misses them.
  const detDate = parseFlexibleDate(trimmed, today);
  const detOffs = parseWeeklyOffDaysFromText(trimmed);
  const detMode = parsePaceModeFromText(trimmed);

  const patch: Partial<StudentProfile> = { ...clean.profilePatch };
  if (detDate && diffDaysISO(today, detDate) > 0 && !patch.examDate) {
    patch.examDate = detDate;
  }
  if (detOffs.length > 0) {
    const combined = new Set<number>([
      ...(working.profile.weeklyOffDays ?? []),
      ...(patch.weeklyOffDays ?? []),
      ...detOffs,
    ]);
    patch.weeklyOffDays = [...combined].sort((a, b) => a - b);
  }

  const nextProfile = mergeProfile(working.profile, patch);
  const profileChanged = scheduleProfileChanged(working.profile, nextProfile);

  // Apply topic add/remove requests.
  let nextTopics = [...working.topics];
  let topicsChanged = false;
  if (clean.topicsRemoveTitles.length > 0) {
    const lowered = clean.topicsRemoveTitles.map((t) => t.toLowerCase());
    const filtered = nextTopics.filter((topic) => {
      const title = topic.title.toLowerCase();
      return !lowered.some((removeTitle) => title === removeTitle || title.includes(removeTitle) || removeTitle.includes(title));
    });
    if (filtered.length !== nextTopics.length) {
      nextTopics = filtered;
      topicsChanged = true;
    }
  }
  if (clean.topicsAdd.length > 0) {
    const existingKeys = new Set(nextTopics.map((t) => `${t.subject.toLowerCase()}::${t.title.toLowerCase()}`));
    for (const draft of clean.topicsAdd) {
      const key = `${draft.subject.toLowerCase()}::${draft.title.toLowerCase()}`;
      if (existingKeys.has(key)) continue;
      existingKeys.add(key);
      nextTopics.push({
        id: createId("topic"),
        subject: draft.subject,
        chapter: draft.chapter,
        title: draft.title,
        difficulty: draft.difficulty,
      });
      topicsChanged = true;
    }
  }

  working = {
    ...working,
    profile: nextProfile,
    topics: nextTopics,
  };

  const requestedMode = clean.routineMode ?? detMode ?? (previousPlan ? null : input.fallbackMode ?? null);
  const targetMode: PaceMode = requestedMode ?? previousPlan?.mode ?? input.fallbackMode ?? "balanced";
  const modeChanged = Boolean(previousPlan && targetMode !== previousPlan.mode);

  let sync: PlanSyncResult = {
    snapshot: working,
    planGenerated: false,
    planChanged: false,
    error: null,
    previousPlan,
  };

  if (profileChanged || topicsChanged || modeChanged || (!previousPlan && working.topics.length > 0 && Boolean(working.profile.examDate))) {
    sync = syncRoutinePlan(working, previousPlan, today, targetMode);
    working = sync.snapshot;
  }

  let reply = clean.reply;
  let card: ChatCard | undefined;

  if (sync.planGenerated || sync.planChanged) {
    const currentPlan = working.plan!;
    const changeSummary = sync.planGenerated
      ? "প্রথম রুটিন তৈরি হয়েছে।"
      : describePlanChanges(previousPlan, currentPlan);
    const daysLeft = diffDaysISO(today, currentPlan.examDate);
    let explanation = "";
    try {
      explanation = await input.engine.explain({
        plan: currentPlan,
        profile: working.profile,
        isNew: sync.planGenerated,
        previousPlan,
        userText: trimmed,
        changeSummary,
        daysLeft,
      });
    } catch {
      explanation = "";
    }
    reply =
      explanation.trim() || composeDeterministicPlanReply(currentPlan, sync.planGenerated, changeSummary, daysLeft);
    card = { type: "plan", planId: currentPlan.id };
  } else {
    if (!reply) {
      if (sync.error) {
        reply = sync.error;
      } else if (working.topics.length === 0 && !working.profile.examDate) {
        reply =
          "আমি শুনছি। শুরু করতে দুটো জিনিস লাগবে: কোন কোন টপিক পড়তে হবে, আর পরীক্ষার তারিখ কবে? নিচের টপিক লিস্ট বা তারিখ কার্ডও ব্যবহার করতে পারো।";
      } else if (working.topics.length === 0) {
        reply = "পরীক্ষার তারিখটা নোট করেছি। এখন কোন কোন বিষয়ের টপিক পড়তে হবে সেটা জানাও — তারপর রুটিন সাজিয়ে দেব।";
      } else if (!working.profile.examDate) {
        reply = "টপিকগুলো পেয়েছি। পরীক্ষার তারিখটা বলো তো (যেমন ১৮ ফেব্রুয়ারি ২০২৭) — তারপর শান্ত একটা রুটিন বানিয়ে দেব।";
      } else {
        reply = "বুঝেছি। রুটিন নিয়ে আর কী বদলাতে চাও বলো — আমি শুনছি।";
      }
    }
    if (sync.error) {
      reply = `${reply}\n\n${sync.error}`.trim();
    }
    if (topicsChanged && !working.plan) {
      card = { type: "topics", count: working.topics.length, subjects: [...new Set(working.topics.map((t) => t.subject))] };
    }
  }

  working = appendAssistant(working, reply, card);
  return { snapshot: working, planGenerated: sync.planGenerated, planChanged: sync.planChanged };
}

export interface StructuredChangesInput {
  snapshot: AppSnapshot;
  today?: string;
  engine: AgentEngine;
  nextProfile?: StudentProfile;
  nextTopics?: Topic[];
  requestedMode?: PaceMode;
  /** Extra context for the model explanation / deterministic fallback. */
  userNote: string;
  /** Reply used when no plan was regenerated. */
  fallbackReply: string;
}

/**
 * Deterministic card-driven updates (topic list card, exam date picker, sample
 * syllabus, mode switch). Still generates/explains through the same engine.
 */
export async function applyStructuredChanges(input: StructuredChangesInput): Promise<ProcessResult> {
  const today = input.today ?? todayISO();
  const previousPlan = input.snapshot.plan;
  const nextProfile = input.nextProfile ?? input.snapshot.profile;
  const nextTopics = input.nextTopics ?? input.snapshot.topics;

  const profileChanged = scheduleProfileChanged(input.snapshot.profile, nextProfile);
  const topicsChanged =
    nextTopics.length !== input.snapshot.topics.length ||
    nextTopics.some((topic, index) => {
      const previous = input.snapshot.topics[index];
      if (!previous) return true;
      return (
        previous.subject !== topic.subject ||
        (previous.chapter ?? "") !== (topic.chapter ?? "") ||
        previous.title !== topic.title ||
        previous.difficulty !== topic.difficulty
      );
    });
  const targetMode: PaceMode = input.requestedMode ?? previousPlan?.mode ?? "balanced";
  const modeChanged = Boolean(previousPlan && targetMode !== previousPlan.mode);

  const workingBase: AppSnapshot = {
    ...input.snapshot,
    profile: nextProfile,
    topics: nextTopics,
  };

  if (!profileChanged && !topicsChanged && !modeChanged) {
    const unchanged = appendAssistant(workingBase, input.fallbackReply);
    return { snapshot: unchanged, planGenerated: false, planChanged: false };
  }

  const ready = nextTopics.length > 0 && Boolean(nextProfile.examDate);
  let sync: PlanSyncResult;
  if (!ready) {
    sync = {
      snapshot: workingBase,
      planGenerated: false,
      planChanged: false,
      error: null,
      previousPlan,
    };
    if (nextTopics.length === 0 && !nextProfile.examDate) {
      sync.error = null;
    }
  } else if (!previousPlan && (topicsChanged || profileChanged)) {
    sync = syncRoutinePlan(workingBase, previousPlan, today, targetMode);
  } else if (previousPlan && (profileChanged || topicsChanged || modeChanged)) {
    sync = syncRoutinePlan(workingBase, previousPlan, today, targetMode);
  } else {
    sync = { snapshot: workingBase, planGenerated: false, planChanged: false, error: null, previousPlan };
  }

  let working = sync.snapshot;
  let reply = input.fallbackReply;
  let card: ChatCard | undefined;

  if (sync.planGenerated || sync.planChanged) {
    const currentPlan = working.plan!;
    const changeSummary = sync.planGenerated
      ? "প্রথম রুটিন তৈরি হয়েছে।"
      : describePlanChanges(previousPlan, currentPlan);
    const daysLeft = diffDaysISO(today, currentPlan.examDate);
    let explanation = "";
    try {
      explanation = await input.engine.explain({
        plan: currentPlan,
        profile: working.profile,
        isNew: sync.planGenerated,
        previousPlan,
        userText: input.userNote,
        changeSummary,
        daysLeft,
      });
    } catch {
      explanation = "";
    }
    reply =
      explanation.trim() || composeDeterministicPlanReply(currentPlan, sync.planGenerated, changeSummary, daysLeft);
    card = { type: "plan", planId: currentPlan.id };
  } else {
    if (sync.error) {
      reply = `${input.fallbackReply}\n\n${sync.error}`.trim();
    }
    if (topicsChanged && nextTopics.length > 0) {
      card = { type: "topics", count: nextTopics.length, subjects: [...new Set(nextTopics.map((t) => t.subject))] };
    }
  }

  working = appendAssistant(working, reply, card);
  return {
    snapshot: working,
    planGenerated: sync.planGenerated,
    planChanged: sync.planChanged,
  };
}

export function makeEmptySnapshot(): AppSnapshot {
  return {
    profile: {},
    topics: [],
    plan: null,
    messages: [createWelcomeMessage()],
  };
}

export function planHeadline(plan: RoutinePlan): string {
  return describePlanSummary(plan);
}

export function formatPlanDateRange(plan: RoutinePlan): string {
  const start = parseISODate(plan.startDate);
  const exam = parseISODate(plan.examDate);
  if (!start || !exam) return `${plan.startDate} → ${plan.examDate}`;
  return `${BN_MONTHS[start.getMonth()]} ${toBanglaDigits(start.getDate())} → ${toBanglaDigits(exam.getDate())} ${BN_MONTHS[exam.getMonth()]} ${toBanglaDigits(exam.getFullYear())}`;
}

import { describe, expect, it } from "vitest";
import { applyStructuredChanges, createWelcomeMessage, makeEmptySnapshot, processUserMessage } from "./agentCore";
import { MockAgentEngine } from "./mockEngine";
import { parseTopicLines } from "../parsing/topicParser";
import { SAMPLE_HSC_TOPICS_TEXT } from "../samples/sampleTopics";
import type { AppSnapshot } from "../types";

const TODAY = "2026-12-19";
const engine = new MockAgentEngine();

function emptySnapshot(): AppSnapshot {
  return { ...makeEmptySnapshot(), messages: [createWelcomeMessage()] };
}

function withSampleTopics(snapshot: AppSnapshot): AppSnapshot {
  const { topics } = parseTopicLines(SAMPLE_HSC_TOPICS_TEXT, "sample");
  return { ...snapshot, topics };
}

describe("agentCore flows", () => {
  it("greets without a routine and asks what is needed", async () => {
    const res = await processUserMessage({
      snapshot: emptySnapshot(),
      userText: "হ্যালো",
      today: TODAY,
      engine,
    });
    expect(res.planGenerated).toBe(false);
    expect(res.snapshot.plan).toBeNull();
    const last = res.snapshot.messages[res.snapshot.messages.length - 1];
    expect(last.role).toBe("assistant");
    expect(last.text.length).toBeGreaterThan(10);
  });

  it("creates a routine from sample topics + exam date in chat", async () => {
    const snapshot = withSampleTopics(emptySnapshot());
    const res = await processUserMessage({
      snapshot,
      userText: "আমার পরীক্ষা ১৮ ফেব্রুয়ারি ২০২৭। রুটিন বানাও।",
      today: TODAY,
      engine,
    });
    expect(res.planGenerated).toBe(true);
    const plan = res.snapshot.plan!;
    expect(plan.examDate).toBe("2027-02-18");
    expect(plan.totalTopics).toBe(snapshot.topics.length);
    expect(plan.revisionDays).toBeGreaterThan(0);
    expect(plan.days.flatMap((d) => d.newTopics)).toHaveLength(snapshot.topics.length);
    const last = res.snapshot.messages[res.snapshot.messages.length - 1];
    expect(last.card).toEqual({ type: "plan", planId: plan.id });
    expect(last.text).toMatch(/রুটিন|টপিক/);
    expect(last.text).not.toMatch(/overdue|শাস্তি|অপরাধ/i);
  });

  it("creates a routine via structured cards (topics then exam date)", async () => {
    const { topics } = parseTopicLines(SAMPLE_HSC_TOPICS_TEXT, "sample");
    let snapshot = emptySnapshot();
    const afterTopics = await applyStructuredChanges({
      snapshot,
      today: TODAY,
      engine,
      nextTopics: topics,
      userNote: "নমুনা টপিক লিস্ট যোগ করা হলো",
      fallbackReply: "টপিক লিস্ট সেভ হলো — এখন পরীক্ষার তারিখটা দাও তো।",
    });
    snapshot = afterTopics.snapshot;
    expect(snapshot.plan).toBeNull();
    expect(snapshot.topics).toHaveLength(topics.length);
    expect(snapshot.messages[snapshot.messages.length - 1].card).toMatchObject({ type: "topics" });

    const afterDate = await applyStructuredChanges({
      snapshot,
      today: TODAY,
      engine,
      nextProfile: { ...snapshot.profile, examDate: "2027-02-18" },
      userNote: "পরীক্ষার তারিখ ১৮ ফেব্রুয়ারি ২০২৭ সেট করা হলো",
      fallbackReply: "তারিখ সেভ হলো।",
    });
    snapshot = afterDate.snapshot;
    expect(afterDate.planGenerated).toBe(true);
    expect(snapshot.plan?.examDate).toBe("2027-02-18");
    expect(snapshot.messages[snapshot.messages.length - 1].card).toMatchObject({ type: "plan" });
  });

  it("handles weekly-off negotiation with a gentle recalculated plan", async () => {
    const snapshot = withSampleTopics({
      ...emptySnapshot(),
      profile: { examDate: "2027-02-18" },
    });
    const created = await processUserMessage({
      snapshot,
      userText: "রুটিন বানাও",
      today: TODAY,
      engine,
    });
    expect(created.planGenerated).toBe(true);

    const changed = await processUserMessage({
      snapshot: created.snapshot,
      userText: "শুক্রবারে বিশ্রাম দরকার, পড়ব না।",
      today: TODAY,
      engine,
    });
    expect(changed.planChanged).toBe(true);
    const plan = changed.snapshot.plan!;
    expect(plan.weeklyOffDays).toContain(5);
    const fridayDays = plan.days.filter((d) => new Date(`${d.date}T12:00:00`).getDay() === 5);
    expect(fridayDays.length).toBeGreaterThan(0);
    expect(fridayDays.every((d) => d.kind === "off" && d.newTopics.length === 0 && d.revisionTopics.length === 0)).toBe(true);
    expect(changed.snapshot.profile.weeklyOffDays).toContain(5);

    const last = changed.snapshot.messages[changed.snapshot.messages.length - 1];
    expect(last.card).toMatchObject({ type: "plan" });
    expect(last.text).not.toMatch(/overdue|শাস্তি|অপরাধ|দোষ/i);
  });

  it("records a time-of-day preference without breaking the routine", async () => {
    const snapshot = withSampleTopics({
      ...emptySnapshot(),
      profile: { examDate: "2027-02-18" },
    });
    const created = await processUserMessage({ snapshot, userText: "রুটিন বানাও", today: TODAY, engine });
    const beforePlan = created.snapshot.plan!;
    const res = await processUserMessage({
      snapshot: created.snapshot,
      userText: "আমি সকালে পড়তে পারি না",
      today: TODAY,
      engine,
    });
    expect(res.snapshot.profile.constraintsText).toBeTruthy();
    expect(res.snapshot.plan?.id).toBe(beforePlan.id);
    const last = res.snapshot.messages[res.snapshot.messages.length - 1];
    expect(last.text).toMatch(/ঘড়ির|বাঁধন|চাপ/);
  });

  it("updates exam date via chat", async () => {
    const snapshot = withSampleTopics({
      ...emptySnapshot(),
      profile: { examDate: "2027-02-18" },
    });
    const created = await processUserMessage({ snapshot, userText: "রুটিন বানাও", today: TODAY, engine });
    const res = await processUserMessage({
      snapshot: created.snapshot,
      userText: "পরীক্ষার তারিখ ২০ ফেব্রুয়ারি ২০২৭ হয়ে গেছে",
      today: TODAY,
      engine,
    });
    expect(res.planChanged).toBe(true);
    expect(res.snapshot.plan?.examDate).toBe("2027-02-20");
    expect(res.snapshot.messages[res.snapshot.messages.length - 1].card).toMatchObject({ type: "plan" });
  });

  it("responds to doomscroll guilt without shaming and without changing the plan", async () => {
    const snapshot = withSampleTopics({
      ...emptySnapshot(),
      profile: { examDate: "2027-02-18" },
    });
    const created = await processUserMessage({ snapshot, userText: "রুটিন বানাও", today: TODAY, engine });
    const res = await processUserMessage({
      snapshot: created.snapshot,
      userText: "আজ অনেক স্ক্রল করেছি, কিছু পড়িনি",
      today: TODAY,
      engine,
    });
    expect(res.planChanged).toBe(false);
    const last = res.snapshot.messages[res.snapshot.messages.length - 1];
    expect(last.text).toMatch(/দোষারোপ নয়|শ্বাস|হালকা/);
    expect(last.text).not.toMatch(/overdue|শাস্তি|লজ্জা|অপরাধ/i);
    expect(last.card).toBeUndefined();
  });

  it("switches pace mode via structured change and keeps all topics", async () => {
    const snapshot = withSampleTopics({
      ...emptySnapshot(),
      profile: { examDate: "2027-02-18" },
    });
    const created = await processUserMessage({ snapshot, userText: "রুটিন বানাও", today: TODAY, engine });
    const res = await applyStructuredChanges({
      snapshot: created.snapshot,
      today: TODAY,
      engine,
      requestedMode: "intensive",
      userNote: "ইনটেনসিভ মোডে বদলানো হলো",
      fallbackReply: "মোড বদলানো হলো।",
    });
    expect(res.planChanged).toBe(true);
    const plan = res.snapshot.plan!;
    expect(plan.mode).toBe("intensive");
    expect(plan.revisionPasses).toBe(2);
    expect(plan.days.flatMap((d) => d.newTopics)).toHaveLength(snapshot.topics.length);
    expect(res.snapshot.messages[res.snapshot.messages.length - 1].card).toMatchObject({ type: "plan" });
  });
});

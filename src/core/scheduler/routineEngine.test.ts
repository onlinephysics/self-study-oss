import { describe, expect, it } from "vitest";
import {
  addDaysISO,
  diffDaysISO,
  formatWeekdayDate,
  parseFlexibleDate,
  parsePaceModeFromText,
  parseWeeklyOffDaysFromText,
  toBanglaDigits,
  weekdayOfISO,
} from "../../lib/date";
import { generateRoutine } from "./routineEngine";
import type { Topic } from "../types";

function makeTopics(count: number): Topic[] {
  const subjects = ["পদার্থবিজ্ঞান", "রসায়ন", "উচ্চতর গণিত"];
  return Array.from({ length: count }, (_, i) => ({
    id: `t-${i + 1}`,
    subject: subjects[i % subjects.length],
    chapter: `অধ্যায় ${Math.floor(i / subjects.length) + 1}`,
    title: `টপিক ${i + 1}`,
    difficulty: ((i % 3) + 1) as 1 | 2 | 3,
  }));
}

describe("date helpers", () => {
  it("handles calendar arithmetic across month boundaries", () => {
    expect(addDaysISO("2027-02-27", 2)).toBe("2027-03-01");
    expect(diffDaysISO("2026-12-19", "2027-02-18")).toBe(61);
    expect(weekdayOfISO("2027-02-18")).toBe(4); // Thursday
  });

  it("formats Bangla dates and digits", () => {
    expect(toBanglaDigits("2027-02-18")).toBe("২০২৭-০২-১৮");
    expect(formatWeekdayDate("2027-02-18")).toContain("বৃহস্পতিবার");
  });

  it("parses dates written in Bangla and English", () => {
    const today = "2026-12-19";
    expect(parseFlexibleDate("পরীক্ষা ১৮ ফেব্রুয়ারি ২০২৭", today)).toBe("2027-02-18");
    expect(parseFlexibleDate("exam on 18 February 2027", today)).toBe("2027-02-18");
    expect(parseFlexibleDate("2027-02-18", today)).toBe("2027-02-18");
    expect(parseFlexibleDate("18/02/2027", today)).toBe("2027-02-18");
    expect(parseFlexibleDate("আগামীকাল পরীক্ষা", today)).toBeNull();
  });

  it("detects weekly off requests and pace modes", () => {
    expect(parseWeeklyOffDaysFromText("শুক্রবারে বিশ্রাম দরকার")).toEqual([5]);
    expect(parseWeeklyOffDaysFromText("শনিবার আর রবিবার পড়ব না")).toEqual([0, 6]);
    expect(parseWeeklyOffDaysFromText("আজ অনেক পড়লাম")).toEqual([]);
    expect(parsePaceModeFromText("ইনটেনসিভ মোডে করো")).toBe("intensive");
    expect(parsePaceModeFromText("catch up দরকার")).toBe("catch_up");
  });
});

describe("routineEngine", () => {
  const today = "2026-12-19";
  const exam = "2027-02-18"; // 61 days later

  it("places every topic exactly once and protects exam date", () => {
    const topics = makeTopics(24);
    const result = generateRoutine({ topics, examDate: exam, startDate: today, mode: "balanced" });
    expect(result.ok).toBe(true);
    const plan = result.plan!;
    expect(plan.days[0].date).toBe(today);
    expect(plan.days[plan.days.length - 1].date).toBe(addDaysISO(exam, -1));
    expect(plan.days.some((d) => d.date === exam)).toBe(false);

    const learned = plan.days.flatMap((d) => d.newTopics.map((t) => t.topicId));
    expect(learned).toHaveLength(24);
    expect(new Set(learned).size).toBe(24);
  });

  it("keeps a revision runway before the exam and fills it with revision topics", () => {
    const result = generateRoutine({
      topics: makeTopics(24),
      examDate: exam,
      startDate: today,
      mode: "balanced",
    });
    const plan = result.plan!;
    expect(plan.revisionDays).toBeGreaterThan(0);
    expect(plan.revisionStartDate).not.toBeNull();
    expect(plan.revisionStartDate! > plan.learningEndDate).toBe(true);

    const revisionDays = plan.days.filter((d) => d.kind === "revision");
    expect(revisionDays).toHaveLength(plan.revisionDays);
    const reviewedIds = revisionDays.flatMap((d) => d.revisionTopics.map((t) => t.topicId));
    expect(reviewedIds).toHaveLength(24);
    expect(new Set(reviewedIds).size).toBe(24);

    const learningEndIndex = plan.days.findIndex((d) => d.date === plan.learningEndDate);
    const revisionStartIndex = plan.days.findIndex((d) => d.kind === "revision");
    expect(revisionStartIndex).toBe(learningEndIndex + 1);
    expect(plan.days.slice(revisionStartIndex).every((d) => d.kind === "revision" || d.kind === "off" || d.kind === "anchor")).toBe(true);
  });

  it("excludes weekly off days and anchors from study days", () => {
    const friday = "2026-12-25";
    const result = generateRoutine({
      topics: makeTopics(20),
      examDate: exam,
      startDate: today,
      mode: "balanced",
      weeklyOffDays: [5],
      anchors: [{ date: friday, label: "টুর্নামেন্ট" }],
    });
    const plan = result.plan!;
    expect(result.ok).toBe(true);

    const offDay = plan.days.find((d) => d.date === friday);
    expect(offDay?.kind).toBe("anchor");
    expect(offDay?.label).toBe("টুর্নামেন্ট");
    expect(offDay?.newTopics).toHaveLength(0);

    // All Fridays are off unless anchored
    for (const day of plan.days) {
      if (weekdayOfISO(day.date) === 5 && day.date !== friday) {
        expect(day.kind).toBe("off");
        expect(day.newTopics).toHaveLength(0);
        expect(day.revisionTopics).toHaveLength(0);
      }
    }

    const learned = plan.days.flatMap((d) => d.newTopics);
    expect(learned).toHaveLength(20);
  });

  it("interleaves subjects within a day", () => {
    const result = generateRoutine({
      topics: makeTopics(30),
      examDate: "2027-01-08",
      startDate: today,
      mode: "intensive",
    });
    const plan = result.plan!;
    const firstDayWithMany = plan.days.find((d) => d.newTopics.length >= 2)!;
    expect(firstDayWithMany).toBeTruthy();
    const subjects = firstDayWithMany.newTopics.map((t) => t.subject);
    expect(new Set(subjects).size).toBeGreaterThan(1);
  });

  it("gives intensive mode more revision days than balanced, and catch-up fewer", () => {
    const base = { topics: makeTopics(30), examDate: "2027-04-19", startDate: today };
    const balanced = generateRoutine({ ...base, mode: "balanced" }).plan!;
    const intensive = generateRoutine({ ...base, mode: "intensive" }).plan!;
    const catchUp = generateRoutine({ ...base, mode: "catch_up" }).plan!;
    expect(intensive.revisionDays).toBeGreaterThan(balanced.revisionDays);
    expect(balanced.revisionDays).toBeGreaterThan(catchUp.revisionDays);
    expect(intensive.revisionPasses).toBe(2);
    expect(intensive.days.filter((d) => d.kind === "revision").flatMap((d) => d.revisionTopics)).toHaveLength(60);
  });

  it("warns honestly when timeline is extremely tight", () => {
    const result = generateRoutine({
      topics: makeTopics(80),
      examDate: addDaysISO(today, 5),
      startDate: today,
      mode: "balanced",
    });
    expect(result.ok).toBe(true);
    expect(result.plan!.warnings.length).toBeGreaterThan(0);
    expect(result.plan!.warnings.join(" ")).toMatch(/সময় খুব কম|রিভিশনের/);
  });

  it("rejects past exam dates and empty topics gracefully", () => {
    expect(generateRoutine({ topics: [], examDate: exam, startDate: today, mode: "balanced" }).ok).toBe(false);
    const past = generateRoutine({
      topics: makeTopics(5),
      examDate: today,
      startDate: today,
      mode: "balanced",
    });
    expect(past.ok).toBe(false);
    expect(past.error).toBeTruthy();
  });

  it("returns an error when every day is blocked", () => {
    const result = generateRoutine({
      topics: makeTopics(5),
      examDate: addDaysISO(today, 3),
      startDate: today,
      mode: "balanced",
      anchors: [
        { date: today, label: "কিছু" },
        { date: addDaysISO(today, 1), label: "কিছু" },
        { date: addDaysISO(today, 2), label: "কিছু" },
      ],
    });
    expect(result.ok).toBe(false);
  });
});

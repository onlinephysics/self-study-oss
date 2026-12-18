import { normalizeDigits } from "../../lib/date";
import type { Topic, TopicDifficulty } from "../types";
import { SAMPLE_HSC_TOPICS_TEXT } from "../samples/sampleTopics";

export interface ParsedTopicsResult {
  topics: Topic[];
  errors: string[];
}

function parseDifficulty(raw: string | undefined): TopicDifficulty {
  if (!raw) return 2;
  const cleaned = normalizeDigits(raw).trim().toLowerCase();
  if (!cleaned) return 2;
  if (cleaned === "1" || cleaned === "সহজ" || cleaned === "easy") return 1;
  if (cleaned === "3" || cleaned === "কঠিন" || cleaned === "hard") return 3;
  return 2;
}

function stripLinePrefix(line: string): string {
  return line
    .replace(/^\s*(?:[-*•]+|\d+[.)])\s+/, "")
    .trim();
}

/**
 * Parse one-topic-per-line text.
 * Supported formats:
 *   বিষয় | অধ্যায় | টপিক | 2
 *   বিষয় | টপিক
 *   টপিক (subject defaults to সাধারণ)
 */
export function parseTopicLines(text: string, idPrefix = `topic-${Date.now().toString(36)}`): ParsedTopicsResult {
  const topics: Topic[] = [];
  const errors: string[] = [];
  const lines = text.split(/\r?\n/);

  lines.forEach((rawLine, index) => {
    const lineNumber = index + 1;
    const line = stripLinePrefix(rawLine);
    if (!line || line.startsWith("#")) return;

    const parts = line
      .split(/\s*[|｜]\s*/)
      .map((part) => part.trim())
      .filter((part) => part.length > 0);

    let subject = "সাধারণ";
    let chapter: string | undefined;
    let title = "";
    let difficultyRaw: string | undefined;

    if (parts.length >= 4) {
      subject = parts[0];
      chapter = parts[1] || undefined;
      title = parts.slice(2, parts.length - 1).join(" | ");
      difficultyRaw = parts[parts.length - 1];
    } else if (parts.length === 3) {
      subject = parts[0];
      chapter = parts[1] || undefined;
      title = parts[2];
    } else if (parts.length === 2) {
      subject = parts[0];
      title = parts[1];
    } else if (parts.length === 1) {
      title = parts[0];
    } else {
      return;
    }

    if (!title) {
      errors.push(`${lineNumber} নম্বর লাইনে টপিকের নাম নেই।`);
      return;
    }

    topics.push({
      id: `${idPrefix}-${index + 1}`,
      subject: subject || "সাধারণ",
      chapter,
      title,
      difficulty: parseDifficulty(difficultyRaw),
    });
  });

  return { topics, errors };
}

export function topicsToText(topics: Topic[]): string {
  return topics
    .map((topic) => {
      const chapter = topic.chapter ? topic.chapter : "সাধারণ";
      return `${topic.subject} | ${chapter} | ${topic.title} | ${topic.difficulty}`;
    })
    .join("\n");
}

export function groupTopicsBySubject(topics: Topic[]): Array<{ subject: string; topics: Topic[] }> {
  const groups = new Map<string, Topic[]>();
  for (const topic of topics) {
    if (!groups.has(topic.subject)) groups.set(topic.subject, []);
    groups.get(topic.subject)!.push(topic);
  }
  return [...groups.entries()].map(([subject, list]) => ({ subject, topics: list }));
}

export function uniqueSubjects(topics: Topic[]): string[] {
  return [...new Set(topics.map((topic) => topic.subject))];
}

export function difficultyLabel(difficulty: TopicDifficulty): string {
  if (difficulty === 1) return "সহজ";
  if (difficulty === 3) return "কঠিন";
  return "মাঝারি";
}

export { SAMPLE_HSC_TOPICS_TEXT };

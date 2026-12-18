import { describe, expect, it } from "vitest";
import { parseTopicLines, topicsToText } from "./topicParser";
import { SAMPLE_HSC_TOPICS_TEXT } from "../samples/sampleTopics";

describe("topicParser", () => {
  it("parses the HSC sample fixture", () => {
    const result = parseTopicLines(SAMPLE_HSC_TOPICS_TEXT, "fixture");
    expect(result.errors).toEqual([]);
    expect(result.topics.length).toBeGreaterThanOrEqual(24);
    expect(new Set(result.topics.map((t) => t.subject))).toEqual(
      new Set(["পদার্থবিজ্ঞান ১ম পত্র", "রসায়ন ১ম পত্র", "উচ্চতর গণিত ১ম পত্র", "তথ্য ও যোগাযোগ প্রযুক্তি", "ইংরেজি"]),
    );
    expect(result.topics.every((t) => t.title.length > 0)).toBe(true);
    expect(result.topics.some((t) => t.difficulty === 3)).toBe(true);
  });

  it("handles flexible columns, Bangla digits and comments", () => {
    const text = `
# comment
পদার্থবিজ্ঞান | কাজ ও শক্তি
রসায়ন | অধ্যায় ৩ | বন্ধন | ৩
- গণিত | অধ্যায় ৭ | ত্রিকোণমিতি | সহজ
শুধু একটা টপিক
    `;
    const { topics, errors } = parseTopicLines(text, "x");
    expect(errors).toEqual([]);
    expect(topics).toHaveLength(4);
    expect(topics[0]).toMatchObject({ subject: "পদার্থবিজ্ঞান", title: "কাজ ও শক্তি", difficulty: 2 });
    expect(topics[1]).toMatchObject({ subject: "রসায়ন", chapter: "অধ্যায় ৩", title: "বন্ধন", difficulty: 3 });
    expect(topics[2]).toMatchObject({ subject: "গণিত", title: "ত্রিকোণমিতি", difficulty: 1 });
    expect(topics[3]).toMatchObject({ subject: "সাধারণ", title: "শুধু একটা টপিক", difficulty: 2 });
  });

  it("round-trips topicsToText", () => {
    const { topics } = parseTopicLines(SAMPLE_HSC_TOPICS_TEXT, "rt");
    const parsedAgain = parseTopicLines(topicsToText(topics), "rt2");
    expect(parsedAgain.errors).toEqual([]);
    expect(parsedAgain.topics).toHaveLength(topics.length);
    expect(parsedAgain.topics[0].title).toBe(topics[0].title);
    expect(parsedAgain.topics[0].difficulty).toBe(topics[0].difficulty);
  });
});

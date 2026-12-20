import { afterEach, describe, expect, it, vi } from "vitest";
import { GeminiAgentEngine } from "./geminiEngine";

// Keep test fixtures local and tiny.
const originalFetch = globalThis.fetch;

afterEach(() => {
  globalThis.fetch = originalFetch;
  vi.restoreAllMocks();
});

const baseCtx = {
  today: "2026-12-19",
  profile: {},
  topics: [],
  plan: null,
  messages: [],
  userText: "আমার পরীক্ষা ১৮ ফেব্রুয়ারি ২০২৭, রুটিন বানাও",
};

function mockGeminiResponse(payload: unknown, expectedModel = "gemini-3.5-flash-lite") {
  return vi.fn(async (url: string, init?: RequestInit) => {
    expect(url).toContain(`generativelanguage.googleapis.com/v1beta/models/${expectedModel}:generateContent`);
    expect((init?.headers as Record<string, string>)["x-goog-api-key"]).toBe("test-key");
    const body = JSON.parse(String(init?.body));
    expect(body.generationConfig.responseMimeType).toBe("application/json");
    expect(body.systemInstruction.parts[0].text.length).toBeGreaterThan(50);
    return new Response(
      JSON.stringify({
        candidates: [{ content: { role: "model", parts: [{ text: JSON.stringify(payload) }] } }],
      }),
      { status: 200, headers: { "Content-Type": "application/json" } },
    );
  });
}

describe("GeminiAgentEngine", () => {
  it("parses interpret JSON including snake_case fields", async () => {
    globalThis.fetch = mockGeminiResponse({
      reply: "বুঝেছি, রুটিন সাজিয়ে দিচ্ছি।",
      intent: "create_routine",
      profile_patch: { examDate: "2027-02-18" },
      routine_mode: "balanced",
    }) as unknown as typeof fetch;
    const engine = new GeminiAgentEngine("test-key", "gemini-3.5-flash-lite");
    const raw = await engine.interpret(baseCtx);
    expect(raw).toMatchObject({
      reply: "বুঝেছি, রুটিন সাজিয়ে দিচ্ছি।",
      intent: "create_routine",
      profilePatch: { examDate: "2027-02-18" },
      routineMode: "balanced",
    });
  });

  it("extracts JSON even when the model wraps it in a code fence", async () => {
    globalThis.fetch = vi.fn(async () =>
      new Response(
        JSON.stringify({
          candidates: [
            {
              content: {
                parts: [{ text: '```json\n{"reply":"ঠিক আছে","intent":"chat"}\n```' }],
              },
            },
          ],
        }),
        { status: 200, headers: { "Content-Type": "application/json" } },
      ),
    ) as unknown as typeof fetch;
    const engine = new GeminiAgentEngine("test-key", "gemini-3.5-flash-lite");
    const raw = await engine.interpret(baseCtx);
    expect(raw.reply).toBe("ঠিক আছে");
    expect(raw.intent).toBe("chat");
  });

  it("parses explain JSON reply", async () => {
    globalThis.fetch = mockGeminiResponse({ reply: "তোমার রুটিন তৈরি — কোনো চাপ নেই।" }) as unknown as typeof fetch;
    const engine = new GeminiAgentEngine("test-key", "gemini-3.5-flash-lite");
    const reply = await engine.explain({
      plan: {
        id: "p1",
        mode: "balanced",
        createdAt: "2026-12-19T00:00:00.000Z",
        startDate: "2026-12-19",
        examDate: "2027-02-18",
        topics: [],
        days: [],
        learningEndDate: "2027-02-04",
        revisionStartDate: "2027-02-05",
        learningDays: 48,
        revisionDays: 13,
        revisionPasses: 1,
        totalTopics: 26,
        avgNewPerDay: 0.5,
        maxTopicsInADay: 1,
        anchors: [],
        weeklyOffDays: [],
        warnings: [],
      },
      profile: {},
      isNew: true,
      previousPlan: null,
      userText: "",
      changeSummary: "প্রথম রুটিন তৈরি হয়েছে।",
      daysLeft: 61,
    });
    expect(reply).toBe("তোমার রুটিন তৈরি — কোনো চাপ নেই।");
  });

  it("falls back to raw text when the model does not return JSON", async () => {
    globalThis.fetch = vi.fn(async () =>
      new Response(
        JSON.stringify({ candidates: [{ content: { parts: [{ text: "সরাসরি বাংলা উত্তর" }] } }] }),
        { status: 200, headers: { "Content-Type": "application/json" } },
      ),
    ) as unknown as typeof fetch;
    const engine = new GeminiAgentEngine("test-key", "gemini-3.5-flash-lite");
    const raw = await engine.interpret(baseCtx);
    expect(raw).toEqual({ reply: "সরাসরি বাংলা উত্তর", intent: "chat" });
  });

  it("falls back to the next model when the first hits its free quota (429)", async () => {
    let calls = 0;
    globalThis.fetch = vi.fn(async (url: string) => {
      calls += 1;
      if (calls === 1) {
        expect(url).toContain("gemini-4-hydrogen");
        return new Response(JSON.stringify({ error: { message: "Resource exhausted" } }), {
          status: 429,
          headers: { "Content-Type": "application/json" },
        });
      }
      expect(url).toContain("gemini-3.5-flash-lite");
      return new Response(
        JSON.stringify({
          candidates: [{ content: { parts: [{ text: '{"reply":"fallback ঠিক আছে","intent":"chat"}' }] } }],
        }),
        { status: 200, headers: { "Content-Type": "application/json" } },
      );
    }) as unknown as typeof fetch;
    const engine = new GeminiAgentEngine("test-key", ["gemini-4-hydrogen", "gemini-3.5-flash-lite"]);
    const raw = await engine.interpret(baseCtx);
    expect(calls).toBe(2);
    expect(raw.reply).toBe("fallback ঠিক আছে");
  });
});

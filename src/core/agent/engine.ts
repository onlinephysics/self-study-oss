import type { ChatMessage, PaceMode, RoutinePlan, StudentProfile, Topic } from "../types";

export interface InterpretContext {
  today: string;
  profile: StudentProfile;
  topics: Topic[];
  plan: RoutinePlan | null;
  messages: ChatMessage[];
  userText: string;
}

export interface ExplainContext {
  plan: RoutinePlan;
  profile: StudentProfile;
  isNew: boolean;
  previousPlan: RoutinePlan | null;
  userText: string;
  changeSummary: string;
  daysLeft: number;
}

/** Raw, untrusted turn data returned by a model. agentCore sanitises every field. */
export interface AgentTurnRaw {
  reply?: unknown;
  intent?: unknown;
  profilePatch?: unknown;
  topicsAdd?: unknown;
  topicsRemoveTitles?: unknown;
  routineMode?: unknown;
}

export interface AgentEngine {
  interpret(ctx: InterpretContext): Promise<AgentTurnRaw>;
  explain(ctx: ExplainContext): Promise<string>;
}

/** Extract the first JSON object from a model reply, tolerating code fences. */
export function parseJsonObject(text: string): Record<string, unknown> | null {
  const trimmed = text.trim();
  if (!trimmed) return null;

  const candidates: string[] = [];
  const fenced = /```(?:json)?\s*([\s\S]*?)```/i.exec(trimmed);
  if (fenced) candidates.push(fenced[1].trim());
  candidates.push(trimmed);
  const start = trimmed.indexOf("{");
  const end = trimmed.lastIndexOf("}");
  if (start >= 0 && end > start) candidates.push(trimmed.slice(start, end + 1));

  for (const candidate of candidates) {
    try {
      const parsed = JSON.parse(candidate);
      if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
        return parsed as Record<string, unknown>;
      }
    } catch {
      // try next candidate
    }
  }
  return null;
}

export function describeEngineError(error: unknown): string {
  if (error && typeof error === "object" && "message" in error && typeof (error as { message: unknown }).message === "string") {
    const message = (error as { message: string }).message;
    if (message === "Failed to fetch" || /network/i.test(message)) {
      return "নেটওয়ার্কে সমস্যা হচ্ছে — ইন্টারনেট দেখে আবার চেষ্টা করো।";
    }
    if (message.length > 260) return "একটু সমস্যা হলো — আবার চেষ্টা করো।";
    return message;
  }
  return "একটু সমস্যা হলো — আবার চেষ্টা করো।";
}

export type { PaceMode };

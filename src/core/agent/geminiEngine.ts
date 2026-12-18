import { generateGeminiJson } from "../ai/gemini";
import {
  buildExplainSystemPrompt,
  buildExplainUserPrompt,
  buildInterpretSystemPrompt,
  buildInterpretUserPrompt,
} from "./prompts";
import { parseJsonObject, type AgentEngine, type AgentTurnRaw, type ExplainContext, type InterpretContext } from "./engine";

export class GeminiAgentEngine implements AgentEngine {
  private readonly apiKey: string;
  private readonly model: string;

  constructor(apiKey: string, model: string) {
    this.apiKey = apiKey;
    this.model = model;
  }

  async interpret(ctx: InterpretContext): Promise<AgentTurnRaw> {
    const raw = await generateGeminiJson({
      apiKey: this.apiKey,
      model: this.model,
      systemInstruction: buildInterpretSystemPrompt(ctx.today),
      userPrompt: buildInterpretUserPrompt({
        today: ctx.today,
        profile: ctx.profile,
        topics: ctx.topics,
        plan: ctx.plan,
        messages: ctx.messages,
        userText: ctx.userText,
      }),
      temperature: 0.55,
      maxOutputTokens: 1200,
    });
    const parsed = parseJsonObject(raw);
    if (!parsed) {
      // The model sometimes answers with plain text; keep the reply usable.
      return { reply: raw.slice(0, 1200), intent: "chat" };
    }
    return {
      reply: parsed.reply,
      intent: parsed.intent,
      profilePatch: parsed.profile_patch ?? parsed.profilePatch,
      topicsAdd: parsed.topics_add ?? parsed.topicsAdd,
      topicsRemoveTitles: parsed.topics_remove_titles ?? parsed.topicsRemoveTitles,
      routineMode: parsed.routine_mode ?? parsed.routineMode,
    };
  }

  async explain(ctx: ExplainContext): Promise<string> {
    const raw = await generateGeminiJson({
      apiKey: this.apiKey,
      model: this.model,
      systemInstruction: buildExplainSystemPrompt(),
      userPrompt: buildExplainUserPrompt({
        plan: ctx.plan,
        profile: ctx.profile,
        isNew: ctx.isNew,
        previousPlan: ctx.previousPlan,
        userText: ctx.userText,
        changeSummary: ctx.changeSummary,
        daysLeft: ctx.daysLeft,
      }),
      temperature: 0.45,
      maxOutputTokens: 450,
    });
    const parsed = parseJsonObject(raw);
    if (parsed && typeof parsed.reply === "string" && parsed.reply.trim()) return parsed.reply.trim();
    return raw.trim();
  }
}

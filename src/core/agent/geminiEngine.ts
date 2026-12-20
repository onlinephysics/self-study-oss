import { AiError, generateGeminiJson } from "../ai/gemini";
import {
  buildExplainSystemPrompt,
  buildExplainUserPrompt,
  buildInterpretSystemPrompt,
  buildInterpretUserPrompt,
} from "./prompts";
import { parseJsonObject, type AgentEngine, type AgentTurnRaw, type ExplainContext, type InterpretContext } from "./engine";

function isFallbackWorthy(error: unknown): boolean {
  if (!(error instanceof AiError)) return false;
  // Quota exhausted or model unavailable on this key/tier → try the next model in the chain.
  return error.kind === "rate_limit" || error.kind === "model";
}

export class GeminiAgentEngine implements AgentEngine {
  private readonly apiKey: string;
  private readonly models: string[];

  /** Accepts one model id or an ordered fallback chain (quota-aware). */
  constructor(apiKey: string, model: string | string[]) {
    this.apiKey = apiKey;
    const list = (Array.isArray(model) ? model : [model]).map((m) => m.trim()).filter(Boolean);
    this.models = [...new Set(list)];
  }

  private async generateWithFallback(opts: {
    systemInstruction: string;
    userPrompt: string;
    temperature: number;
    maxOutputTokens: number;
  }): Promise<string> {
    let lastError: unknown = null;
    for (let index = 0; index < this.models.length; index++) {
      try {
        return await generateGeminiJson({
          apiKey: this.apiKey,
          model: this.models[index],
          systemInstruction: opts.systemInstruction,
          userPrompt: opts.userPrompt,
          temperature: opts.temperature,
          maxOutputTokens: opts.maxOutputTokens,
        });
      } catch (error) {
        lastError = error;
        const hasNext = index < this.models.length - 1;
        if (!hasNext || !isFallbackWorthy(error)) throw error;
        // else: quota/model issue on this model → try the next one silently.
      }
    }
    throw lastError ?? new AiError("কোনো মডেল ব্যবহার করা গেল না।", "model");
  }

  async interpret(ctx: InterpretContext): Promise<AgentTurnRaw> {
    const raw = await this.generateWithFallback({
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
    const raw = await this.generateWithFallback({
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

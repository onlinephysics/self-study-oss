import { normalizeDigits, parseFlexibleDate, parsePaceModeFromText, parseWeeklyOffDaysFromText } from "../../lib/date";
import type { AgentEngine, AgentTurnRaw, ExplainContext, InterpretContext } from "./engine";
import type { PaceMode } from "../types";
import { toBanglaDigits } from "../../lib/date";

function hasAny(text: string, patterns: RegExp[]): boolean {
  return patterns.some((p) => p.test(text));
}

/**
 * Deterministic "AI" used only for ?mock=1 QA previews and automated tests.
 * It mirrors the conversational contract without any network calls.
 */
export class MockAgentEngine implements AgentEngine {
  async interpret(ctx: InterpretContext): Promise<AgentTurnRaw> {
    const text = ctx.userText.trim();
    const today = ctx.today;
    const detDate = parseFlexibleDate(text, today);
    const detOffs = parseWeeklyOffDaysFromText(text);
    const detMode = parsePaceModeFromText(text);

    const asksCreate = hasAny(text, [/রুটিন\s*(বানাও|তৈরি|সাজাও|দাও)/, /plan\s*(ban|make)/i, /রুটিন\s*চাই/]);
    const asksChange = detOffs.length > 0 || detDate !== null || detMode !== null || /পরীক্ষার তারিখ|বিশ্রাম|রুটিন.*বদল|পরে\s*কর|কম\s*কর|হালকা\s*কর/i.test(text);

    const patch: Record<string, unknown> = {};
    if (detDate) patch.examDate = detDate;
    if (detOffs.length > 0) {
      patch.weeklyOffDays = [...new Set([...(ctx.profile.weeklyOffDays ?? []), ...detOffs])].sort((a, b) => a - b);
    }
    if (/সকালে|সকাল/.test(text) && /পারি না|পড়তে পারি না|পারিনা/.test(text)) {
      patch.constraintsText = [ctx.profile.constraintsText, text].filter(Boolean).join(" · ");
    }
    if (/স্ক্রল|রিলস|টিকটক|shorts/i.test(text)) {
      patch.doomscrollTrigger = text;
      patch.feelings = ctx.profile.feelings || "স্ক্রল করতে করতে মন পড়ায় বসছে না";
    }
    if (/টেনশন|চাপ|ভয়|কষ্ট|পারছি না|পিছিয়ে/i.test(text) && !patch.feelings) {
      patch.feelings = text;
    }
    const classMatch = /(HSC|SSC|ক্লাস\s*\d+|[৬৭৮৯]|১০|১১|১২)\s*(শ্রেণি|শ্রেণী)?/i.exec(text);
    if (classMatch && !ctx.profile.classGoal) patch.classGoal = classMatch[0].trim();

    let intent = "chat";
    if (ctx.plan && asksChange) intent = "modify_routine";
    else if (!ctx.plan && asksCreate) intent = "create_routine";
    else if (!ctx.plan && (detDate || detOffs.length > 0)) intent = "update_profile";

    let reply = "";
    const hasTopics = ctx.topics.length > 0;
    const examDate = typeof patch.examDate === "string" ? patch.examDate : ctx.profile.examDate;

    if (/স্ক্রল|রিলস|টিকটক|shorts/i.test(text)) {
      reply = "ওই তো — এমন দিন থাকে যখন কিছুই করতে ইচ্ছে করে না। দোষারোপ নয়, একটু শ্বাস নাও; আমরা রুটিনটা তোমার গতিতে হালকা করে সাজিয়ে নেব।";
    } else if (!hasTopics && !examDate) {
      reply = "আমি তোমার সঙ্গে আছি। শুরু করতে দুটো জিনিস দরকার: কোন কোন টপিক/অধ্যায় পড়তে হবে, আর পরীক্ষার তারিখ কবে? টপিক লিস্ট নিচের বাটন দিয়ে বসাতে পারো, অথবা এখানেই লিখে দাও।";
    } else if (!hasTopics) {
      reply = "পরীক্ষার তারিখটা নোট করেছি। এখন কোন কোন বিষয়/অধ্যায়ের টপিক পড়তে হবে সেটা দরকার — টপিক লিস্ট কার্ডে বসিয়ে দাও তো।";
    } else if (!examDate) {
      reply = "টপিক লিস্ট পেয়েছি। পরীক্ষার তারিখটা বলো তো (যেমন ১৮ ফেব্রুয়ারি ২০২৭) — তারপর একটা শান্ত রুটিন সাজিয়ে দেব।";
    } else if (ctx.plan && asksChange) {
      if (detOffs.length > 0) reply = "আচ্ছা, ওই দিনটা বিশ্রামের জন্য সরিয়ে রাখছি — বাকি দিনগুলোতে একটু ভাগ করে সাজিয়ে দিচ্ছি।";
      else if (detDate) reply = "পরীক্ষার তারিখ হালনাগাদ করে রুটিনটা আবার সাজিয়ে দিচ্ছি।";
      else if (detMode) reply = "মোডটা বদলে রুটিনটা আবার সাজিয়ে দিচ্ছি।";
      else if (/সকালে/.test(text)) reply = "রুটিনে ঘড়ির কোনো বাঁধন নেই — সকালে না পারলে অন্য সময়ে পড়ো, চাপ নেই। এই কথাটা মনে রাখব।";
      else reply = "আচ্ছা, বুঝেছি। রুটিনে যা দরকার সেটা হালনাগাদ করে দিচ্ছি।";
    } else if (/সকালে/.test(text)) {
      reply = "রুটিনে ঘড়ির কোনো বাঁধন নেই — সকালে না পারলে যখন মনোযোগ ভালো লাগে তখনই পড়ো, চাপ নেই। এটা মনে রাখছি।";
    } else if (asksCreate || (hasTopics && examDate && !ctx.plan)) {
      reply = "বুঝেছি! তোমার টপিক আর তারিখ মিলিয়ে একটা শান্ত রুটিন সাজিয়ে দিচ্ছি।";
    } else {
      reply = "আচ্ছা, বুঝেছি। রুটিন নিয়ে যা খুশি বলো — পরীক্ষার তারিখ, বিশ্রামের দিন, টপিক — সব মিলিয়ে সাজিয়ে নেব।";
    }

    return {
      reply,
      intent,
      profilePatch: Object.keys(patch).length ? patch : null,
      routineMode: detMode,
    };
  }

  async explain(ctx: ExplainContext): Promise<string> {
    const { plan, isNew, daysLeft, changeSummary } = ctx;
    const modeLabel: Record<PaceMode, string> = {
      balanced: "ব্যালান্সড",
      intensive: "ইনটেনসিভ",
      catch_up: "ক্যাচ-আপ",
    };
    const warn = plan.warnings.length ? `\n\n${plan.warnings.join(" ")}` : "";
    if (isNew) {
      return `তোমার ${toBanglaDigits(plan.totalTopics)}টা টপিকের জন্য একটা শান্ত রুটিন সাজিয়ে দিলাম — ${toBanglaDigits(plan.learningDays)} দিনে নতুন শেখা, শেষ ${toBanglaDigits(plan.revisionDays)} দিন শুধু রিভিশন, পরীক্ষা থেকে বাকি ${toBanglaDigits(Math.max(0, daysLeft))} দিন। ঘড়ির কোনো বাঁধন নেই, দিনে গড়ে প্রায় ${toBanglaDigits(plan.avgNewPerDay)}টা টপিক — মনোযোগ ভালো থাকলে আগেই শেষ করে ফেলো! (${modeLabel[plan.mode]} মোড)${warn}`;
    }
    const cleanedChange = changeSummary.replace(/।\s*$/, "");
    return `${cleanedChange || "রুটিনটা হালনাগাদ করেছি"}। পরীক্ষার তারিখ আর রিভিশনের সুযোগ ঠিক রেখে বাকি দিনগুলোতে টপিকগুলো আবার ভাগ করে দিয়েছি — কোনো চাপ নেই।${warn}`;
  }
}

export function formatBanglaNumber(value: number): string {
  return toBanglaDigits(normalizeDigits(String(value)));
}

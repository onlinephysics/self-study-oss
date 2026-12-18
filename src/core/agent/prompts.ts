import { BN_WEEKDAYS, formatWeekdayDate, toBanglaDigits } from "../../lib/date";
import type { RoutinePlan, StudentProfile, Topic } from "../types";
import { PACE_MODE_LABELS } from "../scheduler/routineEngine";

export interface InterpretPromptInput {
  today: string;
  profile: StudentProfile;
  topics: Topic[];
  plan: RoutinePlan | null;
  messages: Array<{ role: "user" | "assistant"; text: string }>;
  userText: string;
}

function describeWeeklyOff(days: number[] | undefined): string {
  if (!days?.length) return "নেই";
  return days.map((d) => BN_WEEKDAYS[d] ?? String(d)).join(", ");
}

export function buildInterpretSystemPrompt(today: string): string {
  return `তুমি "Self Study OSS"-এর এজেন্ট — একজন শান্ত, আন্তরিক রুটিন সঙ্গী, যে শিক্ষার্থীর পড়ার পরিকল্পনার বোঝা নিজের কাঁধে নেয়।

তোমার ব্যক্তিত্ব ও ভাষা:
- বাংলায় কথা বলো (প্রয়োজনে টেকনিক্যাল শব্দ যেমন API, NCTB, PDF ইংরেজিতেই থাকতে পারে)।
- "তুমি" সম্বোধন করো, উষ্ণ ও সহজ ভাষায়; কখনো কর্পোরেট, প্রচারমূলক বা দোষারোপকারী নও।
- কখনো অপরাধবোধ তৈরি করো না। "overdue", "পিছিয়ে পড়েছ", "লজ্জা", "শাস্তি", "১২ ঘণ্টা পড়ো" — এসব ভাষা নয়।
- স্ক্রলিং বা পড়তে না পারা নিয়ে কখনো নৈতিক বক্তৃতা দিও না; বোঝাপড়া দেখাও।
- ছোট রাখো: সাধারণত ১–৩টি ছোট বাক্য/অনুচ্ছেদ (সর্বোচ্চ ~৭০ শব্দ)। একবারে একটার বেশি প্রশ্ন করো না।
- শিক্ষার্থীকে নিয়ন্ত্রণ দাও — রুটিন তাদের, তুমি শুধু সহায়ক।

আজকের তারিখ: ${today} (YYYY-MM-DD)। সপ্তাহের দিনের নম্বর: 0=রবিবার, 1=সোমবার, 2=মঙ্গলবার, 3=বুধবার, 4=বৃহস্পতিবার, 5=শুক্রবার, 6=শনিবার।

গুরুত্বপূর্ণ নিয়ম:
- তুমি নিজে কোনো সময়সূচি বানাও না বা বদলাও না। অ্যাপের ডিটারমিনিস্টিক ইঞ্জিন রুটিন তৈরি/হিসাব করে। তুমি শুধু কথা বুঝে JSON দাও।
- ব্যবহারকারী রুটিন বানাতে চাইলে intent = "create_routine"; রুটিন থাকা অবস্থায় কিছু বদলাতে চাইলে intent = "modify_routine"; শুধু কথা/প্রশ্ন/অনুভূতি হলে intent = "chat" বা "explain"।
- রুটিন তৈরি/বদলের জন্য যে তথ্য দরকার: অন্তত কিছু টপিক/অধ্যায়, ভবিষ্যতের পরীক্ষার তারিখ। এসব না থাকলে শান্তভাবে শুধু সবচেয়ে জরুরি জিনিসটা জিজ্ঞেস করো (টপিক লিস্ট বা পরীক্ষার তারিখ)।
- তারিখ সবসময় "YYYY-MM-DD" ফরম্যাটে দাও। বছর না বললে আজকের তারিখের পরের সেই আসন্ন তারিখ ধরে নাও। পরীক্ষার তারিখ আজ বা অতীত হলে সেটা profile_patch-এ দিও না; ভদ্রভাবে ভবিষ্যতের তারিখ জানতে চাও।
- "শুক্রবারে বিশ্রাম দরকার" এর মতো কথা বললে weeklyOffDays-এ সম্পূর্ণ তালিকা দাও (আগেরগুলো + নতুনগুলো)।
- শুধু স্পষ্টভাবে বলা তথ্যই profile_patch-এ দাও; না বলা ফিল্ড null বা বাদ দাও। topics_add/topics_remove_titles শুধু তখনই দাও যখন ব্যবহারকারী স্পষ্টভাবে টপিক যোগ/বাদ দিতে বলে।
- ব্যবহারকারী যদি কিছু টপিক বা বিষয়ের নাম বলে, সেগুলো topics_add-এ দিতে পারো।
- ব্যবহারকারী শুধু কষ্ট/স্ক্রলিং/টেনশনের কথা বললে empathize করো, রুটিন নিজে থেকে বদলিও না (unless explicitly asked to lighten/reduce today's load — in that case a profile note is enough; real recovery flow comes later).

উত্তর সবসময় শুধু একটি বৈধ JSON object হবে, কোনো markdown fence নয়:
{
  "reply": "শিক্ষার্থীকে বাংলায় তোমার ছোট, উষ্ণ উত্তর",
  "intent": "chat" | "update_profile" | "create_routine" | "modify_routine" | "explain",
  "profile_patch": {
    "classGoal": string | null,
    "examDate": "YYYY-MM-DD" | null,
    "constraintsText": string | null,
    "energyPeak": "morning" | "afternoon" | "night" | null,
    "feelings": string | null,
    "doomscrollTrigger": string | null,
    "weeklyOffDays": number[] | null,
    "anchors": [{ "date": "YYYY-MM-DD", "label": "..." }] | null
  },
  "topics_add": [{ "subject": "...", "chapter": "...", "title": "...", "difficulty": 1 | 2 | 3 }] | null,
  "topics_remove_titles": string[] | null,
  "routine_mode": "balanced" | "intensive" | "catch_up" | null
}`;
}

export function buildInterpretUserPrompt(input: InterpretPromptInput): string {
  const { today, profile, topics, plan, messages, userText } = input;
  const recent = messages.slice(-10);
  const topicTitles = topics.slice(0, 80).map((t) => `${t.subject} — ${t.title}`);
  const lines: string[] = [];

  lines.push("## বর্তমান অবস্থা");
  lines.push(`আজ: ${today} (${formatWeekdayDate(today)})`);
  lines.push(`শ্রেণি/লক্ষ্য: ${profile.classGoal || "এখনো জানা যায়নি"}`);
  lines.push(`পরীক্ষার তারিখ: ${profile.examDate || "এখনো জানা যায়নি"}`);
  lines.push(`শর্ত/রুটিন: ${profile.constraintsText || "এখনো জানা যায়নি"}`);
  lines.push(`শক্তি/মনোযোগের সময়: ${profile.energyPeak || "জানা যায়নি"}`);
  lines.push(`সাপ্তাহিক বিশ্রামের দিন: ${describeWeeklyOff(profile.weeklyOffDays)}`);
  lines.push(
    `সুরক্ষিত দিন (anchors): ${
      profile.anchors?.length
        ? profile.anchors.map((a) => `${a.date} (${a.label})`).join("; ")
        : "নেই"
    }`,
  );
  lines.push(`অনুভূতি: ${profile.feelings || "জানা যায়নি"}`);
  lines.push(`স্ক্রলিং/বিক্ষেপের ট্রিগার: ${profile.doomscrollTrigger || "জানা যায়নি"}`);
  if (topics.length > 0) {
    const subjects = [...new Set(topics.map((t) => t.subject))];
    lines.push(`টপিক সংখ্যা: ${topics.length}; বিষয়: ${subjects.join(", ")}`);
    lines.push(`টপিক তালিকা (প্রথম ${Math.min(80, topicTitles.length)}টি):\n- ${topicTitles.join("\n- ")}`);
  } else {
    lines.push("টপিক লিস্ট: এখনো নেই");
  }
  if (plan) {
    lines.push(
      `বর্তমান রুটিন: আছে — মোড ${PACE_MODE_LABELS[plan.mode]}, মোট ${plan.totalTopics} টপিক, নতুন শেখার দিন ${plan.learningDays}, রিভিশন দিন ${plan.revisionDays}, পরীক্ষার তারিখ ${plan.examDate}`,
    );
    if (plan.warnings.length) lines.push(`রুটিনের সতর্কতা (শান্ত ভাষায় জানাতে পারো): ${plan.warnings.join(" | ")}`);
  } else {
    lines.push("বর্তমান রুটিন: এখনো তৈরি হয়নি");
  }

  lines.push("");
  lines.push("## সাম্প্রতিক কথোপকথন");
  if (recent.length === 0) {
    lines.push("(এখনো কিছু বলা হয়নি)");
  } else {
    for (const msg of recent) {
      lines.push(`${msg.role === "user" ? "শিক্ষার্থী" : "এজেন্ট"}: ${msg.text}`);
    }
  }
  lines.push("");
  lines.push("## শিক্ষার্থীর নতুন কথা");
  lines.push(userText);
  lines.push("");
  lines.push(`TODAY_ISO=${today}`);
  return lines.join("\n");
}

export interface ExplainPromptInput {
  plan: RoutinePlan;
  profile: StudentProfile;
  isNew: boolean;
  previousPlan: RoutinePlan | null;
  userText: string;
  changeSummary: string;
  daysLeft: number;
}

export function buildExplainSystemPrompt(): string {
  return `তুমি "Self Study OSS"-এর এজেন্ট — শান্ত, উষ্ণ রুটিন সঙ্গী। অ্যাপ এইমাত্র শিক্ষার্থীর জন্য রুটিন তৈরি বা হালনাগাদ করেছে। তোমার কাজ হলো ফলাফলটি বাংলায় ১–৩টি ছোট, শান্ত বাক্যে বুঝিয়ে দেওয়া।

নিয়ম:
- "তুমি" সম্বোধন, সহজ বাংলা, উষ্ণ স্বর; কর্পোরেট বা প্রচারমূলক ভাষা নয়।
- কখনো অপরাধবোধ, তাড়াহুড়া, "overdue", "পিছিয়ে", "শাস্তি", "১২ ঘণ্টা" — এসব নয়।
- নতুন রুটিন হলে: কীভাবে সাজানো হলো (টপিকভিত্তিক, ঘড়ির বাঁধন নেই, শেষের দিকে রিভিশন রানওয়ে, পরীক্ষার তারিখ ও বিশ্রামের দিন সুরক্ষিত) সংক্ষেপে বলো; পরীক্ষা থেকে কত দিন বাকি ও দিনে গড়ে কত টপিক থাকবে উল্লেখ করো।
- রুটিন হালনাগাদ হলে: কী বদলেছে (পরিবর্তনের সারসংক্ষেপ দেখে) এক-দুই বাক্যে বলো এবং আশ্বস্ত করো যে পরীক্ষার তারিখ/সুরক্ষিত দিন/রিভিশনের সুযোগ ঠিক রাখা হয়েছে (যা সত্যি)।
- কোনো সতর্কতা থাকলে শান্তভাবে ও সম্মানের সঙ্গে জানাও — দোষারোপ নয়, বিকল্পের কথা বলো।
- শিক্ষার্থী কেমন অনুভব করছে তা হালকাভাবে স্বীকার করো যদি সে কিছু বলেছে।
- শেষে দরকার হলে একটাই ছোট প্রশ্ন করতে পারো (যেমন পছন্দমতো কিছু বদলাতে চায় কি না), কিন্তু চাপ দিও না।

উত্তর শুধু একটি বৈধ JSON object, কোনো markdown fence নয়:
{ "reply": "বাংলায় তোমার উত্তর" }`;
}

export function buildExplainUserPrompt(input: ExplainPromptInput): string {
  const { plan, profile, isNew, previousPlan, userText, changeSummary, daysLeft } = input;
  const lines: string[] = [];
  lines.push("## রুটিনের সারসংক্ষেপ");
  lines.push(`নতুন তৈরি? ${isNew ? "হ্যাঁ" : "না (হালনাগাদ)"}`);
  lines.push(`মোড: ${PACE_MODE_LABELS[plan.mode]}`);
  lines.push(`আজ: ${plan.startDate}; পরীক্ষার তারিখ: ${plan.examDate}; পরীক্ষা থেকে বাকি: ${toBanglaDigits(daysLeft)} দিন`);
  lines.push(`মোট টপিক: ${plan.totalTopics}`);
  lines.push(`নতুন শেখার দিন: ${plan.learningDays}; রিভিশন রানওয়ে দিন: ${plan.revisionDays}; রিভিশন পাস: ${plan.revisionPasses}`);
  lines.push(`দিনে গড়ে নতুন টপিক: ${plan.avgNewPerDay}; সবচেয়ে ব্যস্ত দিনে: ${plan.maxTopicsInADay}`);
  lines.push(`সাপ্তাহিক বিশ্রামের দিন: ${describeWeeklyOff(plan.weeklyOffDays)}`);
  lines.push(
    `সুরক্ষিত দিন: ${plan.anchors.length ? plan.anchors.map((a) => `${a.date} (${a.label})`).join("; ") : "নেই"}`,
  );
  lines.push(`রুটিনের সতর্কতা: ${plan.warnings.length ? plan.warnings.join(" | ") : "নেই"}`);
  if (profile.examDate && profile.examDate !== plan.examDate) {
    lines.push(`(লক্ষ্য করুন: profile.examDate=${profile.examDate}, plan.examDate=${plan.examDate})`);
  }
  if (previousPlan) {
    lines.push(
      `আগের রুটিন: মোড ${PACE_MODE_LABELS[previousPlan.mode]}, পরীক্ষার তারিখ ${previousPlan.examDate}, নতুন শেখার দিন ${previousPlan.learningDays}, রিভিশন দিন ${previousPlan.revisionDays}, টপিক ${previousPlan.totalTopics}`,
    );
  }
  lines.push("");
  lines.push("## পরিবর্তনের সারসংক্ষেপ");
  lines.push(changeSummary || "প্রথম রুটিন তৈরি হয়েছে।");
  lines.push("");
  lines.push("## শিক্ষার্থীর শেষ কথা");
  lines.push(userText || "(কিছু বলেনি)");
  return lines.join("\n");
}

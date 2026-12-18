export type PaceMode = "balanced" | "intensive" | "catch_up";

export type TopicDifficulty = 1 | 2 | 3;

export type EnergyPeak = "morning" | "afternoon" | "night";

export interface Anchor {
  date: string; // YYYY-MM-DD
  label: string;
}

export interface StudentProfile {
  classGoal?: string;
  examDate?: string; // YYYY-MM-DD
  constraintsText?: string;
  energyPeak?: EnergyPeak;
  /** JS weekday indexes: 0 = Sunday, 1 = Monday, ... 5 = Friday, 6 = Saturday */
  weeklyOffDays?: number[];
  anchors?: Anchor[];
  feelings?: string;
  doomscrollTrigger?: string;
}

export interface Topic {
  id: string;
  subject: string;
  chapter?: string;
  title: string;
  difficulty: TopicDifficulty;
}

export interface RoutineTopicItem {
  topicId: string;
  subject: string;
  chapter?: string;
  title: string;
  difficulty: TopicDifficulty;
}

export type RoutineDayKind = "learning" | "revision" | "buffer" | "off" | "anchor";

export interface RoutineDay {
  date: string;
  kind: RoutineDayKind;
  label?: string;
  newTopics: RoutineTopicItem[];
  revisionTopics: RoutineTopicItem[];
  isLight?: boolean;
}

export interface RoutinePlan {
  id: string;
  mode: PaceMode;
  createdAt: string;
  startDate: string;
  examDate: string;
  topics: Topic[];
  days: RoutineDay[];
  learningEndDate: string;
  revisionStartDate: string | null;
  learningDays: number;
  revisionDays: number;
  revisionPasses: number;
  totalTopics: number;
  avgNewPerDay: number;
  maxTopicsInADay: number;
  anchors: Anchor[];
  weeklyOffDays: number[];
  warnings: string[];
}

export interface RoutineGenerationResult {
  ok: boolean;
  plan?: RoutinePlan;
  error?: string;
}

export type ChatRole = "user" | "assistant";

export type ChatCard =
  | { type: "plan"; planId: string }
  | { type: "topics"; count: number; subjects: string[] };

export interface ChatMessage {
  id: string;
  role: ChatRole;
  text: string;
  createdAt: string;
  card?: ChatCard;
}

export interface AppSnapshot {
  profile: StudentProfile;
  topics: Topic[];
  plan: RoutinePlan | null;
  messages: ChatMessage[];
}

export interface AiSettings {
  apiKey: string | null;
  alias: "flash" | "pro";
  resolvedFlash: string | null;
  resolvedPro: string | null;
}

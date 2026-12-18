import type { ChatMessage } from "../types";

export const WELCOME_TEXT =
  "হাই! আমি তোমার রুটিন সঙ্গী। পরীক্ষার তারিখ, কী কী পড়তে হবে, কোন সময়ে মনোযোগ ভালো থাকে — যা আছে সহজ বাংলায় বলো। আমি মিলিয়ে একটা শান্ত, টপিকভিত্তিক রুটিন বানিয়ে দেব; ঘড়ির খাঁচা নেই, দোষারোপ নেই — শুধু তোমার গতিতে এগোনো।\n\nশুরু করতে নিচের টপিক লিস্ট বা পরীক্ষার তারিখ কার্ডও ব্যবহার করতে পারো।";

export function createWelcomeMessage(): ChatMessage {
  return {
    id: "welcome-message",
    role: "assistant",
    text: WELCOME_TEXT,
    createdAt: new Date().toISOString(),
  };
}

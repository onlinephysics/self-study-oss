import { BN_WEEKDAYS, formatWeekdayDate, toBanglaDigits } from "../../lib/date";
import type { RoutinePlan, RoutineTopicItem } from "../types";
import { PACE_MODE_LABELS } from "../scheduler/routineEngine";

function topicLine(item: RoutineTopicItem): string {
  return `- ${item.subject} — ${item.title}`;
}

/** Portable human-readable routine snapshot written into SelfStudyVault/notes/routine-plan.md */
export function renderPlanMarkdown(plan: RoutinePlan): string {
  const lines: string[] = [];
  lines.push("# Self Study OSS — আমার রুটিন");
  lines.push("");
  lines.push(`- পরীক্ষার তারিখ: ${formatWeekdayDate(plan.examDate, false)}`);
  lines.push(`- মোড: ${PACE_MODE_LABELS[plan.mode]}`);
  lines.push(`- মোট টপিক: ${toBanglaDigits(plan.totalTopics)}`);
  lines.push(`- নতুন শেখার দিন: ${toBanglaDigits(plan.learningDays)} দিন; দিনে গড়ে ~${toBanglaDigits(plan.avgNewPerDay)}টা টপিক`);
  lines.push(`- রিভিশন রানওয়ে: ${toBanglaDigits(plan.revisionDays)} দিন${plan.revisionPasses > 1 ? " (দুই বার)" : ""}`);
  if (plan.weeklyOffDays.length) {
    lines.push(`- সাপ্তাহিক বিশ্রামের দিন: ${plan.weeklyOffDays.map((d) => BN_WEEKDAYS[d]).join(", ")}`);
  }
  if (plan.anchors.length) {
    lines.push(`- সুরক্ষিত দিন: ${plan.anchors.map((a) => `${formatWeekdayDate(a.date, false)} — ${a.label}`).join("; ")}`);
  }
  lines.push("- ঘড়ির কোনো বাঁধন নেই; দিনের টপিক শেষ হলে দিনটি তোমার।");
  lines.push("");
  if (plan.warnings.length) {
    lines.push("## শান্ত নোট");
    for (const warning of plan.warnings) lines.push(`- ${warning}`);
    lines.push("");
  }
  lines.push("## দিনভিত্তিক রুটিন");
  lines.push("");
  for (const day of plan.days) {
    const heading = formatWeekdayDate(day.date);
    if (day.kind === "off") {
      lines.push(`### ${heading} — বিশ্রামের দিন`);
      lines.push("");
      continue;
    }
    if (day.kind === "anchor") {
      lines.push(`### ${heading} — সুরক্ষিত দিন${day.label ? ` (${day.label})` : ""}`);
      lines.push("");
      continue;
    }
    if (day.kind === "buffer") {
      lines.push(`### ${heading} — হালকা বাফার`);
      lines.push("");
      continue;
    }
    if (day.kind === "revision") {
      lines.push(`### ${heading} — রিভিশন রানওয়ে`);
      lines.push("");
      for (const item of day.revisionTopics) lines.push(topicLine(item));
      lines.push("");
      continue;
    }
    lines.push(`### ${heading} — নতুন শেখা`);
    lines.push("");
    for (const item of day.newTopics) lines.push(topicLine(item));
    lines.push("");
  }
  return `${lines.join("\n").trim()}\n`;
}

const VAULT_README = `# SelfStudyVault

এই ফোল্ডারে Self Study OSS-এর পড়ার সবকিছু তোমার ডিভাইসেই থাকে।

- books/ — অধ্যায় ও পাঠ্যবইয়ের Markdown
- notes/ — নোট ও রুটিনের সারসংক্ষেপ (routine-plan.md)
- skills/ — তোমার Markdown স্কিল (\`*.md\`)
- advices/ — ভবিষ্যতের জন্য সংরক্ষিত (এই মুহূর্তে নিষ্ক্রিয়)

এই ফাইলগুলো তোমার নিজের; কোনো সার্ভারে আপলোড হয় না।
`;

async function getVaultRoot(): Promise<FileSystemDirectoryHandle | null> {
  try {
    if (!navigator.storage?.getDirectory) return null;
    const root = await navigator.storage.getDirectory();
    const vault = await root.getDirectoryHandle("SelfStudyVault", { create: true });
    for (const dir of ["books", "notes", "skills", "advices"]) {
      await vault.getDirectoryHandle(dir, { create: true });
    }
    try {
      await vault.getFileHandle("README.md");
    } catch {
      await writeTextFile(vault, "README.md", VAULT_README);
    }
    return vault;
  } catch {
    return null;
  }
}

async function writeTextFile(dir: FileSystemDirectoryHandle, name: string, content: string): Promise<void> {
  const fileHandle = await dir.getFileHandle(name, { create: true });
  const writable = (await (
    fileHandle as unknown as { createWritable: () => Promise<{ write: (data: string) => Promise<void>; close: () => Promise<void> }> }
  ).createWritable()) as { write: (data: string) => Promise<void>; close: () => Promise<void> };
  await writable.write(content);
  await writable.close();
}

export async function ensureVaultStructure(): Promise<boolean> {
  const vault = await getVaultRoot();
  return vault !== null;
}

export async function writeRoutinePlanFile(plan: RoutinePlan | null): Promise<void> {
  const vault = await getVaultRoot();
  if (!vault) return;
  try {
    const notes = await vault.getDirectoryHandle("notes", { create: true });
    if (plan) {
      await writeTextFile(notes, "routine-plan.md", renderPlanMarkdown(plan));
    } else {
      try {
        await notes.removeEntry("routine-plan.md");
      } catch {
        // file may not exist
      }
    }
  } catch {
    // vault markdown writing is best-effort; SQLite remains the source of truth
  }
}

export async function clearVaultFiles(): Promise<void> {
  try {
    if (!navigator.storage?.getDirectory) return;
    const root = await navigator.storage.getDirectory();
    try {
      await root.removeEntry("SelfStudyVault", { recursive: true });
    } catch {
      // nothing to remove
    }
  } catch {
    // ignore
  }
}

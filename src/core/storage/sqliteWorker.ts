import { AGENT_SESSION_ID, PROFILE_ROW_ID, SCHEMA_SQL } from "./schema";
import type { AppSnapshot, RoutinePlan, StudentProfile, Topic } from "../types";
import { createWelcomeMessage } from "../agent/welcome";

interface SqliteStatementResult {
  exec: (sql: string, opts?: Record<string, unknown>) => unknown;
}

interface SahPoolUtil {
  OpfsSAHPoolDb: new (filename: string) => SqliteStatementResult & {
    exec: (sql: string, opts?: Record<string, unknown>) => unknown;
  };
}

interface Sqlite3Module {
  version: { libVersion: string };
  installOpfsSAHPoolVfs: (opts: Record<string, unknown>) => Promise<SahPoolUtil>;
}

interface InitResult {
  db: SqliteStatementResult;
  version: string;
}

let db: SqliteStatementResult | null = null;
let dbVersion = "";
let initError: string | null = null;

const scope = self as unknown as {
  postMessage: (message: unknown) => void;
  onmessage: ((event: MessageEvent) => void) | null;
};

function post(message: unknown) {
  scope.postMessage(message);
}

function rowList<T>(sql: string, bind: unknown[] = []): T[] {
  if (!db) throw new Error("Database is not ready");
  return db.exec(sql, { rowMode: "object", returnValue: "resultRows", bind }) as T[];
}

function run(sql: string, bind: unknown[] = []) {
  if (!db) throw new Error("Database is not ready");
  db.exec(sql, { bind });
}

async function initDatabase(): Promise<InitResult> {
  const sqliteModuleUrl = new URL("/sqlite-wasm/index.mjs", self.location.origin).href;
  const module = (await import(/* @vite-ignore */ sqliteModuleUrl)) as { default: () => Promise<Sqlite3Module> };
  const sqlite3 = await module.default();
  const pool = await sqlite3.installOpfsSAHPoolVfs({
    name: "selfstudy-vfs",
    directory: "/.selfstudy-sahpool",
    initialCapacity: 8,
  });
  const database = new pool.OpfsSAHPoolDb("/study.db");
  database.exec(SCHEMA_SQL);
  db = database;
  dbVersion = sqlite3.version.libVersion;
  return { db: database, version: dbVersion };
}

function loadSnapshot(): AppSnapshot {
  const profileRows = rowList<{ data_json: string }>("SELECT data_json FROM profile WHERE id = ?", [PROFILE_ROW_ID]);
  let profile: StudentProfile = {};
  if (profileRows[0]) {
    try {
      profile = JSON.parse(profileRows[0].data_json) as StudentProfile;
    } catch {
      profile = {};
    }
  }

  const topicRows = rowList<{
    id: string;
    subject: string;
    chapter_title: string | null;
    title: string;
    difficulty: number;
  }>("SELECT id, subject, chapter_title, title, difficulty FROM topics ORDER BY sort_order ASC");

  const topics: Topic[] = topicRows.map((row) => ({
    id: row.id,
    subject: row.subject,
    chapter: row.chapter_title ?? undefined,
    title: row.title,
    difficulty: row.difficulty <= 1 ? 1 : row.difficulty >= 3 ? 3 : 2,
  }));

  const planRows = rowList<{ plan_json: string }>(
    "SELECT plan_json FROM routine_plans WHERE is_active = 1 ORDER BY updated_at DESC LIMIT 1",
  );
  let plan: RoutinePlan | null = null;
  if (planRows[0]) {
    try {
      plan = JSON.parse(planRows[0].plan_json) as RoutinePlan;
    } catch {
      plan = null;
    }
  }

  const memoryRows = rowList<{ messages_json: string }>(
    "SELECT messages_json FROM memory_tier2 WHERE session_id = ?",
    [AGENT_SESSION_ID],
  );
  let messages: AppSnapshot["messages"] = [];
  if (memoryRows[0]) {
    try {
      const parsed = JSON.parse(memoryRows[0].messages_json);
      if (Array.isArray(parsed)) messages = parsed;
    } catch {
      messages = [];
    }
  }
  if (messages.length === 0) messages = [createWelcomeMessage()];

  return { profile, topics, plan, messages };
}

function saveSnapshot(snapshot: AppSnapshot) {
  const now = new Date().toISOString();
  run("BEGIN IMMEDIATE");
  try {
    run("INSERT OR REPLACE INTO profile (id, data_json, updated_at) VALUES (?, ?, ?)", [
      PROFILE_ROW_ID,
      JSON.stringify(snapshot.profile ?? {}),
      now,
    ]);

    // Rebuild topics + derived chapter rows (Phase 1 has no per-topic progress yet).
    run("DELETE FROM topics");
    run("DELETE FROM chapters");
    const chapterMap = new Map<string, { id: string; subject: string; title: string; total: number }>();
    snapshot.topics.forEach((topic, index) => {
      const chapterTitle = topic.chapter?.trim() || "সাধারণ";
      const chapterKey = `${topic.subject}::${chapterTitle}`;
      if (!chapterMap.has(chapterKey)) {
        chapterMap.set(chapterKey, {
          id: `chapter-${chapterMap.size + 1}`,
          subject: topic.subject,
          title: chapterTitle,
          total: 0,
        });
      }
      const chapter = chapterMap.get(chapterKey)!;
      chapter.total += 1;
      run(
        "INSERT INTO topics (id, chapter_id, subject, chapter_title, title, difficulty, status, repetition_step, sort_order) VALUES (?, ?, ?, ?, ?, ?, 'new', 0, ?)",
        [topic.id, chapter.id, topic.subject, chapterTitle, topic.title, topic.difficulty, index],
      );
    });
    for (const chapter of chapterMap.values()) {
      run(
        "INSERT INTO chapters (id, subject, title, source, md_path, total_topics, mastered_topics) VALUES (?, ?, ?, 'manual', NULL, ?, 0)",
        [chapter.id, chapter.subject, chapter.title, chapter.total],
      );
    }

    run("UPDATE routine_plans SET is_active = 0");
    run("DELETE FROM daily_queue");
    if (snapshot.plan) {
      const plan = snapshot.plan;
      run(
        "INSERT OR REPLACE INTO routine_plans (id, mode, plan_json, is_active, created_at, updated_at) VALUES (?, ?, ?, 1, ?, ?)",
        [plan.id, plan.mode, JSON.stringify(plan), plan.createdAt || now, now],
      );
      let sortOrder = 0;
      for (const day of plan.days) {
        day.newTopics.forEach((item, index) => {
          run(
            "INSERT INTO daily_queue (id, plan_id, queue_date, topic_id, lane, sort_order, completed_at) VALUES (?, ?, ?, ?, 'new', ?, NULL)",
            [`${plan.id}:${day.date}:new:${index}:${item.topicId}`, plan.id, day.date, item.topicId, sortOrder++],
          );
        });
        day.revisionTopics.forEach((item, index) => {
          run(
            "INSERT INTO daily_queue (id, plan_id, queue_date, topic_id, lane, sort_order, completed_at) VALUES (?, ?, ?, ?, 'revision', ?, NULL)",
            [`${plan.id}:${day.date}:revision:${index}:${item.topicId}`, plan.id, day.date, item.topicId, sortOrder++],
          );
        });
      }
    }

    run(
      "INSERT OR REPLACE INTO memory_tier2 (session_id, started_at, messages_json, active_checkpoint_json) VALUES (?, COALESCE((SELECT started_at FROM memory_tier2 WHERE session_id = ?), ?), ?, NULL)",
      [AGENT_SESSION_ID, AGENT_SESSION_ID, now, JSON.stringify(snapshot.messages ?? [])],
    );
    run("COMMIT");
  } catch (error) {
    try {
      run("ROLLBACK");
    } catch {
      // ignore rollback failure
    }
    throw error;
  }
}

function clearAll() {
  run("BEGIN IMMEDIATE");
  try {
    for (const table of [
      "profile",
      "chapters",
      "topics",
      "routine_plans",
      "daily_queue",
      "pace_logs",
      "memory_tier1",
      "memory_tier2",
    ]) {
      run(`DELETE FROM ${table}`);
    }
    run("COMMIT");
  } catch (error) {
    try {
      run("ROLLBACK");
    } catch {
      // ignore
    }
    throw error;
  }
}

interface RpcRequest {
  id: number;
  method: "load" | "save" | "clear";
  payload?: unknown;
}

const initPromise = initDatabase()
  .then((result) => {
    post({ type: "ready", version: result.version });
  })
  .catch((error: unknown) => {
    initError = error instanceof Error ? error.message : String(error);
    post({ type: "fatal", error: initError });
  });

scope.onmessage = async (event: MessageEvent) => {
  const request = event.data as RpcRequest;
  if (!request || typeof request.id !== "number") return;
  await initPromise;
  if (initError || !db) {
    post({ type: "result", id: request.id, ok: false, error: initError ?? "ডেটাবেস চালু হয়নি" });
    return;
  }
  try {
    if (request.method === "load") {
      const snapshot = loadSnapshot();
      post({ type: "result", id: request.id, ok: true, data: { snapshot, version: dbVersion } });
    } else if (request.method === "save") {
      saveSnapshot(request.payload as AppSnapshot);
      post({ type: "result", id: request.id, ok: true, data: null });
    } else if (request.method === "clear") {
      clearAll();
      post({ type: "result", id: request.id, ok: true, data: null });
    } else {
      post({ type: "result", id: request.id, ok: false, error: "অজানা রিকোয়েস্ট" });
    }
  } catch (error) {
    post({
      type: "result",
      id: request.id,
      ok: false,
      error: error instanceof Error ? error.message : String(error),
    });
  }
};

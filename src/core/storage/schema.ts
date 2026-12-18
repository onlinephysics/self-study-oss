export const SCHEMA_SQL = `
CREATE TABLE IF NOT EXISTS profile (
  id INTEGER PRIMARY KEY CHECK (id = 1),
  data_json TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS chapters (
  id TEXT PRIMARY KEY,
  subject TEXT NOT NULL,
  title TEXT NOT NULL,
  source TEXT NOT NULL DEFAULT 'manual',
  md_path TEXT,
  total_topics INTEGER NOT NULL DEFAULT 0,
  mastered_topics INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS topics (
  id TEXT PRIMARY KEY,
  chapter_id TEXT,
  subject TEXT NOT NULL,
  chapter_title TEXT,
  title TEXT NOT NULL,
  difficulty INTEGER NOT NULL DEFAULT 2,
  status TEXT NOT NULL DEFAULT 'new',
  next_review_date TEXT,
  repetition_step INTEGER NOT NULL DEFAULT 0,
  sort_order INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS routine_plans (
  id TEXT PRIMARY KEY,
  mode TEXT NOT NULL,
  plan_json TEXT NOT NULL,
  is_active INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS daily_queue (
  id TEXT PRIMARY KEY,
  plan_id TEXT NOT NULL,
  queue_date TEXT NOT NULL,
  topic_id TEXT NOT NULL,
  lane TEXT NOT NULL,
  sort_order INTEGER NOT NULL DEFAULT 0,
  completed_at TEXT
);

CREATE TABLE IF NOT EXISTS pace_logs (
  id TEXT PRIMARY KEY,
  topic_id TEXT NOT NULL,
  difficulty INTEGER NOT NULL,
  base_minutes INTEGER NOT NULL,
  actual_minutes INTEGER NOT NULL,
  logged_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS memory_tier1 (
  id TEXT PRIMARY KEY,
  created_at TEXT NOT NULL,
  summary_short TEXT NOT NULL,
  subject_tag TEXT,
  weak_concepts_json TEXT NOT NULL DEFAULT '[]',
  tier2_session_id TEXT
);

CREATE TABLE IF NOT EXISTS memory_tier2 (
  session_id TEXT PRIMARY KEY,
  started_at TEXT NOT NULL,
  messages_json TEXT NOT NULL,
  active_checkpoint_json TEXT
);
`;

export const AGENT_SESSION_ID = "agent-main";
export const PROFILE_ROW_ID = 1;

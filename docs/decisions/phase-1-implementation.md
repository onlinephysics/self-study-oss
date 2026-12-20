# Phase 1 — Implementation Notes (Agent mode + Routine Creator, web slice)

**Date:** 2026-12-19
**Status:** Web vertical slice implemented and locally verified; **pending owner Phase 1 gate**. Native Tauri Windows/Android shells deferred until toolchains are installed (see `phase-0-research.md`). No frameworks were added beyond Vite + React + TS + Tailwind + sqlite-wasm.

---

## 1. What is implemented

- **Single persistent Agent chat (Agent tab):**
  - One local thread stored in SQLite `memory_tier2` (`session_id = 'agent-main'`) — no chat list/new-chat.
  - Rich inline plan cards (stats, learning/revision bar, mode switch, protected-day chips, warnings, actions) and topics summary cards.
  - Quick action chips: `টপিক লিস্ট`, sample syllabus (`নমুনা দিয়ে শুরু করো` when empty), `পরীক্ষার তারিখ`, `রুটিন দেখো`.
  - Composer: Enter to send, Shift+Enter newline, disabled while agent is thinking or key is missing; auto-scroll; calm typing indicator; no guilt copy.
- **BYOK Google AI Studio connection:**
  - Inline first-run key card in Agent chat and full manager in Settings; key verified via `GET /v1beta/models` with `x-goog-api-key`; free-tier-aware Daily/Deep model picker (Daily default `gemini-3.5-flash-lite`, Deep default `gemini-helium`; deep fallback Helium → Hydrogen → 3.8 Flash → 2.5 Flash Lite → Gemma; zero-RPD models last; `modelCooldowns` persisted until Pacific-midnight reset); key/config stored only in browser `localStorage` (`self-study-ai-v2`), never written to vault/SQLite. See `docs/decisions/model-selection-free-tier.md`.
  - Gemini calls via raw REST `generateContent` with `responseMimeType: application/json`; Bangla system/user prompts; 2-step flow (interpret → deterministic engine → explain with real plan numbers); friendly Bangla error messages for auth/network/rate-limit/blocked responses.
- **Routine Creator:**
  - Natural Bangla chat (Gemini) extracts profile patch/exam date/weekly off days/topics add-remove/mode, with deterministic fallbacks (Bangla/English date parser, weekday-off parser, mode parser).
  - Structured card inputs work even without an AI key: topics modal (multi-line parser with sample HSC/SSC fixtures), exam date modal (`type=date` + quick +30/60/90 days). Plan generation still uses deterministic engine; template explanation fallback if no engine.
  - Routine engine (`src/core/scheduler/routineEngine.ts`): topic-based timeline from startDate→examDate−1; protected anchors and weekly off days; balanced/intensive/catch-up reserve proportions (22%/32%/12%, clamped 1–15/2–25/1–8, always ≤ activeDays−1); round-robin subject interleaving; two revision passes for intensive; catch-up difficulty-first revision order; honest gentle warnings for tight timelines; friendly errors for past dates/empty topics/no available days.
  - Negotiation: weekly off (`শুক্রবারে বিশ্রাম দরকার`), exam date change, mode switch (`ইনটেনসিভ মোডে করো` or card buttons), time-of-day preference (stored in `constraintsText`; routine stays topic-based with no clock cage), topic add/remove extraction, doomscroll emotional message → empathetic non-judgmental reply.
- **Routine tab:** Plan overview card + grouped weekly timeline (7-day chunks): learning days with topics/subject/chapter/difficulty dots, revision runway days with all review items, off days, anchor days, buffer days; today's day highlighted; mode switch; "এজেন্টকে বলো" action.
- **Library tab:** topics grouped by subject, difficulty badges, counts, edit-modal trigger, sample loader in empty state.
- **Settings tab:** AI key manager + Daily/Deep model selects (with quota/cooldown status, refresh, live/transcribe chips), light/dark theme toggle, local storage info (SQLite 3.55.0, OPFS), two-step destructive "সব লোকাল ডেটা মুছুন" (clears DB, vault, chat, API key; resets to welcome).
- **Today tab:** calm placeholder + read-only "আজকের ঝলক" preview; interactive Today loop is Phase 2.
- **Storage:**
  - Web worker (`src/core/storage/sqliteWorker.ts`) loads `/sqlite-wasm/index.mjs` from `public/sqlite-wasm/`, installs `opfs-sahpool` VFS (`name: "selfstudy-vfs"`, `directory: "/.selfstudy-sahpool"`, `initialCapacity: 8`), opens `/study.db`, creates 8-table schema, handles load/save/clear RPC.
  - Each save is transactional: profile JSON, topics + derived chapters, active routine plan JSON, daily_queue rows (new/revision lanes), memory_tier2 transcript.
  - `WebStorage` serializes saves, handles single-tab pool failure with friendly Bangla message, boot error screen with retry.
  - OPFS vault: `SelfStudyVault/{books,notes,skills,advices}/`, `README.md`, and `notes/routine-plan.md` regenerated from active plan on save.
- **Design:** Warm Paper/Monochrome Ink tokens matching website; self-hosted Tiro Bangla 400 + JetBrains Mono via `@fontsource`; font stack `Arial...` before Tiro Bangla so Bangla renders Tiro Bangla and Latin renders Arial; zero gradients/glows/shadows; inline SVG icons; official Chamfered Fold logo SVG exact; existing favicon copied.
- **Theme:** persisted in `localStorage("self-study-theme")`, pre-paint script in `index.html`, dark Soft Graphite palette verified.
- **Mock QA mode:** `?mock=1` uses deterministic `MockAgentEngine` for UI/E2E testing without API key/network; banner shown in UI. Not used in normal mode.

---

## 2. Source layout

```
self-study-oss/
├── index.html                     # lang=bn, pre-paint theme, manifest
├── package.json / vite.config.ts / tsconfig.json
├── public/
│   ├── favicon.svg                # copied exact from website
│   ├── manifest.webmanifest
│   └── sqlite-wasm/*              # browser dist copied from @sqlite.org/sqlite-wasm 3.55.0-build1 + LICENSE
├── docs/decisions/
│   ├── phase-0-research.md
│   └── phase-1-implementation.md
└── src/
    ├── App.tsx, main.tsx, styles.css
    ├── lib/{date.ts, icons.ts}
    ├── components/{AgentTab,AiKeyForm,ExamDateModal,Icon,LibraryTab,Logo,PlanCard,RoutineTab,SettingsTab,TodayTab,TopicsModal}.tsx
    └── core/
        ├── types.ts
        ├── ai/{gemini.ts, gemini.test.ts}
        ├── agent/{prompts.ts, engine.ts, geminiEngine.ts, mockEngine.ts, welcome.ts, agentCore.ts + tests}
        ├── parsing/{topicParser.ts + test}
        ├── samples/sampleTopics.ts
        ├── scheduler/{routineEngine.ts + test}
        ├── settings/localSettings.ts
        └── storage/{schema.ts, sqliteWorker.ts, webStorage.ts, vault.ts}
```

---

## 3. How to run / verify locally

```sh
pnpm install
pnpm dev          # http://127.0.0.1:5173
pnpm test         # 32 vitest unit tests
pnpm build        # tsc --noEmit && vite build
pnpm preview      # built preview (port 4173; if busy Vite picks next)
```

- Requires **Chrome/Edge** on `http://localhost` / `127.0.0.1` (secure context) for OPFS + `opfs-sahpool`.
- Only **one tab per origin** may open the app at a time (opfs-sahpool single-connection rule); second tab shows friendly Bangla error.
- Demo without API key: append `?mock=1` in URL (mock mode banner shows; network-free).
- Real agent: connect Google AI Studio free key on first-run card or Settings → verified via `/v1beta/models`.

---

## 4. Verification performed (overnight 2026-12-19)

- `pnpm typecheck`: clean.
- `pnpm test`: **5 files, 32 tests passed** (date helpers, routine engine, topic parser, agentCore flows with mock engine, Gemini alias resolution/API parsing/mocked calls).
- `pnpm build`: success (client JS ~351 KB / 100 KB gzip; worker 6.96 KB; CSS 48.6 KB / 21 KB gzip; fonts self-hosted woff2).
- Headless Chrome 160 E2E against production preview (mock mode, fresh profile): **40/40 PASS**:
  - boot in mock mode, tabs present, single-chat header;
  - sample topics import (26 topics, Bangla digits), exam date modal, plan card + explanation, no guilt words;
  - reload persistence (SQLite + messages + plan + theme), OPFS `SelfStudyVault/notes/routine-plan.md` file exists with Bangla exam date;
  - Friday-off chat negotiation updates plan + explanation; morning preference reply without clock cage; doomscroll empathetic reply;
  - Routine tab timeline, weekly rest day, intensive mode switch + two passes;
  - Library subjects/count + modal prefill + cancel;
  - Settings OPFS+SQLite/3.55.0, dark theme apply + reload persistence;
  - mobile 390px no horizontal overflow;
  - no external network requests in mock mode; console clean.
- Screenshots saved in temp `D:/OpenCodeTemp/opencode/app-e2e/` (not committed).
- Real Gemini API call **not** live-tested yet (no key on this machine); owner tests in Phase 1 gate.

---

## 5. Known limitations / follow-ups

- **Tauri v2 Windows shell + minimal Android proof**: blocked on owner installing Rust ≥1.94 + MSVC Build Tools (+ Android SDK/NDK later). App is currently web-only; `storageAdapter` interface ready for Tauri branch.
- **Phase 3 real-life disruption recalculation** (fever → shrink today's load & redistribute; class test/guest/travel; missed-days rebalance; undo) is **not implemented yet**; current Phase 1 chat only stores constraints/date/weekly-offs/mode and responds empathically for emotional messages. Deterministic engine already supports regeneration from current profile/topics/mode; Phase 3 will add progress-aware recalculation preserving completed/past days.
- **Phase 4 anti-doomscroll recovery flows** (stuck-scrolling flow, tiny restart, welcome-back, minimum-viable day, if-then plan) are specified in behavior spec but not built; Phase 1 only gives non-judgmental chat reply.
- **Phase 2 Today loop** is placeholder + read-only preview; no marking ready/done, no duration logging UI (`pace_logs` table ready).
- **Action result nuance**: `applyStructuredChanges` uses the LLM for explanation when a plan is generated/updated from cards; with no API key it uses deterministic fallback text (still works).
- `constraintsText` preferences like "সকালে পারি না" are remembered as text and acknowledged; they do not alter topic counts (intentional topic-based / no clock cage); future memory/personalization phases can use them.
- Chat transcript is stored in `memory_tier2` messages JSON; rolling Tier 1 summaries/compaction are Phase 7.
- Multiple plan history not kept (active plan upserted; stable plan id).
- PWA service worker/offline install is Phase 12; manifest + icons base exist.
- No Android/iOS verified; Linux/macOS desktop unverified (Tauri shells pending).

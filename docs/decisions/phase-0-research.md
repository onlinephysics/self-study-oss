# Phase 0 — Research & Feasibility Decision Record

**Date:** 2026-12-19
**Repo:** `onlinephysics/self-study-oss` (`self-study-oss/`)
**Scope:** Mandatory pre-implementation spikes (models.dev/provider, psychoscript, sqlite-wasm + OPFS, Tauri v2 plugins) + local toolchain check. Product hierarchy follows the owner-approved routine-first plan in `documentation/approved-workflow-plan.md`; these are enablers only.

---

## 1. Local environment / toolchain (2026-12-18–19)

| Tool | Found | Notes |
| :--- | :--- | :--- |
| Node | `v26.2.0` | Meets psychoscript Node ≥24; Vite 8 / React 19 fine |
| pnpm | `11.9.0` | Installed app deps successfully |
| Java | OpenJDK Corretto `25.0.4.1` LTS | Present; Android Gradle may prefer Studio's bundled JBR (17/21) |
| Chrome | `160.0.8195.45` | Meets psychoscript Chrome ≥140; headless E2E passed |
| WebView2 (Edge) | `159.0.4402.55` | Meets Tauri Windows + psychoscript needs |
| adb | 1.0.41 | Installed; no Android device connected at check |
| winget | 1.30 | Available for owner-side installs |
| Rust (`rustc`/`cargo`) | **Missing** | Needed for Tauri v2 desktop/Android; Tauri plugin docs currently require Rust ≥1.94 |
| MSVC C++ Build Tools | **Missing** (vswhere returned nothing) | Needed for Tauri Windows linking |
| Android SDK/NDK | **Missing** (`ANDROID_HOME` / `ANDROID_SDK_ROOT` empty) | Needed for Android build proof/milestones |

**Decision:** Web app (Vite + React + TypeScript + Tailwind + sqlite-wasm OPFS) proceeds immediately. Tauri v2 Windows/Android shells are **blocked on owner installing toolchains**; offer explicit install tasks and complete native proof after.

---

## 2. Spike — `models.dev/provider` + Vercel AI SDK

- Downloaded `https://models.dev/api.json` (≈7.07 MB) on 2026-12-19. Catalog contains **330 providers**; provider keys: `id`, `env`, `npm`, `api`, `name`, `doc`, `models`.
- Relevant providers:
  - **Google** `id=google` — npm `@ai-sdk/google`; env `GOOGLE_API_KEY` / `GOOGLE_GENERATIVE_AI_API_KEY` / `GEMINI_API_KEY`; 36 models snapshot. Current stable aliases include `gemini-flash-latest`, `gemini-flash-lite-latest`, `gemini-pro-latest`; others in snapshot are marked deprecated/beta.
  - **OpenRouter** — npm `@openrouter/ai-sdk-provider`; `OPENROUTER_API_KEY`; `https://openrouter.ai/api/v1`; 371 models.
  - **Groq** — npm `@ai-sdk/groq`; `GROQ_API_KEY`; 13 models.
- Model metadata available: `attachment`, `reasoning`, `tool_call`, `structured_output`, `temperature`, `modalities.input/output`, `limit.context/output`, `cost`, `open_weights`, `status`.
- **Caveats:** free-tier availability is not encoded in models.dev; snapshot includes deprecated/odd entries (`gemini-4-argon` deprecated) and image/tts/embedding models. Curated aliases must be filtered/validated.
- **Phase 1 decision:** avoid hardcoding volatile model IDs. On key connect call `GET https://generativelanguage.googleapis.com/v1beta/models?pageSize=1000` with `x-goog-api-key` header; filter `supportedGenerationMethods` includes `generateContent`, exclude `embedding|tts|image|live|audio|realtime|transcribe|...`.
  - **Superseded 2026-12-20:** the original spike preferred `gemini-flash-latest`/`gemini-pro-latest`, but the owner's live AI Studio free-tier screenshot showed those at **0 RPD**. Current policy: Daily `gemini-3.5-flash-lite` (500 RPD), Deep default `gemini-helium`; auto-fallback Helium → Hydrogen → 3.8 Flash → 2.5 Flash Lite → Gemma; quota failures blacklist until Pacific-midnight reset. See `docs/decisions/model-selection-free-tier.md`.
- Use raw REST `generateContent` for Phase 1 (no Vercel AI SDK dependency yet; lighter bundle); introduce Vercel AI SDK in later agent/tool phases when needed. npm latest snapshot: `ai@7.1.14`, `@ai-sdk/google@4.0.145`, `@openrouter/ai-sdk-provider@3.1.0`, `@ai-sdk/groq@4.0.99`.

**Status: GO.**

---

## 3. Spike — Anomaly `psychoscript` runtime

- Package `psychoscript@0.20.0` (MIT, `github.com/anomalyco/psychoscript`). Confined, resumable strict-mode JS bytecode interpreter; **no WASM/native addon/workers**; no ambient I/O (`fetch`, `fs`, `process`, timers, DOM, `eval`, `Proxy`/`Reflect`, `with`); only explicit host functions.
- Requirements: Node ≥24 / Bun ≥1.4 OR browsers Chrome/Edge ≥140, Firefox ≥134, Safari ≥18.2; browser must be a **secure context** (HTTPS or localhost) because `crypto.randomUUID` is used; programs get no `Buffer`.
- API: `Runtime.make({ globals, limits })`, `runtime.execute(code)`, `runtime.program(code)` → `run()/suspend()`, `toBytes`/`fromBytes`, `runtime.resume(...)`.
- Limits default **none** → must pass `limits: { timeoutMs: 5000, maxOutputBytes: ... }`. Timeout is active time across resumes checked between VM steps (not mid-regex); no memory/step limit; fixed caps (2^24 string chars, 10M array, 10k pending promises).
- Suspend/resume with async host calls requires `Host.fn(..., { type: "async", idempotent: true })` (or predicate) else `SuspendError`; snapshots tied to build hash; malformed/other build → `SnapshotError`.
- **Local Node 26 proof (temp `spike0`):** host fn `add(2,3)` returned `{"ok":true,"value":5}`; infinite loop with `timeoutMs: 2000` returned `{"ok":false,"error":{"kind":"TimeoutExceeded","message":"Execution timed out after 2000ms."}}` in ~2002 ms.

**Decision: GO** for hybrid agent runtime with guardrails: explicit `timeoutMs`/`maxOutputBytes`, secure-context check, feature-detect + automatic fallback to standard structured tool calling for older Android WebViews or models without code mode. Validate in real agent phase (Phase 7).

**Status: GO (with explicit limits + fallback).**

---

## 4. Spike — `@sqlite.org/sqlite-wasm` + OPFS (`opfs-sahpool`)

- Package `@sqlite.org/sqlite-wasm@3.55.0-build1`.
- Two OPFS VFSes: `opfs` requires `SharedArrayBuffer` + COOP/COEP headers (`Cross-Origin-Opener-Policy: same-origin`, `Cross-Origin-Embedder-Policy: require-corp`) which would break embedded iframes/OAuth popups. **`opfs-sahpool`** requires **no COOP/COEP headers**, high performance, supported on modern browsers (Chrome 160 used here).
- Constraints:
  - OPFS APIs work only in **Worker threads**, not main UI thread.
  - `opfs-sahpool` is **single-connection per origin/directory**; a second tab/context trying to install the same VFS fails unless using pause/unpause (SQLite 3.50+) or a leader-tab pattern. We show a calm single-tab error message if boot fails.
  - Paths must be absolute (`/study.db`).
  - Package 3.55.0 includes the pre-3.54 same-thread locking corruption fix.
  - In a Worker: `const sqlite3 = await sqlite3InitModule(); const pool = await sqlite3.installOpfsSAHPoolVfs({ name, directory, initialCapacity }); const db = new pool.OpfsSAHPoolDb("/study.db");`
  - Vite: public static copy of browser dist files is simplest and was verified in production preview; `public/sqlite-wasm/{index.mjs, sqlite3-bundler-friendly-*.mjs, sqlite3-opfs-async-proxy.js, sqlite3.wasm, worker1*.mjs}`. Worker dynamically imports `/sqlite-wasm/index.mjs` (`@vite-ignore`).
- **Local proof:** temp worker test in headless Chrome 160 returned `sqlite ready 3.55.0` and persisted `INSERT`/`SELECT` row (`[{"k":"hello","v":"world-..."}]`) without COOP/COEP headers.
- **Implemented & verified in app (Phase 1):** worker installs `name: "selfstudy-vfs"`, `directory: "/.selfstudy-sahpool"`, `initialCapacity: 8`, opens `/study.db`, creates schema; SQLite version 3.55.0 verified via browser E2E; persistence across reloads verified; OPFS `SelfStudyVault/notes/routine-plan.md` verified readable.

**Decision: GO** with `opfs-sahpool` in Worker, absolute paths, single-tab limitation with friendly error, transaction-wrapped snapshot saves. Fallback to non-OPFS storage not implemented (Chrome/Edge localhost/HTTPS is required test target).

**Status: GO & implemented for web Phase 1.**

---

## 5. Spike — Tauri v2 desktop & Android plugins

- Current Tauri v2 package versions checked: `@tauri-apps/api@2.13.0`, `@tauri-apps/cli@2.13.1`, `@tauri-apps/plugin-fs@2.8.0`, `@tauri-apps/plugin-sql@2.7.0`; docs (Nov 2026) state plugins require **Rust ≥1.94**.
- `plugin-sql`: SQLite supported on Windows/Linux/macOS/Android; migrations defined in Rust `Migration` structs (`include_str!` SQL) registered on builder + `preload` connection; permissions required (`sql:default` read/load/close + `sql:allow-execute` for writes; capabilities JSON).
- `plugin-fs`: path traversal protected; scopes glob-based and mandatory for runtime paths (`fs:scope` allow `$APPDATA/**` or app-specific dirs default permission covers app dirs only; `fs:allow-*` permission alone is not a scope). Android access restricted to app folder by default; external storage requires manifest permissions.
- `plugin-deep-link`: Windows/Linux/macOS/Android/iOS; mobile custom scheme config (`plugins.deep-link.mobile` with `scheme`, `appLink: false`) no hosting needed; desktop `schemes` config; JS `getCurrent`/`onOpenUrl` + `core:event:default` / `deep-link:default` permissions.
- `plugin-fs` + `plugin-sql` enable the `storageAdapter` Tauri branch (`$APPDATA/SelfStudyVault/` + `study.db`); deep-link needed later for Google Drive OAuth on Tauri.

**Blocker:** this machine lacks Rust, MSVC Build Tools, Android SDK/NDK; native shells not scaffolded yet. Owner tasks:
1. Install Rust ≥1.94 (rustup) + MSVC Build Tools (Desktop development with C++ / VCTools workload); WebView2 already present.
2. Verify `rustc --version`, `cargo --version`, `pnpm tauri --version`.
3. Android (before Android proof): Android Studio + SDK Platform Tools + NDK, set `ANDROID_HOME`/`ANDROID_SDK_ROOT`, accept licenses, connect device/USB debugging; JDK from Android Studio recommended.
4. Then we scaffold `src-tauri` and run Windows build + minimal Android proof as Phase 1 sub-gate.

**Status: GO architecture; native build blocked on toolchain install.**

---

## 6. Other dependency versions (checked 2026-12-19; lockfile pins exact)

`react@19.3.1`, `react-dom@19.3.1`, `vite@8.4.4`, `@vitejs/plugin-react@6.3.1`, `tailwindcss@4.3.5`, `@tailwindcss/vite@4.3.5`, `typescript@7.1.2`, `vitest@5.1.2`, `@types/react@19.3.4`, `@types/react-dom@19.3.0`, `@fontsource/tiro-bangla@5.3.1`, `@fontsource/jetbrains-mono@5.3.1`, `@sqlite.org/sqlite-wasm@3.55.0-build1`.
Future phases planned: `pdfjs-dist@6.5.438`, `pdf-lib@1.17.1`, `fflate@0.8.4`, Vercel AI SDK packages above; `vite-plugin-pwa@2.0.0` later for release PWA caching.

---

## 7. Google Drive sync (Phase 11, not started)

- Plan unchanged: OAuth 2.0 PKCE with `drive.appdata` scope; web via Google Identity Services; Tauri via deep-link/loopback; zip snapshot (`study.db` + vault `.md`) via `fflate`; hidden `appDataFolder`; timestamp conflict prompt/merge. Owner will create Google Cloud OAuth client at Phase 11.

---

## 8. Phase 0 outcome

All core feasibility questions **GO** with recorded constraints; only native toolchain installation blocks Tauri/Android builds. Behavior spec written in `documentation/phase-0-routine-behavior-spec.md`. Phase 1 web implementation recorded in `docs/decisions/phase-1-implementation.md`.

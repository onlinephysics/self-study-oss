# Self Study OSS

**The Open Source AI Study Agent** — a free, local-first AI study companion for students, built by Self Study (formerly Online Physics).

> **Status: Early development — not released yet.** Self Study OSS is being built in the open starting December 2026. There are no installers, APKs, or working builds to download yet. Watch [oss.selfstudy.xyz](https://oss.selfstudy.xyz) for the first release.

*বাংলা: শিক্ষার্থীদের জন্য একটি ফ্রি, ওপেন-সোর্স, লোকাল-ফার্স্ট এআই স্টাডি অ্যাপ — খুব শীঘ্রই আসছে!*

## Why Self Study OSS?

Millions of students fall behind — not because they lack intelligence or effort, but because the usual study routine fights against how people actually learn:

- Rigid hourly timetables break the moment a student oversleeps, gets sick, loses power, or has a surprise class test — and the guilt makes them abandon the whole day.
- Staring at books for 12 unstructured hours creates an illusion of progress, while short-form video and app-hopping shred attention.
- Generic AI chatbots forget yesterday's study context, drift outside the board syllabus, and stare helplessly at scanned PDFs or legacy Bengali fonts (Bijoy / SutonnyMJ).

Self Study OSS replaces clock-watching with **pure topic-based study**, a **self-calibrating pace estimate**, and an **AI tutor grounded in real textbook chapters** — all running locally on the student's own device.

## What it aims to do

### Pure topic-based study, zero strict time limits

- **Daily topic queue, not hour cages.** Each day gives you new topics to learn plus spaced-revision topics to revisit. Finish them early and you are done — no guilt, no empty clock-watching.
- **Self-calibrating pace engine.** Days 1–5 show general benchmark estimates; within 5–10 days the app learns your real study speed and adjusts future time estimates to match you.
- **Three routine paths.** Balanced Pace, Intensive Pace, and Recovery / Catch-Up — choose the one that fits your exam date and real life.
- **One-sentence life recalibrator.** Say *"I have a fever today"* or *"Surprise class test tomorrow"* and missed topics are gently redistributed across lighter upcoming days. Fixed real-world anchors like tournaments and family events stay protected.
- **Living Month / Week / Day roadmap.** Shows the runway to exam day, balances weekly workload with mixed-difficulty interleaving, and keeps new learning, revision, and pending rescue in separate lanes.

### Study Studio grounded in your textbook

- **Interactive micro-lectures** generated strictly from your imported chapter — not from random internet knowledge — with Bengali/English typography and KaTeX math.
- **Inline 2-minute checkpoints** so you test understanding as you go instead of passively reading.
- **"Stuck? Pivot!" bar** — *Got It → Next*, *Explain Another Way*, or *Move to Pending List* so daily momentum never stalls.
- **Exams on demand** — board-style Creative Questions (CQ), MCQs, university-level problem sets, timed mock tests, and **Emergency Crash Sheets** built only from your logged weak spots.
- **Side-by-side textbook reference** in a collapsible panel next to the lesson.

### Bring your own AI key — free core forever

- **Guided Preset Mode** for beginners: paste a free API key from **Google AI Studio** (recommended #1), **OpenRouter**, or **Groq** in under 60 seconds, then pick a simple `Flash` (fast daily study) or `Pro` (deep reasoning & PDF extraction) alias.
- **Pro Mode** for power users: browse the full [`models.dev/provider`](https://models.dev/provider) catalog, use raw model IDs, assign different models to different tasks, add custom OpenAI/Anthropic/Google-compatible endpoints, or run models locally with Ollama.
- **No central AI server.** Your API key and study data stay on your device; the core app has zero server costs and no subscription.

### Local-first storage and optional sync

- **Your vault, your files.** Schedules, notes, textbook chapters, and study memory live in a portable `SelfStudyVault/` folder (Markdown files + SQLite `study.db`) on your own device.
- **Native and web.** Planned for Windows, Linux, macOS, and Android via Tauri v2, plus a browser-based PWA at `web.selfstudy.xyz`.
- **Zero-server cloud backup.** Optional sync to your own hidden Google Drive `appDataFolder` lets you move between phone and PC without a paid subscription.
- **No surveillance.** No analytics, no tracking, no ads, no dark patterns — just a calm Warm Paper / Monochrome Ink workspace.

### Curriculum and PDF toolkit

- **2027 NCTB curriculum catalog** for Class 6–12, with chapters ready to load into your vault by subject and class level.
- **Visual PDF chapter splitter** — pick the pages of a chapter in the app and convert scanned pages or legacy Bengali fonts into clean Unicode Markdown with LaTeX equations using a vision-capable model. Processing happens locally; PDFs are never uploaded to a Self Study server.

### Official news inside the app

- The **News** tab embeds the official feed from [oss.selfstudy.xyz/news](https://oss.selfstudy.xyz/news) for release notes, NCTB catalog updates, study guides, and community announcements.

## Planned platforms and technology

| Surface | Address / Platform | Notes |
| :--- | :--- | :--- |
| Desktop app | Windows, Linux, macOS | Tauri v2 native shell with offline local vault |
| Mobile app | Android | Tauri v2, touch-first flow, syncs with desktop |
| Web / PWA | `web.selfstudy.xyz` | Browser app with offline caching and Home Screen install |
| Showcase, docs & news | [oss.selfstudy.xyz](https://oss.selfstudy.xyz) | Already live in its own repo |

Planned stack (per the architecture specification):

- **Core:** React + TypeScript, Vite + PWA
- **Native shell:** Tauri v2 (`plugin-fs`, `plugin-sql`, deep links, embedded news WebView)
- **Local storage:** native filesystem + SQLite on Tauri; OPFS + `@sqlite.org/sqlite-wasm` on the web
- **AI routing:** Vercel AI SDK with `models.dev/provider` metadata plus custom endpoints
- **PDF ingestion:** `pdfjs-dist` + `pdf-lib`
- **Sync:** Google Drive `appDataFolder` via OAuth PKCE
- **Design:** Warm Paper & Monochrome Ink, Bangla-first typography, zero gradients or glows

## Roadmap

- [x] Website, interactive showcase, docs and news portal live at [oss.selfstudy.xyz](https://oss.selfstudy.xyz)
- [ ] **Phase 1 — Cross-platform foundation & storage:** Tauri v2 + PWA shell, local vault, long-term study memory, personal Google Drive sync
- [ ] **Phase 2 — Guided AI setup & textbook ingestion:** 60-second beginner AI setup, multi-provider support, 2027 NCTB catalog loader, visual PDF chapter splitter
- [ ] **Phase 3 — Topic routine engine:** onboarding survey, multi-scenario routine generator, 5–10 day personal pace calibration, one-sentence emergency rescheduler
- [ ] **Phase 4 — Study Studio & news integration:** micro-lectures, 2-minute checkpoints, adaptive reviewer, pending list, Emergency Crash Sheets, embedded news feed

The `/advises` community hub is staged for a later release and is not part of the initial app.

## Project status

Early Phase 1 development is underway in the open. The first **web prototype** of the routine-first core exists in this repository:

- **Agent mode** — one persistent Bangla-first chat thread (no chat list): create and negotiate your routine, show today's plan, and edit the routine through conversation with rich inline cards.
- **Routine Creator** — deterministic topic-based routine engine with daily learning + revision runway, protected dates and weekly rest days, balanced / intensive / catch-up modes, no clock cages.
- **Local-first storage** — browser OPFS + SQLite (`@sqlite.org/sqlite-wasm` `opfs-sahpool`) with a portable `SelfStudyVault/notes/routine-plan.md` snapshot; your Google AI Studio key stays only in your browser.
- **Routine tab, Library and Settings** — see the full timeline, manage topics, connect your free Google AI Studio key (free-tier-aware Daily/Deep model picker with automatic quota fallback), switch theme, or wipe local data.

Next phases add the interactive Today loop, full life-disruption recalculation (fever, class tests, missed days), anti-doomscroll recovery flows, textbook ingestion, memory, and native Tauri v2 desktop/Android shells.

The website is live at [oss.selfstudy.xyz](https://oss.selfstudy.xyz), where you can explore the interactive previews.

## Running locally (early Phase 1 web build)

Requires Node ≥22.12 and pnpm.

```sh
pnpm install
pnpm dev        # local dev server (http://127.0.0.1:5173)
pnpm test       # unit tests (Vitest)
pnpm build      # type-check + production build -> dist/
pnpm preview    # preview the production build
```

- Open in a modern **Chrome or Edge** on `localhost` or HTTPS (required for OPFS + SQLite Wasm). Open the app in **one tab per browser** at a time — `opfs-sahpool` allows a single connection per origin; a second tab shows a calm single-tab message.
- Append `?mock=1` to the URL for a network-free demo/Q&A mode that uses a local deterministic responder instead of Google AI Studio.
- For the real agent, grab a free Google AI Studio API key and paste it in the first-run card or Settings. The key is stored only in browser `localStorage` — never in the vault files.

> The Windows Tauri shell and Android build are pending local Rust/MSVC/Android toolchain setup; desktop and mobile builds are not available yet. The web prototype is under active development and may change between phases.

## Links

- **Website & interactive previews:** [oss.selfstudy.xyz](https://oss.selfstudy.xyz)
- **Docs & quick-start guides:** [oss.selfstudy.xyz/docs](https://oss.selfstudy.xyz/docs)
- **News & release notes:** [oss.selfstudy.xyz/news](https://oss.selfstudy.xyz/news)
- **Website source:** [onlinephysics/self-study-oss-website](https://github.com/onlinephysics/self-study-oss-website)
- **Issues & ideas:** [onlinephysics/self-study-oss/issues](https://github.com/onlinephysics/self-study-oss/issues)

## Contributing

Self Study OSS is in early development. Contributions, bug reports, and ideas are welcome — open an issue first to discuss larger changes before sending a pull request. Please keep the core **local-first, private, and zero-telemetry**, and never commit API keys or other secrets.

## License

[MIT](LICENSE) © 2026 Online Physics (Self Study).

Self Study OSS is an independent open-source project and is not affiliated with or endorsed by NCTB or any examination board.

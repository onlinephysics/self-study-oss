# Model Selection — Google AI Studio Free Tier (2026-12-20)

**Date:** 2026-12-20
**Source:** Owner-provided PDF `google-ai-studio-limits-on-free-tier.pdf` (AI Studio "Gemini API Rate Limit · Free tier", Project: Development, 1 Day view) + owner summary in chat. The PDF itself is a personal screenshot export and is **not committed** to this repo; only the transcribed quota facts below are recorded.
**Status:** Implemented in Phase 1 settings picker (`src/core/ai/modelCatalog.ts`).

---

## 1. What was wrong before

The first picker preferred `gemini-flash-latest` / `gemini-pro-latest`. On the 2026-12-20 free-tier screenshot those families show **0 RPD** (e.g. Gemini 3.1 Pro 0/0/0, Gemini 2 Flash 0/0/0, Gemini 2 Flash Lite 0/0/0). Picking them first would make the real-key agent fail quota checks even though the key is valid. The picker also excluded Gemma models entirely (`id.includes("gemini")` filter).

**Fix:** the picker is now built **from the models returned for the user's own key** (`GET /v1beta/models`), ordered by curated free-tier metadata below. Zero-RPD models are sorted last and badged; legacy `flash-latest`/`pro-latest` saves are dropped on load and re-resolved on Refresh.

## 2. Free-tier chat/text models in the screenshot (RPM / TPM / RPD)

| Display name (API id) | RPM | TPM | RPD | App role |
| :--- | :--- | :--- | :--- | :--- |
| Gemini 3.5 Flash Lite (`gemini-3.5-flash-lite`) | 15 | 250K | **500** | **Daily default** |
| Gemini 3.1 Flash Lite (`gemini-3.1-flash-lite`) | 15 | 250K | **500** | Daily alternative |
| Gemini 4 Hydrogen (`gemini-4-hydrogen`) | 5 | 250K | 20 | Deep (scarce) |
| Gemini Helium (`gemini-helium`) | 5 | 250K | 20 | Deep/test (new) |
| Gemini 3.8 Flash (`gemini-3.8-flash`) | 5 | 250K | 20 | Deep/quality |
| Gemini 3.6 Flash (`gemini-3.6-flash`) | 5 | 250K | 20 | Deep |
| Gemini 3 Flash | 5 | 250K | 20 | Deep (older) |
| Gemini 2.5 Flash Lite (`gemini-2.5-flash-lite`) | 10 | 250K | 20 | Older lite |
| Gemma 4 26B (`gemma-4-26b-a4b-it`) | 30 | 16K | **14.4K** | High-quota fallback (low TPM) |
| Gemma 4 31B (`gemma-4-31b-it`) | 30 | 16K | **14.4K** | High-quota fallback (low TPM) |
| Gemini 4 Neon / Gemini 4 Carbon | 0 | 0 | 0 | Not free — avoid |
| Gemini 3.1 Pro / Gemini 2 Flash / Gemini 2 Flash Lite | 0 | 0 | 0 | Not free — avoid as defaults |

Notes from models.dev (capabilities): `gemini-3.5-flash-lite`, `gemini-4-hydrogen`, `gemini-3.8-flash`, `gemini-3.6-flash`, `gemini-2.5-flash-lite` accept text/image/video/audio/pdf input and tool calling; Gemma 4 26B/31B accept text/image with tool calling and 262K context but only 16K TPM on free tier, so long chats can throttle despite huge RPD. Helium was categorized "Text-out models" in the screenshot and is not yet in the cached models.dev snapshot — treat its vision support as unknown until the live key listing/behaviour confirms it.

## 3. Live / audio / transcribe models in the screenshot

| Display name | RPM | TPM | RPD | Planned use |
| :--- | :--- | :--- | :--- | :--- |
| Gemini Live 1 (`gemini-live-1` per owner) | 5 | 65K | 20 | Live talking agent (future voice mode) |
| Gemini 4 Live / Gemini 3.8 Live / Gemini 3 Flash Live | Unlimited | 65K | Unlimited | Live talk alternatives (future) |
| Gemini Transcribe 1 (`gemini-transcribe-1`) | 30 | 100K | 300 | Batch/file transcription (future) |
| Gemini 3.5 Transcribe | 3 | 10K | 25 | Transcribe variant |
| Gemini Transcribe Live 1 (`gemini-transcribe-live-1`) | Unlimited | 50K | Unlimited | Real-time transcription preview (future) |
| Gemini 3.5 Transcribe Live | Unlimited | 20K | Unlimited | Real-time transcription preview (future) |

These are **not** selectable as the routine chat model today. Settings shows readiness chips ("লাইভ কথা আছে/নেই", "ট্রান্সক্রাইব আছে/নেই", "লাইভ ট্রান্সক্রাইব আছে/নেই (ভবিষ্যৎ)") derived from the user's own key listing, so voice/live features later need no re-verification surprise.

## 4. Role mapping adopted in the app (updated 2026-12-20, owner-locked)

- **Daily (routine chat, default):** `gemini-3.5-flash-lite` → `gemini-3.1-flash-lite` → 20-RPD flashes → Gemma 4 26B/31B.
- **Deep default (owner choice):** **`gemini-helium`**.
- **Deep auto-fallback order (exact owner sequence):**
  1. `gemini-helium` (default deep)
  2. `gemini-4-hydrogen`
  3. `gemini-3.8-flash`
  4. `gemini-2.5-flash-lite` — the working free-tier "2 Flash" fallback (20 RPD; the literal `gemini-2-flash` is 0 RPD in the screenshot so it is not auto-used)
  5. `gemma-4-26b-a4b-it`
  6. `gemma-4-31b-it` (Gemma at last)
- **No repeated fallback loop — persisted cooldown blacklist:** when a model answers 429/quota exhausted, it is written into `AiSettings.modelCooldowns` with `until = next midnight America/Los_Angeles` (AI Studio daily reset; ≈ 2:00 PM Bangladesh time during PST). Until then every call chain skips that model up front, tries the next available model once and proceeds. After the reset instant the cooldown expires automatically and the model re-enters the chain. If all models are blacklisted, the app shows one friendly Bangla message with the reset time instead of looping requests.
- **Quota-aware engine:** `GeminiAgentEngine` receives a pre-filtered ordered chain; 429 marks the model via `onQuotaExhausted` callback and moves to the next; auth/network errors do not fall back.
- **Vision/OCR (Phase 6, future):** prefer a vision-capable flash/gemma from the same available list; do not assume Helium vision until verified.
- **Live talk / transcribe (future voice):** detected from available ids (`gemini-live-1`, `gemini-4-live`, `gemini-3.8-live`, `gemini-3-flash-live`, native-audio dialog; `gemini-transcribe-1`; `gemini-transcribe-live-1` / `gemini-3.5-transcribe-live`).

## 5. Settings behaviour (implemented 2026-12-20)

- On key connect: list models → rank chat models (curated free first, zero-RPD last) → auto-pick Daily `gemini-3.5-flash-lite` + Deep `gemini-helium` → cache `{id, displayName}` list, all model ids, and `modelCooldowns` in `localStorage (self-study-ai-v2)`.
- Settings shows two selects (Daily, Deep) with RPD badges, Bangla quota notes, zero-free warnings, Refresh button (re-lists without re-pasting the key; keeps current picks if still present and not outdated).
- Blacklisted models stay visible with `· বন্ধ (reset time)` in the dropdown and an amber note lists which models are cooling down, until when, and which model is actually being used now (e.g., Helium exhausted → "এখন স্বয়ংক্রিয়ভাবে Hydrogen দিয়ে চলছে").
- Agent chat shows one calm amber strip when any model is cooling down, naming the reset time and current model. The composer is disabled only if every model is cooling down (with reset-time guidance).
- Legacy `self-study-ai-v1` saves are migrated: outdated `gemini-flash-latest`/`gemini-pro-latest`-style picks are dropped (key kept) so the user refreshes once instead of failing silently; adding/changing the key clears cooldowns.
- Owner test: paste key → expect Daily `gemini-3.5-flash-lite`, Deep `gemini-helium`; if Helium's quota is exhausted, the first 429 blacklists Helium until reset and the reply comes from Hydrogen; the next message must NOT retry Helium (check Settings/Agent strip + cooldown persisted after reload).

## 6. Caveats

- AI Studio quotas/models change frequently; re-check this doc when Google updates the free tier. The dynamic list-from-key design means new ids appear automatically and get ranked after curated ones.
- Display names in the screenshot (e.g. "Gemini 3 Flash") do not always equal API ids; matching is by normalized exact id first, so a model only appears if the user's key actually lists it.
- RPD counts are per model/project/day as shown in AI Studio; the app does not track per-token usage counters (local-only ethos). It only reacts to actual 429/quota failures, persists the blacklist until the next Pacific midnight reset, and skips blacklisted models on later turns.
- "2 flash" in the owner's fallback instruction is implemented as `gemini-2.5-flash-lite` because the literal `Gemini 2 Flash` showed 0/0/0 free tier limits in the supplied screenshot; if Google later enables it, it can be added to the order.

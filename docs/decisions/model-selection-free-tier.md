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

## 4. Role mapping adopted in the app

- **Daily (routine chat, default):** `gemini-3.5-flash-lite` → fallback `gemini-3.1-flash-lite` → 20-RPD flashes → Gemma 4 26B/31B → Hydrogen/Helium.
- **Deep (optional slot):** `gemini-4-hydrogen` → `gemini-helium` → `gemini-3.8-flash` → `gemini-3.6-flash` → `gemini-3-flash` → `gemini-2.5-flash-lite` → Gemma.
- **Quota-aware fallback:** `GeminiAgentEngine` accepts an ordered chain `[daily, deep]`. On 429 (`rate_limit`) or 404/model errors it silently retries the next model; auth/network errors do not fall back.
- **Vision/OCR (Phase 6, future):** prefer a vision-capable flash/gemma from the same available list; do not assume Helium vision until verified.
- **Live talk / transcribe (future voice):** detected from available ids (`gemini-live-1`, `gemini-4-live`, `gemini-3.8-live`, `gemini-3-flash-live`, native-audio dialog; `gemini-transcribe-1`; `gemini-transcribe-live-1` / `gemini-3.5-transcribe-live`).

## 5. Settings behaviour (implemented 2026-12-20)

- On key connect: list models → rank chat models (curated free first, zero-RPD last) → auto-pick Daily/Deep → cache `{id, displayName}` list + all model ids in `localStorage (self-study-ai-v2)`.
- Settings shows two selects (Daily, Deep) with RPD badges, Bangla quota notes, zero-free warnings, Refresh button (re-lists without re-pasting the key; keeps current picks if still present and not outdated).
- Legacy `self-study-ai-v1` saves are migrated: outdated `gemini-flash-latest`/`gemini-pro-latest`-style picks are dropped (key kept) so the user refreshes once instead of failing silently.
- Owner test: paste key → expect Daily `gemini-3.5-flash-lite`, Deep `gemini-4-hydrogen` (if listed for that key); change Daily to a Gemma model and send a chat message; optionally exhaust/block one model to observe fallback (hard to force safely — unit-tested with mocked 429).

## 6. Caveats

- AI Studio quotas/models change frequently; re-check this doc when Google updates the free tier. The dynamic list-from-key design means new ids appear automatically and get ranked after curated ones.
- Display names in the screenshot (e.g. "Gemini 3 Flash") do not always equal API ids; matching is by normalized exact id first, so a model only appears if the user's key actually lists it.
- RPD counts are per model/project/day as shown in AI Studio; the app does not track usage counters (local-only ethos) — fallback is reactive on 429.

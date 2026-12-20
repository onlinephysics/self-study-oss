import { describe, expect, it } from "vitest";
import {
  buildModelFallbackChain,
  findCuratedModel,
  getActiveCooldowns,
  hasLiveTalkModel,
  hasTranscribeLiveModel,
  hasTranscribeModel,
  isChatCapableModel,
  isOutdatedLegacyModel,
  isZeroFreeTierModel,
  pickDailyModel,
  pickDeepModel,
  rankChatModels,
  DEEP_FALLBACK_ORDER,
} from "./modelCatalog";

function model(id: string, methods = ["generateContent"]) {
  return { id, displayName: id, methods };
}

describe("modelCatalog (AI Studio free tier, 2026-12-20 screenshot)", () => {
  it("ranks curated free chat models first and zero-RPD models last", () => {
    const ranked = rankChatModels([
      model("gemini-pro-latest"),
      model("gemini-4-hydrogen"),
      model("gemini-3.5-flash-lite"),
      model("gemini-flash-latest"),
      model("gemini-3.8-flash"),
    ]);
    expect(ranked.map((m) => m.id)).toEqual([
      "gemini-3.5-flash-lite",
      "gemini-4-hydrogen",
      "gemini-3.8-flash",
      "gemini-flash-latest",
      "gemini-pro-latest",
    ]);
    expect(ranked[0].curated?.rpdLabel).toBe("500 RPD");
    expect(ranked[ranked.length - 1].zeroFree).toBe(true);
  });

  it("classifies chat vs live/transcribe/image models", () => {
    expect(isChatCapableModel(model("gemini-3.5-flash-lite"))).toBe(true);
    expect(isChatCapableModel(model("gemma-4-31b-it"))).toBe(true);
    expect(isChatCapableModel(model("gemini-4-live"))).toBe(false);
    expect(isChatCapableModel(model("gemini-transcribe-1"))).toBe(false);
    expect(isChatCapableModel(model("gemini-3.1-flash-image"))).toBe(false);
    expect(isChatCapableModel(model("gemini-embedding-2", ["embedContent"]))).toBe(false);
  });

  it("detects future live/transcribe readiness from raw model ids", () => {
    const ids = ["gemini-3.5-flash-lite", "gemini-4-live", "gemini-transcribe-1", "gemini-transcribe-live-1"];
    expect(hasLiveTalkModel(ids)).toBe(true);
    expect(hasTranscribeModel(ids)).toBe(true);
    expect(hasTranscribeLiveModel(ids)).toBe(true);
    expect(hasLiveTalkModel(["gemini-3.5-flash-lite"])).toBe(false);
    expect(hasTranscribeLiveModel(["gemini-transcribe-1"])).toBe(false);
  });

  it("marks legacy latest aliases outdated but keeps curated free models", () => {
    expect(isOutdatedLegacyModel("gemini-flash-latest")).toBe(true);
    expect(isOutdatedLegacyModel("gemini-pro-latest")).toBe(true);
    expect(isOutdatedLegacyModel("gemini-3.5-flash-lite")).toBe(false);
    expect(isOutdatedLegacyModel("gemini-4-hydrogen")).toBe(false);
    expect(isZeroFreeTierModel("gemini-3.1-pro-preview")).toBe(true);
    expect(isZeroFreeTierModel("gemini-2.5-flash-lite")).toBe(false);
  });

  it("picks daily by quota and helium as the default deep model", () => {
    const models = [
      model("gemini-helium"),
      model("gemini-4-hydrogen"),
      model("gemini-3.8-flash"),
      model("gemini-3.5-flash-lite"),
    ];
    expect(pickDailyModel(models)).toBe("gemini-3.5-flash-lite");
    expect(pickDeepModel(models)).toBe("gemini-helium");
    // If Helium is not listed for the key, Hydrogen becomes the default.
    expect(pickDeepModel(models.filter((m) => m.id !== "gemini-helium"))).toBe("gemini-4-hydrogen");
    // Then 3.8 Flash.
    expect(
      pickDeepModel(models.filter((m) => !["gemini-helium", "gemini-4-hydrogen"].includes(m.id))),
    ).toBe("gemini-3.8-flash");
    expect(findCuratedModel("gemini-3.5-flash-lite")?.tpmLabel).toBe("250K TPM");
  });

  it("uses the locked deep fallback order Helium → Hydrogen → 3.8 Flash → 2.5 Flash Lite → Gemma", () => {
    expect(DEEP_FALLBACK_ORDER).toEqual([
      "gemini-helium",
      "gemini-4-hydrogen",
      "gemini-3.8-flash",
      "gemini-2.5-flash-lite",
      "gemma-4-26b-a4b-it",
      "gemma-4-31b-it",
    ]);
    const available = [
      "gemini-3.5-flash-lite",
      "gemini-helium",
      "gemini-4-hydrogen",
      "gemini-3.8-flash",
      "gemini-2.5-flash-lite",
      "gemma-4-26b-a4b-it",
      "gemma-4-31b-it",
      "gemini-3.6-flash",
      "gemini-pro-latest",
    ].map((id) => ({ id, displayName: id }));
    const chain = buildModelFallbackChain({
      dailyId: "gemini-3.5-flash-lite",
      deepId: "gemini-helium",
      availableChatModels: available,
      cooldowns: {},
      nowMs: 0,
    });
    expect(chain.map((m) => m.id)).toEqual([
      "gemini-3.5-flash-lite",
      "gemini-helium",
      "gemini-4-hydrogen",
      "gemini-3.8-flash",
      "gemini-2.5-flash-lite",
      "gemma-4-26b-a4b-it",
      "gemma-4-31b-it",
    ]);
  });

  it("blacklists cooled-down models until reset and restores them after expiry", () => {
    const available = [
      "gemini-3.5-flash-lite",
      "gemini-helium",
      "gemini-4-hydrogen",
      "gemini-3.8-flash",
    ].map((id) => ({ id, displayName: id }));
    const resetAt = Date.parse("2026-12-21T08:00:00Z");
    const cooldowns = { "gemini-helium": new Date(resetAt).toISOString() };

    const beforeReset = buildModelFallbackChain({
      dailyId: "gemini-3.5-flash-lite",
      deepId: "gemini-helium",
      availableChatModels: available,
      cooldowns,
      nowMs: resetAt - 60_000,
    });
    expect(beforeReset.map((m) => m.id)).toEqual([
      "gemini-3.5-flash-lite",
      "gemini-4-hydrogen",
      "gemini-3.8-flash",
    ]);

    const afterReset = buildModelFallbackChain({
      dailyId: "gemini-3.5-flash-lite",
      deepId: "gemini-helium",
      availableChatModels: available,
      cooldowns,
      nowMs: resetAt + 1,
    });
    expect(afterReset.map((m) => m.id)).toEqual([
      "gemini-3.5-flash-lite",
      "gemini-helium",
      "gemini-4-hydrogen",
      "gemini-3.8-flash",
    ]);
  });

  it("lists only active cooldowns with Bangla-ready display names", () => {
    const now = Date.parse("2026-12-20T12:00:00Z");
    const active = getActiveCooldowns(
      {
        "gemini-helium": "2026-12-21T08:00:00.000Z",
        "gemini-4-hydrogen": "2026-12-20T11:00:00.000Z",
      },
      [{ id: "gemini-helium", displayName: "Gemini Helium" }],
      now,
    );
    expect(active).toHaveLength(1);
    expect(active[0]).toMatchObject({ id: "gemini-helium", displayName: "Gemini Helium" });
  });
});

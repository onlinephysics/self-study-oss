import { describe, expect, it } from "vitest";
import {
  findCuratedModel,
  hasLiveTalkModel,
  hasTranscribeLiveModel,
  hasTranscribeModel,
  isChatCapableModel,
  isOutdatedLegacyModel,
  isZeroFreeTierModel,
  pickDailyModel,
  pickDeepModel,
  rankChatModels,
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

  it("picks daily by quota and deep by quality preference", () => {
    const models = [model("gemini-helium"), model("gemini-3.8-flash"), model("gemini-3.5-flash-lite")];
    expect(pickDailyModel(models)).toBe("gemini-3.5-flash-lite");
    // Deep prefers Hydrogen -> Helium here (Hydrogen absent), before 3.8 Flash.
    expect(pickDeepModel(models)).toBe("gemini-helium");
    expect(findCuratedModel("gemini-3.5-flash-lite")?.tpmLabel).toBe("250K TPM");
  });
});

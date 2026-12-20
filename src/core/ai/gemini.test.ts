import { afterEach, describe, expect, it, vi } from "vitest";
import { AiError, listGoogleModels, resolveModelAliases, verifyGoogleKey } from "./gemini";

function model(id: string) {
  return { id, displayName: id, methods: ["generateContent"] };
}

const originalFetch = globalThis.fetch;

afterEach(() => {
  globalThis.fetch = originalFetch;
  vi.restoreAllMocks();
});

describe("resolveModelAliases (free-tier aware)", () => {
  it("never prefers the old flash-latest/pro-latest aliases (0 free RPD)", () => {
    const resolved = resolveModelAliases([
      model("gemini-flash-latest"),
      model("gemini-pro-latest"),
      model("gemini-3.6-flash"),
      model("gemini-3.1-pro-preview"),
      { ...model("text-embedding-004"), methods: ["embedContent"] },
    ]);
    expect(resolved.daily).toBe("gemini-3.6-flash");
    expect(resolved.deep).toBe("gemini-3.6-flash");
    expect(resolved.flash).toBe("gemini-3.6-flash");
    expect(resolved.pro).toBe("gemini-3.6-flash");
  });

  it("picks 3.5 Flash Lite as daily and Hydrogen as deep when both are listed", () => {
    const resolved = resolveModelAliases([
      model("gemini-helium"),
      model("gemini-4-hydrogen"),
      model("gemini-3.5-flash-lite"),
      model("gemini-3.1-flash-lite"),
      model("gemma-4-26b-a4b-it"),
    ]);
    expect(resolved.daily).toBe("gemini-3.5-flash-lite");
    expect(resolved.deep).toBe("gemini-4-hydrogen");
  });

  it("falls back to newest 20-RPD flash and ignores image/tts/embedding", () => {
    const resolved = resolveModelAliases([
      model("gemini-2.5-flash-lite"),
      model("gemini-3.6-flash"),
      model("gemini-3.8-flash"),
      model("gemini-3.1-flash-image"),
      model("gemini-3.1-pro-preview"),
      model("gemini-3.0-pro"),
      model("gemini-tts"),
      { ...model("gemini-embedding-001"), methods: ["embedContent"] },
    ]);
    expect(resolved.daily).toBe("gemini-3.8-flash");
    expect(resolved.deep).toBe("gemini-3.8-flash");
  });

  it("includes Gemma chat models (previously excluded)", () => {
    const resolved = resolveModelAliases([model("gemma-4-31b-it"), model("gemma-4-26b-a4b-it")]);
    expect(resolved.daily).toBe("gemma-4-26b-a4b-it");
    expect(resolved.deep).toBe("gemma-4-31b-it");
  });
});

describe("listGoogleModels / verifyGoogleKey", () => {
  it("lists models with the x-goog-api-key header and resolves free-tier defaults", async () => {
    const fetchMock = vi.fn(async (url: string, init?: RequestInit) => {
      expect(url).toContain("/v1beta/models");
      expect((init?.headers as Record<string, string>)["x-goog-api-key"]).toBe("test-key");
      return new Response(
        JSON.stringify({
          models: [
            { name: "models/gemini-3.5-flash-lite", displayName: "Gemini 3.5 Flash Lite", supportedGenerationMethods: ["generateContent"] },
            { name: "models/gemini-4-hydrogen", displayName: "Gemini 4 Hydrogen", supportedGenerationMethods: ["generateContent"] },
            { name: "models/gemini-embedding-001", displayName: "Embed", supportedGenerationMethods: ["embedContent"] },
          ],
        }),
        { status: 200, headers: { "Content-Type": "application/json" } },
      );
    });
    globalThis.fetch = fetchMock as unknown as typeof fetch;
    const models = await listGoogleModels("test-key");
    expect(models).toHaveLength(3);
    expect(models[0]).toMatchObject({ id: "gemini-3.5-flash-lite", methods: ["generateContent"] });
    const verified = await verifyGoogleKey("test-key");
    expect(verified.daily).toBe("gemini-3.5-flash-lite");
    expect(verified.deep).toBe("gemini-4-hydrogen");
    expect(verified.flash).toBe("gemini-3.5-flash-lite");
    expect(verified.pro).toBe("gemini-4-hydrogen");
    expect(verified.modelCount).toBe(2);
    expect(verified.chatModels.map((m) => m.id)).toEqual(["gemini-3.5-flash-lite", "gemini-4-hydrogen"]);
    expect(verified.allModelIds).toContain("gemini-embedding-001");
  });

  it("maps an invalid key response to a friendly Bangla auth error", async () => {
    globalThis.fetch = vi.fn(async () =>
      new Response(JSON.stringify({ error: { message: "API key not valid. Please pass a valid API key." } }), {
        status: 400,
        headers: { "Content-Type": "application/json" },
      }),
    ) as unknown as typeof fetch;

    await expect(listGoogleModels("bad")).rejects.toMatchObject({
      name: "AiError",
      kind: "auth",
    });
    try {
      await listGoogleModels("bad");
    } catch (error) {
      expect(error).toBeInstanceOf(AiError);
      expect((error as Error).message).toMatch(/API key/);
    }
  });

  it("maps network failures to a friendly message", async () => {
    globalThis.fetch = vi.fn(async () => {
      throw new TypeError("Failed to fetch");
    }) as unknown as typeof fetch;
    await expect(listGoogleModels("key")).rejects.toMatchObject({ kind: "network" });
  });
});

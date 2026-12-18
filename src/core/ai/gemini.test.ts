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

describe("resolveModelAliases", () => {
  it("prefers the stable flash/pro latest aliases", () => {
    const resolved = resolveModelAliases([
      model("gemini-flash-latest"),
      model("gemini-pro-latest"),
      model("gemini-3.6-flash"),
      model("gemini-3.1-pro-preview"),
      { ...model("text-embedding-004"), methods: ["embedContent"] },
    ]);
    expect(resolved).toEqual({ flash: "gemini-flash-latest", pro: "gemini-pro-latest" });
  });

  it("falls back to newest non-preview chat models and ignores image/tts/embedding", () => {
    const resolved = resolveModelAliases([
      model("gemini-2.5-flash"),
      model("gemini-3.6-flash"),
      model("gemini-3.8-flash"),
      model("gemini-3.1-flash-image"),
      model("gemini-3.1-pro-preview"),
      model("gemini-3.0-pro"),
      model("gemini-tts"),
      { ...model("gemini-embedding-001"), methods: ["embedContent"] },
    ]);
    expect(resolved.flash).toBe("gemini-3.8-flash");
    expect(resolved.pro).toBe("gemini-3.0-pro");
  });
});

describe("listGoogleModels / verifyGoogleKey", () => {
  it("lists models with the x-goog-api-key header and resolves aliases", async () => {
    const fetchMock = vi.fn(async (url: string, init?: RequestInit) => {
      expect(url).toContain("/v1beta/models");
      expect((init?.headers as Record<string, string>)["x-goog-api-key"]).toBe("test-key");
      return new Response(
        JSON.stringify({
          models: [
            { name: "models/gemini-flash-latest", displayName: "Flash", supportedGenerationMethods: ["generateContent"] },
            { name: "models/gemini-pro-latest", displayName: "Pro", supportedGenerationMethods: ["generateContent"] },
            { name: "models/gemini-embedding-001", displayName: "Embed", supportedGenerationMethods: ["embedContent"] },
          ],
        }),
        { status: 200, headers: { "Content-Type": "application/json" } },
      );
    });
    globalThis.fetch = fetchMock as unknown as typeof fetch;
    const models = await listGoogleModels("test-key");
    expect(models).toHaveLength(3);
    expect(models[0]).toMatchObject({ id: "gemini-flash-latest", methods: ["generateContent"] });
    const verified = await verifyGoogleKey("test-key");
    expect(verified).toEqual({ flash: "gemini-flash-latest", pro: "gemini-pro-latest", modelCount: 2 });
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

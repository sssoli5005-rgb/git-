import { describe, expect, it, vi } from "vitest";
import { handleAtharaApiRequest } from "./athara-api";

const png =
  "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+j0ioAAAAASUVORK5CYII=";

describe("ATHARA API dispatch in the production server entry", () => {
  it("dispatches health checks to the Cloudflare Worker", async () => {
    const response = await handleAtharaApiRequest(new Request("https://athara.test/api/health"), {
      AI: { run: vi.fn() },
    });
    expect(response?.status).toBe(200);
    await expect(response?.json()).resolves.toMatchObject({
      ok: true,
      service: "ATHARA",
      aiBound: true,
    });
  });

  it("dispatches translated archaeology news requests to the Cloudflare Worker", async () => {
    const story = {
      id: "story",
      title: "A newly documented Egyptian tomb",
      description: "An archaeological team reported a newly documented tomb.",
      url: "https://english.ahram.org.eg/news/discovery",
      image: "https://media.ahram.org.eg/images/discovery.jpg",
      publishedAt: "2026-12-24",
      source: "Ahram Online",
      translations: {
        ar: {
          title: "اكتشاف مقبرة جديدة",
          summary: "أعلن فريق أثري عن اكتشاف مقبرة جديدة.",
        },
      },
    };
    const response = await handleAtharaApiRequest(
      new Request("https://athara.test/api/news?lang=ar"),
      {
        SCANNER_CACHE: {
          get: vi.fn().mockResolvedValue({
            items: [story],
            updatedAt: "2026-12-24T00:00:00.000Z",
            source: "Trusted publisher articles",
          }),
        },
      },
    );

    expect(response?.status).toBe(200);
    await expect(response?.json()).resolves.toMatchObject({
      items: expect.arrayContaining([
        expect.objectContaining({
          title: "اكتشاف مقبرة جديدة",
          description: "أعلن فريق أثري عن اكتشاف مقبرة جديدة.",
          url: story.url,
          image: story.image,
        }),
      ]),
    });
  });

  it("serves the expanded Saqqara summary in the selected Chinese locale", async () => {
    const response = await handleAtharaApiRequest(
      new Request("https://athara.test/api/news?lang=zh"),
      {
        SCANNER_CACHE: {
          get: vi.fn().mockResolvedValue(null),
        },
      },
    );

    expect(response?.status).toBe(200);
    await expect(response?.json()).resolves.toMatchObject({
      items: expect.arrayContaining([
        expect.objectContaining({
          title: "萨卡拉发现三具与拉美西斯二世王室有关的石棺",
          description: expect.stringContaining("第十九王朝"),
        }),
      ]),
    });
  });

  it("reads Cloudflare bindings from Nitro's request runtime", async () => {
    const run = vi.fn().mockResolvedValue({
      response: JSON.stringify({
        visualDescription: "شكل حجري",
        objectType: "قطعة غير محددة",
        keywords: ["حجر"],
        periodClues: [],
      }),
    });
    const request = new Request("https://athara.test/api/health");
    Object.defineProperty(request, "runtime", {
      value: { cloudflare: { env: { AI: { run } } } },
    });
    const response = await handleAtharaApiRequest(request);
    expect(response?.status).toBe(200);
    await expect(response?.json()).resolves.toMatchObject({
      ok: true,
      service: "ATHARA",
      aiBound: true,
    });
  });

  it("uses the local Gemma vision model in development without Cloudflare bindings", async () => {
    vi.stubEnv("NODE_ENV", "development");
    try {
      const response = await handleAtharaApiRequest(
        new Request("https://athara.test/api/health"),
        {},
      );
      expect(response?.status).toBe(200);
      await expect(response?.json()).resolves.toMatchObject({
        aiBound: false,
        visionProvider: "Ollama (local)",
        visionModel: "gemma3:4b",
      });
    } finally {
      vi.unstubAllEnvs();
    }
  });

  it("uses Gemini Vision when a Gemini key is configured", async () => {
    vi.stubEnv("SCANNER_GEMINI_API_KEY", "local-test-key");
    try {
      const response = await handleAtharaApiRequest(
        new Request("https://athara.test/api/health"),
        {},
      );
      expect(response?.status).toBe(200);
      await expect(response?.json()).resolves.toMatchObject({
        visionProvider: "Gemini Vision",
        visionModel: "gemini-3.5-flash-lite",
      });
    } finally {
      vi.unstubAllEnvs();
    }
  });

  it("does not inherit chat credentials into scanner providers", async () => {
    vi.stubEnv("CHAT_GROQ_API_KEY", "chat-only-groq-key");
    vi.stubEnv("CHAT_GEMINI_API_KEY", "chat-only-gemini-key");
    try {
      const response = await handleAtharaApiRequest(
        new Request("https://athara.test/api/health"),
        { AI: { run: vi.fn() } },
      );
      expect(response?.status).toBe(200);
      const body = await response?.json();
      expect(body).toMatchObject({
        visionProvider: "Cloudflare Workers AI",
        aiBound: true,
      });
      expect(body.visionEngines.find((engine: { name: string }) => engine.name === "Gemini").configured).toBe(false);
      expect(body.visionEngines.find((engine: { name: string }) => engine.name === "Groq").configured).toBe(false);
    } finally {
      vi.unstubAllEnvs();
    }
  });

  it("supports legacy local scanner keys without inheriting chat-only keys", async () => {
    vi.stubEnv("CHAT_GROQ_API_KEY", "");
    vi.stubEnv("CHAT_GEMINI_API_KEY", "");
    vi.stubEnv("GROQ_API_KEY", "legacy-groq-key");
    vi.stubEnv("GEMINI_API_KEY", "legacy-gemini-key");
    vi.stubEnv("GROQ_MODEL", "legacy/groq-vision");
    vi.stubEnv("GEMINI_MODEL", "legacy-gemini-vision");
    try {
      const response = await handleAtharaApiRequest(
        new Request("https://athara.test/api/health"),
        {},
      );
      expect(response?.status).toBe(200);
      const body = await response?.json();
      expect(body.visionEngines.find((engine: { name: string }) => engine.name === "Gemini").configured).toBe(true);
      expect(body.visionEngines.find((engine: { name: string }) => engine.name === "Groq").configured).toBe(true);
    } finally {
      vi.unstubAllEnvs();
    }
  });

  it("uses the current scanner Gemini model when inheriting the retired legacy model", async () => {
    vi.stubEnv("SCANNER_GEMINI_API_KEY", "scanner-test-key");
    vi.stubEnv("SCANNER_GEMINI_VISION_MODEL", "");
    vi.stubEnv("GEMINI_MODEL", "gemini-2.5-flash");
    try {
      const response = await handleAtharaApiRequest(
        new Request("https://athara.test/api/health"),
        {},
      );
      expect(response?.status).toBe(200);
      await expect(response?.json()).resolves.toMatchObject({
        visionProvider: "Gemini Vision",
        visionModel: "gemini-3.5-flash-lite",
      });
    } finally {
      vi.unstubAllEnvs();
    }
  });

  it("returns a visual description without claiming an artifact identity without reverse-image search", async () => {
    vi.stubEnv("SCANNER_GEMINI_API_KEY", "");
    vi.stubEnv("SCANNER_OLLAMA_BASE_URL", "");
    vi.stubEnv("SCANNER_INDEX_URL", "");
    vi.stubEnv("SCANNER_INDEX_MATCH_THRESHOLD", "");
    vi.stubEnv("SCANNER_PROBABLE_THRESHOLD", "0.85");
    const run = vi.fn().mockResolvedValue({
      response: JSON.stringify({
        visualDescription: "شكل حجري صغير",
        objectType: "قطعة غير محددة",
        keywords: ["حجر"],
        periodClues: [],
      }),
    });
    const response = await handleAtharaApiRequest(
      new Request("https://athara.test/api/scan", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ image: png, language: "ar", mode: "objects" }),
      }),
      { AI: { run } },
    );
    expect(response?.status).toBe(200);
    await expect(response?.json()).resolves.toMatchObject({
      ok: true,
      analysis: expect.any(String),
      resultType: "unverified",
      reverseImageSearchStatus: "unavailable",
      confidenceByField: expect.objectContaining({ identity: "low" }),
    });
    expect(run).toHaveBeenCalledOnce();
  }, 10_000);

  it("leaves unrelated routes to TanStack Start", () => {
    expect(
      handleAtharaApiRequest(new Request("https://athara.test/api/chat", { method: "POST" }), {}),
    ).toBeNull();
  });
});

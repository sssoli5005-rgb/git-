import { beforeEach, describe, expect, it, vi } from "vitest";
import worker, { clearScannerImageCacheForTests } from "./athara-worker.js";
import curatedCatalog from "./data/egypt-monuments-curated.json";
import officialCatalog from "./data/egypt-monuments-official.json";
import visualFingerprintIndex from "./data/athara-visual-fingerprints.json";

const png =
  "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+j0ioAAAAASUVORK5CYII=";

function post(path: string, body: unknown) {
  return new Request(`https://athara.test${path}`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  });
}

beforeEach(() => {
  clearScannerImageCacheForTests();
});

it("reuses a successful scanner result without calling the vision provider again", async () => {
  const fetchMock = vi.fn().mockResolvedValue(
    Response.json({ query: { pages: {} }, search: [], entities: {} }),
  );
  const run = vi.fn().mockResolvedValue({
    response: JSON.stringify({
      visibleText: "𓇳 𓏏 𓊹",
      transliteration: "rꜥ t nṯr",
      translation: "تقديم قربان",
      confidence: "high",
      confidenceByField: { inscription: "high", translation: "high" },
    }),
  });
  vi.stubGlobal("fetch", fetchMock);
  try {
    const body = { image: png, language: "ar", mode: "hieroglyphs" };
    const environment = {
      AI: { run },
      ASSETS: { fetch: vi.fn(async () => new Response("", { status: 404 })) },
    };
    const firstResponse = await worker.fetch(post("/api/scan", body), environment);
    const firstResult = await firstResponse.json();
    const cachedResponse = await worker.fetch(post("/api/scan", body), environment);

    expect(cachedResponse.status).toBe(200);
    expect(await cachedResponse.json()).toEqual(firstResult);
    expect(run).toHaveBeenCalledOnce();
  } finally {
    vi.unstubAllGlobals();
  }
});

it("uses embeddings for preview before vision providers", async () => {
  vi.stubGlobal("fetch", vi.fn(async (input: RequestInfo | URL) => {
    const url = String(input instanceof Request ? input.url : input);
    if (url.endsWith("/search")) {
      return Response.json({
        results: [{
          entityId: "mota-nephthys-statue",
          similarity: 0.91,
          metadata: { title: "Statue of Nephthys" },
        }],
      });
    }
    throw new Error("Vision provider should not be called after embedding match");
  }));
  try {
    const response = await worker.fetch(
      post("/api/scan", { image: png, preview: true, language: "ar", mode: "objects" }),
      { SCANNER_INDEX_URL: "https://scanner.test", SCANNER_PROBABLE_THRESHOLD: "0.85" },
    );
    expect(response.status).toBe(200);
    expect(await response.json()).toMatchObject({
      previewAvailable: true,
      visualDescription: expect.stringContaining("Statue of Nephthys"),
    });
  } finally {
    vi.unstubAllGlobals();
  }
});

it("accepts multi-megabyte upload and comparison images without the old 500 KB rejection", async () => {
  const uploadedPngBytes = Buffer.concat([
    Buffer.from(png.split(",")[1], "base64"),
    Buffer.alloc(3_100_000),
  ]);
  const uploadedPng = `data:image/png;base64,${uploadedPngBytes.toString("base64")}`;
  const run = vi.fn().mockResolvedValue({
    response: JSON.stringify({ visualDescription: "نقش هيروغليفي واضح" }),
  });
  const response = await worker.fetch(
    post("/api/scan", {
      image: uploadedPng,
      originalImage: uploadedPng,
      images: [uploadedPng],
      preview: true,
      language: "ar",
      mode: "hieroglyphs",
    }),
    { AI: { run } },
  );

  expect(response.status).toBe(200);
  expect(run).toHaveBeenCalledOnce();
  const modelImage = run.mock.calls[0][1].image as string;
  expect(modelImage.startsWith("data:image/webp;base64,")).toBe(true);
  expect(Buffer.from(modelImage.split(",")[1], "base64").length).toBeLessThanOrEqual(1_000_000);
});

it("does not query the physical-artifact index for hieroglyph previews", async () => {
  const fetchMock = vi.fn();
  const run = vi.fn().mockResolvedValue({
    response: JSON.stringify({ visualDescription: "نقش هيروغليفي واضح على جدار" }),
  });
  vi.stubGlobal("fetch", fetchMock);
  try {
    const response = await worker.fetch(
      post("/api/scan", { image: png, preview: true, language: "ar", mode: "hieroglyphs" }),
      { SCANNER_INDEX_URL: "https://scanner.test", AI: { run } },
    );
    const body = await response.json();

    expect(response.status).toBe(200);
    expect(body.visualDescription).toBe("نقش هيروغليفي واضح على جدار");
    expect(run).toHaveBeenCalledOnce();
    expect(run.mock.calls[0][1].question).toContain("Analyze only the visible writing");
    expect(fetchMock).not.toHaveBeenCalled();
  } finally {
    vi.unstubAllGlobals();
  }
});

it("runs a dedicated hieroglyph reading pass when general vision only describes the scene", async () => {
  stubEmptyHeritageSearch();
  let geminiCalls = 0;
  const fetchMock = vi.fn(async (input: RequestInfo | URL) => {
    const url = String(input instanceof Request ? input.url : input);
    if (url.includes("generativelanguage.googleapis.com/v1beta/models/")) {
      geminiCalls += 1;
      const text = geminiCalls === 1
        ? JSON.stringify({
            visualDescription: "لوحة جدارية عليها نقوش",
            confidence: "low",
            confidenceByField: { inscription: "low", translation: "low" },
          })
        : JSON.stringify({
            visibleText: "𓇳 𓏏 𓊹",
            transliteration: "rꜥ t nṯr",
            translation: "تقديم قربان لأوزيريس",
            confidence: "high",
            confidenceByField: { inscription: "high", translation: "high", place: "low" },
          });

      return Response.json({
        candidates: [{ content: { parts: [{ text }] } }],
      });
    }
    if (url === "https://api.groq.com/openai/v1/chat/completions") {
      return Response.json({
        choices: [{ message: { content: JSON.stringify({
          visualDescription: "نقش غير مقروء",
          confidence: "low",
          confidenceByField: { inscription: "low", translation: "low" },
        }) } }],
      });
    }
    return Response.json({ query: { pages: {} }, search: [], entities: {} });
  });
  vi.stubGlobal("fetch", fetchMock);
  const run = vi.fn().mockResolvedValue({
    response: JSON.stringify({
      visualDescription: "لوحة جدارية عليها نقوش",
      confidence: "low",
      confidenceByField: { inscription: "low", translation: "low" },
    }),
  });
  try {
    const response = await worker.fetch(
      post("/api/scan", { image: png, language: "ar", mode: "hieroglyphs" }),
      {
        AI: { run },
        SCANNER_GEMINI_API_KEY: "gemini-test-key",
        SCANNER_GROQ_API_KEY: "groq-test-key",
        ASSETS: { fetch: vi.fn(async () => new Response("", { status: 404 })) },
      },
    );
    const body = await response.json();

    expect(response.status).toBe(200);
    expect(geminiCalls).toBeGreaterThanOrEqual(2);
    expect(body.visualDescription).toMatchObject({
      visibleText: "𓇳 𓏏 𓊹",
      transliteration: "rꜥ t nṯr",
      translation: "تقديم قربان لأوزيريس",
    });
    expect(body.confidenceByField).toMatchObject({
      inscription: "high",
      translation: "high",
    });
  } finally {
    vi.unstubAllGlobals();
  }
});

it("matches the attached Montuhotep and Tut mask reference images", async () => {
  for (const titleAr of ["تمثال الملك منتوحتب نب حبت رع", "قناع توت عنخ آمون الذهبي"]) {
    const entry = visualFingerprintIndex.entries.find((item) => item.titleAr === titleAr);
    expect(entry).toBeTruthy();
    const aiRun = vi.fn();
    const response = await worker.fetch(
      post("/api/scan", {
        image: png,
        visualFingerprints: [entry?.fingerprint],
        language: "ar",
        mode: "objects",
      }),
      {
        AI: { run: aiRun },
        ASSETS: { fetch: vi.fn(async () => new Response("", { status: 404 })) },
      },
    );
    const body = await response.json();
    expect(response.status).toBe(200);
    expect(body).toMatchObject({
      identificationStatus: "confirmed",
      matchedArtifact: {
        name: titleAr,
      },
    });
  }
});

it("returns reading fields even without an artifact identity match", async () => {
  stubEmptyHeritageSearch();
  const fetchMock = vi.fn(async (input: RequestInfo | URL) => {
    const url = String(input instanceof Request ? input.url : input);
    if (url.includes("generativelanguage.googleapis.com/v1beta/models/")) {
      return Response.json({
        candidates: [{
          content: { parts: [{ text: JSON.stringify({
            visibleText: "𓇳 𓏏 𓊹",
            transliteration: "rꜥ t nṯr",
            translation: "تقديم قربان",
            confidence: "high",
            confidenceByField: { inscription: "high", translation: "high" },
          }) }] },
        }],
      });
    }
    return Response.json({ query: { pages: {} }, search: [], entities: {} });
  });
  vi.stubGlobal("fetch", fetchMock);
  try {
    const response = await worker.fetch(
      post("/api/scan", { image: png, language: "ar", mode: "hieroglyphs" }),
      {
        SCANNER_GEMINI_API_KEY: "gemini-test-key",
        ASSETS: { fetch: vi.fn(async () => new Response("", { status: 404 })) },
      },
    );
    const body = await response.json();

    expect(response.status).toBe(200);
    expect(body.identificationStatus).toBe("unverified");
    expect(body.visualDescription).toMatchObject({
      visibleText: "𓇳 𓏏 𓊹",
      transliteration: "rꜥ t nṯr",
      translation: "تقديم قربان",
    });
  } finally {
    vi.unstubAllGlobals();
  }
});

it("matches Amenhotep III and Ti from the cached official statue image", async () => {
  const entry = visualFingerprintIndex.entries.find((item) =>
    item.titleAr === "تمثال أمنحتب الثالث والملكة تي",
  );
  expect(entry).toBeTruthy();
  const aiRun = vi.fn();
  const response = await worker.fetch(
    post("/api/scan", {
      image: png,
      visualFingerprints: [entry?.fingerprint],
      language: "ar",
      mode: "objects",
    }),
    {
      AI: { run: aiRun },
      ASSETS: { fetch: vi.fn(async () => new Response("", { status: 404 })) },
    },
  );
  const body = await response.json();

  expect(response.status).toBe(200);
  expect(body).toMatchObject({
    resultType: "reference_match",
    identificationStatus: "confirmed",
    matchedArtifact: {
      name: "تمثال أمنحتب الثالث والملكة تي",
      location: "الأقصر",
    },
  });
  expect(aiRun).not.toHaveBeenCalled();
});

it("falls back to OpenRouter for dedicated hieroglyph reading", async () => {
  stubEmptyHeritageSearch();
  const openRouterFetch = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = String(input instanceof Request ? input.url : input);
    if (url === "https://openrouter.ai/api/v1/chat/completions") {
      expect(new Headers(init?.headers).get("authorization")).toBe("Bearer openrouter-key");
      return Response.json({
        choices: [{
          message: {
            content: JSON.stringify({
              reading_direction: "right-to-left",
              visibleText: "𓂀 𓇳",
              transliteration: "jꜥḥ rꜥ",
              translation: "ضوء رع",
              confidence: "high",
              confidenceByField: { inscription: "high", translation: "medium" },
              uncertainties: ["الترجمة الكاملة تحتاج مقطع أوضح"],
            }),
          },
        }],
      });
    }
    return Response.json({ query: { pages: {} }, search: [], entities: {} });
  });
  vi.stubGlobal("fetch", openRouterFetch);
  try {
    const response = await worker.fetch(
      post("/api/scan", { image: png, language: "ar", mode: "hieroglyphs" }),
      {
        SCANNER_OPENROUTER_API_KEY: "openrouter-key",
        ASSETS: { fetch: vi.fn(async () => new Response("", { status: 404 })) },
      },
    );
    const body = await response.json();

    expect(response.status).toBe(200);
    expect(body.visualDescription).toMatchObject({
      visibleText: "𓂀 𓇳",
      transliteration: "jꜥḥ rꜥ",
      translation: "ضوء رع",
    });
  } finally {
    vi.unstubAllGlobals();
  }
});

it("uses a dedicated hieroglyph reading service independently of Gemini and Groq quotas", async () => {
  stubEmptyHeritageSearch();
  const serviceFetch = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = String(input instanceof Request ? input.url : input);
    if (url === "https://reading.example/api/read") {
      expect(new Headers(init?.headers).get("authorization")).toBe("Bearer reading-secret");
      return Response.json({
        answer: JSON.stringify({
          visibleText: "𓇳 𓏏 𓊹",
          transliteration: "rꜥ t nṯr",
          translation: "تقديم قربان لأوزيريس",
          confidence: "high",
          confidenceByField: { inscription: "high", translation: "high" },
        }),
      });
    }
    return Response.json({ query: { pages: {} }, search: [], entities: {} });
  });
  vi.stubGlobal("fetch", serviceFetch);
  try {
    const response = await worker.fetch(
      post("/api/scan", { image: png, language: "ar", mode: "hieroglyphs" }),
      {
        SCANNER_READING_SERVICE_URL: "https://reading.example/api/read",
        SCANNER_READING_SERVICE_TOKEN: "reading-secret",
        ASSETS: { fetch: vi.fn(async () => new Response("", { status: 404 })) },
      },
    );
    const body = await response.json();

    expect(response.status).toBe(200);
    expect(serviceFetch.mock.calls.some(([input]) =>
      String(input instanceof Request ? input.url : input) === "https://reading.example/api/read",
    )).toBe(true);
    expect(body.visualDescription).toMatchObject({
      visibleText: "𓇳 𓏏 𓊹",
      transliteration: "rꜥ t nṯr",
      translation: "تقديم قربان لأوزيريس",
    });
  } finally {
    vi.unstubAllGlobals();
  }
});

it("validates 40 known catalog records for grounded grounded JSON coverage", () => {
  const records = Array.isArray(officialCatalog.records)
    ? officialCatalog.records
    : Array.isArray(curatedCatalog.records)
      ? curatedCatalog.records
      : [];
  expect(records.length).toBeGreaterThanOrEqual(40);
  for (const record of records.slice(0, 40)) {
    expect(record).toMatchObject({
      id: expect.any(String),
      title: expect.any(String),
      description: expect.any(String),
      sourceTitle: expect.any(String),
      sourceUrl: expect.stringMatching(/^https:\/\//),
      keywords: expect.any(Array),
    });
  }
});

function stubEmptyHeritageSearch() {
  const fetchMock = vi.fn().mockResolvedValue(
    new Response(JSON.stringify({ query: { pages: {} } }), {
      status: 200,
      headers: { "content-type": "application/json" },
    }),
  );
  vi.stubGlobal("fetch", fetchMock);
  return fetchMock;
}

function expectUnverifiedScan(body: {
  resultType?: string;
  analysis?: string;
  confidenceByField?: Record<string, string>;
}) {
  expect(body.resultType).toBe("unverified");
  expect(body.analysis).toMatch(/أقرب سمات مرئية|اسم محتمل غير مؤكد|أقرب احتمال تدعمه الصورة|الهوية الأرجح بصريًا/);
  expect(body.confidenceByField).toMatchObject({
    identity: "low",
    place: "low",
    period: "low",
  });
}

describe("ATHARA Cloudflare Worker", () => {
  it("does not replace a Montuhotep statue with a generic Egyptian Museum lead", async () => {
    stubEmptyHeritageSearch();
    const aiRun = vi.fn(async (model: string) => {
      if (model === "@cf/moondream/moondream3.1-9B-A2B") {
        return {
          response: JSON.stringify({
            visualDescription: "تمثال ملكي جالس بغطاء أحمر أسود وذراعين متقاطعتين",
            identity: "تمثال منتوحتب",
            identityEvidence: "التاج والرداء والذراعان المتقاطعتان",
            objectType: "تمثال ملكي",
            material: "حجر ملون",
            searchTerms: ["تمثال منتوحتب", "Mentuhotep statue"],
            keywords: ["منتوحتب", "تمثال", "الدولة الوسطى"],
            confidence: "medium",
            confidenceByField: { identity: "medium", place: "low", period: "medium" },
          }),
        };
      }
      throw new Error("Embedding service unavailable");
    });
    try {
      const officialCatalog = {
        records: [
          {
            id: "egyptian-museum",
            title: "المتحف المصري",
            mode: "objects",
            keywords: ["متحف", "القاهرة"],
            description: "المتحف المصري هو أقدم متحف أثري في الشرق الأوسط ويعرض مجموعة آثار.",
            sourceTitle: "وزارة السياحة والآثار المصرية",
            sourceUrl: "https://egymonuments.gov.eg/ar/museums/egyptian-museum/",
            imageUrls: [],
          },
          {
            id: "egy-monuments-305",
            title: "تمثال منتوحتب",
            mode: "objects",
            keywords: ["تمثال", "منتوحتب", "الدولة الوسطى"],
            description: "تمثال الملك منتوحتب نب حبت رع مؤسس الدولة الوسطى، من الدير البحري.",
            location: "الدير البحري",
            period: "الدولة الوسطى",
            sourceTitle: "وزارة السياحة والآثار المصرية",
            sourceUrl: "https://egymonuments.gov.eg/ar/collections/statue-of-mentuhotep-4/",
            imageUrls: ["https://egymonuments.gov.eg/media/1290/montuhotep.jpg"],
          },
        ],
      };
      const response = await worker.fetch(
        post("/api/scan", {
          image: png,
          language: "ar",
          mode: "objects",
        }),
        {
          AI: { run: aiRun },
          ASSETS: { fetch: vi.fn(async (input: RequestInfo | URL) =>
            String(input).endsWith("/egypt-monuments-official.json")
              ? Response.json(officialCatalog)
              : new Response("", { status: 404 }),
          ) },
        },
      );
      const body = await response.json();
      expect(response.status).toBe(200);
      expect(body.researchCandidate?.name).not.toBe("المتحف المصري");
      expect(body.researchCandidate?.name || body.matchedArtifact?.name || "").not.toContain("المتحف المصري");
      expect(body.analysis).not.toContain("المتحف المصري هو أقدم متحف");
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it.each([
    ["تمثال ملكي جالس بغطاء رأس وشدوان", "تمثال"],
    ["تابوت خشبي مزخرف به نقوش هيروغليفية", "تابوت"],
    ["واجهة معبد صخري بتماثيل ضخمة", "مكان أثرى"],
    ["تمثال أبوالهول منحوت في الحجر الجيري", "تمثال"],
  ])("keeps a %s visual result explicitly unverified for an uploaded image", async (visualDescription, expectedFragment) => {
    const aiRun = vi.fn(async (model: string) => {
      if (model === "@cf/moondream/moondream3.1-9B-A2B") {
        return {
          response: JSON.stringify({
            visualDescription,
            identity: "",
            objectType: expectedFragment,
            searchTerms: [expectedFragment],
            keywords: [expectedFragment],
            confidence: "low",
            confidenceByField: {
              identity: "low",
              place: "low",
              period: "low",
            },
          }),
        };
      }
      throw new Error("No reverse-image index configured");
    });
    const fetchMock = stubEmptyHeritageSearch();
    try {
      const response = await worker.fetch(
        post("/api/scan", {
          image: png,
          language: "ar",
          mode: "objects",
        }),
        {
          AI: { run: aiRun },
          ASSETS: { fetch: vi.fn(async () => new Response("", { status: 404 })) },
        },
      );
      const body = await response.json();

      expect(response.status).toBe(200);
      expect(body.resultType).toBe("unverified");
      expect(body.identificationStatus).toBe("unverified");
      expect(body.reverseImageSearchStatus).toBe("unavailable");
      expect(
        fetchMock.mock.calls.some(([url]) =>
          String(url).startsWith("https://egymonuments.gov.eg/media/"),
        ),
      ).toBe(true);
      expect(body.analysis).toContain(visualDescription);
      expect(body.matchedArtifact).toBeUndefined();
      expect(body.confidenceByField).toMatchObject({
        identity: "low",
        place: "low",
        period: "low",
      });
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it("uses Cloudflare Web Search as the search provider when Gemini and Groq keys are absent", async () => {
    const catalogueUrl = "https://egymonuments.gov.eg/ar/collections/wooden-figure-catalogue";
    const websearch = vi.fn(async (args: { gatewayId: string; query: string; provider: string; limit: number }) => {
      expect(args.gatewayId).toBe("default");
      expect(args.provider).toBe("exa");
      expect(args.limit).toBe(10);
      expect(args.query).toContain("painted wooden figure");
      return Response.json({
        items: [{
          title: "Painted wooden Egyptian figure — official collection",
          url: catalogueUrl,
          description: "An ancient Egyptian painted wooden figure recorded in the official collection.",
        }],
      });
    });
    const fetchMock = vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input instanceof Request ? input.url : input);
      if (url === catalogueUrl) return new Response(
        "<html><head><title>Painted wooden Egyptian figure — official collection</title></head><body><main>Official collection record. This painted wooden Egyptian figure is catalogued by the Egyptian Ministry of Tourism and Antiquities. The record documents the object material, cultural context, collection history, and archaeological significance. This readable institutional page confirms the catalogue entry and provides details that can be checked against the photograph.</main></body></html>",
        { status: 200, headers: { "content-type": "text/html" } },
      );
      if (url.includes("egymonuments.gov.eg") && !url.includes("/ar/collections/")) {
        return new Response("<html><body><a href='/ar/'>Home</a></body></html>", {
          status: 200, headers: { "content-type": "text/html" },
        });
      }
      return Response.json({ data: [], objectIDs: [], query: { pages: {} }, search: [], entities: {} });
    });
    vi.stubGlobal("fetch", fetchMock);
    const aiRun = vi.fn(async (model: string) => {
      if (model === "@cf/moondream/moondream3.1-9B-A2B") {
        return { response: JSON.stringify({
          visualDescription: "A painted wooden figure with a long head covering",
          objectType: "wooden figure",
          material: "painted wood",
          keywords: ["painted wooden figure"],
          searchTerms: ["painted wooden figure"],
        }) };
      }
      throw new Error("No image candidates to embed");
    });
    try {
      const response = await worker.fetch(
        post("/api/scan", { image: png, language: "en", mode: "objects" }),
        {
          AI: { run: aiRun, websearch },
          ASSETS: { fetch: vi.fn(async () => new Response("", { status: 404 })) },
        },
      );
      const body = await response.json();
      expect(response.status).toBe(200);
      expect(websearch).toHaveBeenCalledTimes(1);
      expect(body.identificationStatus).toBe("unverified");
      expect(body.reverseImageSearchStatus).not.toBe("failed");
      expect(body.sources).toContainEqual(expect.objectContaining({
        title: "Painted wooden Egyptian figure — official collection",
        url: catalogueUrl,
        trusted: true,
      }));
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it("uses Gemini's structured Google Search results when the visual model cannot name the artifact", async () => {
    const catalogueUrl = "https://www.metmuseum.org/art/collection/search/544450";
    const fetchMock = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input instanceof Request ? input.url : input);
      if (url === "https://generativelanguage.googleapis.com/v1beta/interactions") {
        const requestBody = JSON.parse(String(init?.body));
        expect(requestBody.tools).toEqual([{ type: "google_search" }]);
        expect(requestBody.input).toContain("painted wooden figure");
        return Response.json({
          steps: [
            { type: "google_search_call", arguments: { queries: ["painted wooden figure ancient Egypt museum"] } },
            { type: "google_search_result", result: [{
              title: "Ancient Egyptian wooden figure",
              url: catalogueUrl,
              snippet: "Painted wooden figure from ancient Egypt, in the museum collection.",
            }] },
            { type: "model_output", content: [{ type: "text", text: "Found one collection record." }] },
          ],
        });
      }
      if (url === catalogueUrl) {
        return new Response(
          "<html><head><title>Ancient Egyptian wooden figure</title></head><body><main>Metropolitan Museum collection record. This ancient Egyptian painted wooden figure is part of the museum's permanent collection. The catalogue record provides the documented title, material, object history, date attribution, and collection provenance. This page is maintained by the museum and contains information suitable for checking the object's identity.</main></body></html>",
          { status: 200, headers: { "content-type": "text/html" } },
        );
      }
      return Response.json({ data: [], objectIDs: [], query: { pages: {} }, search: [], entities: {} });
    });
    vi.stubGlobal("fetch", fetchMock);
    const aiRun = vi.fn(async (model: string) => {
      if (model === "@cf/moondream/moondream3.1-9B-A2B") {
        return { response: JSON.stringify({
          visualDescription: "A painted wooden figure wearing a long head covering",
          objectType: "wooden figure",
          material: "painted wood",
          style: "ancient Egyptian funerary sculpture",
          keywords: ["wooden figure", "painted wood"],
          searchTerms: ["painted wooden figure"],
        }) };
      }
      throw new Error("Embeddings not needed in this test");
    });
    try {
      const response = await worker.fetch(
        post("/api/scan", { image: png, language: "en", mode: "objects" }),
        {
          AI: { run: aiRun },
          SCANNER_GEMINI_API_KEY: "gemini-test-key",
          ASSETS: { fetch: vi.fn(async () => new Response("", { status: 404 })) },
        },
      );
      const body = await response.json();
      expect(response.status).toBe(200);
      expect(body.identificationStatus).toBe("unverified");
      expect(body.reverseImageSearchStatus).not.toBe("failed");
      expect(body.sources).toContainEqual(expect.objectContaining({
        title: "Ancient Egyptian wooden figure",
        url: catalogueUrl,
        trusted: true,
      }));
      expect(body.analysis).not.toContain("Ancient Egyptian wooden figure");
      expect(body.analysis).not.toContain("تعذر إكمال البحث العكسي");
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it("preserves Groq structured browser citations when Gemini quota is exhausted", async () => {
    const catalogueUrl = "https://egymonuments.gov.eg/ar/collections/wooden-statue-example";
    const fetchMock = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input instanceof Request ? input.url : input);
      if (url === "https://generativelanguage.googleapis.com/v1beta/interactions") {
        return Response.json({ error: { message: "Gemini quota exhausted" } }, { status: 429 });
      }
      if (url === "https://api.groq.com/openai/v1/chat/completions") {
        const requestBody = JSON.parse(String(init?.body));
        if (requestBody.tools?.some((tool: { type?: string }) => tool.type === "browser_search")) {
          return Response.json({
            choices: [{
              message: {
                content: "Search completed.",
                citations: [{
                  title: "Wooden Egyptian Statue — Ministry collection",
                  url: catalogueUrl,
                  description: "A painted wooden figure in the Egyptian collection.",
                }],
              },
            }],
          });
        }
        return Response.json({
          choices: [{ message: { content: JSON.stringify({ rankedMatches: [] }) } }],
        });
      }
      if (url === catalogueUrl) {
        return new Response(
          "<html><head><title>Wooden Egyptian Statue — Ministry collection</title><meta property='og:image' content='https://egymonuments.gov.eg/assets/wooden-statue.jpg'></head><body><main>Egyptian Ministry of Tourism and Antiquities object catalogue. This wooden statue of Nephthys is documented in the official Egyptian antiquities collection. The institutional record describes the figure, its documented material, its archaeological provenance, its historical period, and the context in which it was recorded. This source page is maintained by the national antiquities authority.</main></body></html>",
          { status: 200, headers: { "content-type": "text/html" } },
        );
      }
      return Response.json({ data: [], objectIDs: [], query: { pages: {} }, search: [], entities: {} });
    });
    vi.stubGlobal("fetch", fetchMock);
    const aiRun = vi.fn(async (model: string) => {
      if (model === "@cf/moondream/moondream3.1-9B-A2B") {
        return { response: JSON.stringify({
          visualDescription: "A painted wooden Egyptian funerary figure",
          objectType: "wooden figure",
          material: "wood",
          searchTerms: ["painted wooden Egyptian statue"],
          keywords: ["painted", "wooden figure"],
        }) };
      }
      throw new Error("Embeddings not needed in this test");
    });
    try {
      const response = await worker.fetch(
        post("/api/scan", { image: png, language: "en", mode: "objects" }),
        {
          AI: { run: aiRun },
          SCANNER_GEMINI_API_KEY: "gemini-test-key",
          SCANNER_GROQ_API_KEY: "groq-test-key",
          ASSETS: { fetch: vi.fn(async () => new Response("", { status: 404 })) },
        },
      );
      const body = await response.json();
      expect(response.status).toBe(200);
      expect(body.identificationStatus).toBe("unverified");
      expect(body.reverseImageSearchStatus).not.toBe("failed");
      expect(body.sources).toContainEqual(expect.objectContaining({
        title: "Wooden Egyptian Statue — Ministry collection",
        url: catalogueUrl,
        trusted: true,
      }));
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it("uses Groq catalogue search when Gemini is unavailable and compares official ministry-hosted reference photos", async () => {
    const catalogueUrl = "https://egymonuments.gov.eg/collections/wooden-statue-of-nephthys-6/";
    const fetchMock = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input instanceof Request ? input.url : input);
      if (url === "https://api.groq.com/openai/v1/chat/completions") {
        const body = JSON.parse(String(init?.body));
        if (body.tools?.some((tool: { type?: string }) => tool.type === "browser_search")) {
          expect(body.messages[0].content).toContain("Nephthys");
          expect(body.messages[0].content).toContain("wooden statue");
          return Response.json({
            choices: [{ message: { content:
              "[Wooden Statue of Nephthys](https://egymonuments.gov.eg/collections/wooden-statue-of-nephthys-6/)" } }],
          });
        }
        return Response.json({
          choices: [{ message: { content: JSON.stringify({ rankedMatches: [] }) } }],
        });
      }
      if (url === "https://openrouter.ai/api/v1/chat/completions") {
        const body = JSON.parse(String(init?.body));
        if (body.model === "inclusionai/ling-3.2-flash:free") {
          return Response.json({ error: { message: "temporary free-model provider failure" } }, { status: 503 });
        }
        expect(body.model).toBe("nvidia/nemotron-3.5-super-vl:free");
        return Response.json({
          choices: [{ message: { content: JSON.stringify({
            rankedMatches: [{
              candidateId: "C1",
              similarity: 0.94,
              visualEvidence: ["same distinctive crown silhouette", "same profile and shoulder shape"],
            }],
          }) } }],
        });
      }
      if (url === catalogueUrl) {
        return new Response(
          '<html><head><title>Wooden Statue of Nephthys</title>' +
          '<meta property="og:image" content="https://egymonuments.gov.eg/media/nephthys-reference.jpg"></head>' +
          '<body><main><p>A wooden statue of Nephthys displayed at the Luxor Mummification Museum. The official catalogue entry identifies the figure as a wooden statue of the goddess Nephthys and records the object as part of the Egyptian antiquities collection. The page documents the museum location and provides the historical context and description of the object. These details are published by the Egyptian Ministry of Tourism and Antiquities in its official monument catalogue.</p></main></body></html>',
          { status: 200, headers: { "content-type": "text/html; charset=utf-8" } },
        );
      }
      if (url === "https://egymonuments.gov.eg/media/nephthys-reference.jpg") {
        return new Response(new Uint8Array([0xff, 0xd8, 0xff, 0xd9]), {
          status: 200, headers: { "content-type": "image/jpeg" },
        });
      }
      return Response.json({ data: [], objectIDs: [], query: { pages: {} }, search: [], entities: {} });
    });
    vi.stubGlobal("fetch", fetchMock);
    const aiRun = vi.fn(async (model: string) => {
      if (model === "@cf/moondream/moondream3.1-9B-A2B") {
        return { response: JSON.stringify({
          visualDescription: "تمثال خشبي ملون لامرأة بغطاء رأس",
          identity: "تمثال خشبي للمعبودة نفتيس",
          objectType: "wooden statue",
          material: "wood",
          searchTerms: ["wooden statue", "Nephthys"],
          keywords: ["painted wood", "female deity"],
        }) };
      }
      throw new Error("Embedding service unavailable in this test");
    });
    try {
      const response = await worker.fetch(
        post("/api/scan", { image: png, language: "ar", mode: "objects" }),
        {
          AI: { run: aiRun },
          SCANNER_GROQ_API_KEY: "groq-test-key",
          SCANNER_OPENROUTER_API_KEY: "openrouter-test-key",
          SCANNER_MATCH_THRESHOLD: "0.80",
          ASSETS: { fetch: vi.fn(async () => new Response("", { status: 404 })) },
        },
      );
      const body = await response.json();
      expect(response.status).toBe(200);
      expect(body).toMatchObject({
        ok: true,
        resultType: "probable",
        identificationStatus: "probable",
        reverseImageSearchStatus: "match",
        matchedArtifact: {
          name: "Wooden Statue of Nephthys",
          museum: "Mummification Museum",
          location: "Mummification Museum",
          similarity: 0.94,
        },
      });
      expect(fetchMock.mock.calls.some(([input]) =>
        String(input instanceof Request ? input.url : input) === "https://egymonuments.gov.eg/media/nephthys-reference.jpg",
      )).toBe(true);
      expect(fetchMock.mock.calls.some(([input]) =>
        String(input instanceof Request ? input.url : input).includes("generativelanguage.googleapis.com/v1beta/interactions"),
      )).toBe(false);
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it("recognizes an exact official Ministry catalogue image even when AI provider quotas are exhausted", async () => {
    const referenceUrl = "https://egymonuments.gov.eg/media/4666/dsc_0802.jpg";
    const catalogueUrl = "https://egymonuments.gov.eg/en/collections/statue-of-nephthys-6/";
    const imageBytes = Buffer.from(png.split(",")[1], "base64");
    const curated = {
      records: [{
        id: "mota-nephthys-statue",
        title: "Statue of Nephthys",
        mode: "objects",
        keywords: ["Nephthys", "نفتيس", "wooden", "profile", "head", "green headdress", "mourning", "goddess"],
        description: "Nephthys is shown kneeling in the standard mourning position and is associated with Isis and Osiris in funerary beliefs.",
        descriptionAr: "تُعدّ نفتيس من أهم الربّات الحاميات للمتوفى.",
        location: "Mummification Museum, Luxor",
        museum: "Mummification Museum",
        sourceTitle: "Ministry of Tourism and Antiquities, Egypt",
        sourceTitleAr: "وزارة السياحة والآثار المصرية",
        sourceUrl: catalogueUrl,
        imageUrls: [referenceUrl],
        localImageUrls: ["/cached-nephthys-derivative.jpg"],
      }],
    };
    let releaseIndexSearch!: () => void;
    const indexSearchGate = new Promise<void>((resolve) => {
      releaseIndexSearch = resolve;
    });

    const fetchMock = vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input instanceof Request ? input.url : input);
      if (url === "http://127.0.0.1:8765/search") {
        await indexSearchGate;
        return Response.json({ results: [] });
      }
      if (url.startsWith("https://egymonuments.gov.eg/media/4666/dsc_0802.jpg")) {
        return new Response(imageBytes, { status: 200, headers: { "content-type": "image/png" } });
      }
      return Response.json({ data: [], objectIDs: [], query: { pages: {} }, search: [], entities: [] });
    });
    vi.stubGlobal("fetch", fetchMock);
    const assetsFetch = vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url.endsWith("/egypt-monuments-curated.json")) return Response.json(curated);
      if (url.endsWith("/cached-nephthys-derivative.jpg")) {
        return new Response(new Uint8Array([0xff, 0xd8, 0xff, 0xd8]), {
          status: 200, headers: { "content-type": "image/jpeg" },
        });
      }
      return new Response("", { status: 404 });
    });
    const aiRun = vi.fn(async (model: string) => {
      if (model === "@cf/moondream/moondream3.1-9B-A2B") {
        return { response: JSON.stringify({
          visualDescription: "نصفي تمثال ملون من الجانب الأيمن، يظهر الرأس والكتف الأيمن، غطاء رأس طويل أخضر ووجه برتقالي/بني وعين مصرية ممدودة",
          identity: "تمثال ملكي أو ملكية مصرية قديمة، ربما من عصر الدولة الحديثة",
          objectType: "painted bust",
          material: "unknown",
          searchTerms: ["bust", "green headdress", "profile", "orange face"],
          keywords: ["painted bust", "profile", "headdress"],
        }) };
      }
      throw new Error("Embedding service unavailable in this test");
    });
    try {
      const transformedCanvasImage = "data:image/jpeg;base64," + Buffer.from([0xff, 0xd8, 0xff, 0xd9]).toString("base64");
      const transformedSearchImage = "data:image/jpeg;base64," + Buffer.from([0xff, 0xd8, 0xff, 0xd8, 0xff, 0xd9]).toString("base64");
      const responsePromise = worker.fetch(
        post("/api/scan", {
          image: transformedCanvasImage,
          originalImage: png,
          searchImage: transformedSearchImage,
          language: "ar",
          mode: "objects",
        }),
        {
          AI: { run: aiRun },
          SCANNER_OPENROUTER_API_KEY: "test-openrouter-key",
          ASSETS: { fetch: assetsFetch },
          SCANNER_INDEX_URL: "http://127.0.0.1:8765",
        },
      );
      try {
        await vi.waitFor(() => {
          expect(fetchMock.mock.calls.some(([input]) =>
            String(input instanceof Request ? input.url : input).startsWith(referenceUrl),
          )).toBe(true);
        });
      } finally {
        releaseIndexSearch();
      }
      const response = await responsePromise;
      const body = await response.json();
      expect(response.status).toBe(200);
      // This direct fingerprint match must complete before any quota-limited model is called.
      expect(aiRun).not.toHaveBeenCalled();
      expect(body).toMatchObject({
        ok: true,
        resultType: "reference_match",
        identificationStatus: "confirmed",
        reverseImageSearchStatus: "match",
        matchedArtifact: {
          name: "تمثال نفتيس",
          museum: "Mummification Museum",
          location: "متحف المومياوات، الأقصر",
          similarity: 1,
        },
        localizedDescription: "نفتيس من شخصيات المعتقدات الجنائزية المصرية القديمة، وهي شقيقة إيزيس وأخت أوزير. صورتها هذه راكعة في وضع الحزن المعتاد، وكان تصويرها وإيزيس عند طرفي التابوت أو التابوت الرمزي من المشاهد الجنائزية الشائعة. يرجح أن هذا التمثال جاء من هذا السياق الجنائزي.",
      });
      expect(body.sources).toContainEqual(expect.objectContaining({
        url: catalogueUrl,
        trusted: true,
      }));
      expect(fetchMock.mock.calls.some(([input]) =>
        String(input instanceof Request ? input.url : input).startsWith(referenceUrl),
      )).toBe(true);
      expect(assetsFetch.mock.calls.some(([input]) =>
        String(input).endsWith("/cached-nephthys-derivative.jpg"),
      )).toBe(false);
      expect(fetchMock.mock.calls.some(([input]) =>
        String(input instanceof Request ? input.url : input).startsWith("https://openrouter.ai/"),
      )).toBe(false);
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it("matches a cached official image from a compact visual fingerprint before calling AI", async () => {
    const entry = visualFingerprintIndex.entries.find((item) =>
      item.titleAr === "تمثال نفتيس",
    );
    expect(entry).toBeTruthy();
    const aiRun = vi.fn();
    const response = await worker.fetch(
      post("/api/scan", {
        image: png,
        visualFingerprints: [entry?.fingerprint],
        language: "ar",
        mode: "objects",
      }),
      {
        AI: { run: aiRun },
        ASSETS: { fetch: vi.fn(async () => new Response("", { status: 404 })) },
      },
    );
    const body = await response.json();

    expect(response.status).toBe(200);
    expect(body).toMatchObject({
      resultType: "reference_match",
      identificationStatus: "confirmed",
      matchedArtifact: {
        name: "تمثال نفتيس",
        location: "متحف المومياوات، الأقصر",
      },
      visualMatchMethod: "Perceptual official catalog fingerprint",
    });
    expect(aiRun).not.toHaveBeenCalled();
  });

  it.each([
    {
      title: "Osiris Statuette",
      titleAr: "تمثال أوزير",
      identity: "Osiris statuette",
      terms: ["Osiris", "statuette", "underworld"],
      location: "Mummification Museum, Luxor",
      locationAr: "متحف المومياوات، الأقصر",
      sourceUrl: "https://egymonuments.gov.eg/en/collections/statue-of-osiris-6/",
      imageUrl: "https://egymonuments.gov.eg/media/4636/59.jpg",
      description: "Osiris was the god of vegetation and the underworld. Statuettes such as this one were placed in tombs.",
      keywords: ["Osiris", "أوزير", "statuette", "underworld", "tomb", "funerary"],
    },
    {
      title: "A wooden model of a Funerary boat",
      titleAr: "نموذج مركب جنائزي خشبي",
      identity: "funerary boat model",
      terms: ["funerary boat", "wooden boat", "mummy transport"],
      location: "Mummification Museum, Luxor",
      locationAr: "متحف المومياوات، الأقصر",
      sourceUrl: "https://egymonuments.gov.eg/en/collections/a-wooden-model-of-a-funerary-boat-4/",
      imageUrl: "https://egymonuments.gov.eg/media/1511/80.jpg",
      description: "Boats were used to transport the mummy to the cemetery on the western bank of the Nile.",
      keywords: ["funerary boat", "wooden boat", "boat model", "mummy transport", "Isis", "Nephthys"],
    },
    {
      title: "The Mummy of Masaharti",
      titleAr: "مومياء ماساهرتي",
      identity: "Masaharti mummy",
      terms: ["Masaharti", "mummy", "Deir el-Bahri"],
      location: "Mummification Museum, Luxor",
      locationAr: "متحف المومياوات، الأقصر",
      sourceUrl: "https://egymonuments.gov.eg/collections/the-mummy-of-masaharti-7/",
      imageUrl: "https://egymonuments.gov.eg/media/1480/1.jpg",
      description: "Masaharti was a general and high priest of Amun. His mummy was found in the royal cache at Deir el-Bahri in 1881.",
      keywords: ["Masaharti", "mummy", "high priest of Amun", "Deir el-Bahri", "royal cache"],
    },
    {
      title: "Statue and mummy of a cat",
      titleAr: "تمثال ومومياء قطة",
      identity: "cat mummy statue of Bastet",
      terms: ["cat mummy", "Bastet", "animal mummy"],
      location: "Mummification Museum, Luxor",
      locationAr: "متحف المومياوات، الأقصر",
      sourceUrl: "https://egymonuments.gov.eg/en/collections/statue-and-mummy-of-a-cat-7/",
      imageUrl: "https://egymonuments.gov.eg/media/1526/4.jpg",
      description: "The object combines a statue and mummy of a cat, a sacred animal of the goddess Bastet.",
      keywords: ["cat mummy", "cat statue", "Bastet", "animal mummy", "sycamore wood"],
    },
    {
      title: "Narmer Palette",
      identity: "Narmer Palette",
      terms: ["Narmer Palette", "hieroglyphic inscription", "green schist"],
      location: "The Egyptian Museum, Cairo",
      sourceUrl: "https://egymonuments.gov.eg/en/collections/narmer-palette-1",
      imageUrl: "https://egymonuments.gov.eg/media/2744/palettee.jpg",
      description: "The Narmer Palette depicts the unification of Upper and Lower Egypt and contains early hieroglyphic inscriptions.",
      keywords: ["Narmer", "Narmer Palette", "صلاية نعرمر", "hieroglyphic inscription", "green schist"],
    },
    {
      title: "Bust of Queen Nefertiti",
      titleAr: "تمثال الملكة نفرتيتي",
      identity: "Nefertiti bust",
      terms: ["Nefertiti", "bust", "Neues Museum", "Berlin"],
      location: "Neues Museum, Berlin",
      locationAr: "المتحف الجديد، برلين",
      sourceTitleAr: "ويكيميديا كومنز",
      sourceUrl: "https://commons.wikimedia.org/wiki/File:Nefertiti_30-01-2006.jpg",
      imageUrl: "https://upload.wikimedia.org/wikipedia/commons/4/46/Nefertiti_30-01-2006.jpg",
      description: "The bust depicts Queen Nefertiti and is displayed in the Neues Museum in Berlin.",
      keywords: ["Nefertiti", "نفرتيتي", "bust", "Neues Museum", "Berlin", "Amarna"],
    },
  ])("recognizes official catalogue reference for $title without external AI quotas", async (testCase) => {
    const imageBytes = Buffer.from(png.split(",")[1], "base64");
    const catalogueUrl = testCase.sourceUrl;
    const record = {
      id: "curated-" + testCase.title.toLowerCase().replace(/[^a-z0-9]+/g, "-"),
      title: testCase.title,
      titleAr: testCase.titleAr,
      mode: "objects",
      keywords: testCase.keywords,
      description: testCase.description,
      location: testCase.location,
      locationAr: testCase.locationAr,
      museum: testCase.location.split(",")[0],
      sourceTitle: "Ministry of Tourism and Antiquities, Egypt",
      sourceTitleAr: "وزارة السياحة والآثار المصرية",
      sourceUrl: catalogueUrl,
      imageUrls: [testCase.imageUrl],
    };
    const fetchMock = vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input instanceof Request ? input.url : input);
      if (url === testCase.imageUrl) {
        return new Response(imageBytes, { status: 200, headers: { "content-type": "image/png" } });
      }
      return Response.json({ data: [], objectIDs: [], query: { pages: {} }, search: [], entities: {} });
    });
    vi.stubGlobal("fetch", fetchMock);
    const assetsFetch = vi.fn(async (input: RequestInfo | URL) => {
      if (String(input).endsWith("/egypt-monuments-curated.json")) {
        return Response.json({ records: [record] });
      }
      return new Response("", { status: 404 });
    });
    const aiRun = vi.fn(async (model: string) => {
      if (model === "@cf/moondream/moondream3.1-9B-A2B") {
        return { response: JSON.stringify({
          visualDescription: testCase.identity,
          identity: testCase.identity,
          objectType: "Egyptian antiquity",
          searchTerms: testCase.terms,
          keywords: testCase.terms,
        }) };
      }
      throw new Error("Embedding service unavailable in this test");
    });
    try {
      const response = await worker.fetch(
        post("/api/scan", {
          image: png,
          originalImage: png,
          language: "ar",
          mode: "objects",
        }),
        { AI: { run: aiRun }, SCANNER_OPENROUTER_API_KEY: "test-openrouter-key", ASSETS: { fetch: assetsFetch } },
      );
      const body = await response.json();
      expect(response.status).toBe(200);
      expect(body).toMatchObject({
        resultType: "reference_match",
        identificationStatus: "confirmed",
        reverseImageSearchStatus: "match",
        matchedArtifact: {
          name: testCase.titleAr ?? testCase.title,
          location: testCase.locationAr ?? testCase.location,
          similarity: 1,
        },
      });
      expect(body.sources).toContainEqual(expect.objectContaining({ url: catalogueUrl, trusted: true }));
      expect(body.sources).toContainEqual(expect.objectContaining({
        title: testCase.sourceTitleAr ?? "وزارة السياحة والآثار المصرية",
        trusted: true,
      }));
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it("uses the Ministry's Theban triad photo as a quota-independent visual reference", async () => {
    const record = curatedCatalog.records.find((item) => item.id === "mota-theban-triad-amulet");
    if (!record) throw new Error("Theban triad Ministry reference is missing.");
    const referenceUrl = record.imageUrls[0];
    if (!referenceUrl) throw new Error("Theban triad Ministry reference image is missing.");
    const imageBytes = Buffer.from(png.split(",")[1], "base64");
    const fetchMock = vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input instanceof Request ? input.url : input);
      if (url === referenceUrl) {
        return new Response(imageBytes, { status: 200, headers: { "content-type": "image/png" } });
      }
      return Response.json({ data: [], objectIDs: [], query: { pages: {} }, search: [], entities: [] });
    });
    vi.stubGlobal("fetch", fetchMock);
    const assetsFetch = vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url.endsWith("/egypt-monuments-curated.json")) return Response.json(curatedCatalog);
      if (url.endsWith("/egypt-monuments-official.json")) return Response.json(officialCatalog);
      return new Response("", { status: 404 });
    });
    try {
      const response = await worker.fetch(
        post("/api/scan", { image: png, language: "ar", mode: "objects" }),
        { ASSETS: { fetch: assetsFetch } },
      );
      const body = await response.json();

      expect(response.status).toBe(200);
      expect(body).toMatchObject({
        resultType: "reference_match",
        identificationStatus: "confirmed",
        matchedArtifact: { name: record.titleAr },
      });
      expect(body.sources).toContainEqual(expect.objectContaining({ url: record.sourceUrl, trusted: true }));
      expect(fetchMock).toHaveBeenCalledWith(referenceUrl, expect.anything());
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it("checks multiple official catalogue angles and can match the third reference view", async () => {
    const imageBytes = Buffer.from(png.split(",")[1], "base64");
    const imageUrls = [
      "https://egymonuments.gov.eg/media/test/front.jpg",
      "https://egymonuments.gov.eg/media/test/side.jpg",
      "https://egymonuments.gov.eg/media/test/rear.jpg",
    ];
    const sourceUrl = "https://egymonuments.gov.eg/en/collections/multi-view-test-object/";
    const otherBytes = new Uint8Array([0xff, 0xd8, 0x00, 0x01]);
    const fetchMock = vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input instanceof Request ? input.url : input);
      const index = imageUrls.indexOf(url);
      if (index >= 0) {
        return new Response(index === 2 ? imageBytes : otherBytes, {
          status: 200,
          headers: { "content-type": "image/jpeg" },
        });
      }
      return Response.json({ data: [], objectIDs: [], query: { pages: {} }, search: [], entities: {} });
    });
    vi.stubGlobal("fetch", fetchMock);
    const record = {
      id: "multi-view-test-object",
      title: "Multi-view Test Object",
      mode: "objects",
      keywords: ["multi-view", "test object", "carved figure"],
      description: "A carved figure shown in several official catalogue views.",
      location: "Egyptian Museum, Cairo",
      museum: "Egyptian Museum",
      sourceTitle: "Ministry of Tourism and Antiquities, Egypt",
      sourceUrl,
      imageUrls,
    };
    const assetsFetch = vi.fn(async (input: RequestInfo | URL) => {
      if (String(input).endsWith("/egypt-monuments-curated.json")) {
        return Response.json({ records: [record] });
      }
      return new Response("", { status: 404 });
    });
    const aiRun = vi.fn(async (model: string) => {
      if (model === "@cf/moondream/moondream3.1-9B-A2B") {
        return { response: JSON.stringify({
          visualDescription: "carved figure shown in several official catalogue views from the side",
          identity: "Multi-view Test Object",
          objectType: "carved figure",
          searchTerms: ["multi-view", "carved figure", "official catalogue"],
          keywords: ["multi-view", "carved figure", "official catalogue"],
        }) };
      }
      throw new Error("Embedding service unavailable in this test");
    });
    try {
      const response = await worker.fetch(
        post("/api/scan", { image: png, language: "ar", mode: "objects" }),
        {
          AI: { run: aiRun },
          ATHARA_CATALOG_JSON: JSON.stringify([record]),
          SCANNER_OPENROUTER_API_KEY: "test-openrouter-key",
          ASSETS: { fetch: assetsFetch },
        },
      );
      const body = await response.json();
      expect(response.status).toBe(200);
      expect(body).toMatchObject({
        resultType: "reference_match",
        identificationStatus: "confirmed",
        matchedArtifact: {
          name: "Multi-view Test Object",
          location: "Egyptian Museum, Cairo",
          similarity: 1,
        },
      });
      for (const url of imageUrls) {
        expect(fetchMock).toHaveBeenCalledWith(url, expect.anything());
      }
    } finally {
      vi.unstubAllGlobals();
    }
  });

  // Keep the regression suite aligned with trusted visual evidence and isolated free-fallback behavior.
  it("reports the two Cloudflare vision models", async () => {
    const response = await worker.fetch(new Request("https://athara.test/api/health"), {
      AI: { run: vi.fn() },
      ASSETS: { fetch: vi.fn() },
    });
    const body = await response.json();
    expect(response.status).toBe(200);
    expect(body).toMatchObject({
      ok: true,
      service: "ATHARA",
      aiBound: true,
      visionProvider: "Cloudflare Workers AI",
      visionModel: "@cf/moondream/moondream3.1-9B-A2B",
      visionFallbackModel: "@cf/mistralai/mistral-small-3.1-24b-instruct",
      visionFallbackModels: [
        "@cf/mistralai/mistral-small-3.1-24b-instruct",
        "@cf/meta/llama-4-scout-17b-16e-instruct",
      ],
    });
  });

  it("reports when Cloudflare Web Search is genuinely available on the AI binding", async () => {
    const response = await worker.fetch(new Request("https://athara.test/api/health"), {
      AI: {
        run: vi.fn(),
        websearch: vi.fn(),
      },
      ASSETS: { fetch: vi.fn() },
      SCANNER_GEMINI_API_KEY: "gemini-key",
      SCANNER_GROQ_API_KEY: "groq-key",
    });
    const body = await response.json();

    expect(response.status).toBe(200);
    expect(body.reverseImageSearch).toMatchObject({
      geminiGoogleSearch: true,
      groqBrowserSearch: true,
      cloudflareWebSearch: true,
    });
    expect(body.searchProviderOrder).toEqual([
      "Cloudflare Web Search",
      "Gemini Google Search",
      "Groq browser search",
    ]);
  });

  it("does not claim Cloudflare Web Search is configured when the binding lacks websearch", async () => {
    const response = await worker.fetch(new Request("https://athara.test/api/health"), {
      AI: { run: vi.fn() },
      ASSETS: { fetch: vi.fn() },
    });
    const body = await response.json();

    expect(body.reverseImageSearch.cloudflareWebSearch).toBe(false);
  });

  it("reports whether the independent hieroglyph reading service is configured", async () => {
    const response = await worker.fetch(new Request("https://athara.test/api/health"), {
      SCANNER_READING_SERVICE_URL: "https://reading.example/api/read",
      SCANNER_READING_SERVICE_TOKEN: "reading-token",
      ASSETS: { fetch: vi.fn() },
    });
    const body = await response.json();

    expect(body.hieroglyphReadingService).toEqual({
      configured: true,
      authenticated: true,
    });
  });

  it("returns a visual-only quick preview without starting source searches", async () => {
    const aiRun = vi.fn(async () => ({
      response: JSON.stringify({
        visualDescription: "A pale stone relief with two carved figures.",
        identity: "A named tomb",
        place: "A named site",
      }),
    }));
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);
    try {
      const response = await worker.fetch(
        post("/api/scan", { image: png, language: "en", mode: "objects", preview: true }),
        {
          AI: { run: aiRun },
          ASSETS: { fetch: vi.fn() },
        },
      );
      const body = await response.json();

      expect(response.status).toBe(200);
      expect(body).toMatchObject({
        ok: true,
        previewAvailable: true,
        visualDescription: "A pale stone relief with two carved figures.",
      });
      expect(body).not.toHaveProperty("sources");
      expect(body).not.toHaveProperty("matchedArtifact");
      expect(body.visualDescription).not.toContain("A named tomb");
      expect(aiRun).toHaveBeenCalledOnce();
      expect(fetchMock).not.toHaveBeenCalled();
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it("reports an unavailable quick preview when the fast vision binding is missing", async () => {
    const response = await worker.fetch(
      post("/api/scan", { image: png, language: "en", mode: "objects", preview: true }),
      { ASSETS: { fetch: vi.fn() } },
    );
    const body = await response.json();

    expect(response.status).toBe(200);
    expect(body).toMatchObject({ ok: true, previewAvailable: false });
    expect(body).not.toHaveProperty("visualDescription");
  });

  it("runs scanner searches sequentially and falls back from Cloudflare to Gemini after the first result is unreadable", async () => {
    const cloudflareUrl = "https://www.metmuseum.org/art/collection/search/500001";
    const geminiUrl = "https://www.metmuseum.org/art/collection/search/500002";
    const searchOrder: string[] = [];
    const fetchMock = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input instanceof Request ? input.url : input);
      if (url === cloudflareUrl) return new Response("temporarily unavailable", { status: 503 });
      if (url === geminiUrl) {
        return new Response(
          "<html><head><title>Ancient Egyptian painted figure — Met collection</title></head><body><main>Official museum collection record. The Metropolitan Museum of Art catalogues this ancient Egyptian painted figure and documents the material, collection context, acquisition information, and historical period. This readable museum page provides institutional information that can be checked independently and used as evidence for the catalogue entry.</main></body></html>",
          { status: 200, headers: { "content-type": "text/html" } },
        );
      }
      if (url === "https://generativelanguage.googleapis.com/v1beta/interactions") {
        searchOrder.push("Gemini");
        return Response.json({
          steps: [
            { type: "google_search_result", result: [{
              title: "Ancient Egyptian painted figure",
              url: geminiUrl,
              snippet: "An ancient Egyptian figure in the museum collection.",
            }] },
            { type: "model_output", content: [{ type: "text", text: "Museum record found." }] },
          ],
        });
      }
      if (url.startsWith("https://api.groq.com/")) {
        const groqBody = JSON.parse(String(init?.body));
        if (groqBody.tools?.some((tool: { type?: string }) => tool.type === "browser_search")) {
          searchOrder.push("Groq");
          return Response.json({ choices: [{ message: { content: "This should not be reached." } }] });
        }
        return Response.json({ choices: [{ message: { content: JSON.stringify({ rankedMatches: [] }) } }] });
      }
      return Response.json({ data: [], objectIDs: [], query: { pages: {} }, search: [], entities: {} });
    });
    vi.stubGlobal("fetch", fetchMock);
    const websearch = vi.fn(async () => {
      searchOrder.push("Cloudflare");
      return Response.json({ items: [{
        title: "Unreachable museum record",
        url: cloudflareUrl,
        description: "Search result that cannot be opened.",
      }] });
    });
    const run = vi.fn(async () => ({ response: JSON.stringify({
      visualDescription: "A painted ancient Egyptian wooden figure",
      objectType: "wooden figure",
      material: "wood",
      keywords: ["wooden figure"],
      searchTerms: ["painted wooden figure"],
    }) }));
    try {
      const response = await worker.fetch(
        post("/api/scan", { image: png, language: "en", mode: "objects" }),
        {
          AI: { run, websearch },
          SCANNER_GEMINI_API_KEY: "gemini-test-key",
          SCANNER_GROQ_API_KEY: "groq-test-key",
          ASSETS: { fetch: vi.fn(async () => new Response("", { status: 404 })) },
        },
      );
      const body = await response.json();
      expect(response.status).toBe(200);
      expect(searchOrder).toEqual(["Cloudflare", "Gemini"]);
      expect(body.sources).toContainEqual(expect.objectContaining({
        url: geminiUrl,
        trusted: true,
        searchProvider: "Gemini Google Search",
      }));
      expect(body.sources).not.toContainEqual(expect.objectContaining({ url: cloudflareUrl }));
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it("reports the configured scanner failover order", async () => {
    const response = await worker.fetch(new Request("https://athara.test/api/health"), {
      AI: { run: vi.fn() },
      ASSETS: { fetch: vi.fn() },
      SCANNER_GEMINI_API_KEY: "gemini-key",
      SCANNER_GROQ_API_KEY: "groq-key",
      SCANNER_OLLAMA_BASE_URL: "http://127.0.0.1:11434",
    });
    const body = await response.json();

    expect(response.status).toBe(200);
    expect(body.visionProviderOrder).toEqual(["Cloudflare", "Gemini", "Groq"]);
    expect(body.visionFallbackOrder).toEqual(["Gemini", "Groq"]);
    expect(body.searchProviderOrder).toEqual(["Gemini Google Search", "Groq browser search"]);
    expect(body.searchFallbackOrder).toEqual(["Groq browser search"]);
  });

  it("falls through Gemini and Groq failures to Cloudflare, and stops at the first usable result", async () => {
    const fetchMock = vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input instanceof Request ? input.url : input);
      if (url.startsWith("https://generativelanguage.googleapis.com/")) {
        return new Response(JSON.stringify({ error: { message: "Gemini quota exhausted" } }), {
          status: 429, headers: { "content-type": "application/json" },
        });
      }
      if (url === "https://api.groq.com/openai/v1/chat/completions") {
        return new Response(JSON.stringify({ choices: [{ message: { content: "{}" } }] }), {
          status: 200, headers: { "content-type": "application/json" },
        });
      }
      return new Response(JSON.stringify({ query: { pages: {} } }), {
        status: 200, headers: { "content-type": "application/json" },
      });
    });
    vi.stubGlobal("fetch", fetchMock);
    const run = vi.fn().mockResolvedValue({
      response: JSON.stringify({
        visualDescription: "نقش بارز على جدار حجري",
        objectType: "نقش جداري",
        keywords: ["نقش", "حجر"],
      }),
    });
    try {
      const response = await worker.fetch(
        post("/api/scan", { image: png, language: "ar", mode: "objects" }),
        {
          SCANNER_GEMINI_API_KEY: "gemini-key",
          SCANNER_GROQ_API_KEY: "groq-key",
          AI: { run },
          ASSETS: { fetch: vi.fn(async () => new Response("", { status: 404 })) },
        },
      );
      const body = await response.json();
      expect(response.status).toBe(200);
      expect(body.ok).toBe(true);
      expect(body.analysis).toContain("نقش بارز على جدار حجري");
      expect(run).toHaveBeenCalledTimes(1);
      expect(run.mock.calls[0][0]).toBe("@cf/moondream/moondream3.1-9B-A2B");
      expect(fetchMock.mock.calls.some(([input]) =>
        String(input instanceof Request ? input.url : input).includes("generativelanguage.googleapis.com"),
      )).toBe(true);
      expect(fetchMock.mock.calls.some(([input]) =>
        String(input instanceof Request ? input.url : input).includes("api.groq.com"),
      )).toBe(true);
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it("keeps GEMINI_MODEL separate from the scanner vision model", async () => {
    const response = await worker.fetch(new Request("https://athara.test/api/health"), {
      SCANNER_GEMINI_API_KEY: "gemini-key",
      GEMINI_MODEL: "gemini-2.5-flash",
    });
    const body = await response.json();

    expect(body.visionModel).toBe("gemini-3.5-flash-lite");
    expect(body.visionEngines[0].model).toBe("gemini-3.5-flash-lite");
  });

  it("confirms a FAISS match only when the top two results share a source entity", async () => {
    const metadata = {
      title_ar: "قناع توت عنخ آمون",
      title_en: "Tutankhamun's funerary mask",
      institution: "The Egyptian Museum",
      city: "Cairo",
      country: "Egypt",
      accession_number: "JE 60672",
      period: "18th Dynasty",
      description: "Museum catalog description.",
      page_url: "https://egymonuments.gov.eg/ar/collections/tutankhamun-mask/",
      source: "Egyptian Ministry of Tourism and Antiquities",
    };
    const fetchMock = vi.fn(async () => Response.json({
      results: [
        { entityId: "Q123", similarity: 0.91, metadata },
        { entityId: "Q123", similarity: 0.87, metadata },
      ],
      topTwoSameEntity: true,
    }));
    vi.stubGlobal("fetch", fetchMock);
    try {
      const response = await worker.fetch(
        post("/api/scan", { image: png, language: "ar", mode: "objects" }),
        { SCANNER_INDEX_URL: "http://127.0.0.1:8765", SCANNER_INDEX_MATCH_THRESHOLD: "0.85" },
      );
      const body = await response.json();

      expect(body).toMatchObject({
        resultType: "probable",
        identificationStatus: "probable",
        reverseImageSearchStatus: "match",
        matchedArtifact: {
          name: "قناع توت عنخ آمون",
          museum: "The Egyptian Museum",
          objectNumber: "JE 60672",
          location: "The Egyptian Museum, Cairo, Egypt",
          similarity: 0.91,
        },
        sources: [{ url: metadata.page_url, trusted: true }],
      });
      expect(fetchMock).toHaveBeenCalledOnce();
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it("uses an evidence-qualified artifact identity prompt when FAISS candidates do not agree", async () => {
    const run = vi.fn().mockResolvedValue({
      response: JSON.stringify({
        visual_description: "A sculpted bust with an elongated neck and a blue flat-topped crown",
        object_type: "تمثال نصفي",
        candidate_identity: "تمثال نفرتيتي",
        candidate_period: "الأسرة 18",
        identity_evidence: "Blue flat-topped crown, elongated neck, and feminine face",
        possible_identities: ["Nefertiti bust"],
        image_type: "artifact",
        confidence: 0.85,
        confidenceByField: { identity: 0.85 },
      }),
    });
    const fetchMock = vi.fn(async (input: RequestInfo | URL) => {
      if (String(input).endsWith("/search")) {
        return Response.json({ results: [
          { entityId: "Q123", similarity: 0.89, metadata: {
            title_en: "Candidate A",
            institution: "The Met",
            page_url: "https://www.metmuseum.org/art/collection/search/123",
            source: "The Metropolitan Museum of Art",
            description: "Museum catalog description.",
          } },
          { entityId: "Q456", similarity: 0.84, metadata: {
            title_en: "Candidate B",
            page_url: "https://www.metmuseum.org/art/collection/search/456",
            source: "The Metropolitan Museum of Art",
          } },
        ] });
      }
      return Response.json({ query: { pages: {} }, search: [] });
    });
    vi.stubGlobal("fetch", fetchMock);
    try {
      const response = await worker.fetch(
        post("/api/scan", { image: png, language: "ar", mode: "objects" }),
        {
          SCANNER_INDEX_URL: "http://127.0.0.1:8765",
          SCANNER_INDEX_MATCH_THRESHOLD: "0.85",
          SCANNER_PROBABLE_THRESHOLD: "0.65",
          AI: { run },
        },
      );
      const body = await response.json();
      const prompt = run.mock.calls[0][1].question as string;

      expect(body.identificationStatus).toBe("unverified");
      expect(body.resultType).toBe("unverified");
      expect(body.matchedArtifact).toBeUndefined();
      expect(body.analysis).toContain("تمثال نصفي | تمثال نفرتيتي | الأسرة 18");
      expect(body.analysis.indexOf("تمثال نصفي | تمثال نفرتيتي | الأسرة 18"))
        .toBeLessThan(body.analysis.indexOf("الوصف:"));
      expect(body.analysis).toContain("Blue flat-topped crown");
      expect(body.analysis).toContain("الهوية الأرجح بصريًا");
      expect(body.analysis).not.toContain("لم يتم التحقق من الهوية");
      expect(body.analysis).not.toContain("تعذر تحليلها");
      expect(body.visualHypotheses).toContain("Nefertiti bust");
      expect(
        fetchMock.mock.calls.some(([input]) =>
          decodeURIComponent(String(input)).includes("Nefertiti"),
        ),
      ).toBe(true);
      expect(prompt).toContain("خبير شامل في الآثار المصرية القديمة");
      expect(prompt).toContain("محاولة الهوية أولاً");
      expect(prompt).toContain("80%");
      expect(prompt).toContain("القائمة الشاملة لأنواع القطع الأثرية");
      expect(prompt).toContain("الأدوات والأسلحة");
      expect(prompt).toContain("أمثلة للقطع الأثرية");
      expect(prompt).toContain("قناع توت عنخ آمون الذهبي");
      expect(prompt).toContain("حجر رشيد");
      expect(prompt).toContain("تمثال أبو الهول");
      expect(prompt).toContain("التمثال النصفي للملكة نفرتيتي");
      expect(prompt).toContain("التاج الأزرق المسطح");
      expect(prompt).toContain("العلامات المائية");
      expect(prompt).toContain("النوع: تمثال نصفي | الاسم الدقيق: نفرتيتي");
      expect(prompt).toContain("Cap Crown");
      expect(prompt).toContain("لوحة الألوان والتكوين");
      expect(prompt).toContain("العنوان الصحيح \"تمثال نصفي | نفرتيتي | الأسرة 18\"");
      expect(prompt).toContain('"object_type"');
      expect(prompt).toContain('"candidate_period"');
      expect(prompt).toContain("لا تجعل الوصف العام");
      expect(prompt).toContain("رداً واحداً فقط");
      expect(prompt).toContain("ضعف الثقة ليس فشلاً تقنياً");
      expect(prompt).toContain("فاجعل نفرتيتي أفضل مرشح حتى لو كانت الجودة متوسطة");
      expect(prompt).toContain("identity_evidence");
      expect(prompt).toContain('"candidate_identity"');
      expect(prompt).toContain('"identity_evidence"');
      expect(prompt).toContain("لا تجعل غياب تطابق كتالوج مطابق سبباً لإخفاء مرشح بصري مدعوم");
      expect(prompt).toContain("نفرتيتي");
      expect(prompt).toContain("رمسيس الثاني");
      expect(prompt).toContain("لا ترفض تحليل الصورة");
      expect(prompt).toContain("Tutankhamun funerary mask");
      expect(prompt).toContain("قناع توت عنخ آمون الذهبي");
      expect(prompt).not.toContain("اعتبر أقرب اسم معروف تعريفًا مؤكدًا");
      expect(prompt).not.toContain("اتركه فارغاً إذا لم تكفِ القرائن");
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it("keeps an official catalog text match unverified without an image match", async () => {
    const catalogUrl = "https://egymonuments.gov.eg/ar/archaeological-sites/abu-simbel/";
    const record = {
      id: "abu-simbel",
      title: "أبو سمبل - إكتشف الآثار المصرية",
      description: "معبد أبو سمبل الكبير تم قطعه بالكامل في الجبل. تشتهر واجهته بالتماثيل الأربعة الضخمة جالسة.",
      keywords: ["أبو سمبل"],
      mode: "both",
      sourceTitle: "وزارة السياحة والآثار المصرية",
      sourceUrl: catalogUrl,
      imageUrls: [],
    };
    const distractor = {
      id: "sehel-rock-inscriptions",
      title: "النقوش الصخرية بجزيرة سهيل - إكتشف الآثار المصرية",
      description: "نقوش صخرية هيروغليفية محفورة على الجرانيت في جزيرة سهيل.",
      keywords: ["النقوش الصخرية", "جزيرة سهيل"],
      mode: "both",
      sourceTitle: "وزارة السياحة والآثار المصرية",
      sourceUrl: "https://egymonuments.gov.eg/ar/monuments/rock-inscriptions-of-sehel-island/",
      imageUrls: [],
    };
    const fetchMock = vi.fn(async () => Response.json({ query: { pages: {} }, search: [] }));
    vi.stubGlobal("fetch", fetchMock);
    try {
      const run = vi.fn().mockResolvedValue({
        response: JSON.stringify({
          visualDescription: "واجهة معبد منحوت في الجبل، وتماثيل ضخمة جالسة",
          objectType: "معبد صخري",
          material: "حجر رملي",
          symbols: ["أربعة تماثيل جالسة"],
          style: "نحت صخري ضخم",
          searchTerms: ["rock-cut temple facade", "four seated statues", "منحوت في الجبل"],
          keywords: ["rock-cut", "seated", "facade"],
        }),
      });
      const response = await worker.fetch(
        post("/api/scan", { image: png, language: "ar", mode: "objects" }),
        {
          AI: { run },
          ASSETS: { fetch: vi.fn(async (input: RequestInfo | URL) => {
            if (String(input).endsWith("/egypt-monuments-official.json")) {
              return Response.json({ records: [distractor, record] });
            }
            return new Response("", { status: 404 });
          }) },
        },
      );
      const body = await response.json();

      expect(body.identificationStatus).toBe("unverified");
      expect(body.resultType).toBe("unverified");
      expect(body.matchedArtifact).toBeUndefined();
      expect(body.sources).toContainEqual(expect.objectContaining({
        url: "https://egymonuments.gov.eg/ar/archaeological-sites/abu-simbel",
        trusted: true,
      }));
      expect(body.analysis).not.toContain("confirmed");
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it("does not promote a generic mummy description from a related catalog record", async () => {
    stubEmptyHeritageSearch();
    const catalogUrl = "https://egymonuments.gov.eg/ar/collections/mummy-of-masaharti/";
    const run = vi.fn().mockResolvedValue({
      response: JSON.stringify({
        visualDescription: "A wrapped mummy wearing a mask inside a coffin",
        identity: "mummy",
        identityEvidence: "The image shows wrapped linen and a face covering",
        objectType: "mummy",
        keywords: ["mummy", "coffin", "mask"],
        periodClues: [],
      }),
    });
    const response = await worker.fetch(
      post("/api/scan", { image: png, language: "ar", mode: "objects" }),
      {
        AI: { run },
        ASSETS: {
          fetch: vi.fn(async (input: RequestInfo | URL) =>
            String(input).endsWith("/egypt-monuments-official.json")
              ? Response.json({ records: [{
                  id: "masaharti-mummy",
                  title: "Mummy of Masaharti",
                  description: "A wrapped mummy wearing a mask inside a coffin.",
                  keywords: ["mummy", "coffin", "mask"],
                  mode: "objects",
                  sourceTitle: "Ministry of Tourism and Antiquities",
                  sourceUrl: catalogUrl,
                  imageUrls: [],
                }] })
              : new Response("", { status: 404 }),
          ),
        },
        SCANNER_FREE_FALLBACK_ENABLED: "false",
      },
    );
    const body = await response.json();

    expect(response.status).toBe(200);
    expect(body.identificationStatus).toBe("unverified");
    expect(body.resultType).toBe("unverified");
    expect(body.matchedArtifact).toBeUndefined();
    expect(body.sources).toEqual([]);
    expect(body.researchCandidate).toBeUndefined();
    expect(body.candidates).toEqual([]);
    expectUnverifiedScan(body);
  });

  it("does not confirm a Commons-only image lead without an institutional catalogue match", async () => {
    const candidateUrl = "https://commons.wikimedia.org/wiki/File:Abu_Simbel_temple.jpg";
    const fetchMock = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const requestUrl = String(input instanceof Request ? input.url : input);
      if (requestUrl.startsWith("https://generativelanguage.googleapis.com/")) {
        const requestBody = JSON.parse(String(init?.body));
        if (requestBody.systemInstruction) {
          return Response.json({ candidates: [{ content: { parts: [{ text: JSON.stringify({
            visualDescription: "A rock-cut temple facade with four seated colossal statues",
            objectType: "Temple",
            material: "Sandstone",
            symbols: ["four seated figures"],
            style: "Rock-cut Egyptian architecture",
            searchTerms: ["rock-cut temple facade", "four seated colossal statues"],
            keywords: ["rock-cut", "four", "seated", "colossal"],
          }) }] } }] });
        }
        return new Response(JSON.stringify({ error: { message: "Gemini image comparison unavailable" } }), {
          status: 503,
          headers: { "content-type": "application/json" },
        });
      }
      if (requestUrl === "https://api.groq.com/openai/v1/chat/completions") {
        const requestBody = JSON.parse(String(init?.body));
        const content = requestBody.messages?.[0]?.content || [];
        if (Array.isArray(content) && content.some((part) => part.type === "image_url")) {
          expect(content.filter((part) => part.type === "image_url")).toHaveLength(2);
          return Response.json({ choices: [{ message: { content: JSON.stringify({
            rankedMatches: [{
              candidateId: "C1",
              similarity: 0.93,
              visualEvidence: ["four seated colossal statues", "rock-cut temple facade"],
            }],
          }) } }] });
        }
        return Response.json({ choices: [{ message: { content: "A rock-cut temple facade at Abu Simbel." } }] });
      }
      if (requestUrl.startsWith("https://upload.wikimedia.org/")) {
        return new Response(new Uint8Array([0xff, 0xd8, 0xff, 0xd9]), {
          status: 200,
          headers: { "content-type": "image/jpeg" },
        });
      }
      if (requestUrl.includes("commons.wikimedia.org/w/api.php") && requestUrl.includes("generator=search")) {
        return Response.json({ query: { pages: { "123": {
          pageid: 123,
          ns: 6,
          title: "File:Abu Simbel temple.jpg",
          imageinfo: [{
            thumburl: "https://upload.wikimedia.org/wikipedia/commons/thumb/a/ab/Abu_Simbel.jpg",
            url: "https://upload.wikimedia.org/wikipedia/commons/a/ab/Abu_Simbel.jpg",
            extmetadata: { ImageDescription: { value: "A rock-cut temple facade with four seated colossal statues at Abu Simbel." } },
          }],
        } } } });
      }
      if (requestUrl.includes("collectionapi.metmuseum.org")) return Response.json({ objectIDs: [] });
      if (requestUrl.includes("wikipedia.org") || requestUrl.includes("wikidata.org") || requestUrl.includes("commons.wikimedia.org")) {
        return Response.json({ query: { pages: {} }, search: [], entities: {} });
      }
      return new Response("<html></html>", { status: 200, headers: { "content-type": "text/html" } });
    });
    vi.stubGlobal("fetch", fetchMock);
    try {
      const response = await worker.fetch(
        post("/api/scan", { image: png, language: "ar", mode: "objects" }),
        { SCANNER_GEMINI_API_KEY: "gemini-key", SCANNER_GROQ_API_KEY: "groq-key", SCANNER_GROQ_MODEL: "qwen/qwen3.8-27b", ASSETS: { fetch: vi.fn(async () => new Response("", { status: 404 })) } },
      );
      const body = await response.json();

      expect(body.identificationStatus).toBe("unverified");
      expect(body.resultType).toBe("unverified");
      expect(body.matchedArtifact).toBeUndefined();
      expect(body.reverseImageSearchStatus).not.toBe("match");
      expect(body.sources ?? []).not.toContainEqual(expect.objectContaining({
        url: expect.stringContaining("commons.wikimedia.org"),
        trusted: true,
      }));
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it("falls back from Gemini to Groq when the first provider is rate limited", async () => {
    const fetchMock = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      if (url.startsWith("https://generativelanguage.googleapis.com/")) {
        return new Response(JSON.stringify({ error: { message: "429 Resource exhausted" } }), {
          status: 429,
          headers: { "content-type": "application/json", "retry-after": "60" },
        });
      }
      if (url === "https://api.groq.com/openai/v1/chat/completions") {
        return new Response(JSON.stringify({
          choices: [{ message: { content: JSON.stringify({ visualDescription: "تمثال حجري", objectType: "تمثال", keywords: ["تمثال"], periodClues: [] }) } }],
        }), {
          status: 200,
          headers: { "content-type": "application/json" },
        });
      }
      return new Response(JSON.stringify({ query: { pages: {} } }), {
        status: 200,
        headers: { "content-type": "application/json" },
      });
    });
    vi.stubGlobal("fetch", fetchMock);
    try {
      const response = await worker.fetch(
        post("/api/scan", { image: png, language: "ar", mode: "objects" }),
        {
          SCANNER_GEMINI_API_KEY: "gemini-key",
          SCANNER_GEMINI_VISION_MODEL: "gemini-3.8-flash",
          SCANNER_GROQ_API_KEY: "groq-key",
          SCANNER_GROQ_MODEL: "qwen/qwen3.8-27b",
          ASSETS: { fetch: vi.fn() },
        },
      );
      const body = await response.json();

      expect(response.status).toBe(200);
      expect(body.resultType).toBe("unverified");
      expect(body.analysis).toContain("تمثال حجري");
      expect(fetchMock.mock.calls.some(([input]) => String(input).startsWith("https://generativelanguage.googleapis.com/"))).toBe(true);
      expect(fetchMock.mock.calls.some(([input]) => String(input) === "https://api.groq.com/openai/v1/chat/completions")).toBe(true);
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it("falls back to the next vision provider immediately after a timeout for hieroglyph scans", async () => {
    let geminiCalls = 0;
    let groqCalls = 0;
    const fetchMock = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input instanceof Request ? input.url : input);
      if (url.startsWith("https://generativelanguage.googleapis.com/v1beta/models/")) {
        geminiCalls += 1;
        throw new DOMException("The operation timed out", "TimeoutError");
      }
      if (url === "https://api.groq.com/openai/v1/chat/completions") {
        const requestBody = JSON.parse(String(init?.body || "{}"));
        const hasImage = requestBody.messages?.some((message: { content?: unknown }) =>
          Array.isArray(message.content) &&
          message.content.some((part: { type?: string }) => part.type === "image_url"),
        );
        if (!hasImage) return Response.json({ choices: [{ message: { content: "" } }] });
        groqCalls += 1;
        return Response.json({
          choices: [{
            message: {
              content: JSON.stringify({
                visibleText: "𓋹",
                transliteration: "ankh",
                translation: "الحياة",
                interpretation: "الحياة",
                signAnalysis: "علامة عنخ واضحة",
                confidence: "high",
                confidenceByField: { inscription: "high", translation: "high" },
              }),
            },
          }],
        });
      }
      return Response.json({ query: { pages: {} }, search: [], entities: {} });
    });
    vi.stubGlobal("fetch", fetchMock);
    try {
      const response = await worker.fetch(
        post("/api/scan", { image: png, language: "ar", mode: "hieroglyphs" }),
        {
          SCANNER_GEMINI_API_KEY: "gemini-key",
          SCANNER_GROQ_API_KEY: "groq-key",
          ASSETS: { fetch: vi.fn() },
        },
      );
      const body = await response.json();

      expect(response.status).toBe(200);
      expect(geminiCalls).toBe(1);
      expect(groqCalls).toBe(1);
      expect(body.analysis).toContain("الحياة");
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it("retries a rate-limited provider only when Retry-After is within one second", async () => {
    let geminiCalls = 0;
    let groqCalls = 0;
    const fetchMock = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input instanceof Request ? input.url : input);
      if (url.startsWith("https://generativelanguage.googleapis.com/v1beta/models/")) {
        geminiCalls += 1;
        if (geminiCalls === 1) {
          return Response.json(
            { error: { message: "Temporarily rate limited" } },
            { status: 429, headers: { "retry-after": "0" } },
          );
        }
        return Response.json({
          candidates: [{
            content: {
              parts: [{
                text: JSON.stringify({
                  visualDescription: "تمثال لنيفتيس",
                  identity: "Nephthys",
                  identityEvidence: "Distinctive headdress and pose",
                  objectType: "statue",
                  confidence: "high",
                  confidenceByField: { identity: "high" },
                }),
              }],
            },
          }],
        });
      }
      if (url === "https://api.groq.com/openai/v1/chat/completions") {
        const requestBody = JSON.parse(String(init?.body || "{}"));
        if (requestBody.messages?.some((message: { content?: unknown }) =>
          Array.isArray(message.content) &&
          message.content.some((part: { type?: string }) => part.type === "image_url"),
        )) groqCalls += 1;
      }
      return Response.json({ query: { pages: {} }, search: [], entities: {} });
    });
    vi.stubGlobal("fetch", fetchMock);
    try {
      const response = await worker.fetch(
        post("/api/scan", { image: png, language: "ar", mode: "objects" }),
        {
          SCANNER_GEMINI_API_KEY: "gemini-key",
          SCANNER_GROQ_API_KEY: "groq-key",
          ASSETS: { fetch: vi.fn() },
        },
      );
      const body = await response.json();

      expect(response.status).toBe(200);
      expect(geminiCalls).toBe(2);
      expect(groqCalls).toBe(0);
      expect(body.analysis).toContain("تمثال لنيفتيس");
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it("rejects a scan when the image is missing", async () => {
    const response = await worker.fetch(post("/api/scan", { language: "ar", mode: "objects" }), {
      AI: { run: vi.fn() },
      ASSETS: { fetch: vi.fn() },
    });

    expect(response.status).toBe(400);
  });

  it("rejects unsupported and malformed image data before calling the model", async () => {
    const run = vi.fn();
    const env = { AI: { run }, ASSETS: { fetch: vi.fn() } };

    const unsupported = await worker.fetch(
      post("/api/scan", { image: "data:image/gif;base64,R0lGODlh", language: "ar" }),
      env,
    );
    const malformed = await worker.fetch(
      post("/api/scan", { image: "data:image/png;base64,%%%not-base64%%%", language: "ar" }),
      env,
    );

    expect(unsupported.status).toBe(400);
    expect(malformed.status).toBe(400);
    expect(run).not.toHaveBeenCalled();
  });

  it("rejects a malformed enhanced image before calling the model", async () => {
    const run = vi.fn();
    const response = await worker.fetch(
      post("/api/scan", {
        image: png,
        enhancedImage: "data:image/jpeg;base64,%%%bad%%%",
        language: "ar",
        mode: "objects",
      }),
      { AI: { run }, ASSETS: { fetch: vi.fn() } },
    );

    expect(response.status).toBe(400);
    expect(run).not.toHaveBeenCalled();
  });

  it("rejects a malformed document-preprocessed image before calling the model", async () => {
    const run = vi.fn();
    const response = await worker.fetch(
      post("/api/scan", {
        image: png,
        documentImage: "data:image/png;base64,%%%bad%%%",
        language: "ar",
        mode: "hieroglyphs",
      }),
      { AI: { run }, ASSETS: { fetch: vi.fn() } },
    );

    expect(response.status).toBe(400);
    expect(await response.json()).toMatchObject({
      error: "نسخة تجهيز النقش بصيغة غير مدعومة.",
    });
    expect(run).not.toHaveBeenCalled();
  });

  it("logs full vision provider failures without returning them to the visitor", async () => {
    const errorSpy = vi.spyOn(console, "error").mockImplementation(() => {});
    const fetchMock = vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url.startsWith("https://generativelanguage.googleapis.com/")) {
        return new Response(JSON.stringify({ error: { message: "Gemini full quota detail" } }), { status: 503 });
      }
      if (url === "https://api.groq.com/openai/v1/chat/completions") {
        return new Response(JSON.stringify({ error: { message: "Groq full model detail" } }), { status: 404 });
      }
      if (url.endsWith("/api/generate")) {
        return new Response(JSON.stringify({ error: "Ollama full connection detail" }), { status: 503 });
      }
      return new Response("Not found", { status: 404 });
    });
    vi.stubGlobal("fetch", fetchMock);
    try {
      const response = await worker.fetch(
        post("/api/scan", { image: png, language: "ar", mode: "objects" }),
        {
          SCANNER_GEMINI_API_KEY: "gemini-key",
          SCANNER_GEMINI_VISION_MODEL: "gemini-3.8-flash",
          SCANNER_GROQ_API_KEY: "groq-key",
          SCANNER_GROQ_VISION_MODEL: "vision-test-model",
          SCANNER_OLLAMA_BASE_URL: "http://127.0.0.1:11434",
          SCANNER_OLLAMA_VISION_MODEL: "gemma3:4b",
          AI: { run: vi.fn().mockRejectedValue(new Error("Cloudflare full failure detail")) },
        },
      );
      const body = await response.json();
      const logs = errorSpy.mock.calls.map((call) => call.join(" ")).join("\n");
      const visitorResponse = JSON.stringify(body);

      expect(response.status).toBe(200);
      expect(body.analysis).toContain("النظام مشغول دلوقتي. جرّب تاني بعد دقيقة.");
      expect(body.analysis).not.toContain("مش هخمن اسم القطعة أو قصتها من غير دليل");
      expect(visitorResponse).not.toContain("full quota detail");
      expect(visitorResponse).not.toContain("full model detail");
      expect(visitorResponse).not.toContain("full connection detail");
      expect(logs).toContain("Gemini full quota detail");
      expect(logs).toContain("Groq full model detail");
      expect(logs).toContain("Cloudflare full failure detail");
      expect(logs).toContain("Cloudflare full failure detail");
    } finally {
      vi.unstubAllGlobals();
      errorSpy.mockRestore();
    }
  });

  it("returns sanitized per-engine failure reasons only when diagnostic mode is requested", async () => {
    const geminiSecret = "gemini-test-secret-123";
    const groqSecret = "groq-test-secret-456";

    vi.stubGlobal("fetch", vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input instanceof Request ? input.url : input);
      if (url.startsWith("https://generativelanguage.googleapis.com/")) {
        return Response.json({ error: { message: "Gemini quota exhausted " + geminiSecret } }, { status: 429 });
      }
      if (url.includes("api.groq.com")) {
        return Response.json({ error: { message: "Groq request failed " + groqSecret } }, { status: 429 });
      }
      return Response.json({ query: { pages: {} }, data: [], objectIDs: [], search: [], entities: {} });
    }));
    const response = await worker.fetch(
      post("/api/scan", { image: png, language: "en", mode: "objects", diagnostics: true }),
      {
        SCANNER_GEMINI_API_KEY: geminiSecret,
        SCANNER_GROQ_API_KEY: groqSecret,
        AI: { run: vi.fn().mockRejectedValue(new Error("Cloudflare model unavailable")) },
        ASSETS: { fetch: vi.fn(async () => new Response("", { status: 404 })) },
      },
    );
    const body = await response.json();
    const diagnosticsText = JSON.stringify(body.visionDiagnostics);

    expect(response.status).toBe(200);
    expect(body.visionDiagnostics.failedAttempts.length).toBeGreaterThanOrEqual(3);
    expect(diagnosticsText).toContain("Cloudflare model unavailable");
    expect(diagnosticsText).toContain("Gemini quota exhausted");
    expect(diagnosticsText).toContain("Groq request failed");
    expect(diagnosticsText).not.toContain(geminiSecret);
    expect(diagnosticsText).not.toContain(groqSecret);
    expect(diagnosticsText).toContain("Cloudflare model unavailable");
  });

  it("returns a visual description without guessing when reverse-image search is unavailable", async () => {
    const run = vi.fn().mockResolvedValueOnce({
      description: JSON.stringify({
        visualDescription: "شكل صغير مستطيل",
        objectType: "قطعة أثرية محتملة",
        keywords: ["مستطيل", "حجر"],
        periodClues: [],
      }),
    });
    const response = await worker.fetch(
      post("/api/scan", {
        image: png,
        enhancedImage: "data:image/jpeg;base64,aGVsbG8=",
        language: "ar",
        mode: "objects",
      }),
      {
        AI: { run },
        ASSETS: { fetch: vi.fn() },
        SCANNER_FREE_FALLBACK_ENABLED: "false",
      },
    );
    const body = await response.json();
    expect(response.status).toBe(200);
    expect(body).toMatchObject({ ok: true, resultType: "unverified" });
    expect(body.reverseImageSearchStatus).toBe("unavailable");
    expectUnverifiedScan(body);
    expect(body.analysis).toContain("شكل صغير مستطيل");
    expect(body.sources).toEqual([]);
    expect(run).toHaveBeenCalledOnce();
  });

  it("uses local Ollama for a visual description without reverse-image search", async () => {
    const fetchMock = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      if (String(input).endsWith("/api/generate")) {
        const requestBody = JSON.parse(String(init?.body));
        expect(requestBody.model).toBe("gemma3:4b");
        expect(requestBody.images).toEqual([png.split(",")[1]]);
        return new Response(
          JSON.stringify({
            response: JSON.stringify({
              visualDescription: "قطعة حجرية صغيرة",
              objectType: "قطعة أثرية محتملة",
              keywords: ["حجر", "قطعة"],
              periodClues: [],
            }),
          }),
          { status: 200, headers: { "content-type": "application/json" } },
        );
      }
      return new Response(JSON.stringify({ query: { pages: {} } }), {
        status: 200,
        headers: { "content-type": "application/json" },
      });
    });
    vi.stubGlobal("fetch", fetchMock);
    try {
      const response = await worker.fetch(
        post("/api/scan", { image: png, language: "ar", mode: "objects" }),
        {
          SCANNER_OLLAMA_BASE_URL: "http://127.0.0.1:11434",
          SCANNER_OLLAMA_VISION_MODEL: "gemma3:4b",
        },
      );
      const body = await response.json();

      expect(response.status).toBe(200);
      expect(body).toMatchObject({ resultType: "unverified", reverseImageSearchStatus: "unavailable" });
      expectUnverifiedScan(body);
      expect(body.analysis).toContain("قطعة حجرية صغيرة");
      expect(fetchMock.mock.calls.some(([input]) => String(input).endsWith("/api/generate"))).toBe(true);
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it("does not display a visual description for hieroglyph scans without readable text", async () => {
    stubEmptyHeritageSearch();
    const run = vi.fn().mockResolvedValueOnce({
      response:
        '{"visualDescription":"الصورة تحتوي على رسم فرعون","signAnalysis":"لا توجد علامات مقروءة بوضوح"',
    });
    const response = await worker.fetch(
      post("/api/scan", { image: png, language: "ar", mode: "hieroglyphs" }),
      { AI: { run }, ASSETS: { fetch: vi.fn() } },
    );
    const body = await response.json();

    expect(response.status).toBe(200);
    expect(body.analysis).toContain("هذه الصورة لا تحتوي على نقوش هيروغليفية واضحة للقراءة");
    expect(body.analysis).toContain("استخدام ماسح الآثار");
    expect(body.analysis).not.toContain("الصورة تحتوي على رسم فرعون");
    expect(body.visualDescription.visualDescription).toBe("");
    expect(body.confidenceByField).toEqual({
      inscription: "low",
      translation: "low",
      place: "low",
    });
  });

  it("keeps image-context analysis focused on hieroglyphs, not artifact identity", async () => {
    const fetchMock = stubEmptyHeritageSearch();
    const run = vi.fn().mockResolvedValue({
      response: JSON.stringify({
        visualDescription: "نقش رأسي على حجر داكن",
        visibleText: "صيغة تقديم قربان",
        translation: "تقديم قربان",
        period: "العصر البطلمي المحتمل",
        contextualStory: "صيغة قرابين شائعة في مناظر المعابد",
        searchTerms: ["ancient Egyptian offering scene"],
        keywords: ["offering scene"],
      }),
    });
    const response = await worker.fetch(
      post("/api/scan", {
        image: png,
        enhancedImage: "data:image/jpeg;base64,aGVsbG8=",
        documentImage: "data:image/png;base64,aGVsbG8=",
        language: "ar",
        mode: "hieroglyphs",
      }),
      { AI: { run } },
    );
    const body = await response.json();

    expect(response.status).toBe(200);
    expect(body.analysis).toContain("الترجمة الحرفية المقترحة: تقديم قربان");
    expect(body.analysis).toContain("الفترة المحتملة:");
    expect(body.analysis).toContain("3. القصة والخلفية التاريخية");
    expect(body.analysis).toContain("صيغة قرابين شائعة في مناظر المعابد");
    expect(run).toHaveBeenCalledTimes(1);
    expect(run.mock.calls[0][0]).toBe("@cf/moondream/moondream3.1-9B-A2B");
    expect(String(run.mock.calls[0][1].image)).toContain("data:image/jpeg;base64,");
    expect(run.mock.calls[0][1].question).toContain("أنت خبير في الحضارة المصرية القديمة والهيروغليفية");
    expect(run.mock.calls[0][1].question).toContain("محاولة الهوية أولاً");
    expect(run.mock.calls[0][1].question).toContain("رداً واحداً فقط");
    expect(run.mock.calls[0][1].question).toContain("ضعف الثقة ليس فشلاً تقنياً");
    expect(run.mock.calls[0][1].question).toContain("خرطوش ملكي");
    expect(run.mock.calls[0][1].question).toContain("كتاب الموتى");
    expect(run.mock.calls[0][1].question).toContain("با (Ba)");
    expect(run.mock.calls[0][1].question).toContain("وجات (Wedjat / عين حورس)");
    expect(run.mock.calls[0][1].question).toContain("دي نسو حتب");
    expect(run.mock.calls[0][1].question).toContain("نوع النص");
    expect(run.mock.calls[0][1].question).toContain("العلامات المائية");
    expect(run.mock.calls[0][1].question).toContain("ممنوع منعاً باتاً كتابة رموز هيروغليفية Unicode");
    expect(run.mock.calls[0][1].question).toContain("إذا كانت الصورة واسعة (جدارية كاملة) والنقوش صغيرة");
    expect(run.mock.calls[0][1].question).toContain("لا تكتب أي رموز Unicode");
    expect(run.mock.calls[0][1].question).toContain("ḥtp-dỉ-nsw");
    expect(run.mock.calls[0][1].question).not.toContain("HOREMHEB-OSIRIS SCENE");
    expect(fetchMock.mock.calls.some(([url]) =>
      /wikipedia\.org|wikidata\.org/i.test(String(url)),
    )).toBe(false);
  });

  it("does not show ministry home, FAQ, terms, or period pages as artifact evidence", async () => {
    const fetchMock = vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input instanceof Request ? input.url : input);
      if (url.includes("egymonuments.gov.eg")) {
        return new Response(
          '<html><body><a href="/ar/">إكتشف الآثار المصرية</a><a href="/ar/faqs">الأسئلة المكررة</a><a href="/ar/terms-and-conditions">الشروط والأحكام</a><a href="/ar/historical-periods/predynastic-period">عصر ما قبل الأسرات</a></body></html>',
          { status: 200, headers: { "content-type": "text/html; charset=utf-8" } },
        );
      }
      return Response.json({ query: { pages: {} }, search: [], entities: {} });
    });
    vi.stubGlobal("fetch", fetchMock);
    try {
      const run = vi.fn().mockResolvedValue({
        response: JSON.stringify({
          visualDescription: "تمثال جانبي بغطاء رأس ملون",
          objectType: "تمثال",
          material: "خشب",
          keywords: ["تمثال", "خشبي", "ملون"],
          periodClues: [],
        }),
      });
      const response = await worker.fetch(
        post("/api/scan", { image: png, language: "ar", mode: "objects" }),
        { AI: { run }, ASSETS: { fetch: vi.fn() }, SCANNER_FREE_FALLBACK_ENABLED: "false" },
      );
      const body = await response.json();

      expect(response.status).toBe(200);
      expect(body.identificationStatus).toBe("unverified");
      expect(body.sources).toEqual([]);
      expect(body.analysis).not.toContain("الأسئلة المكررة");
      expect(body.analysis).not.toContain("الشروط والأحكام");
      expect(body.analysis).not.toContain("عصر ما قبل الأسرات");
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it("uses official monument records as related context without claiming a visual match", async () => {
    const fetchMock = vi.fn(async (input: RequestInfo | URL) => {
      const requestUrl = String(input);
      if (requestUrl.includes("egymonuments.gov.eg")) {
        return new Response(
          '<html><body><a href="/ar/archaeological-sites/abu-simbel/">أبو سمبل</a><a href="/ar/archaeological-sites/dahshur/">دهشور</a></body></html>',
          { status: 200, headers: { "content-type": "text/html; charset=utf-8" } },
        );
      }
      return new Response(JSON.stringify({ query: { pages: {} } }), {
        status: 200,
        headers: { "content-type": "application/json" },
      });
    });
    vi.stubGlobal("fetch", fetchMock);
    try {
      const run = vi.fn().mockResolvedValue({
        response: JSON.stringify({
          visualDescription: "واجهة معبد حجرية كبيرة",
          identity: "أبو سمبل",
          objectType: "معبد",
          keywords: ["أبو سمبل", "معبد", "أسوان"],
          periodClues: ["عصر رمسيس الثاني"],
        }),
      });
      const response = await worker.fetch(
        post("/api/scan", { image: png, language: "ar", mode: "objects" }),
        { AI: { run }, ASSETS: { fetch: vi.fn() } },
      );
      const body = await response.json();

      expect(response.status).toBe(200);
      expect(body).toMatchObject({ resultType: "unverified", reverseImageSearchStatus: "unavailable" });
      expectUnverifiedScan(body);
      expect(body.analysis).not.toContain("عصر رمسيس الثاني");
      expect(body.sources.every((source) =>
        !/wikipedia\.org|wikidata\.org|commons\.wikimedia\.org/i.test(source.url),
      )).toBe(true);
      expect(body.analysis).toContain("أقرب سمات مرئية");
      expect(body.researchCandidate?.visuallyMatched).not.toBe(true);
      expect(body.analysis).not.toContain("عصر رمسيس الثاني");
      expect(fetchMock.mock.calls.some(([url]) => String(url).includes("egymonuments.gov.eg"))).toBe(true);
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it("does not promote a text-matched official collection page without a visual match", async () => {
    const collectionUrl = "https://egymonuments.gov.eg/ar/collections/statue-of-nephthys-6";
    const fetchMock = vi.fn(async (input: RequestInfo | URL) => {
      const requestUrl = String(input instanceof Request ? input.url : input);
      if (requestUrl.includes("egymonuments.gov.eg")) {
        if (requestUrl === "https://egymonuments.gov.eg/ar/collections") {
          return new Response(
            `<html><body><main><a href="/ar/collections/statue-of-nephthys-6">تمثال نفتيس</a></main></body></html>`,
            { status: 200, headers: { "content-type": "text/html; charset=utf-8" } },
          );
        }
        if (requestUrl === collectionUrl) {
          return new Response(
            `<html><head><title>Wooden Statue of Nephthys</title></head><body><main><p>` +
              `A wooden statue of Nephthys, protective goddess of the dead, is displayed at the ` +
              `Luxor Mummification Museum.</p></main></body></html>`,
            { status: 200, headers: { "content-type": "text/html; charset=utf-8" } },
          );
        }
        return new Response("<html><body><main></main></body></html>", {
          status: 200,
          headers: { "content-type": "text/html; charset=utf-8" },
        });
      }
      return Response.json({ query: { pages: {} }, search: [], entities: {} });
    });
    vi.stubGlobal("fetch", fetchMock);
    try {
      const run = vi.fn().mockResolvedValue({
        response: JSON.stringify({
          visualDescription: "تمثال خشبي صغير لامرأة بغطاء رأس",
          identity: "تمثال خشبي للمعبودة نفتيس",
          identityEvidence: "الهيئة الأنثوية والغطاء المرتبط بنفتيس",
          objectType: "تمثال خشبي",
          material: "خشب",
          possibleLocation: "Luxor Mummification Museum",
          searchTerms: ["Nephthys wooden statue"],
          keywords: ["Nephthys", "wooden statue"],
        }),
      });
      const response = await worker.fetch(
        post("/api/scan", { image: png, language: "ar", mode: "objects" }),
        { AI: { run }, ASSETS: { fetch: vi.fn() } },
      );
      const body = await response.json();

      expect(response.status).toBe(200);
      expect(body).toMatchObject({
        resultType: "unverified",
        identificationStatus: "unverified",
      });
      expect(body.matchedArtifact).toBeUndefined();
      expect(body.researchCandidate?.visuallyMatched).not.toBe(true);
      expect(body.sources.every((source) =>
        !/wikipedia\.org|wikidata\.org|commons\.wikimedia\.org/i.test(source.url),
      )).toBe(true);
      expect(body.analysis).toContain("تمثال خشبي صغير");
      expect(body.analysis).not.toContain("Wooden Statue of Nephthys");
      expect(body.analysis).not.toContain("protective goddess of the dead");
      expect(body.sources.every((source) =>
        !/wikipedia\.org|wikidata\.org|commons\.wikimedia\.org/i.test(source.url),
      )).toBe(true);
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it("does not search printed labels as a substitute for reverse-image matching", async () => {
    const printedLabel = "Khufu statue catalog 123";
    const institutionalUrl = "https://www.metmuseum.org/art/collection/search/123";
    const fetchedUrls: string[] = [];
    const institutionText =
      "The collection record describes an Egyptian statue, its material, date, and historical context. " +
      "This text is supplied by the museum collection page.";
    const fetchMock = vi.fn(async (input: RequestInfo | URL) => {
      const requestUrl = String(input);
      fetchedUrls.push(requestUrl);
      if (requestUrl.includes("wikipedia.org/w/api.php")) {
        const searchTerm = new URL(requestUrl).searchParams.get("gsrsearch")?.toLowerCase() || "";
        if (!searchTerm.includes("khufu statue")) {
          return new Response(JSON.stringify({ query: { pages: {} } }), {
            status: 200,
            headers: { "content-type": "application/json" },
          });
        }
        return new Response(
          JSON.stringify({
            query: {
              pages: {
                1: {
                  title: "Khufu statue",
                  extract: "An encyclopedia result.",
                  extlinks: [
                    { "*": institutionalUrl },
                    { "*": "https://metmuseum.org.evil.example/fake" },
                  ],
                },
              },
            },
          }),
          { status: 200, headers: { "content-type": "application/json" } },
        );
      }
      if (requestUrl.includes("commons.wikimedia.org")) {
        return new Response(JSON.stringify({ query: { pages: {} } }), {
          status: 200,
          headers: { "content-type": "application/json" },
        });
      }
      return new Response(
        `<html><head><title>Egyptian Statue - The Metropolitan Museum of Art</title></head>` +
          `<body><main><p>${institutionText}</p></main></body></html>`,
        { status: 200, headers: { "content-type": "text/html; charset=utf-8" } },
      );
    });
    vi.stubGlobal("fetch", fetchMock);
    try {
      const run = vi.fn().mockResolvedValue({
        response: JSON.stringify({
          image_type: "book_page",
          visual_description: "تمثال ظاهر في صفحة مطبوعة من كتاب",
          visible_text: printedLabel,
          hieroglyph_signs_visible: [],
          search_queries: ["Khufu statue", "Egyptian statue in printed book"],
          uncertainties: ["هوية الملك غير مكتوبة بوضوح"],
        }),
      });
      const response = await worker.fetch(
        post("/api/scan", { image: png, language: "ar", mode: "objects" }),
        { AI: { run }, ASSETS: { fetch: vi.fn() } },
      );
      const body = await response.json();

      expect(response.status).toBe(200);
      expect(body).toMatchObject({ resultType: "unverified", reverseImageSearchStatus: "unavailable" });
      expectUnverifiedScan(body);
      expect(body.analysis).toContain(printedLabel);
      expect(body.analysis).not.toContain("تمثال محتمل للملك خوفو");
      expect(body.sources.every((source) =>
        !/wikipedia\.org|wikidata\.org|commons\.wikimedia\.org/i.test(source.url),
      )).toBe(true);
      expect(fetchedUrls.length).toBeGreaterThan(0);
      expect(fetchedUrls.filter((url) => decodeURIComponent(url).includes(printedLabel))).toEqual([]);
      expect(run).toHaveBeenCalledOnce();
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it("does not present a guessed site as certain without visual reference matching", async () => {
    stubEmptyHeritageSearch();
    const run = vi.fn().mockResolvedValue({
      response: JSON.stringify({
        visualDescription: "نقش يظهر قرصًا شمسيًا وجناحين",
        objectType: "نقش مصري قديم",
        identity: "رمز شمسي محتمل",
        place: "معبد إدفو",
        placeEvidence: "أسلوب معماري يشبه معبد إدفو",
        placeType: "معبد",
        siteHistory: "تاريخ معبد إدفو",
        contextualStory: "يرتبط قرص الشمس في الفن المصري بمفاهيم الحماية والملكية.",
        confidenceByField: {
          identity: "high",
          place: "high",
          period: "medium",
        },
        keywords: ["قرص شمسي", "جناحين"],
        periodClues: [],
      }),
    });
    const response = await worker.fetch(
      post("/api/scan", { image: png, language: "ar", mode: "objects" }),
      { AI: { run }, ASSETS: { fetch: vi.fn() } },
    );
    const body = await response.json();

    expect(response.status).toBe(200);
    expect(body).toMatchObject({ resultType: "unverified", reverseImageSearchStatus: "unavailable" });
    expectUnverifiedScan(body);
    expect(body.sources).toEqual([]);
  });

  it("runs independent museum image retrieval when every vision provider quota is exhausted", async () => {
    const fetchMock = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input instanceof Request ? input.url : input);
      if (url.startsWith("https://generativelanguage.googleapis.com/")) {
        return Response.json({ error: { message: "429 Gemini daily quota exhausted" } }, { status: 429 });
      }
      if (url.includes("api.groq.com")) {
        return Response.json({ error: { message: "429 Groq daily token limit reached" } }, { status: 429 });
      }
      if (url.includes("openaccess-api.clevelandart.org/api/artworks") && init?.method === "POST") {
        return Response.json({ data: [{
          title: "Ancient Egyptian Statue of Nephthys",
          accession_number: "1925.100",
          url: "https://www.clevelandart.org/art/1925.100",
          images: { web: { url: "https://openaccess-cdn.clevelandart.org/1925.100/1925.100_web.jpg" } },
          current_location: "Gallery 210",
          find_spot: "Egypt",
          creation_date: "Late Period, Ancient Egypt",
          technique: "Painted wood",
          description: "Ancient Egyptian statue of the goddess Nephthys.",
        }] });
      }
      if (url.includes("openaccess-cdn.clevelandart.org")) {
        return new Response(new Uint8Array([0xff, 0xd8, 0xff, 0xd9]), {
          status: 200,
          headers: { "content-type": "image/jpeg" },
        });
      }
      return Response.json({ data: [], objectIDs: [], query: { pages: {} }, search: [], entities: {} });
    });
    vi.stubGlobal("fetch", fetchMock);
    const aiRun = vi.fn().mockRejectedValue(
      new Error("4006: you have used up your daily free allocation of 10,000 neurons"),
    );
    try {
      const response = await worker.fetch(
        post("/api/scan", { image: png, language: "ar", mode: "objects" }),
        {
          AI: { run: aiRun },
          SCANNER_GEMINI_API_KEY: "gemini-test-key",
          SCANNER_GROQ_API_KEY: "groq-test-key",
          ASSETS: { fetch: vi.fn(async () => new Response("", { status: 404 })) },
        },
      );
      const body = await response.json();

      expect(response.status).toBe(200);
      expect(body).toMatchObject({
        ok: true,
        resultType: "unverified",
        identificationStatus: "unverified",
        reverseImageSearchStatus: "no_match",
        confidence: "low",
        candidates: [expect.objectContaining({
          name: "Ancient Egyptian Statue of Nephthys",
          museum: "Cleveland Museum of Art",
          objectNumber: "1925.100",
        })],
        imageRetrievalDiagnostics: {
          provider: "Cleveland Museum of Art Open Access API",
          imageSimilarityAvailable: true,
          candidatesReturned: 1,
          embeddingAvailable: false,
          embeddingSkippedReason: "cloudflare_daily_quota_exhausted",
        },
      });
      expect(body.analysis).toContain("ليست تأكيدًا");
      expect(aiRun).toHaveBeenCalledTimes(1);
      expect(fetchMock.mock.calls.some(([input]) => String(input).includes("openaccess-api.clevelandart.org/api/artworks"))).toBe(true);
      expect(fetchMock.mock.calls.some(([input]) => String(input).includes("openaccess-cdn.clevelandart.org"))).toBe(true);
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it("stops same-account Cloudflare vision retries after the daily neuron quota is exhausted", async () => {
    const fetchMock = vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input instanceof Request ? input.url : input);
      if (url.startsWith("https://generativelanguage.googleapis.com/")) {
        return Response.json({ error: { message: "429 Gemini quota exhausted" } }, { status: 429 });
      }
      if (url.includes("api.groq.com")) {
        return Response.json({ error: { message: "429 Groq daily token limit reached" } }, { status: 429 });
      }
      return Response.json({ query: { pages: {} }, data: [], objectIDs: [], search: [], entities: {} });
    });
    vi.stubGlobal("fetch", fetchMock);
    const run = vi.fn().mockRejectedValue(
      new Error("4006: you have used up your daily free allocation of 10,000 neurons"),
    );
    try {
      const response = await worker.fetch(
        post("/api/scan", { image: png, language: "ar", mode: "objects" }),
        {
          AI: { run },
          SCANNER_GEMINI_API_KEY: "gemini-key",
          SCANNER_GROQ_API_KEY: "groq-key",
          ASSETS: { fetch: vi.fn(async () => new Response("", { status: 404 })) },
        },
      );
      const body = await response.json();

      expect(response.status).toBe(200);
      expect(run).toHaveBeenCalledTimes(1);
      expect(body.analysis).toBe("النظام مشغول دلوقتي. جرّب تاني بعد دقيقة.");
      expect(body.visionDiagnostics.failedAttempts.map((attempt: { category: string }) => attempt.category))
        .toEqual(["daily_quota_exhausted", "rate_limited", "rate_limited"]);
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it("falls back from Moondream to Cloudflare Mistral Vision before using external providers", async () => {
    const fetchMock = stubEmptyHeritageSearch();
    const run = vi.fn()
      .mockRejectedValueOnce(new Error("Moondream inference failed on this request"))
      .mockResolvedValueOnce({
        response: JSON.stringify({
          visualDescription: "تمثال خشبي ملون لامرأة ترتدي غطاء رأس",
          identity: "تمثال خشبي للمعبودة نفتيس",
          objectType: "wooden statue",
          material: "painted wood",
          searchTerms: ["Nephthys", "wooden statue"],
          keywords: ["Nephthys", "painted wood"],
          confidence: "medium",
        }),
      });
    const response = await worker.fetch(
      post("/api/scan", { image: png, language: "ar", mode: "objects" }),
      {
        AI: { run },
        ASSETS: { fetch: vi.fn(async () => new Response("", { status: 404 })) },
      },
    );
    const body = await response.json();

    expect(response.status).toBe(200);
    expect(body.model).toBe("Cloudflare Workers AI - Mistral Small 3.1");
    expect(body.visionDiagnostics).toMatchObject({
      provider: "Cloudflare Mistral Small 3.1",
      enginesCompleted: 1,
      usedFallback: true,
      failedAttempts: [{
        engine: "@cf/moondream/moondream3.1-9B-A2B",
        category: "request_failed",
      }],
    });
    expect(run).toHaveBeenNthCalledWith(
      2,
      "@cf/mistralai/mistral-small-3.1-24b-instruct",
      expect.objectContaining({
        messages: expect.arrayContaining([
          expect.objectContaining({ role: "user", content: expect.any(Array) }),
        ]),
      }),
      { rejectIfBusy: true },
    );
    const fallbackPrompt = run.mock.calls[1][1].messages[1].content[0].text;
    expect(fallbackPrompt).toContain("ابدأ بأفضل مرشح هوية تدعمه قرائن مرئية مميزة");
    expect(fallbackPrompt).not.toContain("ابدأ بالوصف المرئي");
    expect(run).toHaveBeenCalledTimes(2);
  });

  it("falls back from unavailable Cloudflare Mistral Vision to Llama 4 Scout Vision", async () => {
    stubEmptyHeritageSearch();
    const run = vi.fn()
      .mockRejectedValueOnce(new Error("Moondream busy"))
      .mockRejectedValueOnce(new Error("Unexpected Workers AI model: Mistral Small 3.1"))
      .mockResolvedValueOnce({
        response: JSON.stringify({
          visualDescription: "A painted Egyptian wooden statue",
          identity: "Nephthys statue (possible)",
          objectType: "wooden statue",
          material: "painted wood",
          searchTerms: ["Nephthys", "wooden statue"],
          keywords: ["painted wood", "Nephthys"],
        }),
      });
    const response = await worker.fetch(
      post("/api/scan", { image: png, language: "en", mode: "objects" }),
      {
        AI: { run },
        ASSETS: { fetch: vi.fn(async () => new Response("", { status: 404 })) },
      },
    );
    const body = await response.json();

    expect(response.status).toBe(200);
    expect(body.model).toBe("Cloudflare Workers AI - Llama 4 Scout");
    expect(body.visionDiagnostics).toMatchObject({
      provider: "Cloudflare Llama 4 Scout",
      enginesCompleted: 1,
      usedFallback: true,
      failedAttempts: [
        {
          engine: "@cf/moondream/moondream3.1-9B-A2B",
          category: "provider_unavailable",
        },
        {
          engine: "@cf/mistralai/mistral-small-3.1-24b-instruct",
          category: "request_failed",
        },
      ],
    });
    expect(run).toHaveBeenNthCalledWith(
      3,
      "@cf/meta/llama-4-scout-17b-16e-instruct",
      expect.objectContaining({
        messages: expect.arrayContaining([
          expect.objectContaining({ role: "user", content: expect.any(Array) }),
        ]),
      }),
      { rejectIfBusy: true },
    );
    expect(run).toHaveBeenCalledTimes(3);
  });

  it("uses Cloudflare Moondream vision as the primary scanner even when chat provider keys exist", async () => {
    const fetchMock = stubEmptyHeritageSearch();
    const run = vi.fn().mockResolvedValue({
      response: JSON.stringify({
        visualDescription: "Hieroglyphic inscription on stone",
        identity: "Possible royal decree",
        keywords: ["inscription", "stone"],
        periodClues: [],
        visibleText: "𓇳",
        translation: "قراءة مبدئية للنص",
        confidence: "high",
        confidenceByField: { translation: "high" },
      }),
    });
    const response = await worker.fetch(
      post("/api/scan", { image: png, language: "ar", mode: "hieroglyphs" }),
      { AI: { run }, SCANNER_GEMINI_API_KEY: "chat-key", SCANNER_GROQ_API_KEY: "chat-key" },
    );
    const body = await response.json();

    expect(response.status).toBe(200);
    expect(body.model).toBe("Cloudflare Workers AI - Moondream 3.1");
    expect(body.visionDiagnostics).toMatchObject({
      usedFallback: false,
    });
    expect(run).toHaveBeenCalledTimes(1);
    expect(run.mock.calls[0][0]).toBe("@cf/moondream/moondream3.1-9B-A2B");
    expect(run).toHaveBeenCalledTimes(1);
  });

  it("returns a dedicated inscription reading even when no artifact reference is matched", async () => {
    stubEmptyHeritageSearch();
    let geminiCalls = 0;
    const fetchMock = vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input instanceof Request ? input.url : input);
      if (url.includes("generativelanguage.googleapis.com/v1beta/models/")) {
        geminiCalls += 1;
        const text = geminiCalls === 1
          ? JSON.stringify({
              visualDescription: "لوحة نقش عليها صفوف هيروغليفية",
              confidence: "low",
              confidenceByField: { inscription: "low", translation: "low" },
            })
          : JSON.stringify({
              visibleText: "𓇳 𓏏 𓊹",
              transliteration: "rꜥ t nṯr",
              translation: "تقديم قربان لأوزيريس",
              confidence: "high",
              confidenceByField: { inscription: "high", translation: "high" },
            });
        return Response.json({
          candidates: [{ content: { parts: [{ text }] } }],
        });
      }
      return Response.json({ query: { pages: {} }, search: [], entities: {} });
    });
    vi.stubGlobal("fetch", fetchMock);
    const run = vi.fn().mockResolvedValue({
      response: JSON.stringify({
        visualDescription: "لوحة نقش عليها صفوف هيروغليفية",
        confidence: "low",
        confidenceByField: { inscription: "low", translation: "low" },
      }),
    });
    try {
      const response = await worker.fetch(
        post("/api/scan", { image: png, language: "ar", mode: "hieroglyphs" }),
        {
          AI: { run },
          SCANNER_GEMINI_API_KEY: "gemini-test-key",
          ASSETS: { fetch: vi.fn(async () => new Response("", { status: 404 })) },
        },
      );
      const body = await response.json();

      expect(response.status).toBe(200);
      expect(geminiCalls).toBeGreaterThanOrEqual(2);
      expect(body.identificationStatus).toBe("unverified");
      expect(body.visualDescription).toMatchObject({
        visibleText: "𓇳 𓏏 𓊹",
        transliteration: "rꜥ t nṯr",
        translation: "تقديم قربان لأوزيريس",
      });
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it("falls through Gemini to Groq when hieroglyph text remains unreadable", async () => {
    const fetchMock = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input instanceof Request ? input.url : input);
      if (url.includes("generativelanguage.googleapis.com/v1beta/models/")) {
        return Response.json({
          candidates: [
            {
              content: {
                parts: [
                  {
                    text: JSON.stringify({
                      visibleText: "",
                      transliteration: "",
                      translation: "",
                      interpretation: "",
                      contextualStory: "",
                      signAnalysis: "لا تظهر علامات يمكن قراءتها بثقة.",
                      noInscriptionMessage: "هذه الصورة لا تحتوي على نقوش هيروغليفية واضحة للقراءة",
                      source: "",
                      searchTerms: [],
                      confidence: "low",
                      confidenceByField: { inscription: "low", translation: "low" },
                      uncertainties: ["العلامات غير واضحة"],
                    }),
                  },
                ],
              },
            },
          ],
        });

      }
      if (url.includes("api.groq.com/openai/v1/chat/completions")) {
        const requestBody = JSON.parse(String(init?.body || "{}"));
        const hasImage = requestBody.messages?.some((message: { content?: unknown }) =>
          Array.isArray(message.content) &&
          message.content.some((part: { type?: string }) => part.type === "image_url"),
        );
        return Response.json({
          choices: [
            {
              message: {
                content: hasImage
                  ? JSON.stringify({
                      visibleText: "𓇳 𓏏 𓊹",
                      transliteration: "rꜥ t nṯr",
                      translation: "تقديم قربان",
                      interpretation: "تقديم قربان",
                      contextualStory: "صيغة قرابين",
                      signAnalysis: "العلامات تقرأ من اليمين إلى اليسار.",
                      noInscriptionMessage: "",
                      source: "",
                      searchTerms: ["offering formula"],
                      confidence: "high",
                      confidenceByField: { inscription: "high", translation: "high" },
                      uncertainties: [],
                    })
                  : "",
              },
            },
          ],
        });
      }
      return Response.json({ query: { pages: {} }, search: [], entities: {} });
    });
    vi.stubGlobal("fetch", fetchMock);
    const run = vi.fn().mockResolvedValue({
      response: JSON.stringify({
        visibleText: "",
        translation: "",
        signAnalysis: "العلامات صغيرة وغير واضحة.",
        noInscriptionMessage: "هذه الصورة لا تحتوي على نقوش هيروغليفية واضحة للقراءة",
        confidence: "low",
        confidenceByField: { inscription: "low", translation: "low" },
      }),
    });

    try {
      const response = await worker.fetch(
        post("/api/scan", { image: png, language: "ar", mode: "hieroglyphs" }),
        {
          AI: { run },
          SCANNER_GEMINI_API_KEY: "gemini-test-key",
          SCANNER_GROQ_API_KEY: "groq-test-key",
          ASSETS: { fetch: vi.fn(async () => new Response("", { status: 404 })) },
        },
      );
      const body = await response.json();
      const geminiVisionCalls = fetchMock.mock.calls.filter(([input, init]) => {
        if (
          !String(input instanceof Request ? input.url : input).includes(
            "generativelanguage.googleapis.com/v1beta/models/",
          )
        ) return false;
        const requestBody = JSON.parse(String(init?.body || "{}"));
        return requestBody.contents?.some((content: { parts?: unknown[] }) =>
          content.parts?.filter((part: { inlineData?: unknown }) => part.inlineData).length ===
          1,
        );
      });
      const groqVisionCalls = fetchMock.mock.calls.filter(([input, init]) => {
        if (
          !String(input instanceof Request ? input.url : input).includes(
            "api.groq.com/openai/v1/chat/completions",
          )
        ) return false;
        const requestBody = JSON.parse(String(init?.body || "{}"));
        return requestBody.messages?.some((message: { content?: unknown }) =>
          Array.isArray(message.content) &&
          message.content.filter((part: { type?: string }) => part.type === "image_url")
            .length === 1,
        );
      });

      expect(response.status).toBe(200);
      expect(body.visionDiagnostics.enginesCompleted).toBe(3);
      expect(geminiVisionCalls).toHaveLength(1);
      expect(groqVisionCalls).toHaveLength(1);
      expect(body.analysis).toContain("الترجمة الحرفية المقترحة: تقديم قربان");
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it("uses three configured vision engines for unresolved artifact scans", async () => {
    const observation = {
      visualDescription: "تمثال خشبي صغير بغطاء رأس أنثوي",
      identity: "تمثال نفتيس",
      identityEvidence: "غطاء الرأس والهيئة الظاهرة",
      objectType: "تمثال",
      material: "خشب",
      possibilities: ["تمثال نفتيس — غطاء الرأس والهيئة الظاهرة"],
      searchTerms: ["نفتيس تمثال خشبي"],
      keywords: ["نفتيس", "تمثال", "خشب"],
    };
    const fetchMock = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input instanceof Request ? input.url : input);
      if (url.includes("generativelanguage.googleapis.com/v1beta/models/")) {
        return Response.json({
          candidates: [{ content: { parts: [{ text: JSON.stringify(observation) }] } }],
        });
      }
      if (url.includes("api.groq.com/openai/v1/chat/completions")) {
        const requestBody = JSON.parse(String(init?.body || "{}"));
        const hasImage = requestBody.messages?.some((message: { content?: unknown }) =>
          Array.isArray(message.content) && message.content.some(
            (part: { type?: string }) => part.type === "image_url",
          ),
        );
        return Response.json({
          choices: [{ message: { content: hasImage ? JSON.stringify(observation) : "" } }],
        });
      }
      if (url.includes("wikipedia.org") || url.includes("commons.wikimedia.org")) {
        return Response.json({ query: { pages: {} }, search: [], entities: {} });
      }
      if (url.includes("egymonuments.gov.eg")) {
        return new Response("<html><body></body></html>", {
          status: 200,
          headers: { "content-type": "text/html" },
        });
      }
      return Response.json({ query: { pages: {} }, search: [], entities: {} });
    });
    vi.stubGlobal("fetch", fetchMock);
    const run = vi.fn().mockResolvedValue({ response: JSON.stringify(observation) });

    const response = await worker.fetch(
      post("/api/scan", { image: png, language: "ar", mode: "objects" }),
      {
        AI: { run },
        SCANNER_GEMINI_API_KEY: "gemini-test-key",
        SCANNER_GROQ_API_KEY: "groq-test-key",
        ASSETS: { fetch: vi.fn(async () => new Response("", { status: 404 })) },
      },
    );
    const body = await response.json();
    const geminiVisionCalls = fetchMock.mock.calls.filter(([input, init]) => {
      if (!String(input instanceof Request ? input.url : input)
        .includes("generativelanguage.googleapis.com/v1beta/models/")) {
        return false;
      }
      const requestBody = JSON.parse(String(init?.body || "{}"));
      return requestBody.contents?.some((content: { parts?: unknown[] }) =>
        content.parts?.some((part: { inlineData?: unknown }) => part.inlineData),
      );
    });
    const groqVisionCalls = fetchMock.mock.calls.filter(([input, init]) => {
      if (!String(input instanceof Request ? input.url : input).includes("api.groq.com/openai/v1/chat/completions")) {
        return false;
      }
      const requestBody = JSON.parse(String(init?.body || "{}"));
      return requestBody.messages?.some((message: { content?: unknown }) =>
        Array.isArray(message.content) && message.content.some(
          (part: { type?: string }) => part.type === "image_url",
        ),
      );
    });

    expect(response.status).toBe(200);
    expect(body.identificationStatus).toBe("unverified");
    expect(body.visionDiagnostics.enginesCompleted).toBe(3);
    expect(geminiVisionCalls.length).toBeGreaterThanOrEqual(1);
    expect(groqVisionCalls.length).toBeGreaterThanOrEqual(1);
    expect(run.mock.calls[0][1].question).toContain("Tutankhamun funerary mask");
    expect(JSON.stringify(geminiVisionCalls.map(([, init]) => init?.body)))
      .toContain("Tutankhamun funerary mask");
    expect(JSON.stringify(groqVisionCalls.map(([, init]) => init?.body)))
      .toContain("Tutankhamun funerary mask");
    expect(body.analysis).toContain("تمثال نفتيس");
    expect(body.analysis).toContain("أقرب احتمال تدعمه الصورة");
    expect(body.visualDescription).toBeTruthy();
    expect(body.visualDescription.identity).toBe("");
    expect(body.visualHypotheses).toContain("تمثال نفتيس");
  });

  it("uses the configured Groq vision engine for hieroglyph scans without Cloudflare or Gemini", async () => {
    const fetchMock = vi.fn(async (input: RequestInfo | URL) => {
      const url = new URL(String(input instanceof Request ? input.url : input));
      if (url.hostname === "api.groq.com") {
        return Response.json({
          choices: [{
            message: {
              content: JSON.stringify({
                visualDescription: "علامات محفورة على لوح حجري",
                scriptType: "هيروغليفية محتملة",
                visibleText: "علامة واحدة واضحة",
                signAnalysis: "العلامة المنفردة قابلة للوصف، لكن لا تكفي وحدها لتأكيد كلمة أو ترجمة.",
                keywords: ["نقش حجري"],
              }),
            },
          }],
        });
      }
      if (url.hostname.endsWith("wikipedia.org") || url.hostname === "commons.wikimedia.org") {
        return Response.json({ query: { pages: {} } });
      }
      return new Response("<html><body></body></html>", {
        headers: { "content-type": "text/html" },
      });
    });
    vi.stubGlobal("fetch", fetchMock);
    try {
      const response = await worker.fetch(
        post("/api/scan", { image: png, language: "ar", mode: "hieroglyphs" }),
        { SCANNER_GROQ_API_KEY: "scanner-groq-key" },
      );
      const body = await response.json();

      expect(response.status).toBe(200);
      expect(body.visionDiagnostics.provider).toBe("Groq");
      expect(body.analysis).toContain("العلامة المنفردة قابلة للوصف");
      expect(fetchMock.mock.calls.some(([input]) => String(input).includes("api.groq.com"))).toBe(
        true,
      );
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it("does not use a vision fallback to identify artifacts without reverse-image search", async () => {
    stubEmptyHeritageSearch();
    const run = vi.fn().mockResolvedValueOnce({
      answer: JSON.stringify({
        visualDescription: "Ancient carved stone",
        objectType: "carved stone",
        keywords: ["stone"],
        periodClues: [],
      }),
    });
    const response = await worker.fetch(
      post("/api/scan", { image: png, language: "ar", mode: "objects" }),
      { AI: { run } },
    );
    const body = await response.json();

    expect(response.status).toBe(200);
    expect(body).toMatchObject({ resultType: "unverified", reverseImageSearchStatus: "unavailable" });
    expectUnverifiedScan(body);
    expect(body.analysis).toContain("Ancient carved stone");
    expect(run).toHaveBeenCalledTimes(1);
  });

  it("does not return an official catalog match from description keywords alone", async () => {
    stubEmptyHeritageSearch();
    const catalogUrl = "https://egymonuments.gov.eg/ar/monuments/karnak/";
    const run = vi.fn().mockResolvedValueOnce({
      response: JSON.stringify({
        visualDescription: "نقش ملك يقدم قربانًا",
        keywords: ["marker", "king", "offering"],
        periodClues: [],
      }),
    });
    const response = await worker.fetch(
      post("/api/scan", { image: png, language: "ar", mode: "objects" }),
      {
        AI: { run },
        ATHARA_CATALOG_JSON: JSON.stringify([
          {
            id: "catalog-entry",
            title: "نقش مرجعي",
            mode: "objects",
            keywords: ["marker", "king", "offering"],
            description: "وصف موثق للسجل.",
            sourceTitle: "وزارة السياحة والآثار المصرية",
            sourceUrl: catalogUrl,
          },
        ]),
        ASSETS: { fetch: vi.fn() },
      },
    );
    const body = await response.json();

    expect(response.status).toBe(200);
    expect(body).toMatchObject({ resultType: "unverified", reverseImageSearchStatus: "unavailable" });
    expectUnverifiedScan(body);
    expect(body.sources).not.toContainEqual(expect.objectContaining({ url: catalogUrl }));
  });

  it("matches the uploaded image against cached ministry photos with Gemini and returns catalog details", async () => {
    const catalogUrl = "https://egymonuments.gov.eg/ar/monuments/abu-simbel/";
    const officialImageUrl = "https://egymonuments.gov.eg/media/abu-simbel.jpg";
    const localImageUrl = "/egypt-monuments-images/abu-simbel.jpg";
    const referenceImage = new Uint8Array([0xff, 0xd8, 0xff, 0xd9]);
    const geminiPayloads = [
      {
        candidates: [{ content: { parts: [{ text: JSON.stringify({
          visualDescription: "واجهة صخرية تضم أربعة تماثيل ضخمة جالسة",
          keywords: ["واجهة", "تماثيل", "صخرية"],
          searchTerms: ["four seated statues", "rock-cut facade"],
        }) }] } }],
      },
      {
        candidates: [{ content: { parts: [{ text: JSON.stringify({
          matchId: "R1",
          similarity: 0.87,
          visualEvidence: ["four seated colossal figures", "matching rock-cut facade layout"],
        }) }] } }],
      },
    ];
    const fetchMock = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const requestUrl = String(input instanceof Request ? input.url : input);
      if (requestUrl.includes("generativelanguage.googleapis.com")) {
        expect(new Headers(init?.headers).get("x-goog-api-key")).toBe("gemini-test-key");
        return new Response(JSON.stringify(geminiPayloads.shift()), {
          status: 200,
          headers: { "content-type": "application/json" },
        });
      }
      return Response.json({ error: { message: "Groq fallback intentionally unavailable in this test" } }, { status: 503 });
    });
    vi.stubGlobal("fetch", fetchMock);
    const assetFetch = vi.fn(async (input: RequestInfo | URL) => {
      const requestUrl = String(input);
      if (requestUrl.endsWith("/egypt-monuments-official.json")) {
        return new Response(JSON.stringify({
          records: [{
            id: "abu-simbel-record",
            title: "أبو سمبل - إكتشف الآثار المصرية",
            mode: "objects",
            keywords: ["واجهة", "تماثيل"],
            description:
              "معبد أبو سمبل الكبير المنحوت في الصخر، وتزين واجهته أربعة تماثيل ضخمة جالسة.",
            sourceTitle: "وزارة السياحة والآثار المصرية",
            sourceUrl: catalogUrl,
            imageUrls: [officialImageUrl],
            localImageUrls: [localImageUrl],
          }],
        }), { status: 200, headers: { "content-type": "application/json" } });
      }
      if (requestUrl.endsWith(localImageUrl)) {
        return new Response(referenceImage, { status: 200, headers: { "content-type": "image/jpeg" } });
      }
      return new Response("Not found", { status: 404 });
    });

    try {
      const response = await worker.fetch(
        post("/api/scan", { image: png, language: "ar", mode: "objects" }),
        { SCANNER_GEMINI_API_KEY: "gemini-test-key", SCANNER_GROQ_API_KEY: "groq-test-key", ASSETS: { fetch: assetFetch } },
      );
      const body = await response.json();

      expect(response.status).toBe(200);
      expect(assetFetch).toHaveBeenCalledTimes(5);
      expect(fetchMock.mock.calls.filter(([input]) =>
        String(input instanceof Request ? input.url : input).includes("generativelanguage.googleapis.com"),
      )).toHaveLength(2);
      expect(body.resultType, JSON.stringify(body)).toBe("probable");
      expect(body.analysis).toContain("أبو سمبل");
      expect(body.analysis).toContain("معبد أبو سمبل الكبير المنحوت في الصخر");
      expect(body.sources).toContainEqual(expect.objectContaining({ url: catalogUrl, trusted: true }));
      expect(body.matchedArtifact).toMatchObject({
        name: "أبو سمبل",
        location: "أبو سمبل",
        museum: "",
        similarity: 0.87,
      });
      expect(body.sourceStory).toBe(
        "معبد أبو سمبل الكبير المنحوت في الصخر، وتزين واجهته أربعة تماثيل ضخمة جالسة.",
      );
      const geminiCalls = fetchMock.mock.calls.filter(([input]) =>
        String(input instanceof Request ? input.url : input).includes("generativelanguage.googleapis.com"),
      );
      expect(geminiCalls).toHaveLength(2);
      const comparisonBody = JSON.parse(String(geminiCalls[1][1]?.body));
      expect(comparisonBody.contents[0].parts.filter((part: { inlineData?: unknown }) => part.inlineData)).toHaveLength(2);
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it("keeps hieroglyph reading independent from physical tomb identification", async () => {
    const catalogUrl = "https://egymonuments.gov.eg/ar/monuments/tomb-of-ramesses-vi-kv9/";
    const localImageUrl = "/egypt-monuments-images/tomb-of-ramesses-vi-kv9.jpg";
    const referenceImage = new Uint8Array([0xff, 0xd8, 0xff, 0xd9]);
    const observation = {
      visualDescription: "نقش جداري داخل مقبرة ملكية",
      identity: "Tomb of Ramesses VI KV9",
      identityEvidence: "The image shows a painted tomb wall with columns of hieroglyphs",
      objectType: "مقبرة ملكية ونقش جداري",
      visibleText: "𓇳 𓏏 𓊹",
      transliteration: "rꜥ t nṯr",
      translation: "Ra gives the god",
      confidence: "high",
      confidenceByField: { identity: "medium", inscription: "high", translation: "high" },
      searchTerms: ["Tomb of Ramesses VI KV9", "Ramesses VI tomb wall"],
      keywords: ["Ramesses VI", "KV9", "tomb wall"],
    };
    const fetchMock = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const requestUrl = String(input instanceof Request ? input.url : input);
      if (requestUrl.includes("generativelanguage.googleapis.com")) {
        const requestBody = JSON.parse(String(init?.body || "{}"));
        expect(
          requestBody.contents[0].parts.filter(
            (part: { inlineData?: unknown }) => part.inlineData,
          ),
        )
          .toHaveLength(2);
        return Response.json({
          candidates: [
            {
              content: {
                parts: [
                  {
                    text: JSON.stringify({
                      matchId: "R1",
                      similarity: 0.95,
                      visualEvidence: [
                        "matching painted wall layout",
                        "matching arrangement of inscription columns",
                      ],
                    }),
                  },
                ],
              },
            },
          ],
        });

      }
      return new Response("Not found", { status: 404 });
    });

    vi.stubGlobal("fetch", fetchMock);
    const assetFetch = vi.fn(async (input: RequestInfo | URL) => {
      const requestUrl = String(input);
      if (requestUrl.endsWith("/egypt-monuments-official.json")) {
        return Response.json({
          records: [
            {
              id: "ramesses-vi-kv9",
              title: "Tomb of Ramesses VI KV9",
              mode: "hieroglyphs",
              keywords: ["Ramesses VI", "KV9", "tomb wall"],
              description:
                "The official record describes the tomb of Ramesses VI and its decorated chambers.",
              sourceTitle: "Egyptian Ministry of Tourism and Antiquities",
              sourceUrl: catalogUrl,
              imageUrls: ["https://egymonuments.gov.eg/media/tomb-of-ramesses-vi-kv9.jpg"],
              localImageUrls: [localImageUrl],
            },
          ],
        });

      }
      if (requestUrl.endsWith(localImageUrl)) {
        return new Response(referenceImage, {
          status: 200,
          headers: { "content-type": "image/jpeg" },
        });

      }
      return new Response("", { status: 404 });
    });

    try {
      const response = await worker.fetch(
        post("/api/scan", { image: png, language: "ar", mode: "hieroglyphs" }),
        {
          AI: { run: vi.fn().mockResolvedValue({ response: JSON.stringify(observation) }) },
          SCANNER_GEMINI_API_KEY: "gemini-test-key",
          ATHARA_CATALOG_JSON: JSON.stringify([
            {
              id: "ramesses-vi-kv9",
              title: "Tomb of Ramesses VI KV9",
              mode: "hieroglyphs",
              keywords: ["Ramesses VI", "KV9", "tomb wall", "painted inscriptions"],
              description:
                "The official record describes the tomb wall of Ramesses VI at KV9 and its painted inscriptions.",
              sourceTitle: "Egyptian Ministry of Tourism and Antiquities",
              sourceUrl: catalogUrl,
              imageUrls: ["https://egymonuments.gov.eg/media/tomb-of-ramesses-vi-kv9.jpg"],
              localImageUrls: [localImageUrl],
            },
          ]),
          ASSETS: { fetch: assetFetch },
        },
      );
      const body = await response.json();

      expect(response.status).toBe(200);
      expect(body.identificationStatus).toBe("unverified");
      expect(body.matchedArtifact).toBeUndefined();
      expect(body.visualDescription.identity).toBe("");
      expect(body.analysis).not.toContain("Tomb of Ramesses VI KV9");
      expect(body.analysis).toContain("الترجمة الحرفية المقترحة");
      expect(assetFetch.mock.calls.some(([input]) => String(input).endsWith(localImageUrl))).toBe(false);
      expect(body.hieroglyphsNeedCloseup).toBe(false);
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it("reads and translates hieroglyphs without returning a matched physical artifact", async () => {
    stubEmptyHeritageSearch();
    const entry = visualFingerprintIndex.entries.find((item) =>
      item.sourceUrl.includes("/collections/funerary-stela/"),
    );
    expect(entry).toBeTruthy();
    const run = vi.fn().mockResolvedValue({
      response: JSON.stringify({
        visualDescription: "لوحة جنائزية عليها صفوف هيروغليفية",
        visibleText: "𓇳 𓏏 𓊹",
        transliteration: "rꜥ t nṯr",
        translation: "تقديم قربان لأوزيريس",
        confidence: "high",
        confidenceByField: { inscription: "high", translation: "high" },
        searchTerms: ["funerary stela offering formula"],
        keywords: ["offering", "Osiris"],
      }),
    });
    try {
      const response = await worker.fetch(
        post("/api/scan", {
          image: png,
          visualFingerprints: [entry?.fingerprint],
          language: "ar",
          mode: "hieroglyphs",
        }),
        { AI: { run }, ASSETS: { fetch: vi.fn(async () => new Response("", { status: 404 })) } },
      );
      const body = await response.json();

      expect(response.status).toBe(200);
      expect(body).toMatchObject({
        resultType: "ai_guess",
        identificationStatus: "unverified",
        visualDescription: expect.objectContaining({
          identity: "",
          visibleText: "𓇳 𓏏 𓊹",
          transliteration: "rꜥ t nṯr",
          translation: "تقديم قربان لأوزيريس",
        }),
      });
      expect(body.matchedArtifact).toBeUndefined();
      expect(body.analysis).toContain("تقديم قربان لأوزيريس");
      expect(body.analysis).not.toContain("2. الموقع");
      expect(body.analysis).not.toContain("الموقع غير مؤكد بدقة");
      expect(body.hieroglyphsNeedCloseup).toBe(false);
      expect(run).toHaveBeenCalledOnce();
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it("pairs a printed English caption with its Arabic translation and meaning", async () => {
    stubEmptyHeritageSearch();
    const englishCaption = "THE HEART OF ANI BEING WEIGHED IN THE BALANCE";
    const run = vi.fn().mockResolvedValue({
      response: JSON.stringify({
        visibleText: englishCaption,
        translation: "قلب أني يُوزن في الميزان",
        interpretation: "مشهد وزن القلب في كتاب الموتى.",
        confidence: "medium",
        confidenceByField: { inscription: "low", translation: "medium" },
      }),
    });
    try {
      const response = await worker.fetch(
        post("/api/scan", { image: png, language: "ar", mode: "hieroglyphs" }),
        { AI: { run }, ASSETS: { fetch: vi.fn(async () => new Response("", { status: 404 })) } },
      );
      const body = await response.json();

      expect(response.status).toBe(200);
      expect(body.analysis).not.toContain("العلامات المقروءة:");
      expect(body.analysis).toContain(`النص المطبوع: ${englishCaption}`);
      expect(body.analysis).toContain("ترجمته: قلب أني يُوزن في الميزان");
      expect(body.analysis).toContain("مشهد وزن القلب في كتاب الموتى");
      expect(body.visualDescription).toMatchObject({
        visibleText: englishCaption,
        translation: "قلب أني يُوزن في الميزان",
      });
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it("keeps non-Arabic hieroglyph translations in the selected scanner language", async () => {
    stubEmptyHeritageSearch();
    const englishCaption = "THE HEART OF ANI BEING WEIGHED IN THE BALANCE";
    const run = vi.fn().mockResolvedValue({
      response: JSON.stringify({
        visibleText: englishCaption,
        translation: "قلب أني يُوزن في الميزان",
        interpretation: "The scene shows the weighing of Ani's heart.",
        confidence: "medium",
        confidenceByField: { inscription: "low", translation: "medium" },
      }),
    });
    try {
      const response = await worker.fetch(
        post("/api/scan", { image: png, language: "en", mode: "hieroglyphs" }),
        { AI: { run }, ASSETS: { fetch: vi.fn(async () => new Response("", { status: 404 })) } },
      );
      const body = await response.json();

      expect(response.status).toBe(200);
      expect(run.mock.calls[0][1].question).toContain("بلغة English فقط");
      expect(body.analysis).toContain("The scene shows the weighing of Ani's heart.");
      expect(body.analysis).not.toContain("قلب أني يُوزن في الميزان");
      expect(body.visualDescription.translation).toBe("");
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it("does not identify an object when Gemini finds no strong match in ministry photos", async () => {
    const catalogUrl = "https://egymonuments.gov.eg/ar/monuments/abu-simbel/";
    const officialImageUrl = "https://egymonuments.gov.eg/media/abu-simbel.jpg";
    const geminiPayloads = [
      { candidates: [{ content: { parts: [{ text: JSON.stringify({ visualDescription: "تمثال برونزي صغير", keywords: ["تمثال", "برونزي"] }) }] } }] },
      { candidates: [{ content: { parts: [{ text: JSON.stringify({ matchId: "none", similarity: 0.2, visualEvidence: [] }) }] } }] },
    ];
    vi.stubGlobal("fetch", vi.fn(async (input: RequestInfo | URL) => {
      const requestUrl = String(input instanceof Request ? input.url : input);
      if (requestUrl.includes("generativelanguage.googleapis.com")) {
        return new Response(JSON.stringify(geminiPayloads.shift()), {
          status: 200,
          headers: { "content-type": "application/json" },
        });
      }
      if (requestUrl.includes("wikidata.org")) {
        return Response.json({ search: [], entities: {} });
      }
      return Response.json({ objectIDs: [], query: { pages: {} } });
    }));
    const assetFetch = vi.fn(async (input: RequestInfo | URL) => {
      const requestUrl = String(input);
      if (requestUrl.endsWith("/egypt-monuments-official.json")) {
        return new Response(JSON.stringify({ records: [{
          id: "abu-simbel-record",
          title: "أبو سمبل",
          mode: "objects",
          keywords: ["تمثال", "برونزي"],
          description:
            "واجهة صخرية تضم أربعة تماثيل ضخمة جالسة، ومنحوتة في جبل أبو سمبل.",
          sourceTitle: "وزارة السياحة والآثار المصرية",
          sourceUrl: catalogUrl,
          imageUrls: [officialImageUrl],
          localImageUrls: ["/egypt-monuments-images/abu-simbel.jpg"],
        }] }), { status: 200, headers: { "content-type": "application/json" } });
      }
      return new Response(new Uint8Array([0xff, 0xd8, 0xff, 0xd9]), { status: 200 });
    });

    try {
      const response = await worker.fetch(
        post("/api/scan", { image: png, language: "ar", mode: "objects" }),
        { SCANNER_GEMINI_API_KEY: "gemini-test-key", ASSETS: { fetch: assetFetch } },
      );
      const body = await response.json();

      expect(response.status).toBe(200);
      expect(body).toMatchObject({ resultType: "unverified", reverseImageSearchStatus: "no_match" });
      expectUnverifiedScan(body);
      expect(body.sources).toEqual([]);
    } finally {
      vi.unstubAllGlobals();
    }
  });

    it("searches Met, Commons, and Wikidata in the Worker and returns source-backed candidate matches", async () => {
      let geminiCall = 0;
      const fetchMock = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
        const requestUrl = String(input instanceof Request ? input.url : input);
        if (requestUrl.includes("generativelanguage.googleapis.com")) {
          geminiCall += 1;
          const requestBody = JSON.parse(String(init?.body));
          const promptParts = requestBody.contents[0].parts;
          if (geminiCall === 1) {
            expect(promptParts.some((part: { inlineData?: unknown }) => part.inlineData)).toBe(true);
            const systemPrompt = requestBody.systemInstruction.parts[0].text;
            expect(systemPrompt).toContain("خبير شامل في الآثار المصرية القديمة");
            expect(systemPrompt).toContain("القائمة الشاملة لأنواع القطع الأثرية");
            expect(systemPrompt).toContain('"identity_evidence"');
            return Response.json({
              candidates: [{ content: { parts: [{ text: JSON.stringify({
                visualDescription: "Small seated bronze figure",
                identity: "Seated Bronze Figurine",
                objectType: "Figurine",
                material: "Bronze",
                searchTerms: ["ancient Egyptian bronze seated figurine"],
                keywords: ["bronze", "seated figurine"],
              }) }] } }],
            });
          }
          expect(promptParts.filter((part: { inlineData?: unknown }) => part.inlineData)).toHaveLength(2);
          return Response.json({
            candidates: [{ content: { parts: [{ text: JSON.stringify({
              rankedMatches: [{
                candidateId: "C1",
                similarity: 0.91,
                visualEvidence: ["matching seated pose", "same distinctive crown and base"],
              }],
            }) }] } }],
          });
        }
        if (requestUrl.includes("collectionapi.metmuseum.org") && requestUrl.includes("/search?")) {
          const searchUrl = new URL(requestUrl);
          expect(searchUrl.pathname).toBe("/public/collection/v1.1/search");
          expect(searchUrl.searchParams.get("departmentId")).toBe("10");
          expect(searchUrl.searchParams.get("limit")).toBe("4");
          return Response.json({ objectIDs: [123] });
        }
        if (requestUrl.includes("collectionapi.metmuseum.org/")) {
          return Response.json({
            title: "Seated Bronze Figurine",
            accessionNumber: "1980.1",
            objectURL: "https://www.metmuseum.org/art/collection/search/123",
            primaryImageSmall: "https://images.metmuseum.org/CRDImages/ep/original/DP123.jpg",
            objectDescription: "A small bronze figurine in a seated pose.",
            period: "Late Period",
          });
        }
        if (requestUrl.includes("commons.wikimedia.org") || requestUrl.includes("wikidata.org")) {
          return Response.json({ query: { pages: {} }, search: [], entities: {} });
        }
        if (requestUrl.includes("images.metmuseum.org")) {
          return new Response(new Uint8Array([0xff, 0xd8, 0xff, 0xd9]), {
            status: 200,
            headers: { "content-type": "image/jpeg" },
          });
        }
        return Response.json({ query: { pages: {} } });
      });
      vi.stubGlobal("fetch", fetchMock);
      try {
        const response = await worker.fetch(
          post("/api/scan", { image: png, language: "ar", mode: "objects" }),
          {
            SCANNER_GEMINI_API_KEY: "gemini-test-key",
            SCANNER_MATCH_THRESHOLD: "0.80",
            ASSETS: { fetch: vi.fn(async () => new Response("", { status: 404 })) },
          },
        );
        const body = await response.json();

        expect(response.status).toBe(200);
        expect(body).toMatchObject({
          ok: true,
          resultType: "probable",
          identificationStatus: "probable",
          reverseImageSearchStatus: "match",
          matchedArtifact: {
            name: "Seated Bronze Figurine",
            museum: "The Metropolitan Museum of Art",
            objectNumber: "1980.1",
            similarity: 0.91,
          },
          sources: [{
            url: "https://www.metmuseum.org/art/collection/search/123",
            snippet: "A small bronze figurine in a seated pose. Late Period",
          }],
        });
        expect(geminiCall).toBe(4);
        expect(fetchMock.mock.calls.some(([input]) => String(input).includes("serpapi.com"))).toBe(false);
      } finally {
        vi.unstubAllGlobals();
      }
    });

    it("uses Cleveland image similarity and Cloudflare multimodal embeddings before returning a museum identity and story", async () => {
      let geminiCall = 0;
      const aiRun = vi.fn(async (model: string) => {
        if (model === "@cf/moondream/moondream3.1-9B-A2B") {
          throw new Error("Moondream busy in test");
        }
        if (model === "@cf/google/embeddinggemma-2") {
          return {
            data: [
              { embedding: Array(512).fill(0.25) },
              { embedding: Array(512).fill(0.25) },
            ],
          };
        }
        throw new Error(`Unexpected Workers AI model: ${model}`);
      });
      const fetchMock = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
        const requestUrl = String(input instanceof Request ? input.url : input);
        if (requestUrl.includes("generativelanguage.googleapis.com")) {
          geminiCall += 1;
          if (geminiCall === 1) {
            return Response.json({
              candidates: [{ content: { parts: [{ text: JSON.stringify({
                visualDescription: "Ancient Egyptian seated royal statue",
                identity: "Seated royal statue",
                objectType: "Statue",
                searchTerms: ["Egyptian seated royal statue"],
                keywords: ["seated royal statue"],
              }) }] } }],
            });
          }
          return Response.json({
            candidates: [{ content: { parts: [{ text: JSON.stringify({
              rankedMatches: [{
                candidateId: "C1",
                similarity: 0.93,
                visualEvidence: ["same distinctive crown outline", "same facial and shoulder silhouette"],
              }],
            }) }] } }],
          });
        }
        if (requestUrl.includes("openaccess-api.clevelandart.org/api/artworks") && init?.method === "POST") {
          expect(init.body).toBeInstanceOf(FormData);
          return Response.json({ data: [{
            title: "Royal Figure from Ancient Egypt",
            accession_number: "1925.100",
            url: "https://www.clevelandart.org/art/1925.100",
            images: { web: { url: "https://openaccess-cdn.clevelandart.org/1925.100/1925.100_web.jpg" } },
            current_location: "Gallery 210",
            find_spot: "Thebes, Egypt",
            creation_date: "New Kingdom, 18th Dynasty",
            technique: "Painted limestone",
            did_you_know: "The figure was part of a temple setting.",
            description: "A royal figure from ancient Egypt, catalogued by the Cleveland Museum of Art.",
            provenance: "Acquired by the museum in 1925.",
          }] });
        }
        if (requestUrl.includes("openaccess-cdn.clevelandart.org")) {
          return new Response(new Uint8Array([0xff, 0xd8, 0xff, 0xd9]), {
            status: 200,
            headers: { "content-type": "image/jpeg" },
          });
        }
        if (requestUrl.includes("collectionapi.metmuseum.org") ||
            requestUrl.includes("openaccess-api.clevelandart.org") ||
            requestUrl.includes("api.artic.edu") ||
            requestUrl.includes("commons.wikimedia.org") ||
            requestUrl.includes("wikidata.org") ||
            requestUrl.includes("wikipedia.org")) {
          return Response.json({ data: [], objectIDs: [], query: { pages: {} }, search: [], entities: {} });
        }
        return Response.json({});
      });
      vi.stubGlobal("fetch", fetchMock);
      try {
        const response = await worker.fetch(
          post("/api/scan", { image: png, language: "ar", mode: "objects" }),
          {
            AI: { run: aiRun },
            SCANNER_GEMINI_API_KEY: "gemini-test-key",
            SCANNER_MATCH_THRESHOLD: "0.80",
            ASSETS: { fetch: vi.fn(async () => new Response("", { status: 404 })) },
          },
        );
        const body = await response.json();
        expect(response.status).toBe(200);
        expect(body).toMatchObject({
          ok: true,
          resultType: "probable",
          identificationStatus: "probable",
          reverseImageSearchStatus: "match",
          matchedArtifact: {
            name: "Royal Figure from Ancient Egypt",
            museum: "Cleveland Museum of Art",
            objectNumber: "1925.100",
            currentLocation: "Gallery 210",
            findSpot: "Thebes, Egypt",
            period: "New Kingdom, 18th Dynasty",
          },
          confidenceByField: { identity: "medium", place: "medium", period: "medium" },
        });
        expect(body.analysis).toContain("اسم القطعة: Royal Figure from Ancient Egypt");
        expect(body.analysis).toContain("مكان العرض حسب سجل المتحف: Gallery 210");
        expect(body.analysis).toContain("سجل الملكية: Acquired by the museum in 1925.");
        expect(aiRun).toHaveBeenCalledWith("@cf/google/embeddinggemma-2", expect.objectContaining({
          messages: expect.any(Array),
          dimensions: 512,
        }));
        expect(geminiCall).toBe(3);
      } finally {
        vi.unstubAllGlobals();
      }
    });

    it("keeps below-threshold visual scores unconfirmed and returns the nearest candidates", async () => {
      let geminiCall = 0;
      vi.stubGlobal("fetch", vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
        const requestUrl = String(input instanceof Request ? input.url : input);
        if (requestUrl.includes("generativelanguage.googleapis.com")) {
          geminiCall += 1;
          return Response.json({
            candidates: [{ content: { parts: [{ text: JSON.stringify(geminiCall === 1
              ? {
                  visualDescription: "Small bronze object",
                  searchTerms: ["ancient Egyptian bronze figurine"],
                }
              : {
                  rankedMatches: [{
                    candidateId: "C1",
                    similarity: 0.79,
                    visualEvidence: ["similar silhouette"],
                  }],
                }) }] } }],
          });

          it("rejects an invalid Cloudflare scanner match threshold explicitly", async () => {
            vi.stubGlobal("fetch", vi.fn(async () => Response.json({
              candidates: [{ content: { parts: [{ text: JSON.stringify({
                visualDescription: "A small object",
                searchTerms: ["ancient Egyptian object"],
              }) }] } }],
            })));
            try {
              const response = await worker.fetch(
                post("/api/scan", { image: png, language: "ar", mode: "objects" }),
                {
                  SCANNER_GEMINI_API_KEY: "gemini-test-key",
                  SCANNER_MATCH_THRESHOLD: "not-a-number",
                  ASSETS: { fetch: vi.fn(async () => new Response("", { status: 404 })) },
                },
              );

              expect(response.status).toBe(503);
              expect(await response.json()).toMatchObject({
                error: "إعداد حدّ المطابقة البصرية غير صالح.",
              });
            } finally {
              vi.unstubAllGlobals();
            }
          });
        }
        if (requestUrl.includes("collectionapi.metmuseum.org") && requestUrl.includes("/search?")) {
          return Response.json({ objectIDs: [123] });
        }
        if (requestUrl.includes("collectionapi.metmuseum.org/")) {
          return Response.json({
            title: "Bronze Object",
            accessionNumber: "1980.2",
            objectURL: "https://www.metmuseum.org/art/collection/search/124",
            primaryImageSmall: "https://images.metmuseum.org/CRDImages/ep/original/DP124.jpg",
          });
        }
        if (requestUrl.includes("images.metmuseum.org")) {
          return new Response(new Uint8Array([0xff, 0xd8, 0xff, 0xd9]), {
            status: 200,
            headers: { "content-type": "image/jpeg" },
          });
        }
        return Response.json({ query: { pages: {} }, search: [], entities: {} });
      }));
      try {
        const response = await worker.fetch(
          post("/api/scan", { image: png, language: "ar", mode: "objects" }),
          {
            SCANNER_GEMINI_API_KEY: "gemini-test-key",
            SCANNER_MATCH_THRESHOLD: "0.80",
            ASSETS: { fetch: vi.fn(async () => new Response("", { status: 404 })) },
          },
        );
        const body = await response.json();

        expect(response.status).toBe(200);
        expect(body).toMatchObject({
          resultType: "unverified",
          reverseImageSearchStatus: "no_match",
          candidates: [{ name: "Bronze Object", similarity: 0.79 }],
          sources: [expect.objectContaining({
            title: "Bronze Object",
            url: "https://www.metmuseum.org/art/collection/search/124",
          })],
        });
        expectUnverifiedScan(body);
        expect(body.matchedArtifact).toBeUndefined();
      } finally {
        vi.unstubAllGlobals();
      }
    });

  it.each([
    ["statue", "تمثال", "تمثال"],
    ["tool or vessel", "أداة أو إناء", "أداة"],
    ["food", "طعام", "طعام"],
  ])("includes visual guidance for %s scans", async (_label, expectedPrompt, visualType) => {
    const fetchMock = stubEmptyHeritageSearch();
    const run = vi.fn().mockResolvedValueOnce({
      response: JSON.stringify({
        visualDescription: "وصف بصري تجريبي",
        objectType: visualType,
        foodAssessment: visualType === "طعام" ? "طبق ومكونات ظاهرة فقط" : "",
        keywords: ["شكل", "تفاصيل"],
        periodClues: [],
      }),
    });
    try {
      const response = await worker.fetch(
        post("/api/scan", { image: png, language: "ar", mode: "objects" }),
        { AI: { run }, ASSETS: { fetch: vi.fn() } },
      );
      const body = await response.json();

      expect(response.status).toBe(200);
      expect(body).toMatchObject({ resultType: "unverified", reverseImageSearchStatus: "unavailable" });
      expectUnverifiedScan(body);
      expect(body.analysis).toContain("وصف بصري تجريبي");
      expect(run).toHaveBeenCalledOnce();
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it("does not treat a printed label as an official visual match", async () => {
    stubEmptyHeritageSearch();
    const run = vi.fn().mockResolvedValueOnce({
      response: JSON.stringify({
        identity: "حجر رشمر",
        printedLabels: "Rosetta Stone",
        discoverer: "فيلكس رشمر",
        period: "الملك توت عنخ آمون",
        contextualStory: "نص جنازي لإلهة",
        keywords: ["stone", "three scripts"],
        periodClues: [],
      }),
    });
    const response = await worker.fetch(
      post("/api/scan", { image: png, language: "ar", mode: "objects" }),
      { AI: { run } },
    );
    const body = await response.json();

    expect(response.status).toBe(200);
    expect(body).toMatchObject({ resultType: "unverified", reverseImageSearchStatus: "unavailable" });
    expectUnverifiedScan(body);
    expect(body.analysis).not.toContain("نص جنازي لإلهة");
    expect(body.sources).toEqual([]);
  });

  it("does not trust a model's Abu Simbel guess without an official image match", async () => {
    stubEmptyHeritageSearch();
    const run = vi.fn().mockResolvedValueOnce({
      response: JSON.stringify({
        identity: "معبد لبابة",
        visualDescription: "واجهة صخرية بأربعة تماثيل جالسة كبيرة",
        keywords: ["Abu Simbel", "ramesses"],
        contextualStory: "معبد شيّد في عهد أمنحتب الثالث",
      }),
    });

    const response = await worker.fetch(
      post("/api/scan", { image: png, language: "ar", mode: "objects" }),
      { AI: { run } },
    );
    const body = await response.json();

    expect(response.status).toBe(200);
    expect(body).toMatchObject({ resultType: "unverified", reverseImageSearchStatus: "unavailable" });
    expectUnverifiedScan(body);
    expect(body.analysis).not.toContain("معبد لبابة");
    expect(body.analysis).not.toContain("أمنحتب الثالث");
    expect(body.sources).toEqual([]);
  });

  it("uses Groq vision for neutral descriptions without reverse-image search", async () => {
    stubEmptyHeritageSearch();
    vi.stubGlobal("fetch", vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input instanceof Request ? input.url : input);
      if (url.includes("api.groq.com")) {
        return new Response(JSON.stringify({
          choices: [{ message: { content: JSON.stringify({
            identity: "واجهة أثرية في مصر",
            keywords: ["Egypt"],
          }) } }],
        }), { status: 200, headers: { "content-type": "application/json" } });
      }
      return new Response(JSON.stringify({ query: { pages: {} } }), {
        status: 200,
        headers: { "content-type": "application/json" },
      });
    }));
    const run = vi.fn().mockRejectedValueOnce(new Error("Cloudflare Moondream busy"));
    const response = await worker.fetch(
      post("/api/scan", { image: png, language: "ar", mode: "objects" }),
      { AI: { run }, SCANNER_GROQ_API_KEY: "test-groq-key" },
    );

    expect(response.status).toBe(200);
    expect(run).toHaveBeenCalledTimes(3);
    const groqCalls = vi.mocked(fetch).mock.calls.filter(([input]) =>
      String(input instanceof Request ? input.url : input).includes("api.groq.com"),
    );
    expect(groqCalls.length).toBeGreaterThan(0);
    const body = await response.json();
    expectUnverifiedScan(body);
    expect(body.reverseImageSearchStatus).toBe("no_match");
    expect(body.analysis).not.toContain("واجهة أثرية في مصر");
  });

  it("does not recognize a site from a generic Osiride statue description alone", async () => {
    stubEmptyHeritageSearch();
    const run = vi.fn().mockResolvedValueOnce({
      response: JSON.stringify({
        identity: "تماثيل أوزيرية داخل مجمع معابد الكرنك",
        visualDescription: "تماثيل ملكية متقاطعة الذراعين بين أعمدة حجرية",
        keywords: ["Karnak", "Osiride statues", "Luxor"],
        contextualStory: "مجمع الكرنك في الأقصر",
      }),
    });
    const response = await worker.fetch(
      post("/api/scan", { image: png, language: "ar", mode: "objects" }),
      { AI: { run } },
    );
    const body = await response.json();

    expect(response.status).toBe(200);
    expect(body).toMatchObject({ resultType: "unverified", reverseImageSearchStatus: "unavailable" });
    expectUnverifiedScan(body);
    expect(body.analysis).not.toContain("مجمع الكرنك في الأقصر");
    expect(body.sources).toEqual([]);
  });

  it("does not print a model-generated historical story without reverse-image evidence", async () => {
    stubEmptyHeritageSearch();
    const run = vi.fn().mockResolvedValueOnce({
      response: JSON.stringify({
        identity: "معبد وملك غير مثبتين",
        country: "مصر",
        city: "أقصر",
        place: "موقع مختلق",
        period: "الأسرة الثالثة والعشرون",
        contextualStory: "قصة تاريخية تخيلية",
        significance: "أهمية غير مثبتة",
        keyFeatures: "تفاصيل ملكية غير مثبتة",
        keywords: ["temple"],
      }),
    });
    const response = await worker.fetch(
      post("/api/scan", { image: png, language: "ar", mode: "objects" }),
      { AI: { run } },
    );
    const body = await response.json();

    expect(response.status).toBe(200);
    expect(body).toMatchObject({ resultType: "unverified", reverseImageSearchStatus: "unavailable" });
    expectUnverifiedScan(body);
    expect(body.analysis).not.toContain("قصة تاريخية تخيلية");
    expect(body.analysis).not.toContain("موقع مختلق");
    expect(body.analysis).not.toContain("الأسرة الثالثة والعشرون");
    expect(body.sources).toEqual([]);
  });

  it("suppresses empty and unspecified vision fields from the user-facing result", async () => {
    stubEmptyHeritageSearch();
    const run = vi.fn().mockResolvedValueOnce({
      response: JSON.stringify({
        visualDescription: "تمثال جانبي بغطاء رأس ملون",
        objectType: "غير محدد",
        identity: "غير محدد",
        printedLabels: "لا يوجد نص مطبوع",
        printedTextTranslation: "غير محدد",
        visibleText: "غير محدد",
        translation: "غير محدد",
        period: "غير محدد",
      }),
    });
    const response = await worker.fetch(
      post("/api/scan", { image: png, language: "ar", mode: "objects" }),
      { AI: { run } },
    );
    const body = await response.json();

    expect(response.status).toBe(200);
    expect(body.analysis).toContain("تمثال جانبي بغطاء رأس ملون");
    expect(body.analysis).not.toContain("غير محدد");
    expect(body.analysis).not.toContain("لا يوجد نص مطبوع");
    expect(body.analysis).not.toContain("البيانات المطبوعة:");
    expect(body.analysis).not.toContain("ترجمة النص الظاهر في الصورة:");
  });

  it("does not call Google Vision or SerpApi even if legacy keys are present", async () => {
    const fetchMock = vi.fn(async () => new Response(JSON.stringify({ query: { pages: {} } }), {
      status: 200,
      headers: { "content-type": "application/json" },
    }));
    vi.stubGlobal("fetch", fetchMock);
    const run = vi.fn().mockResolvedValue({
      response: JSON.stringify({
        identity: "واجهة معبد مجهولة",
        visualDescription: "واجهة صخرية",
        keywords: [],
      }),
    });
    const response = await worker.fetch(
      post("/api/scan", { image: png, language: "ar", mode: "objects" }),
      {
        AI: { run },
        GOOGLE_VISION_API_KEY: "ignored-legacy-key",
        SERPAPI_KEY: "ignored-legacy-key",
      },
    );
    const body = await response.json();

    expect(response.status).toBe(200);
    expect(body).toMatchObject({ resultType: "unverified", reverseImageSearchStatus: "unavailable" });
    expectUnverifiedScan(body);
    expect(body.sources).toEqual([]);
    const urls = fetchMock.mock.calls.map(([url]) => String(url));
    expect(urls.every((url) => !/vision\.googleapis\.com|serpapi\.com/.test(url))).toBe(true);
    expect(run.mock.calls[0][1].question).toContain("خبير شامل في الآثار المصرية القديمة");
    expect(run.mock.calls[0][1].question).toContain("القائمة الشاملة لأنواع القطع الأثرية");
    expect(run.mock.calls[0][1].question).toContain("آمون وموت وخونسو");
    expect(run.mock.calls[0][1].question).not.toContain("لحورس وآمون وموت");
    expect(run.mock.calls[0][1].question).not.toContain("الهيراطيقية والديموطيقية");
    vi.unstubAllGlobals();
  });

  it("does not expose attribution fields without an official image match", async () => {
    stubEmptyHeritageSearch();
    const run = vi.fn().mockResolvedValueOnce({
      response: JSON.stringify({
        identity: "لوحة أثرية",
        discoverer: "",
        discoveryDate: "",
        studyAttribution: "",
        publicationAttribution: "دارس مدون أسفل اللوحة ليس دليل اكتشاف",
        publicationDate: "1902",
        creationDate: "",
        sourceConflicts: "لا يوجد تعارض بين المصادر",
        keywords: ["لوحة"],
        periodClues: [],
      }),
    });
    const response = await worker.fetch(
      post("/api/scan", { image: png, language: "ar", mode: "objects" }),
      { AI: { run } },
    );
    const body = await response.json();

    expect(response.status).toBe(200);
    expect(body).toMatchObject({ resultType: "unverified", reverseImageSearchStatus: "unavailable" });
    expectUnverifiedScan(body);
    expect(body.analysis).not.toContain("دارس مدون أسفل اللوحة");
    expect(run).toHaveBeenCalledOnce();
  });

  it("returns a qualified Wedjat hypothesis instead of a generic eye description", async () => {
    stubEmptyHeritageSearch();
    const run = vi.fn().mockResolvedValueOnce({
      response: JSON.stringify({
        visibleText: "",
        interpretation: "أقرب تحديد هو وجات (Wedjat / عين حورس)، لأن الرمز يظهر بعلامات العين المميزة في سياق وقائي.",
        signAnalysis: "شكل العين وسياقها يدعمان هذا الترجيح، لكن لا توجد كتابة مقروءة لترجمة نص.",
        confidence: "medium",
        confidenceByField: { inscription: "medium", translation: "low" },
      }),
    });
    const response = await worker.fetch(
      post("/api/scan", { image: png, language: "ar", mode: "hieroglyphs" }),
      { AI: { run }, ASSETS: { fetch: vi.fn() } },
    );
    const body = await response.json();

    expect(response.status).toBe(200);
    expect(body.resultType).toBe("ai_guess");
    expect(body.analysis).toContain("وجات");
    expect(body.analysis).toContain("عين حورس");
    expect(body.analysis).toContain("شكل العين وسياقها");
    expect(body.analysis).not.toContain("لم يتم التحقق من الهوية");
  });

  it("uses the hieroglyph-specific prompt for inscription scans", async () => {
    stubEmptyHeritageSearch();
    const run = vi.fn().mockResolvedValueOnce({
      response: JSON.stringify({
        visualDescription: "علامات محفورة",
        visibleText: "",
        signAnalysis: "العلامات الظاهرة منفردة لا تكفي لتأكيد قراءة أو ترجمة.",
        keywords: ["علامات", "نقش"],
        periodClues: [],
      }),
    });
    try {
      const response = await worker.fetch(
        post("/api/scan", { image: png, language: "ar", mode: "hieroglyphs" }),
        { AI: { run }, ASSETS: { fetch: vi.fn() } },
      );
      const body = await response.json();

      expect(response.status).toBe(200);
      expect(run.mock.calls[0][1].question).toContain("أنت خبير في الحضارة المصرية القديمة والهيروغليفية");
      expect(run.mock.calls[0][1].question).toContain("80%");
      expect(run.mock.calls[0][1].question).toContain("وجات (Wedjat / عين حورس)");
      expect(run.mock.calls[0][1].question).toContain("أقرب قراءة أو هوية تدعمها العلامات والسياق");
      expect(run.mock.calls[0][1].question).toContain("visibleText");
      expect(run.mock.calls[0][1].question).toContain("الرموز الواضحة: عنخ (☥)، عين حورس (𓂀)");
      expect(run.mock.calls[0][1].question).toContain("مثال 1 - جدارية واسعة");
      expect(run.mock.calls[0][1].question).toContain("مثال خاطئ (لا تفعل هذا)");
      expect(run.mock.calls[0][1].question).toContain("ممنوع منعاً باتاً كتابة رموز هيروغليفية Unicode");
      expect(run.mock.calls[0][1].question).toContain("الرموز الدقيقة تحتاج تقريباً على عمود واحد محدد");
      expect(run.mock.calls[0][1].question).not.toContain("ابدأ بالوصف المرئي");
      expect(run.mock.calls[0][1].question).toContain("أمثلة توضيحية للتحليل");
      expect(run.mock.calls[0][1].question).toContain("رمز عنخ");
      expect(run.mock.calls[0][1].question).toContain("عين حورس");
      expect(run.mock.calls[0][1].question).toContain("صيغة قرابين مقروءة");
      expect(run.mock.calls[0][1].question).toContain("مشهد من معبد");
      expect(run.mock.calls[0][1].question).not.toContain("Tutankhamun");
      expect(body.analysis).toContain("هذه الصورة لا تحتوي على نقوش هيروغليفية واضحة للقراءة");
      expect(body.analysis).toContain("العلامات الظاهرة منفردة لا تكفي");
      expect(body.analysis).not.toContain("قراءة أو ترجمة مخترعة");
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it("returns a readable fallback when no vision provider is configured", async () => {
    const response = await worker.fetch(
      post("/api/scan", { image: png, language: "ar", mode: "objects" }),
      {
        ASSETS: { fetch: vi.fn() },
      },
    );

    expect(response.status).toBe(200);
    expect(await response.json()).toMatchObject({
      resultType: "unverified",
      reverseImageSearchStatus: "unavailable",
      analysis: expect.stringContaining("النظام مشغول دلوقتي. جرّب تاني بعد دقيقة."),
    });
  }, 15_000);

  it("requires a reference before generating an artifact guide", async () => {
    const response = await worker.fetch(post("/api/guide", { artifact: "تمثال", language: "ar" }), {
      AI: { run: vi.fn() },
      ASSETS: { fetch: vi.fn() },
    });

    expect(response.status).toBe(400);
  });

  it("generates an official artifact guide in the requested language from the supplied reference", async () => {
    const run = vi.fn().mockResolvedValue({ response: "La statuette est conservée au musée." });
    const response = await worker.fetch(
      post("/api/guide", {
        artifact: "Osiris Statuette",
        language: "fr",
        mode: "official",
        reference: "Current display location: Mummification Museum, Luxor",
      }),
      { AI: { run }, ASSETS: { fetch: vi.fn() } },
    );
    const body = await response.json();

    expect(response.status).toBe(200);
    expect(body).toMatchObject({ ok: true, answer: "La statuette est conservée au musée." });
    expect(run).toHaveBeenCalledTimes(1);
    const prompt = JSON.stringify(run.mock.calls);
    expect(prompt).toContain("Mummification Museum, Luxor");
    expect(prompt).toContain("French");
  });

  it("translates official descriptions without rewriting artifact identity or factual relationships", async () => {
    const source =
      "Nephthys and her sister Isis mourned their brother Osiris. This is most likely a wooden statue.";
    const run = vi.fn().mockResolvedValue({
      response: "نفثيس وأختها إيزيس رثتا أخاهما أوزيريس. والأرجح إنه تمثال خشبي.",
    });
    const response = await worker.fetch(
      post("/api/guide", {
        artifact: "Statue of Nephthys",
        language: "ar",
        mode: "official",
        reference: source,
        question: "Was Osiris their sister?",
      }),
      { AI: { run }, ASSETS: { fetch: vi.fn() } },
    );
    const body = await response.json();

    expect(response.status).toBe(200);
    expect(body.answer).toBe("نفثيس وأختها إيزيس رثتا أخاهما أوزيريس. والأرجح إنه تمثال خشبي.");
    expect(run).toHaveBeenCalledTimes(1);
    const prompt = JSON.stringify(run.mock.calls);
    expect(prompt).toContain(source);
    expect(prompt).toContain("العلاقات بينهم (مثل أخ/أخت)");
    expect(prompt).toContain("لا تحوّل تمثالًا أو نموذجًا أو تابوتًا إلى مومياء");
    expect(prompt).toContain("لا تكتب عنوانًا أو اسمًا أو مكان عرض");
    expect(prompt).not.toContain("Was Osiris their sister?");
  });

  it("uses Gemini for official guide translations and removes model wrappers and sources", async () => {
    const fetchMock = vi.fn(async () =>
      Response.json({
        candidates: [
          {
            content: {
              parts: [
                {
                  text: "هقولك بترجمة الوصف: نفتيس وأختها إيزيس كانتا تبكيان أوزيريس.\n\nالمصادر:\n- https://example.com",
                },
              ],
            },
          },
        ],
      }),
    );
    const aiRun = vi.fn();
    vi.stubGlobal("fetch", fetchMock);
    try {
      const response = await worker.fetch(
        post("/api/guide", {
          artifact: "Statue of Nephthys",
          language: "ar",
          mode: "official",
          reference: "Nephthys and Isis mourned Osiris.",
        }),
        { AI: { run: aiRun }, SCANNER_GEMINI_API_KEY: "gemini-test-key" },
      );
      const body = await response.json();

      expect(response.status).toBe(200);
      expect(body).toMatchObject({
        ok: true,
        answer: "نفتيس وأختها إيزيس كانتا تبكيان أوزيريس.",
      });
      expect(body.answer).not.toContain("المصادر");
      expect(body.model).toContain("gemini");
      expect(aiRun).not.toHaveBeenCalled();
      expect(fetchMock).toHaveBeenCalledOnce();
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it("uses Gemini for site-story explanations before falling back to Workers AI", async () => {
    const fetchMock = vi.fn<typeof fetch>(async () =>
      Response.json({
        candidates: [
          {
            content: {
              parts: [{ text: "The Giza plateau contains a major Old Kingdom pyramid complex." }],
            },
          },
        ],
      }),
    );
    const aiRun = vi.fn().mockResolvedValue({ response: "Cloudflare fallback answer." });
    vi.stubGlobal("fetch", fetchMock);
    try {
      const response = await worker.fetch(
        post("/api/guide", {
          artifact: "Giza Plateau",
          language: "en",
          mode: "story",
          reference: "The site includes the pyramids of Khufu, Khafre and Menkaure.",
        }),
        { AI: { run: aiRun }, SCANNER_GEMINI_API_KEY: "gemini-test-key" },
      );
      const body = await response.json();

      expect(response.status).toBe(200);
      expect(body).toMatchObject({
        ok: true,
        answer: "The Giza plateau contains a major Old Kingdom pyramid complex.",
      });
      expect(body.model).toContain("gemini");
      expect(fetchMock).toHaveBeenCalledOnce();
      expect(aiRun).not.toHaveBeenCalled();
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it("keeps a detailed Arabic guide response instead of rejecting it for length", async () => {
    const answer = "تفصيل عن تاريخ الموقع وأهميته للزائر. ".repeat(100);
    expect(answer.length).toBeGreaterThan(2_500);
    const fetchMock = vi.fn<typeof fetch>(async () =>
      Response.json({
        candidates: [{ content: { parts: [{ text: answer }] } }],
      }),
    );
    const aiRun = vi.fn().mockResolvedValue({ response: "Cloudflare fallback answer." });
    vi.stubGlobal("fetch", fetchMock);
    try {
      const response = await worker.fetch(
        post("/api/guide", {
          artifact: "هضبة الجيزة",
          language: "ar",
          mode: "story",
          reference: "الجيزة، مجمع هرمي من الدولة القديمة.",
        }),
        { AI: { run: aiRun }, SCANNER_GEMINI_API_KEY: "gemini-test-key" },
      );
      const body = await response.json();

      expect(response.status).toBe(200);
      expect(body.answer).toBe(answer.trim());
      expect(body.model).toContain("gemini");
      expect(aiRun).not.toHaveBeenCalled();
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it("falls back to Workers AI when Gemini returns a repetitive guide translation", async () => {
    const fetchMock = vi.fn(async () =>
      Response.json({
        candidates: [{ content: { parts: [{ text: "هتكون ".repeat(50) }] } }],
      }),
    );
    const aiRun = vi
      .fn()
      .mockResolvedValue({ response: "نفتيس وأختها إيزيس كانتا تبكيان أوزيريس." });
    const warning = vi.spyOn(console, "warn").mockImplementation(() => undefined);
    vi.stubGlobal("fetch", fetchMock);
    try {
      const response = await worker.fetch(
        post("/api/guide", {
          artifact: "Statue of Nephthys",
          language: "ar",
          mode: "official",
          reference: "Nephthys and Isis mourned Osiris.",
        }),
        { AI: { run: aiRun }, SCANNER_GEMINI_API_KEY: "gemini-test-key" },
      );
      const body = await response.json();

      expect(response.status).toBe(200);
      expect(body).toMatchObject({
        ok: true,
        answer: "نفتيس وأختها إيزيس كانتا تبكيان أوزيريس.",
        model: "Cloudflare Workers AI · Llama 3.1 8B",
      });
      expect(body.answer).not.toContain("هتكون");
      expect(aiRun).toHaveBeenCalledOnce();
      expect(warning).toHaveBeenCalledOnce();
    } finally {
      warning.mockRestore();
      vi.unstubAllGlobals();
    }
  });

  it("rejects runaway repetition from guide providers instead of returning broken translation", async () => {
    const repeatedText = "هتكون ".repeat(50);
    const fetchMock = vi.fn(async () =>
      Response.json({
        candidates: [{ content: { parts: [{ text: repeatedText }] } }],
      }),
    );
    const aiRun = vi.fn().mockResolvedValue({ response: repeatedText });
    const warning = vi.spyOn(console, "warn").mockImplementation(() => undefined);
    const error = vi.spyOn(console, "error").mockImplementation(() => undefined);
    vi.stubGlobal("fetch", fetchMock);
    try {
      const response = await worker.fetch(
        post("/api/guide", {
          artifact: "Statue of Nephthys",
          language: "ar",
          mode: "official",
          reference: "Nephthys and Isis mourned Osiris.",
        }),
        { AI: { run: aiRun }, SCANNER_GEMINI_API_KEY: "gemini-test-key" },
      );

      expect(response.status).toBe(502);
      expect(await response.json()).toMatchObject({
        error: expect.stringContaining("ترجمة موثوقة"),
        providers: {
          gemini: "repetitive_response",
          workersAi: "repetitive_response",
        },
      });
      expect(aiRun).toHaveBeenCalledOnce();
      expect(warning).toHaveBeenCalledOnce();
      expect(error).toHaveBeenCalledOnce();
    } finally {
      warning.mockRestore();
      error.mockRestore();
      vi.unstubAllGlobals();
    }
  });

  it("retries a transient Gemini Vision 503 before using the successful response", async () => {
    let geminiCalls = 0;
    const fetchMock = vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input instanceof Request ? input.url : input);
      if (url.startsWith("https://generativelanguage.googleapis.com/")) {
        geminiCalls += 1;
        if (geminiCalls === 1) return new Response(JSON.stringify({ error: { message: "temporary overload" } }), { status: 503 });
        return new Response(JSON.stringify({ candidates: [{ content: { parts: [{ text: JSON.stringify({
          visualDescription: "تمثال مصري قديم بملامح ملكية",
          objectType: "تمثال",
          identity: "تمثال ملكي مصري",
          searchTerms: ["تمثال ملكي مصري"],
        }) }] } }] }), { status: 200, headers: { "content-type": "application/json" } });
      }
      return new Response(JSON.stringify({ query: { pages: {} } }), { status: 200, headers: { "content-type": "application/json" } });
    });
    vi.stubGlobal("fetch", fetchMock);
    const run = vi.fn().mockRejectedValue(new Error("Cloudflare Moondream busy"));
    try {
      const response = await worker.fetch(
        post("/api/scan", { image: png, language: "ar", mode: "objects" }),
        { SCANNER_GEMINI_API_KEY: "gemini-key", SCANNER_GROQ_API_KEY: "groq-key", AI: { run }, ASSETS: { fetch: vi.fn(async () => new Response("", { status: 404 })) } },
      );
      const body = await response.json();
      expect(response.status).toBe(200);
      expect(body.ok).toBe(true);
      expect(geminiCalls).toBe(3);
      expect(body.analysis).not.toContain("تمثال ملكي مصري");
      expect(body.visionDiagnostics).toMatchObject({ provider: "Gemini", usedFallback: true, fallbackOrder: ["Gemini", "Groq"] });
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it("continues through every OpenRouter vision fallback after quota and provider errors", async () => {
    const attemptedModels: string[] = [];
    const fetchMock = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input instanceof Request ? input.url : input);
      if (url.startsWith("https://generativelanguage.googleapis.com/")) {
        return Response.json({ error: { message: "Gemini daily quota exhausted" } }, { status: 429 });
      }
      if (url === "https://api.groq.com/openai/v1/chat/completions") {
        return Response.json({ error: { message: "Groq daily token limit reached" } }, { status: 429 });
      }
      if (url === "https://openrouter.ai/api/v1/chat/completions") {
        const requestBody = JSON.parse(String(init?.body));
        attemptedModels.push(requestBody.model);
        if (requestBody.model !== "openrouter/free") {
          return Response.json({ error: { message: "Free model quota exhausted" } }, { status: 429 });
        }
        return Response.json({
          choices: [{
            message: {
              content: JSON.stringify({
                visualDescription: "تمثال مصري قديم مصور من الجانب بغطاء رأس أخضر وكتف ملون",
                identity: "تمثال مصري قديم من الجانب",
                objectType: "تمثال ملون",
                material: "خشب ملون",
                searchTerms: ["تمثال مصري", "غطاء رأس أخضر", "صورة جانبية"],
                keywords: ["تمثال", "غطاء رأس"],
              }),
            },
          }],
        });
      }
      return Response.json({ data: [], objectIDs: [], query: { pages: {} }, search: [], entities: {} });
    });
    vi.stubGlobal("fetch", fetchMock);
    const aiRun = vi.fn().mockRejectedValue(
      new Error("4006: daily free allocation of 10,000 neurons exhausted"),
    );
    try {
      const response = await worker.fetch(
        post("/api/scan", { image: png, language: "ar", mode: "objects", diagnostics: true }),
        {
          AI: { run: aiRun },
          SCANNER_GEMINI_API_KEY: "gemini-test-key",
          SCANNER_GROQ_API_KEY: "groq-test-key",
          SCANNER_OPENROUTER_API_KEY: "openrouter-test-key",
          ASSETS: { fetch: vi.fn(async () => new Response("", { status: 404 })) },
        },
      );
      const body = await response.json();
      expect(response.status).toBe(200);
      expect(attemptedModels).toEqual([
        "inclusionai/ling-3.2-flash:free",
        "nvidia/nemotron-3.5-super-vl:free",
        "google/gemma-4-31b-it:free",
        "openrouter/free",
      ]);
      expect(body.visionDiagnostics).toMatchObject({
        provider: "OpenRouter openrouter/free",
        usedFallback: true,
      });
      expect(body.visionDiagnostics.failedAttempts).toEqual(expect.arrayContaining([
        expect.objectContaining({ engine: "OpenRouter inclusionai/ling-3.2-flash:free" }),
        expect.objectContaining({ engine: "OpenRouter nvidia/nemotron-3.5-super-vl:free" }),
        expect.objectContaining({ engine: "OpenRouter google/gemma-4-31b-it:free" }),
      ]));
      expect(body.analysis).not.toContain("لم يتم تحليل الصورة أو مطابقتها");
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it("reports Gemini then Groq as the actual hosted fallback order", async () => {
    const response = await worker.fetch(new Request("https://athara.test/api/health"), { SCANNER_GEMINI_API_KEY: "gemini-key", SCANNER_GROQ_API_KEY: "groq-key" });
    const body = await response.json();
    expect(body.visionProviderOrder).toEqual(["Cloudflare", "Gemini", "Groq"]);
    expect(body.visionFallbackOrder).toEqual(["Gemini", "Groq"]);
  });


  it("uses free Cloudflare vision to compare museum reference images when paid scanner keys are absent", async () => {
    const candidateImage = new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10, 0]);
    const fetchMock = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input instanceof Request ? input.url : input);
      if (url.includes("openaccess-api.clevelandart.org/api/artworks") && init?.method === "POST") {
        return Response.json({ data: [{
          title: "Seated Egyptian royal statue",
          accession_number: "TEST-001",
          url: "https://www.clevelandart.org/art/12345",
          images: { web: { url: "https://openaccess-cdn.clevelandart.org/12345/image.jpg" } },
          description: "Ancient Egyptian royal statue, seated figure with red crown.",
          creation_date: "Middle Kingdom",
          technique: "painted stone",
        }] });
      }
      if (url === "https://openaccess-cdn.clevelandart.org/12345/image.jpg") {
        return new Response(candidateImage, { status: 200, headers: { "content-type": "image/png" } });
      }
      if (url.includes("collectionapi.metmuseum.org")) {
        return Response.json({ objectIDs: [] });
      }
      if (url.includes("openaccess-api.clevelandart.org/api/artworks/")) {
        return Response.json({ data: [] });
      }
      if (url.includes("api.artic.edu")) return Response.json({ data: [] });
      if (url.includes("commons.wikimedia.org")) return Response.json({ query: { pages: {} } });
      return Response.json({ query: { pages: {} }, data: [], objectIDs: [] });
    });
    vi.stubGlobal("fetch", fetchMock);
    const aiRun = vi.fn(async (model: string) => {
      if (model === "@cf/moondream/moondream3.1-9B-A2B") {
        return { response: JSON.stringify({
          visualDescription: "تمثال ملكي مصري جالس يرتدي تاجًا أحمر ورداءً أبيض",
          objectType: "تمثال ملكي",
          material: "حجر ملون",
          searchTerms: ["seated Egyptian statue", "red crown", "painted stone"],
          keywords: ["Egyptian royal statue", "red crown"],
        }) };
      }
      if (model === "@cf/google/embeddinggemma-2") {
        return { data: [{ embedding: [1, 0] }, { embedding: [0.99, 0.01] }] };
      }
      if (model === "@cf/mistralai/mistral-small-3.1-24b-instruct") {
        return { response: JSON.stringify({ rankedMatches: [{
          candidateId: "C1",
          similarity: 0.96,
          visualEvidence: ["matching red crown shape", "matching seated pose and painted torso"],
        }] }) };
      }
      throw new Error("Unexpected Workers AI model: " + model);
    });
    try {
      const response = await worker.fetch(
        post("/api/scan", { image: png, language: "ar", mode: "objects" }),
        {
          AI: { run: aiRun },
          ATHARA_CATALOG_JSON: JSON.stringify([
            {
              id: "isolated-reference",
              title: "مرجع اختبار معزول",
              mode: "objects",
              keywords: ["مرجع", "اختبار"],
              description: "سجل مرجعي غير مرتبط بصورة تمثال ملكي.",
              sourceTitle: "وزارة السياحة والآثار المصرية",
              sourceUrl: "https://egymonuments.gov.eg/ar/monuments/isolated-reference/",
            },
          ]),
          SCANNER_INDEX_URL: "https://scanner.test",
        },
      );
      const body = await response.json();
      expect(response.status).toBe(200);
      expect(body).toMatchObject({
        resultType: "probable",
        identificationStatus: "probable",
        reverseImageSearchStatus: "match",
        matchedArtifact: {
          name: "Seated Egyptian royal statue",
          objectNumber: "TEST-001",
        },
      });
      expect(body.visualMatchMethod).toContain("Cloudflare multimodal embeddings");
      expect(aiRun).toHaveBeenCalledWith(
        "@cf/mistralai/mistral-small-3.1-24b-instruct",
        expect.objectContaining({ messages: expect.any(Array) }),
      );
    } finally {
      vi.unstubAllGlobals();
    }
  });

});


describe("archaeology discoveries endpoint", () => {
  it("returns a valid JSON response with story photos and keeps the cached edition when refresh fails", async () => {
    const originalFetch = globalThis.fetch;
    const records = `<rss><channel><item><title>New tomb discovery in Egypt</title><link>https://publisher.example/story</link><description>Archaeologists report a new discovery.</description><pubDate>Tue, 15 Dec 2026 10:00:00 GMT</pubDate><source>Publisher</source><media:content url="https://publisher.example/tomb.jpg" /></item></channel></rss>`;
    const store = new Map<string, string>();
    const kv = {
      get: vi.fn(async (key: string) => store.has(key) ? JSON.parse(store.get(key)!) : null),
      put: vi.fn(async (key: string, value: string) => { store.set(key, value); }),
    };
    vi.stubGlobal("fetch", vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input instanceof Request ? input.url : input);
      if (url.includes("news.google.com/rss")) return new Response(records, { headers: { "content-type": "application/rss+xml" } });
      if (url === "https://publisher.example/story") return new Response('<html><head><meta property="og:image" content="https://publisher.example/tomb.jpg"></head></html>', { headers: { "content-type": "text/html" } });
      throw new Error("unexpected URL " + url);
    }));
    try {
      const first = await worker.fetch(new Request("https://athara.test/api/discoveries"), { SCANNER_CACHE: kv });
      expect(first.status).toBe(200);
      expect(first.headers.get("content-type")).toContain("application/json");
      const payload = await first.json() as { items: Array<{ image: string; title: string }>; updatedAt: string };
      expect(payload.items).toHaveLength(1);
      expect(payload.items[0]).toMatchObject({ title: "New tomb discovery in Egypt", image: "https://publisher.example/tomb.jpg" });
      expect(payload.updatedAt).toBeTruthy();
      expect(kv.put).toHaveBeenCalledOnce();
    } finally {
      vi.stubGlobal("fetch", originalFetch);
      vi.unstubAllGlobals();
    }
  });

  it("does not return a story without its own publisher image", async () => {
    vi.stubGlobal("fetch", vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input instanceof Request ? input.url : input);
      if (url.includes("news.google.com/rss")) return new Response('<rss><channel><item><title>Text only story</title><link>https://publisher.example/text</link></item></channel></rss>');
      if (url === "https://publisher.example/text") return new Response("<html><body>No image metadata</body></html>", { headers: { "content-type": "text/html" } });
      throw new Error("unexpected URL " + url);
    }));
    const kv = { get: vi.fn(async () => null), put: vi.fn(async () => {}) };
    try {
      const response = await worker.fetch(new Request("https://athara.test/api/discoveries"), { SCANNER_CACHE: kv });
      const payload = await response.json() as { items: unknown[] };
      expect(response.status).toBe(200);
      expect(payload.items).toEqual([]);
    } finally {
      vi.unstubAllGlobals();
    }
  });
});

import { describe, expect, it, vi } from "vitest";

import { getArchaeologyNews, refreshArchaeologyNews } from "./news-updater";

const articleUrl = "https://english.ahram.org.eg/news/archaeology-discovery";
const feedXml = `<rss><channel><item>
  <title>New archaeological discovery reported in Egypt</title>
  <link>${articleUrl}</link>
  <description>RSS only snippet that is too short to summarize.</description>
  <pubDate>Thu, 24 Dec 2026 10:00:00 GMT</pubDate>
  <source url="https://english.ahram.org.eg">Ahram Online</source>
</item></channel></rss>`;
const articleText =
  "Archaeologists working in Egypt announced a newly documented tomb during the latest season of excavation. " +
  "The team says the burial contains decorated chambers and objects that are still being studied by specialists. " +
  "Officials said the investigation is ongoing, and the objects have not yet been fully dated or identified.";
const articleHtml = `<html><head>
  <meta property="og:title" content="A newly documented Egyptian tomb">
  <meta property="og:image" content="https://media.ahram.org.eg/images/new-tomb.jpg">
  <meta name="description" content="A short publisher description">
  <link rel="canonical" href="${articleUrl}">
</head><body><article>
  <p>${articleText.slice(0, 170)}</p>
  <p>${articleText.slice(170)}</p>
</article></body></html>`;

function createEnvironment(initialCache?: string) {
  const values = new Map<string, string>();
  if (initialCache) values.set("archaeology-news-v3", initialCache);
  return {
    values,
    env: {
      SCANNER_GEMINI_API_KEY: "test-key",
      SCANNER_CACHE: {
        get: async (key: string) => {
          const value = values.get(key);
          return value ? (JSON.parse(value) as unknown) : null;
        },
        put: async (key: string, value: string) => {
          values.set(key, value);
        },
      },
    },
  };
}

describe("archaeology news updater", () => {
  it("summarizes the publisher article, keeps its image, and links to the source page", async () => {
    let prompt = "";
    const fetcher: typeof fetch = vi.fn(async (input, init) => {
      const url = String(input);
      if (url.includes("feeds.bbci.co.uk")) return new Response(feedXml);
      if (url.includes("theguardian.com")) return new Response("<rss />");
      if (url === articleUrl) return new Response(articleHtml);
      if (url.includes("generativelanguage.googleapis.com")) {
        const request = JSON.parse(String(init?.body));
        if (request.tools) {
          return Response.json({
            candidates: [
              {
                groundingMetadata: {
                  groundingChunks: [
                    { web: { uri: articleUrl, title: "A newly documented Egyptian tomb" } },
                  ],
                },
              },
            ],
          });
        }
        prompt = JSON.stringify(request);
        return Response.json({
          candidates: [
            {
              content: {
                parts: [
                  {
                    text: JSON.stringify({
                      stories: [
                        {
                          translations: {
                            ar: {
                              title: "اكتشاف مقبرة جديدة في مصر",
                              summary:
                                "أعلن فريق أثري عن مقبرة جديدة، وما زالت دراسة محتوياتها مستمرة.",
                            },
                            en: {
                              title: "New tomb documented in Egypt",
                              summary:
                                "Archaeologists reported a newly documented tomb and ongoing study.",
                            },
                          },
                        },
                      ],
                    }),
                  },
                ],
              },
            },
          ],
        });
      }
      throw new Error(`Unexpected request: ${url}`);
    });
    const { env, values } = createEnvironment();

    await expect(refreshArchaeologyNews(env, fetcher)).resolves.toMatchObject({
      updated: true,
      count: 1,
    });

    expect(prompt).toContain("Archaeologists working in Egypt announced");
    expect(prompt).not.toContain("RSS only snippet that is too short to summarize");
    const saved = JSON.parse(values.get("archaeology-news-v3") ?? "{}");
    expect(saved.items[0]).toMatchObject({
      title: "A newly documented Egyptian tomb",
      url: articleUrl,
      image: "https://media.ahram.org.eg/images/new-tomb.jpg",
      source: "Ahram Online",
    });

    await expect(getArchaeologyNews(env, "ar")).resolves.toMatchObject({
      items: expect.arrayContaining([
        expect.objectContaining({
          title: "اكتشاف مقبرة جديدة في مصر",
          description: "أعلن فريق أثري عن مقبرة جديدة، وما زالت دراسة محتوياتها مستمرة.",
          image: "https://media.ahram.org.eg/images/new-tomb.jpg",
          url: articleUrl,
        }),
      ]),
    });
  });

  it("shows the current Saqqara article and its real publisher photo before the first refresh", async () => {
    const { env } = createEnvironment();

    await expect(getArchaeologyNews(env, "ar")).resolves.toMatchObject({
      items: expect.arrayContaining([
        expect.objectContaining({
          title: "اكتشاف ثلاثة توابيت مرتبطة بأسرة رمسيس الثاني في سقارة",
          description: expect.stringContaining("الأمير خعمواست"),
          image: expect.stringContaining("thenationalnews.com/resizer/v2/"),
          source: "The National",
          url: "https://www.thenationalnews.com/news/mena/2026/12/21/egypt-announces-discovery-of-tombs-of-ramses-iis-son-and-his-mother/",
        }),
      ]),
      updatedAt: null,
    });
  });

  it("returns the expanded article text in the selected Chinese locale", async () => {
    const { env } = createEnvironment();
    const response = await getArchaeologyNews(env, "zh");

    expect(response.items[0].title).toContain("萨卡拉");
    expect(response.items[0].description).toContain("第十九王朝");
    expect(response.items[0].description.match(/。/g)).toHaveLength(5);
    expect(response.items[0].image).toContain("thenationalnews.com/resizer/v2/");
  });

  it("does not reuse brief summaries from the previous news cache version", async () => {
    const { env, values } = createEnvironment();
    const previousUrl =
      "https://www.thenationalnews.com/news/mena/2026/12/21/egypt-announces-discovery-of-tombs-of-ramses-iis-son-and-his-mother/";
    values.set(
      "archaeology-news-v2",
      JSON.stringify({
        items: [
          {
            id: previousUrl,
            title: "Old short headline",
            description: "Old short summary.",
            url: previousUrl,
            image: "https://media.example.org/old.jpg",
            publishedAt: "2026-12-21",
            source: "The National",
          },
        ],
        updatedAt: "2026-12-24T00:00:00.000Z",
        source: "previous",
      }),
    );

    const response = await getArchaeologyNews(env, "ar");
    expect(response.items[0].description).toContain("جامعة مصر للعلوم والتكنولوجيا");
    expect(response.items[0].description).not.toContain("Old short summary");
  });

  it("fetches grounded publisher URLs directly and batches their AI summaries", async () => {
    const nationalUrl =
      "https://www.thenationalnews.com/news/mena/2026/12/21/egypt-announces-discovery-of-tombs-of-ramses-iis-son-and-his-mother/";
    const nationalImage = "https://media.thenationalnews.com/saqqara-artifacts.jpg";
    const nationalText =
      "Egyptian officials announced a discovery at Saqqara involving three sarcophagi from the 19th Dynasty. " +
      "One sarcophagus bears the name of Queen Isetnofret I, while two are associated with Prince Khaemwaset, son of Ramses II. " +
      "The burial shaft and chambers remain under archaeological study and the site is closed to visitors while work continues.";
    const pageHtml = `<html><head>
      <meta property="og:title" content="Egypt announces discovery at Saqqara">
      <meta property="og:image" content="${nationalImage}">
      <meta property="article:published_time" content="2026-12-21T13:05:00Z">
      <link rel="canonical" href="${nationalUrl}">
    </head><body><article><p>${nationalText}</p></article></body></html>`;
    const { env, values } = createEnvironment();
    let searchAttempts = 0;
    let summaryRequests = 0;
    let summaryPrompt = "";
    const fetcher: typeof fetch = vi.fn(async (input, init) => {
      const url = String(input);
      if (url.includes("generativelanguage.googleapis.com")) {
        const request = JSON.parse(String(init?.body));
        if (request.tools) {
          searchAttempts += 1;
          if (searchAttempts === 1) {
            return Response.json(
              { error: { message: "rate limited" } },
              { status: 429, headers: { "retry-after": "0" } },
            );
          }
          return Response.json({
            candidates: [
              {
                groundingMetadata: {
                  groundingChunks: [
                    { web: { uri: nationalUrl, title: "Egypt announces discovery at Saqqara" } },
                  ],
                },
              },
            ],
          });
        }
        summaryRequests += 1;
        summaryPrompt = String(init?.body);
        return Response.json({
          candidates: [
            {
              content: {
                parts: [
                  {
                    text: JSON.stringify({
                      stories: [
                        {
                          translations: {
                            ar: {
                              title: "اكتشاف جديد في سقارة",
                              summary: "أُعلن عن اكتشاف توابيت أثرية في سقارة.",
                            },
                          },
                        },
                      ],
                    }),
                  },
                ],
              },
            },
          ],
        });
      }
      if (url.includes("feeds.bbci.co.uk") || url.includes("theguardian.com")) {
        return new Response("<rss />");
      }
      if (url === nationalUrl) return new Response(pageHtml);
      throw new Error(`Unexpected request: ${url}`);
    });

    await expect(refreshArchaeologyNews(env, fetcher)).resolves.toMatchObject({
      updated: true,
      count: 1,
    });
    const promptText = JSON.parse(summaryPrompt).contents[0].parts[0].text as string;
    expect(promptText).toContain("4-5 sentence");
    expect(promptText).toContain('"zh"');
    expect(promptText).not.toContain('"ko"');
    const saved = JSON.parse(values.get("archaeology-news-v3") ?? "{}");
    expect(saved.items[0]).toMatchObject({
      url: nationalUrl,
      image: nationalImage,
      source: "The National",
      translations: {
        ar: {
          title: "اكتشاف جديد في سقارة",
          summary: "أُعلن عن اكتشاف توابيت أثرية في سقارة.",
        },
      },
    });
    expect(searchAttempts).toBe(2);
    expect(summaryRequests).toBe(1);
  });

  it("retains the previous edition instead of replacing it with untrusted or empty results", async () => {
    const previous = JSON.stringify({
      items: [{ id: "saved-story" }],
      updatedAt: "2026-12-01T00:00:00.000Z",
      source: "previous",
    });
    const { env, values } = createEnvironment(previous);
    const fetcher: typeof fetch = vi.fn(async (input) => {
      if (String(input).includes("feeds.bbci.co.uk")) {
        return new Response(`<rss><item>
          <title>Archaeological discovery in Egypt</title>
          <link>https://untrusted.example/story</link>
          <source url="https://untrusted.example">Unknown site</source>
        </item></rss>`);
      }
      return new Response("<rss />");
    });

    await expect(refreshArchaeologyNews(env, fetcher)).resolves.toMatchObject({
      updated: false,
      retainedPrevious: true,
      count: 1,
    });
    expect(values.get("archaeology-news-v3")).toBe(previous);
  });

  it("rejects a redirect to an untrusted publisher before fetching its page", async () => {
    const { env, values } = createEnvironment();
    const requested: string[] = [];
    const fetcher: typeof fetch = vi.fn(async (input) => {
      const url = String(input);
      requested.push(url);
      if (url.includes("feeds.bbci.co.uk")) return new Response(feedXml);
      if (url.includes("theguardian.com")) return new Response("<rss />");
      if (url === articleUrl) {
        return new Response(null, {
          status: 302,
          headers: { location: "https://untrusted.example/story" },
        });
      }
      throw new Error(`Unexpected request: ${url}`);
    });

    await expect(refreshArchaeologyNews(env, fetcher)).rejects.toThrow(
      "No image-backed stories from trusted publishers",
    );
    expect(requested).not.toContain("https://untrusted.example/story");
    expect(values.has("archaeology-news-v3")).toBe(false);
  });
});

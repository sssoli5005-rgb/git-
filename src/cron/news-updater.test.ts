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
  if (initialCache) values.set("archaeology-news-v2", initialCache);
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
      if (url.includes("NewsRSS.aspx")) return new Response(feedXml);
      if (url.includes("news.google.com")) return new Response("<rss />");
      if (url === articleUrl) return new Response(articleHtml);
      if (url.includes("generativelanguage.googleapis.com")) {
        prompt = String(init?.body);
        return Response.json({
          candidates: [
            {
              content: {
                parts: [
                  {
                    text: JSON.stringify({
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
    const saved = JSON.parse(values.get("archaeology-news-v2") ?? "{}");
    expect(saved.items[0]).toMatchObject({
      title: "A newly documented Egyptian tomb",
      url: articleUrl,
      image: "https://media.ahram.org.eg/images/new-tomb.jpg",
      source: "Ahram Online",
    });

    await expect(getArchaeologyNews(env, "ar")).resolves.toMatchObject({
      items: [
        {
          title: "اكتشاف مقبرة جديدة في مصر",
          description: "أعلن فريق أثري عن مقبرة جديدة، وما زالت دراسة محتوياتها مستمرة.",
          image: "https://media.ahram.org.eg/images/new-tomb.jpg",
          url: articleUrl,
        },
      ],
    });
  });

  it("retains the previous edition instead of replacing it with untrusted or empty results", async () => {
    const previous = JSON.stringify({
      items: [{ id: "saved-story" }],
      updatedAt: "2026-12-01T00:00:00.000Z",
      source: "previous",
    });
    const { env, values } = createEnvironment(previous);
    const fetcher: typeof fetch = vi.fn(async (input) => {
      if (String(input).includes("NewsRSS.aspx")) {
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
    expect(values.get("archaeology-news-v2")).toBe(previous);
  });

  it("rejects a redirect to an untrusted publisher before fetching its page", async () => {
    const { env, values } = createEnvironment();
    const requested: string[] = [];
    const fetcher: typeof fetch = vi.fn(async (input) => {
      const url = String(input);
      requested.push(url);
      if (url.includes("NewsRSS.aspx")) return new Response(feedXml);
      if (url.includes("news.google.com")) return new Response("<rss />");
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
    expect(values.has("archaeology-news-v2")).toBe(false);
  });
});

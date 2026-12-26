import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { LanguageProvider } from "@/i18n/language";
import { GIFT_CATALOG } from "@/data/gift-catalog";
import { HeritageExperiences } from "./heritage-experiences";

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("HeritageExperiences map categories", () => {
  it("shows the new tourist cards and keeps the map accessible", () => {
    render(
      <LanguageProvider>
        <HeritageExperiences />
      </LanguageProvider>,
    );
    expect(screen.getByRole("button", { name: /دليل أسعار الهدايا/ })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /الاكتشافات الأثرية/ })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /خريطة مصر القديمة/ })).toBeInTheDocument();
  });

  it("adds live visual illustrations to the visitor rules", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => Response.json({ items: [], updatedAt: "" })));
    render(
      <LanguageProvider>
        <HeritageExperiences />
      </LanguageProvider>,
    );
    fireEvent.click(screen.getByRole("button", { name: /الاكتشافات الأثرية/ }));
    fireEvent.click(screen.getByRole("tab", { name: "اعرف القواعد قبل زيارتك" }));

    const images = await screen.findAllByRole("img");
    expect(images).toHaveLength(3);
    expect(images[0]).toHaveAttribute("src", expect.stringContaining("egymonuments.gov.eg"));
    expect(images[1]).toHaveAttribute("src", expect.stringContaining("Pyramids_of_Giza"));
    expect(images[2]).toHaveAttribute("src", expect.stringContaining("Egyptian_Museum_Cairo_statue"));
  });

  it("renders catalog souvenirs with Egyptian-pound and live-dollar price ranges", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async (input: RequestInfo | URL) =>
        String(input).startsWith("/api/gifts")
          ? Response.json({ gifts: [], exchangeRates: { USD: 1 / 53.88 } })
          : Response.json({
              rates: { USD: 0.03 },
              time_last_update_utc: "2026-12-25",
            }),
      ),
    );
    render(
      <LanguageProvider>
        <HeritageExperiences />
      </LanguageProvider>,
    );
    fireEvent.click(screen.getByRole("button", { name: /دليل أسعار الهدايا/ }));
    expect(screen.getByRole("heading", { name: "مجسم أبو الهول والأهرامات الصغير" })).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "بردية فرعون وقط والأهرامات" })).toBeInTheDocument();
    expect(screen.getAllByText(/EGP/).length).toBeGreaterThanOrEqual(6);
    await waitFor(() => {
      expect(screen.getAllByText(/USD|US\$|\$/i).length).toBeGreaterThan(6);
      expect(document.querySelectorAll(".athara-souvenir-card img")).toHaveLength(
        GIFT_CATALOG.length,
      );
      const miniCard = screen.getByRole("heading", { name: "مجسم أبو الهول والأهرامات الصغير" }).closest("article");
      expect(miniCard?.textContent).toMatch(/(?:250|٢٥٠)/u);
      expect(miniCard?.textContent).toMatch(/(?:290|٢٩٠)/u);
      expect(miniCard?.textContent).toContain("EGP");
      expect(miniCard?.textContent).toMatch(/(?:4|٤)[.,٫](?:64|٦٤)/u);
      expect(miniCard?.textContent).toMatch(/(?:5|٥)[.,٫](?:38|٣٨)/u);
    });
  });

  it("shows EGP ranges, converts card prices to the selected currency, and keeps an image fallback", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () =>
        Response.json({
          gifts: [],
          exchangeRates: { USD: 1 / 53.88, CNY: 0.12 },
          updatedAt: "2026-12-24T00:00:00Z",
          rateUpdatedAt: "2026-12-24T00:00:00Z",
        }),
      ),
    );
    render(
      <LanguageProvider>
        <HeritageExperiences />
      </LanguageProvider>,
    );
    fireEvent.click(screen.getByRole("button", { name: /دليل أسعار الهدايا/ }));
    const currencySelect = screen.getByLabelText("اعرض السعر بعملة");
    expect(currencySelect).toBeInTheDocument();
    expect(screen.queryByLabelText("السعر الذي عرضه البائع بالجنيه المصري")).not.toBeInTheDocument();
    expect(screen.queryByText("القيمة التقريبية")).not.toBeInTheDocument();
    expect(screen.queryByText(/سعر الصرف التقريبي/)).not.toBeInTheDocument();
    expect(screen.queryByText(/تعذر تحديث سعر الصرف الآن/)).not.toBeInTheDocument();
    expect(screen.getAllByText(/EGP/).length).toBeGreaterThanOrEqual(6);
    fireEvent.change(currencySelect, { target: { value: "CNY" } });
    await waitFor(() => {
      expect(screen.getAllByText(/¥|CNY|CN¥|جنيه صيني/i).length).toBeGreaterThanOrEqual(6);
    });
    expect(screen.queryByText(/مصدر الصورة/)).not.toBeInTheDocument();
    expect(screen.queryByText(/نصيحة للمساومة/)).not.toBeInTheDocument();

    const firstImage = screen.getByRole("img", { name: "مجسم أبو الهول والأهرامات الصغير" });
    fireEvent.error(firstImage);
    expect(firstImage).toHaveAttribute("src", "https://bazzarka.com/wp-content/uploads/2026/05/name-47-300x300.jpg");
  });

  it("shows a discovery article, its image and summary before the source link", async () => {
    const story = {
      id: "new-discovery",
      title: "اكتشاف مقبرة جديدة",
      description:
        "أعلنت بعثة أثرية اكتشاف مقبرة جديدة في سقارة. تضم المقبرة غرفًا ومقتنيات ما زالت قيد الدراسة. يعمل الباحثون على تحديد تاريخ القطع ووظيفتها. والموقع مغلق أمام الزوار حتى انتهاء أعمال التوثيق.",
      image: "https://media.example.org/discovery.jpg",
      source: "Ahram Online",
      publishedAt: "24 ديسمبر 2026",
      url: "https://english.ahram.org.eg/news/discovery",
    };
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => Response.json({ items: [story], updatedAt: "2026-12-24T00:00:00Z" })),
    );
    render(
      <LanguageProvider>
        <HeritageExperiences />
      </LanguageProvider>,
    );

    fireEvent.click(screen.getByRole("button", { name: /الاكتشافات الأثرية/ }));

    expect(await screen.findByRole("heading", { name: story.title })).toBeInTheDocument();
    expect(screen.getByText(story.description)).toBeInTheDocument();
    expect(screen.getByRole("img", { name: story.title })).toHaveAttribute("src", story.image);
    expect(screen.getByRole("link", { name: /اقرأ الخبر الأصلي/ })).toHaveAttribute(
      "href",
      story.url,
    );
    expect(screen.queryByRole("link", { name: /Ministry.*News/ })).not.toBeInTheDocument();
  });

  it("restores all 14 sites when the map is reopened after filtering", () => {
    const { container } = render(
      <LanguageProvider>
        <HeritageExperiences />
      </LanguageProvider>,
    );

    const mapCard = screen.getByRole("button", { name: /خريطة مصر القديمة/ });
    fireEvent.click(mapCard);
    fireEvent.change(screen.getByRole("combobox"), {
      target: { value: "latePeriods" },
    });
    expect(container.querySelectorAll(".athara-illustrated-map-pin")).toHaveLength(3);

    fireEvent.click(screen.getByRole("button", { name: "إغلاق" }));
    fireEvent.click(mapCard);

    expect(container.querySelectorAll(".athara-illustrated-map-pin")).toHaveLength(14);
    expect(screen.getByRole("combobox")).toHaveValue("all");
    expect(
      screen.getByRole("button", { name: "اشرح لي الموقع بالذكاء الاصطناعي" }),
    ).toBeInTheDocument();

    const position = (siteId: string) => {
      const marker = container.querySelector<HTMLButtonElement>(`[data-site-id="${siteId}"]`);
      expect(marker).not.toBeNull();
      return Number.parseFloat(marker?.style.top || "0");
    };

    expect(position("giza")).toBeLessThan(position("hawara"));
    expect(position("hawara")).toBeLessThan(position("amarna"));
    expect(position("amarna")).toBeLessThan(position("abydos"));
    expect(position("abydos")).toBeLessThan(position("edfu"));
    expect(position("edfu")).toBeLessThan(position("philae"));
    expect(position("philae")).toBeLessThan(position("abu-simbel"));

    const coordinates = (siteId: string) => {
      const marker = container.querySelector<HTMLButtonElement>(`[data-site-id="${siteId}"]`);
      expect(marker).not.toBeNull();
      return {
        left: Number.parseFloat(marker?.style.left || "0"),
        top: Number.parseFloat(marker?.style.top || "0"),
      };
    };

    expect(coordinates("amarna")).toEqual({ left: 54, top: 42 });
    expect(coordinates("abydos")).toEqual({ left: 67, top: 48 });
    expect(coordinates("philae")).toEqual({ left: 64, top: 79 });
  });

  it("keeps Abu Simbel's category and number consistent between filters and site list", () => {
    render(
      <LanguageProvider>
        <HeritageExperiences />
      </LanguageProvider>,
    );

    fireEvent.click(screen.getByRole("button", { name: /خريطة مصر القديمة/ }));

    const siteList = screen.getByRole("navigation", { name: "اختَر موقعًا تاريخيًا" });
    const abuSimbel = within(siteList).getByRole("button", {
      name: /14.*معبدا أبو سمبل.*المعابد/,
    });
    expect(abuSimbel).toBeInTheDocument();

    expect(screen.queryByRole("button", { name: "المتاحف", exact: true })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "القلاع", exact: true })).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "المعابد", exact: true }));
    expect(
      within(siteList).getByRole("button", { name: /14.*معبدا أبو سمبل.*المعابد/ }),
    ).toBeInTheDocument();
    expect(
      within(siteList).queryByRole("button", { name: /2.*هضبة الجيزة/ }),
    ).not.toBeInTheDocument();
  });
});

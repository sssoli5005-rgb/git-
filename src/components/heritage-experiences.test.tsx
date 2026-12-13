import { fireEvent, render, screen, within } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import { LanguageProvider } from "@/i18n/language";
import { HeritageExperiences } from "./heritage-experiences";

describe("HeritageExperiences map categories", () => {
  it("keeps all 14 interactive sites and the AI explanation on the illustrated map", () => {
    const { container } = render(
      <LanguageProvider>
        <HeritageExperiences />
      </LanguageProvider>,
    );

    fireEvent.click(screen.getByRole("button", { name: /خريطة مصر القديمة/ }));

    expect(container.querySelectorAll(".athara-illustrated-map-pin")).toHaveLength(14);
    expect(
      screen.getByRole("button", { name: "اشرح لي الموقع بالذكاء الاصطناعي" }),
    ).toBeInTheDocument();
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

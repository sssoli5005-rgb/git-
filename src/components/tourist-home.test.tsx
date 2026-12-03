import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import { LanguageProvider } from "@/i18n/language";
import { TouristHome } from "./tourist-home";

describe("TouristHome original homepage layout", () => {
  it("renders the original header and quick information cards", () => {
    render(
      <LanguageProvider>
        <TouristHome onStartChat={vi.fn()} />
      </LanguageProvider>,
    );

    expect(screen.getByRole("banner")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "الرئيسية" })).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "اكتشف مصر من زاوية جديدة" })).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: /معلومات عن الموقع/ }));
    expect(screen.getByRole("heading", { name: "اكتشف حكاية كل أثر" })).toBeInTheDocument();
  });
});

import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import { LanguageProvider } from "@/i18n/language";
import { TouristHome } from "./tourist-home";

describe("TouristHome start menu", () => {
  it("keeps language selection and site information in the menu instead of the page header", () => {
    render(
      <LanguageProvider>
        <TouristHome onStartChat={vi.fn()} />
      </LanguageProvider>,
    );

    expect(screen.queryByRole("combobox", { name: "اللغة" })).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "القائمة" }));

    expect(screen.getByRole("combobox", { name: "اللغة" })).toBeInTheDocument();
    expect(screen.getByRole("option", { name: "English" })).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "معلومات عن الموقع" }));

    expect(screen.getByRole("heading", { name: "اكتشف حكاية كل أثر" })).toBeInTheDocument();
  });
});

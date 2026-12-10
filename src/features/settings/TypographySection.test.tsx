import { describe, it, expect, beforeEach, vi } from "vitest";
import { render, screen, fireEvent } from "@testing-library/react";
import { TypographySection } from "./TypographySection";
import { FONT_STORAGE_KEY } from "../../stores/fontStore";

describe("TypographySection component", () => {
  beforeEach(() => {
    localStorage.clear();
    document.documentElement.removeAttribute("data-font");
    document.documentElement.style.removeProperty("--hud-font-family");
    document.documentElement.style.removeProperty("--hud-font-hud");
    document.documentElement.style.removeProperty("--hud-font-tech");
    document.documentElement.style.removeProperty("--hud-font-orbitron");
    document.documentElement.style.removeProperty("--font-sans");
    vi.restoreAllMocks();
  });

  it("renders heading and all 8 font options", () => {
    render(<TypographySection />);

    expect(screen.getByText("HUD TYPOGRAPHY & FONT")).toBeInTheDocument();
    expect(screen.getByText("ACTIVE: THEME DEFAULT")).toBeInTheDocument();

    expect(screen.getByLabelText("Select font Open Sans")).toBeInTheDocument();
    expect(screen.getByLabelText("Select font Lato")).toBeInTheDocument();
    expect(screen.getByLabelText("Select font Poppins")).toBeInTheDocument();
    expect(screen.getByLabelText("Select font Roboto")).toBeInTheDocument();
    expect(screen.getByLabelText("Select font Montserrat")).toBeInTheDocument();
    expect(screen.getByLabelText("Select font Inter")).toBeInTheDocument();
    expect(screen.getByLabelText("Select font Merriweather")).toBeInTheDocument();
    expect(screen.getByLabelText("Select font Theme Default")).toBeInTheDocument();
  });

  it("selects a font and updates active indicator, localStorage, and all DOM font CSS variables", () => {
    render(<TypographySection />);

    const poppinsCard = screen.getByLabelText("Select font Poppins");
    fireEvent.click(poppinsCard);

    expect(screen.getByText("ACTIVE: POPPINS")).toBeInTheDocument();
    expect(localStorage.getItem(FONT_STORAGE_KEY)).toBe("poppins");
    expect(document.documentElement.getAttribute("data-font")).toBe("poppins");
    expect(document.documentElement.style.getPropertyValue("--hud-font-family")).toBe(
      "'Poppins', sans-serif"
    );
    expect(document.documentElement.style.getPropertyValue("--hud-font-hud")).toBe(
      "'Poppins', sans-serif"
    );
    expect(document.documentElement.style.getPropertyValue("--hud-font-tech")).toBe(
      "'Poppins', sans-serif"
    );
    expect(document.documentElement.style.getPropertyValue("--hud-font-orbitron")).toBe(
      "'Poppins', sans-serif"
    );
    expect(document.documentElement.style.getPropertyValue("--font-sans")).toBe(
      "'Poppins', sans-serif"
    );
  });

  it("restores theme default and clears all DOM font CSS variables when clicking THEME DEFAULT reset button", () => {
    localStorage.setItem(FONT_STORAGE_KEY, "roboto");
    render(<TypographySection />);

    expect(screen.getByText("ACTIVE: ROBOTO")).toBeInTheDocument();

    const resetButton = screen.getByRole("button", { name: /Reset font to theme default/i });
    fireEvent.click(resetButton);

    expect(screen.getByText("ACTIVE: THEME DEFAULT")).toBeInTheDocument();
    expect(localStorage.getItem(FONT_STORAGE_KEY)).toBe("theme-default");
    expect(document.documentElement.getAttribute("data-font")).toBe("theme-default");
    expect(document.documentElement.style.getPropertyValue("--hud-font-family")).toBe("");
    expect(document.documentElement.style.getPropertyValue("--hud-font-hud")).toBe("");
    expect(document.documentElement.style.getPropertyValue("--hud-font-tech")).toBe("");
    expect(document.documentElement.style.getPropertyValue("--hud-font-orbitron")).toBe("");
    expect(document.documentElement.style.getPropertyValue("--font-sans")).toBe("");
  });

  it("isolates per-card font previews including Theme Default using --hud-theme-font-default", () => {
    localStorage.setItem(FONT_STORAGE_KEY, "merriweather");
    render(<TypographySection />);

    const themeDefaultLabel = screen.getByText("Theme Default");
    expect(themeDefaultLabel.style.fontFamily).toBe("var(--hud-theme-font-default)");

    const poppinsLabel = screen.getByText("Poppins");
    expect(poppinsLabel.style.fontFamily).toMatch(/['"]Poppins['"], sans-serif/);
  });
});

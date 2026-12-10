import { render, screen, fireEvent } from "@testing-library/react";
import { describe, it, expect, beforeEach, vi } from "vitest";
import { AppearanceTab } from "./AppearanceTab";
import { THEME_STORAGE_KEY, THEME_AUTO_SYNC_KEY } from "../../stores/themeStore";

describe("AppearanceTab", () => {
  beforeEach(() => {
    localStorage.clear();
    document.documentElement.removeAttribute("data-theme");
  });

  it("renders theme selection and all 7 theme options", () => {
    render(<AppearanceTab onResetDefaults={() => {}} resetSuccess={false} />);

    expect(screen.getByText("HUD THEME & PALETTE")).toBeInTheDocument();
    expect(screen.getByText("DARK THEMES")).toBeInTheDocument();
    expect(screen.getByText("LIGHT THEMES (MUTED DAYLIGHT)")).toBeInTheDocument();
    expect(screen.getByText("Cyber HUD")).toBeInTheDocument();
    expect(screen.getByText("Stealth Dark")).toBeInTheDocument();
    expect(screen.getByText("Lab Light")).toBeInTheDocument();
    expect(screen.getByText("Pastel Sakura")).toBeInTheDocument();
    expect(screen.getByText("Retro Terminal")).toBeInTheDocument();
    expect(screen.getByText("Arctic Slate")).toBeInTheDocument();
    expect(screen.getByText("Phosphor Matrix")).toBeInTheDocument();
  });

  it("filters themes using category segmented filter buttons", () => {
    render(<AppearanceTab onResetDefaults={() => {}} resetSuccess={false} />);

    // Filter to dark only
    const darkFilterBtn = screen.getByRole("button", { name: /Filter dark themes/i });
    fireEvent.click(darkFilterBtn);

    expect(screen.getByText("Cyber HUD")).toBeInTheDocument();
    expect(screen.getByText("Stealth Dark")).toBeInTheDocument();
    expect(screen.queryByText("Lab Light")).not.toBeInTheDocument();
    expect(screen.queryByText("Pastel Sakura")).not.toBeInTheDocument();

    // Filter to light only
    const lightFilterBtn = screen.getByRole("button", { name: /Filter light themes/i });
    fireEvent.click(lightFilterBtn);

    expect(screen.getByText("Lab Light")).toBeInTheDocument();
    expect(screen.getByText("Pastel Sakura")).toBeInTheDocument();
    expect(screen.queryByText("Cyber HUD")).not.toBeInTheDocument();
    expect(screen.queryByText("Stealth Dark")).not.toBeInTheDocument();

    // Return to all
    const allFilterBtn = screen.getByRole("button", { name: /Filter all themes/i });
    fireEvent.click(allFilterBtn);

    expect(screen.getByText("Cyber HUD")).toBeInTheDocument();
    expect(screen.getByText("Lab Light")).toBeInTheDocument();
  });

  it("switches theme when a swatch card is clicked", () => {
    render(<AppearanceTab onResetDefaults={() => {}} resetSuccess={false} />);

    const pinkCard = screen.getByRole("button", { name: /Pastel Sakura/i });
    fireEvent.click(pinkCard);

    expect(localStorage.getItem(THEME_STORAGE_KEY)).toBe("pink");
    expect(document.documentElement.getAttribute("data-theme")).toBe("pink");
  });

  it("toggles auto-sync checkbox and updates storage", () => {
    render(<AppearanceTab onResetDefaults={() => {}} resetSuccess={false} />);

    const autoSyncCheckbox = screen.getByRole("checkbox", { name: /Toggle Auto \(Sync OS\)/i });
    expect(autoSyncCheckbox).not.toBeChecked();

    fireEvent.click(autoSyncCheckbox);
    expect(autoSyncCheckbox).toBeChecked();
    expect(localStorage.getItem(THEME_AUTO_SYNC_KEY)).toBe("true");
  });

  it("hides split-mode-only settings by default and reveals startup mode selector when enabled", () => {
    render(<AppearanceTab onResetDefaults={() => {}} resetSuccess={false} />);

    const splitToggle = screen.getByRole("checkbox", { name: /Enable Split Mode/i });
    expect(splitToggle).not.toBeChecked();
    expect(screen.queryByTestId("startup-window-mode-selector")).not.toBeInTheDocument();
    expect(screen.queryByText("DESKTOP WORK AREA & RESERVED ZONES")).not.toBeInTheDocument();
    expect(screen.queryByText("PANE SIZING & MEMORY")).not.toBeInTheDocument();

    fireEvent.click(splitToggle);
    expect(splitToggle).toBeChecked();
    expect(localStorage.getItem("focushud_split_mode_enabled")).toBe("true");
    expect(screen.getByTestId("startup-window-mode-selector")).toBeInTheDocument();
    expect(screen.getByText("DESKTOP WORK AREA & RESERVED ZONES")).toBeInTheDocument();
    expect(screen.getByText("PANE SIZING & MEMORY")).toBeInTheDocument();

    const jointRadio = screen.getByLabelText(/Open in Joint Mode/i);
    const splitRadio = screen.getByLabelText(/Open in Split Mode/i);
    expect(jointRadio).toBeChecked();
    expect(splitRadio).not.toBeChecked();

    fireEvent.click(splitRadio);
    expect(splitRadio).toBeChecked();
    expect(localStorage.getItem("focushud_startup_window_mode")).toBe("split");
  });

  it("renders pane sizing section and handles reset click", () => {
    localStorage.setItem("focushud_split_mode_enabled", "true");
    const handleReset = vi.fn();
    render(<AppearanceTab onResetDefaults={handleReset} resetSuccess={false} />);

    expect(screen.getByText("PANE SIZING & MEMORY")).toBeInTheDocument();
    const resetBtn = screen.getByRole("button", { name: /Reset Widths/i });
    fireEvent.click(resetBtn);
    expect(handleReset).toHaveBeenCalledTimes(1);
  });

  it("toggles desktop work area zone reservation", () => {
    localStorage.setItem("focushud_split_mode_enabled", "true");
    render(<AppearanceTab onResetDefaults={() => {}} resetSuccess={false} />);

    const reserveToggle = screen.getByRole("checkbox", { name: /Toggle Reserve Desktop Zones/i });
    const bordersRadio = screen.getByLabelText(/Screen Borders Mode/i);
    const overlayRadio = screen.getByLabelText(/Overlay Mode/i);
    expect(reserveToggle).toBeChecked();
    expect(bordersRadio).toBeChecked();
    expect(overlayRadio).not.toBeChecked();

    fireEvent.click(overlayRadio);
    expect(reserveToggle).not.toBeChecked();
    expect(overlayRadio).toBeChecked();
    expect(localStorage.getItem("hud_panes_reserve_zones")).toBe("false");

    fireEvent.click(bordersRadio);
    expect(reserveToggle).toBeChecked();
    expect(bordersRadio).toBeChecked();
    expect(localStorage.getItem("hud_panes_reserve_zones")).toBe("true");
  });

  it("switches pane sizing mode to custom defaults and updates default widths", () => {
    localStorage.setItem("focushud_split_mode_enabled", "true");
    render(<AppearanceTab onResetDefaults={() => {}} resetSuccess={false} />);

    // Default mode is remember
    const rememberRadio = screen.getByLabelText(/Remember expanded independent widths/i);
    const customRadio = screen.getByLabelText(/Set default pane widths via settings/i);
    expect(rememberRadio).toBeChecked();
    expect(customRadio).not.toBeChecked();

    // Switch to custom default mode
    fireEvent.click(customRadio);
    expect(customRadio).toBeChecked();
    expect(localStorage.getItem("hud_remember_pane_widths")).toBe("false");

    // Inputs for default left and right pane widths become visible
    const leftInput = screen.getByLabelText(/Default Left Pane Width \(px\)/i);
    const rightInput = screen.getByLabelText(/Default Right Pane Width \(px\)/i);
    expect(leftInput).toBeInTheDocument();
    expect(rightInput).toBeInTheDocument();

    fireEvent.change(leftInput, { target: { value: "320" } });
    expect(localStorage.getItem("hud_custom_default_left_width")).toBe("320");

    fireEvent.change(rightInput, { target: { value: "350" } });
    expect(localStorage.getItem("hud_custom_default_right_width")).toBe("350");
  });

  it("renders typography selection and selects a font", () => {
    render(<AppearanceTab onResetDefaults={() => {}} resetSuccess={false} />);

    expect(screen.getByText("HUD TYPOGRAPHY & FONT")).toBeInTheDocument();
    const latoOption = screen.getByLabelText("Select font Lato");
    fireEvent.click(latoOption);

    expect(screen.getByText("ACTIVE: LATO")).toBeInTheDocument();
    expect(localStorage.getItem("focushud_font_family")).toBe("lato");
    expect(document.documentElement.getAttribute("data-font")).toBe("lato");
  });
});


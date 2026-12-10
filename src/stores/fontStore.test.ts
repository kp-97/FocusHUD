import { describe, it, expect, beforeEach, vi } from "vitest";
import {
  FONTS,
  FONT_LIST,
  FONT_STORAGE_KEY,
  getStoredFont,
  applyFontToDom,
  broadcastFontChange,
  subscribeFontChange,
} from "./fontStore";

describe("fontStore", () => {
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

  it("lists all 8 supported fonts including theme-default", () => {
    expect(FONT_LIST).toHaveLength(8);
    const ids = FONT_LIST.map((f) => f.id);
    expect(ids).toContain("open-sans");
    expect(ids).toContain("lato");
    expect(ids).toContain("poppins");
    expect(ids).toContain("roboto");
    expect(ids).toContain("montserrat");
    expect(ids).toContain("inter");
    expect(ids).toContain("merriweather");
    expect(ids).toContain("theme-default");
  });

  it("returns theme-default when no stored font is found", () => {
    expect(getStoredFont()).toBe("theme-default");
  });

  it("retrieves valid stored font from localStorage", () => {
    localStorage.setItem(FONT_STORAGE_KEY, "poppins");
    expect(getStoredFont()).toBe("poppins");
  });

  it("falls back to theme-default if stored font is invalid", () => {
    localStorage.setItem(FONT_STORAGE_KEY, "comic-sans-nonexistent");
    expect(getStoredFont()).toBe("theme-default");
  });

  it("uses CSS variable for theme-default preview font family", () => {
    expect(FONTS["theme-default"].fontFamily).toBe("var(--hud-theme-font-default)");
  });

  it("applies theme-default by removing all custom font CSS variables from document element", () => {
    document.documentElement.style.setProperty("--hud-font-family", "CustomFont");
    document.documentElement.style.setProperty("--hud-font-hud", "CustomFont");
    document.documentElement.style.setProperty("--hud-font-tech", "CustomFont");
    document.documentElement.style.setProperty("--hud-font-orbitron", "CustomFont");
    document.documentElement.style.setProperty("--font-sans", "CustomFont");
    applyFontToDom("theme-default");

    expect(document.documentElement.getAttribute("data-font")).toBe("theme-default");
    expect(document.documentElement.style.getPropertyValue("--hud-font-family")).toBe("");
    expect(document.documentElement.style.getPropertyValue("--hud-font-hud")).toBe("");
    expect(document.documentElement.style.getPropertyValue("--hud-font-tech")).toBe("");
    expect(document.documentElement.style.getPropertyValue("--hud-font-orbitron")).toBe("");
    expect(document.documentElement.style.getPropertyValue("--font-sans")).toBe("");
  });

  it("applies specific font to document element across all typography CSS variables", () => {
    applyFontToDom("montserrat");

    expect(document.documentElement.getAttribute("data-font")).toBe("montserrat");
    expect(document.documentElement.style.getPropertyValue("--hud-font-family")).toBe(
      "'Montserrat', sans-serif"
    );
    expect(document.documentElement.style.getPropertyValue("--hud-font-hud")).toBe(
      "'Montserrat', sans-serif"
    );
    expect(document.documentElement.style.getPropertyValue("--hud-font-tech")).toBe(
      "'Montserrat', sans-serif"
    );
    expect(document.documentElement.style.getPropertyValue("--hud-font-orbitron")).toBe(
      "'Montserrat', sans-serif"
    );
    expect(document.documentElement.style.getPropertyValue("--font-sans")).toBe(
      "'Montserrat', sans-serif"
    );
  });

  it("broadcasts font change and updates localStorage", () => {
    broadcastFontChange("merriweather");
    expect(localStorage.getItem(FONT_STORAGE_KEY)).toBe("merriweather");
  });

  it("subscribes and handles storage events", () => {
    const callback = vi.fn();
    const unsubscribe = subscribeFontChange(callback);

    localStorage.setItem(FONT_STORAGE_KEY, "roboto");
    window.dispatchEvent(
      new StorageEvent("storage", {
        key: FONT_STORAGE_KEY,
        newValue: "roboto",
      })
    );

    expect(callback).toHaveBeenCalledWith("roboto");
    unsubscribe();
  });
});

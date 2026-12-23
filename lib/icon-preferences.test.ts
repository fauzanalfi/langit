import { describe, expect, it } from "vitest";
import { normalizeWeatherIconStyle } from "@/lib/icon-preferences";

describe("weather icon style preference", () => {
  it("accepts the colored icon style", () => {
    expect(normalizeWeatherIconStyle("color")).toBe("color");
  });

  it("falls back to outline icons for unknown values", () => {
    expect(normalizeWeatherIconStyle("outline")).toBe("outline");
    expect(normalizeWeatherIconStyle("neon")).toBe("outline");
    expect(normalizeWeatherIconStyle(null)).toBe("outline");
  });
});

import { describe, expect, it } from "vitest";
import { isWeatherWarningActive, warningMatchesLocation } from "@/lib/bmkg";

const kemayoran = {
  desa: "Kemayoran",
  kecamatan: "Kemayoran",
  lat: -6.16,
  lon: 106.84,
};

describe("CAP location matching", () => {
  it("matches a warning that names the kecamatan", () => {
    expect(
      warningMatchesLocation("Hujan lebat di Kemayoran dan sekitarnya", [], kemayoran),
    ).toBe(true);
  });

  it("matches a warning whose polygon contains the location", () => {
    const polygon: Array<[number, number]> = [
      [-6.2, 106.8],
      [-6.2, 106.9],
      [-6.1, 106.9],
      [-6.1, 106.8],
    ];
    expect(warningMatchesLocation("Peringatan cuaca", [polygon], kemayoran)).toBe(true);
  });

  it("rejects a warning for another area", () => {
    expect(warningMatchesLocation("Hujan lebat di Medan Barat", [], kemayoran)).toBe(false);
  });
});

describe("CAP expiry", () => {
  it("treats a future expiry as active", () => {
    expect(
      isWeatherWarningActive(
        { expires: "2026-12-23T14:00:00Z", urgency: "Expected" },
        Date.parse("2026-12-23T12:00:00Z"),
      ),
    ).toBe(true);
  });

  it("treats an elapsed expiry as inactive", () => {
    expect(
      isWeatherWarningActive(
        { expires: "2026-12-23T11:00:00Z", urgency: "Expected" },
        Date.parse("2026-12-23T12:00:00Z"),
      ),
    ).toBe(false);
  });
});

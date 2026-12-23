import { describe, expect, it } from "vitest";
import { formatBmkgDateTime, parseBmkgDate, zoneLabel } from "@/lib/bmkg-time";

describe("bmkg time helpers", () => {
  it("labels Indonesian time zones", () => {
    expect(zoneLabel("Asia/Jakarta")).toBe("WIB");
    expect(zoneLabel("Asia/Makassar")).toBe("WITA");
    expect(zoneLabel("Asia/Jayapura")).toBe("WIT");
  });

  it("treats naive BMKG timestamps as UTC instants", () => {
    const parsed = parseBmkgDate("2026-12-23T05:00:00");
    expect(parsed?.toISOString()).toBe("2026-12-23T05:00:00.000Z");
  });

  it("formats timestamps in the location time zone", () => {
    const formatted = formatBmkgDateTime("2026-12-23T05:00:00Z", "Asia/Jakarta");
    expect(formatted).toContain("12.00");
  });
});

import { describe, expect, it } from "vitest";
import { DEFAULT_ALERT_PREFERENCES, evaluateEmergencyAlerts } from "@/lib/emergency-alerts";
import type { WeatherWarning } from "@/lib/types";

const nowMs = Date.parse("2026-12-23T12:00:00Z");

function warning(overrides: Partial<WeatherWarning> = {}): WeatherWarning {
  return {
    id: "cap-1",
    headline: "Hujan lebat",
    event: "Hujan Lebat",
    description: "Peringatan untuk Kemayoran",
    province: "DKI Jakarta",
    effective: "2026-12-23T10:00:00Z",
    expires: "2026-12-23T14:00:00Z",
    infographic: null,
    url: "https://www.bmkg.go.id/alerts/nowcast/id/example",
    severity: "Severe",
    urgency: "Expected",
    certainty: "Likely",
    senderName: "BMKG",
    ...overrides,
  };
}

describe("evaluateEmergencyAlerts", () => {
  it("includes an active weather warning", () => {
    const alerts = evaluateEmergencyAlerts({
      quakes: null,
      warnings: [warning()],
      location: null,
      preferences: DEFAULT_ALERT_PREFERENCES,
      nowMs,
    });

    expect(alerts).toHaveLength(1);
    expect(alerts[0]?.kind).toBe("weather");
  });

  it("drops weather warnings that have already expired", () => {
    const alerts = evaluateEmergencyAlerts({
      quakes: null,
      warnings: [warning({ expires: "2026-12-23T11:00:00Z" })],
      location: null,
      preferences: DEFAULT_ALERT_PREFERENCES,
      nowMs,
    });

    expect(alerts).toHaveLength(0);
  });

  it("drops weather warnings marked Past", () => {
    const alerts = evaluateEmergencyAlerts({
      quakes: null,
      warnings: [warning({ urgency: "Past" })],
      location: null,
      preferences: DEFAULT_ALERT_PREFERENCES,
      nowMs,
    });

    expect(alerts).toHaveLength(0);
  });
});

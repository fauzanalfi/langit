import { formatBmkgLocalDatetime } from "@/lib/local-datetime";
import type { ForecastSlot } from "@/lib/types";

function whenLabel(slot: ForecastSlot, current: ForecastSlot) {
  const hour = slot.localDatetime.slice(11, 16);
  if (slot.localDatetime.slice(0, 10) === current.localDatetime.slice(0, 10)) {
    return `pukul ${hour}`;
  }
  const day = formatBmkgLocalDatetime(slot.localDatetime, { weekday: "long" });
  return `${day} pukul ${hour}`;
}

export function buildSummary(slots: ForecastSlot[], current: ForecastSlot) {
  const upcoming = slots.filter(
    (slot) => new Date(slot.datetime).getTime() >= new Date(current.datetime).getTime(),
  );
  const rain = upcoming.find((slot) => slot.weather >= 60 && slot.weather < 95);
  const storm = upcoming.find((slot) => slot.weather === 17 || slot.weather >= 95);
  const hour = current.localDatetime.slice(11, 16);
  const nextEvent = [storm, rain]
    .filter((slot): slot is ForecastSlot => Boolean(slot))
    .sort((a, b) => new Date(a.datetime).getTime() - new Date(b.datetime).getTime())[0];

  if (nextEvent) {
    if (nextEvent.datetime === current.datetime) {
      return `${current.weatherDesc} pada prakiraan pukul ${hour}.`;
    }
    return `${current.weatherDesc} pukul ${hour}. ${nextEvent.weatherDesc} diprakirakan ${whenLabel(nextEvent, current)}.`;
  }
  return `${current.weatherDesc} pada prakiraan pukul ${hour}. Tidak ada hujan pada slot berikutnya.`;
}

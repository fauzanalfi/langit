import type { ForecastSlot } from "@/lib/types";
import type { SlotComparison } from "@/lib/weather-comparison";
import {
  actualConditionInfo,
  actualConditionIsRain,
  type LocationCalibrationSummary,
  type WeatherConfirmation,
} from "@/lib/weather-confirmations";
import { isNightHour, weatherMood } from "@/lib/weather-theme";

export type AdviceConfidence = {
  tone: "agree" | "caution" | "info";
  label: string;
};

export type AdviceCard = {
  id: "pakaian" | "hujan" | "makanan" | "jemuran" | "aktivitas";
  label: string;
  title: string;
  detail: string;
  confidence?: AdviceConfidence;
};

export type RecommendationCalibrationContext = {
  currentConfirmation?: WeatherConfirmation | null;
  calibration?: LocationCalibrationSummary | null;
};

function isRain(code: number) {
  return code === 17 || code >= 60;
}

function isStorm(code: number) {
  return code === 17 || code >= 95;
}

function isHeavyRain(code: number) {
  return code >= 63;
}

function hourOf(slot: ForecastSlot) {
  return Number(slot.localDatetime.slice(11, 13));
}

function sameDaySlots(active: ForecastSlot, slots: ForecastSlot[]) {
  const day = active.localDatetime.slice(0, 10);
  const activeMs = new Date(active.datetime).getTime();
  return slots.filter(
    (slot) =>
      slot.localDatetime.slice(0, 10) === day &&
      new Date(slot.datetime).getTime() >= activeMs,
  );
}

function formatProb(prob: number | null | undefined) {
  return typeof prob === "number" ? `${Math.round(prob)}%` : null;
}

function clothingAdvice(
  slot: ForecastSlot,
  comparison?: SlotComparison,
): AdviceCard {
  const night = isNightHour(slot.localDatetime);
  const humid = slot.humidity >= 85 || (comparison ? comparison.external.humidity >= 85 : false);
  const sunny =
    weatherMood(slot.weather) === "clear" ||
    weatherMood(slot.weather) === "partly" ||
    (comparison ? comparison.external.mood === "clear" || comparison.external.mood === "partly" : false);
  const windy =
    slot.windSpeed >= 20 ||
    (comparison ? comparison.external.windSpeed >= 20 || comparison.external.windGusts >= 30 : false);

  if (!comparison) {
    let title = "Pakaian harian yang ringan";
    let detail = "Pilih bahan yang longgar supaya tetap nyaman bergerak.";

    if (slot.temperature >= 32) {
      title = "Baju tipis dan longgar";
      detail = "Udara panas. Pakai kaos atau kemeja tipis, dan bawa minum.";
    } else if (slot.temperature >= 28) {
      title = "Kaos atau kemeja ringan";
      detail = "Cuaca hangat. Pakaian harian sudah cukup, tanpa lapisan tebal.";
    } else if (slot.temperature >= 24) {
      title = night ? "Kaos dan lapisan tipis" : "Pakaian harian ringan";
      detail = night
        ? "Malam lebih sejuk. Siapkan kemeja lengan panjang atau jaket tipis."
        : "Suhu masih nyaman untuk pakaian harian.";
    } else {
      title = "Jaket tipis atau sweater";
      detail = "Udara lebih dingin. Lapisan luar akan terasa lebih nyaman.";
    }

    if (sunny && !night) detail += " Topi atau kacamata membantu di luar ruangan.";
    if (humid) detail += " Pilih bahan yang menyerap keringat.";
    if (windy && slot.temperature < 28) {
      detail += " Angin cukup kencang, jadi lapisan tipis berguna.";
    }

    return { id: "pakaian", label: "Pakaian", title, detail };
  }

  const ext = comparison.external;
  const coolTemp = Math.min(slot.temperature, ext.temperature, ext.apparentTemperature);
  const warmTemp = Math.max(slot.temperature, ext.apparentTemperature);
  const feelsDiff = Math.round(ext.apparentTemperature - slot.temperature);
  const crossesJacketThreshold = (slot.temperature < 24) !== (ext.temperature < 24);
  const tempUncertain = comparison.absTempDelta >= 3 || crossesJacketThreshold;

  let title = "Pakaian harian yang ringan";
  let detail = "Pilih bahan yang longgar supaya tetap nyaman bergerak.";

  if (tempUncertain && coolTemp <= 23) {
    title = "Bawa jaket tipis atau outer";
    detail = `Suhu BMKG ${Math.round(slot.temperature)}°C, Open-Meteo ${Math.round(ext.temperature)}°C (terasa ${Math.round(ext.apparentTemperature)}°C). Pakai lapisan luar yang mudah dilepas.`;
  } else if (coolTemp <= 19) {
    title = "Jaket tebal atau sweater hangat";
    detail = `Udara cukup dingin (terasa sekitar ${Math.round(ext.apparentTemperature)}°C). Lapisan hangat sangat membantu.`;
  } else if (coolTemp <= 23) {
    title = "Jaket tipis atau outer";
    detail = `Udara terasa sejuk (sekitar ${Math.round(ext.apparentTemperature)}°C). Lapisan luar akan terasa lebih nyaman.`;
  } else if (warmTemp >= 35) {
    title = "Baju sangat tipis dan longgar";
    detail = `Terasa sangat panas (sekitar ${Math.round(ext.apparentTemperature)}°C). Pakai bahan tipis yang adem dan bawa air minum.`;
  } else if (warmTemp >= 31) {
    title = "Kaos atau kemeja ringan";
    detail =
      feelsDiff >= 2
        ? `Cuaca hangat dan terasa sekitar ${Math.round(ext.apparentTemperature)}°C. Tanpa lapisan tebal sudah cukup.`
        : "Cuaca hangat. Pakaian harian sudah cukup, tanpa lapisan tebal.";
  } else if (slot.temperature >= 24) {
    title = night ? "Kaos dan lapisan tipis" : "Pakaian harian ringan";
    detail = night
      ? `Malam lebih sejuk (terasa ${Math.round(ext.apparentTemperature)}°C). Siapkan kemeja lengan panjang atau jaket tipis.`
      : `Suhu nyaman (terasa sekitar ${Math.round(ext.apparentTemperature)}°C) untuk pakaian harian.`;
  }

  if (!night && ext.uvIndex !== null && ext.uvIndex >= 8) {
    detail += ` UV sangat tinggi (${Math.round(ext.uvIndex)}), tabir surya, topi, dan kacamata sangat disarankan.`;
  } else if (!night && ext.uvIndex !== null && ext.uvIndex >= 6) {
    detail += ` UV cukup tinggi (${Math.round(ext.uvIndex)}), pertimbangkan topi atau tabir surya.`;
  } else if (sunny && !night) {
    detail += " Topi atau kacamata membantu di luar ruangan.";
  }

  if (humid && coolTemp > 21) detail += " Pilih bahan yang menyerap keringat.";
  if (windy && coolTemp < 28) detail += " Angin cukup kencang, jadi lapisan tipis berguna.";

  const confidence: AdviceConfidence = tempUncertain
    ? { tone: "caution", label: "Beda suhu · pakai lapisan fleksibel" }
    : { tone: "agree", label: "Sepakat" };

  return { id: "pakaian", label: "Pakaian", title, detail, confidence };
}

function rainAdvice(
  active: ForecastSlot,
  upcoming: ForecastSlot[],
  comparisons?: ReadonlyMap<string, SlotComparison>,
): AdviceCard {
  const activeComp = comparisons?.get(active.datetime);
  const hasAnyComparison = Boolean(
    activeComp || upcoming.some((slot) => comparisons?.has(slot.datetime)),
  );

  if (!hasAnyComparison) {
    const laterRain = upcoming.find(
      (slot) => slot.datetime !== active.datetime && isRain(slot.weather),
    );
    const windyRain =
      active.windSpeed >= 22 ||
      upcoming.some((slot) => isRain(slot.weather) && slot.windSpeed >= 22);

    if (isStorm(active.weather) || (isRain(active.weather) && windyRain)) {
      return {
        id: "hujan",
        label: "Payung atau jas hujan",
        title: "Pakai jas hujan",
        detail: "Ada hujan atau petir, dan angin bisa membuat payung sulit dipakai.",
      };
    }

    if (isHeavyRain(active.weather)) {
      return {
        id: "hujan",
        label: "Payung atau jas hujan",
        title: "Jas hujan lebih aman",
        detail: "Hujan sedang hingga lebat. Payung besar masih bisa, tetapi jas hujan lebih menutup.",
      };
    }

    if (isRain(active.weather)) {
      return {
        id: "hujan",
        label: "Payung atau jas hujan",
        title: "Bawa payung",
        detail: "Hujan ringan. Payung cukup untuk perjalanan singkat.",
      };
    }

    if (laterRain) {
      const hour = laterRain.localDatetime.slice(11, 16);
      return {
        id: "hujan",
        label: "Payung atau jas hujan",
        title: "Bawa payung dari sekarang",
        detail: `${laterRain.weatherDesc} diprakirakan sekitar pukul ${hour}. Jas hujan lebih baik jika angin menguat.`,
      };
    }

    return {
      id: "hujan",
      label: "Payung atau jas hujan",
      title: "Tidak perlu payung",
      detail: "Sisa hari ini belum menunjukkan hujan di prakiraan.",
    };
  }

  const upcomingComps = upcoming.map((slot) => ({
    slot,
    comp: comparisons?.get(slot.datetime),
  }));

  const bmkgActiveRain = isRain(active.weather);
  const bmkgLaterRain = upcoming.find(
    (slot) => slot.datetime !== active.datetime && isRain(slot.weather),
  );
  const bmkgDayRain = bmkgActiveRain || Boolean(bmkgLaterRain);

  const extActiveRain = activeComp?.externalPredictsRain ?? false;
  const extLaterRain = upcomingComps.find(
    ({ slot, comp }) => slot.datetime !== active.datetime && comp?.externalPredictsRain,
  );
  const extDayRain = extActiveRain || Boolean(extLaterRain);

  const anyStormNow = isStorm(active.weather) || activeComp?.external.rainTier === "storm";
  const bothStormNow = isStorm(active.weather) && activeComp?.external.rainTier === "storm";
  const anyHeavyNow =
    isHeavyRain(active.weather) || activeComp?.external.rainTier === "heavy";
  const bothHeavyNow =
    isHeavyRain(active.weather) && activeComp?.external.rainTier === "heavy";

  const strongWind =
    active.windSpeed >= 22 ||
    (activeComp ? activeComp.external.windGusts >= 32 || activeComp.external.windSpeed >= 22 : false) ||
    upcomingComps.some(({ slot, comp }) => {
      const rainy = isRain(slot.weather) || comp?.externalPredictsRain;
      return (
        rainy &&
        (slot.windSpeed >= 22 ||
          (comp ? comp.external.windGusts >= 32 || comp.external.windSpeed >= 22 : false))
      );
    });

  if (anyStormNow || ((bmkgActiveRain || extActiveRain) && strongWind)) {
    const bothAgree = bothStormNow || (bmkgActiveRain && extActiveRain);
    return {
      id: "hujan",
      label: "Payung atau jas hujan",
      title: "Pakai jas hujan",
      detail: bothAgree
        ? "Kedua sumber melihat hujan/petir atau angin kencang, jadi jas hujan lebih aman daripada payung."
        : "Salah satu sumber mendeteksi potensi petir atau hembusan angin kuat. Jas hujan lebih aman dipakai.",
      confidence: bothAgree
        ? { tone: "agree", label: "Sepakat" }
        : { tone: "caution", label: "Jaga-jaga · sumber berbeda" },
    };
  }

  if (bmkgActiveRain && extActiveRain) {
    const probText = formatProb(activeComp?.external.precipitationProbability);
    if (bothHeavyNow || anyHeavyNow) {
      return {
        id: "hujan",
        label: "Payung atau jas hujan",
        title: "Jas hujan lebih aman",
        detail: `Kedua sumber memprakirakan hujan${probText ? ` (peluang ${probText})` : ""}. Jas hujan menutup lebih baik saat hujan deras.`,
        confidence: { tone: "agree", label: "Sepakat" },
      };
    }
    return {
      id: "hujan",
      label: "Payung atau jas hujan",
      title: "Bawa payung",
      detail: `BMKG dan Open-Meteo sepakat hujan${probText ? ` (peluang ${probText})` : ""}. Payung cukup untuk perjalanan singkat.`,
      confidence: { tone: "agree", label: "Sepakat" },
    };
  }

  if (bmkgDayRain && extDayRain) {
    const firstBmkg = bmkgActiveRain ? active : bmkgLaterRain!;
    const firstExt = extActiveRain ? activeComp! : extLaterRain!.comp!;
    const firstExtSlot = extActiveRain ? active : extLaterRain!.slot;
    const earliest =
      new Date(firstBmkg.datetime).getTime() <= new Date(firstExtSlot.datetime).getTime()
        ? firstBmkg
        : firstExtSlot;
    const hour = earliest.localDatetime.slice(11, 16);
    const probText = formatProb(firstExt.external.precipitationProbability);
    return {
      id: "hujan",
      label: "Payung atau jas hujan",
      title: "Bawa payung dari sekarang",
      detail: `Kedua sumber memprakirakan hujan mulai sekitar pukul ${hour}${probText ? ` (peluang Open-Meteo ${probText})` : ""}. Jas hujan lebih baik jika angin menguat.`,
      confidence: { tone: "agree", label: "Sepakat" },
    };
  }

  if (!bmkgDayRain && extDayRain) {
    const targetComp = extActiveRain ? activeComp! : extLaterRain!.comp!;
    const targetSlot = extActiveRain ? active : extLaterRain!.slot;
    const hour = targetSlot.localDatetime.slice(11, 16);
    const probText = formatProb(targetComp.external.precipitationProbability);
    const timing = extActiveRain ? "slot ini" : `pukul ${hour}`;
    return {
      id: "hujan",
      label: "Payung atau jas hujan",
      title: "Sedia payung lipat",
      detail: `BMKG belum memprakirakan hujan, tetapi Open-Meteo melihat ${probText ? `peluang hujan ${probText}` : targetComp.external.weatherDesc.toLowerCase()} pada ${timing}.`,
      confidence: { tone: "caution", label: "Jaga-jaga · sumber berbeda" },
    };
  }

  if (bmkgDayRain && !extDayRain) {
    const targetSlot = bmkgActiveRain ? active : bmkgLaterRain!;
    const targetComp = comparisons?.get(targetSlot.datetime);
    const hour = targetSlot.localDatetime.slice(11, 16);
    const extProb = formatProb(targetComp?.external.precipitationProbability);
    const timing = bmkgActiveRain ? "saat ini" : `sekitar pukul ${hour}`;
    return {
      id: "hujan",
      label: "Payung atau jas hujan",
      title: "Bawa payung untuk jaga-jaga",
      detail: `BMKG memprakirakan ${targetSlot.weatherDesc.toLowerCase()} ${timing}, sedangkan Open-Meteo menilai peluang hujan rendah${extProb ? ` (${extProb})` : ""}.`,
      confidence: { tone: "caution", label: "Jaga-jaga · sumber berbeda" },
    };
  }

  const borderline = upcomingComps.find(
    ({ comp }) => comp?.externalRainPossible && !comp.externalPredictsRain,
  );
  if (borderline?.comp) {
    const hour = borderline.slot.localDatetime.slice(11, 16);
    const probText = formatProb(borderline.comp.external.precipitationProbability);
    const badgeLabel = probText ? `Peluang ${probText}` : "Potensi ringan";
    return {
      id: "hujan",
      label: "Payung atau jas hujan",
      title: "Pertimbangkan payung lipat",
      detail: `BMKG tidak memprakirakan hujan, tetapi Open-Meteo mencatat peluang gerimis/hujan ${probText ?? "sedang"} sekitar pukul ${hour}.`,
      confidence: { tone: "info", label: badgeLabel },
    };
  }

  const maxProb = upcomingComps.reduce<number | null>((best, { comp }) => {
    const prob = comp?.external.precipitationProbability ?? null;
    if (prob === null) return best;
    return best === null || prob > best ? prob : best;
  }, null);

  return {
    id: "hujan",
    label: "Payung atau jas hujan",
    title: "Tidak perlu payung",
    detail:
      maxProb !== null
        ? `Kedua sumber kering untuk sisa hari ini (peluang tertinggi ${maxProb}%).`
        : "Sisa hari ini belum menunjukkan hujan di kedua prakiraan.",
    confidence: { tone: "agree", label: "Sepakat" },
  };
}

function foodAdvice(slot: ForecastSlot, comparison?: SlotComparison): AdviceCard {
  const hour = hourOf(slot);
  const mood = weatherMood(slot.weather);
  const tempForComfort = comparison
    ? comparison.external.apparentTemperature
    : slot.temperature;
  const hot = tempForComfort >= 31 || slot.temperature >= 31;
  const night = isNightHour(slot.localDatetime);
  const wet =
    mood === "storm" ||
    mood === "rain" ||
    Boolean(comparison?.externalPredictsRain);

  if (wet) {
    if (night || hour < 10) {
      return {
        id: "makanan",
        label: "Makanan",
        title: "Soto atau bubur hangat",
        detail: "Potensi hujan membuat makanan berkuah lebih pas, terutama pagi atau malam.",
      };
    }
    return {
      id: "makanan",
      label: "Makanan",
      title: "Bakso atau mie ayam",
      detail: "Cuaca berpotensi basah cocok untuk makanan hangat yang mengenyangkan.",
    };
  }

  if (hot && !night) {
    return {
      id: "makanan",
      label: "Makanan",
      title: "Es kelapa muda atau rujak",
      detail: comparison
        ? `Siang terasa panas (sekitar ${Math.round(comparison.external.apparentTemperature)}°C). Minuman dingin dan buah lebih menyegarkan.`
        : "Siang panas. Minuman dingin dan buah lebih menyegarkan daripada makanan berat.",
    };
  }

  if (hour < 10) {
    return {
      id: "makanan",
      label: "Makanan",
      title: "Nasi uduk atau bubur ayam",
      detail: "Pagi ini cuacanya mendukung sarapan yang ringan dan mengenyangkan.",
    };
  }

  if (night) {
    const coolNight = comparison
      ? Math.min(slot.temperature, comparison.external.apparentTemperature) < 26
      : slot.temperature < 26;
    return {
      id: "makanan",
      label: "Makanan",
      title: coolNight ? "Wedang jahe dan pecel" : "Ikan bakar atau pecel",
      detail: "Malam ini lebih enak dengan makanan yang tidak terlalu berat.",
    };
  }

  if (slot.humidity >= 85) {
    return {
      id: "makanan",
      label: "Makanan",
      title: "Gado-gado atau buah potong",
      detail: "Udara lembap. Makanan segar terasa lebih ringan.",
    };
  }

  return {
    id: "makanan",
    label: "Makanan",
    title: "Nasi dengan lauk sederhana",
    detail: "Cuaca sedang. Makan siang biasa sudah cukup, dan jangan lupa minum.",
  };
}

function laundryAdvice(
  active: ForecastSlot,
  upcoming: ForecastSlot[],
  comparisons?: ReadonlyMap<string, SlotComparison>,
): AdviceCard {
  const activeComp = comparisons?.get(active.datetime);
  const hasAnyComparison = Boolean(
    activeComp || upcoming.some((slot) => comparisons?.has(slot.datetime)),
  );
  const sunny = weatherMood(active.weather) === "clear" || weatherMood(active.weather) === "partly";
  const night = isNightHour(active.localDatetime);

  if (!hasAnyComparison) {
    const rainSoon = upcoming.some((slot) => isRain(slot.weather));
    if (rainSoon || isRain(active.weather)) {
      return {
        id: "jemuran",
        label: "Jemuran",
        title: "Tunda menjemur",
        detail: "Masih ada peluang hujan di sisa hari ini. Jemuran lebih aman di dalam.",
      };
    }

    if (night) {
      return {
        id: "jemuran",
        label: "Jemuran",
        title: "Jemur besok pagi",
        detail: "Malam kurang ideal untuk menjemur, meski tidak ada hujan di slot berikutnya.",
      };
    }

    if (sunny && active.humidity < 80) {
      return {
        id: "jemuran",
        label: "Jemuran",
        title: "Bagus untuk menjemur",
        detail: "Langit cukup terbuka dan udara tidak terlalu lembap.",
      };
    }

    return {
      id: "jemuran",
      label: "Jemuran",
      title: "Bisa dijemur, tetapi pantau langit",
      detail: "Tidak ada hujan di slot berikutnya, tetapi awan atau lembap bisa memperlambat kering.",
    };
  }

  const bmkgRainSlot = upcoming.find((slot) => isRain(slot.weather));
  const extRainSlot = upcoming.find((slot) => comparisons?.get(slot.datetime)?.externalPredictsRain);
  const bmkgRain = Boolean(bmkgRainSlot);
  const extRain = Boolean(extRainSlot);

  if (bmkgRain && extRain) {
    return {
      id: "jemuran",
      label: "Jemuran",
      title: "Tunda menjemur",
      detail: "Kedua sumber memprakirakan hujan di sisa hari ini. Jemuran lebih aman di dalam.",
      confidence: { tone: "agree", label: "Sepakat" },
    };
  }

  if (bmkgRain || extRain) {
    const singleSlot = bmkgRainSlot ?? extRainSlot!;
    const sourceName = bmkgRain ? "BMKG" : "Open-Meteo";
    const diffHours =
      (new Date(singleSlot.datetime).getTime() - new Date(active.datetime).getTime()) / 3_600_000;
    const hour = singleSlot.localDatetime.slice(11, 16);

    if (!night && diffHours > 3) {
      const startWord = hourOf(active) < 10 ? "Jemur pagi" : "Jemur sekarang";
      return {
        id: "jemuran",
        label: "Jemuran",
        title: `${startWord}, angkat sebelum pukul ${hour}`,
        detail: `Hanya ${sourceName} yang melihat potensi hujan sekitar pukul ${hour}. Manfaatkan waktu kering sebelumnya.`,
        confidence: { tone: "caution", label: "Jaga-jaga · sumber berbeda" },
      };
    }

    return {
      id: "jemuran",
      label: "Jemuran",
      title: "Tunda menjemur atau siapkan penutup",
      detail: `Hanya ${sourceName} yang memprakirakan hujan dekat slot ini (sekitar pukul ${hour}). Lebih aman di area beratap.`,
      confidence: { tone: "caution", label: "Jaga-jaga · sumber berbeda" },
    };
  }

  if (night) {
    return {
      id: "jemuran",
      label: "Jemuran",
      title: "Jemur besok pagi",
      detail: "Malam kurang ideal untuk menjemur, meski kedua sumber tidak melihat hujan.",
      confidence: { tone: "agree", label: "Sepakat" },
    };
  }

  if (sunny && active.humidity < 80) {
    return {
      id: "jemuran",
      label: "Jemuran",
      title: "Bagus untuk menjemur",
      detail: "Langit cukup terbuka, udara tidak terlalu lembap, dan kedua sumber sepakat kering.",
      confidence: { tone: "agree", label: "Sepakat" },
    };
  }

  return {
    id: "jemuran",
    label: "Jemuran",
    title: "Bisa dijemur, tetapi pantau langit",
    detail: "Kedua sumber belum melihat hujan, namun awan atau kelembapan bisa memperlambat pengeringan.",
    confidence: { tone: "agree", label: "Sepakat" },
  };
}

function activityAdvice(
  active: ForecastSlot,
  upcoming: ForecastSlot[],
  comparisons?: ReadonlyMap<string, SlotComparison>,
): AdviceCard {
  const activeComp = comparisons?.get(active.datetime);
  const hasAnyComparison = Boolean(
    activeComp || upcoming.some((slot) => comparisons?.has(slot.datetime)),
  );
  const night = isNightHour(active.localDatetime);

  if (!hasAnyComparison) {
    const rainSoon = isRain(active.weather) || upcoming.some((slot) => isRain(slot.weather));
    const storm = isStorm(active.weather) || upcoming.some((slot) => isStorm(slot.weather));
    const hot = active.temperature >= 32;

    if (storm) {
      return {
        id: "aktivitas",
        label: "Aktivitas",
        title: "Lebih aman di dalam ruangan",
        detail: "Ada petir di prakiraan. Tunda kegiatan luar yang lama.",
      };
    }

    if (rainSoon) {
      return {
        id: "aktivitas",
        label: "Aktivitas",
        title: "Pilih kegiatan singkat di luar",
        detail: "Hujan bisa datang. Kegiatan luar lebih nyaman jika waktunya pendek.",
      };
    }

    if (hot && !night) {
      return {
        id: "aktivitas",
        label: "Aktivitas",
        title: "Olahraga pagi atau sore",
        detail: "Siang terlalu panas untuk aktivitas berat di luar.",
      };
    }

    if (night) {
      return {
        id: "aktivitas",
        label: "Aktivitas",
        title: "Jalan santai masih nyaman",
        detail: "Malam ini tidak menunjukkan hujan di slot berikutnya.",
      };
    }

    return {
      id: "aktivitas",
      label: "Aktivitas",
      title: "Cocok untuk kegiatan luar",
      detail: "Cuaca mendukung jalan, belanja, atau olahraga ringan.",
    };
  }

  const bmkgStorm = isStorm(active.weather) || upcoming.some((slot) => isStorm(slot.weather));
  const extStorm = upcoming.some(
    (slot) => comparisons?.get(slot.datetime)?.external.rainTier === "storm",
  );
  const bmkgRain = isRain(active.weather) || upcoming.some((slot) => isRain(slot.weather));
  const extRain = upcoming.some(
    (slot) => comparisons?.get(slot.datetime)?.externalPredictsRain,
  );
  const highHeat =
    active.temperature >= 32 || (activeComp ? activeComp.external.apparentTemperature >= 35 : false);
  const veryHighUv =
    !night && activeComp?.external.uvIndex !== null && (activeComp?.external.uvIndex ?? 0) >= 8;

  if (bmkgStorm || extStorm) {
    const bothStorm = bmkgStorm && extStorm;
    return {
      id: "aktivitas",
      label: "Aktivitas",
      title: "Lebih aman di dalam ruangan",
      detail: bothStorm
        ? "Kedua sumber melihat potensi petir. Tunda kegiatan luar yang lama."
        : "Salah satu sumber mendeteksi potensi petir. Tunda kegiatan luar yang lama untuk keamanan.",
      confidence: bothStorm
        ? { tone: "agree", label: "Sepakat" }
        : { tone: "caution", label: "Jaga-jaga · sumber berbeda" },
    };
  }

  if (bmkgRain || extRain) {
    const bothRain = bmkgRain && extRain;
    return {
      id: "aktivitas",
      label: "Aktivitas",
      title: "Pilih kegiatan singkat di luar",
      detail: bothRain
        ? "Kedua sumber memprakirakan hujan. Kegiatan luar lebih nyaman jika waktunya pendek."
        : "Salah satu sumber memprakirakan hujan. Pilih kegiatan luar yang dekat tempat berteduh.",
      confidence: bothRain
        ? { tone: "agree", label: "Sepakat" }
        : { tone: "caution", label: "Jaga-jaga · sumber berbeda" },
    };
  }

  if ((highHeat || veryHighUv) && !night) {
    const reasons: string[] = [];
    if (activeComp && activeComp.external.apparentTemperature >= 35) {
      reasons.push(`panas terasa ${Math.round(activeComp.external.apparentTemperature)}°C`);
    } else if (active.temperature >= 32) {
      reasons.push("suhu siang panas");
    }
    const uvVal = activeComp?.external.uvIndex ?? null;
    if (veryHighUv && uvVal !== null) {
      reasons.push(`indeks UV sangat tinggi (${Math.round(uvVal)})`);
    }
    return {
      id: "aktivitas",
      label: "Aktivitas",
      title: "Olahraga pagi atau sore",
      detail: `Hindari aktivitas berat di tengah hari karena ${reasons.join(" dan ")}.`,
      confidence: { tone: "info", label: "Waspada panas/UV" },
    };
  }

  if (night) {
    return {
      id: "aktivitas",
      label: "Aktivitas",
      title: "Jalan santai masih nyaman",
      detail: "Malam ini kedua sumber tidak menunjukkan hujan di sisa slot hari ini.",
      confidence: { tone: "agree", label: "Sepakat" },
    };
  }

  return {
    id: "aktivitas",
    label: "Aktivitas",
    title: "Cocok untuk kegiatan luar",
    detail: "Kedua sumber mendukung jalan, belanja, atau olahraga ringan.",
    confidence: { tone: "agree", label: "Sepakat" },
  };
}

function withAirQualityNote(
  card: AdviceCard,
  airQuality?: { effectivePm25: number | null } | null,
): AdviceCard {
  const pm25 = airQuality?.effectivePm25 ?? null;
  if (pm25 === null || pm25 < 55.5) return card;
  const note = ` Kualitas udara sedang tidak sehat (PM2.5 ${Math.round(pm25)} µg/m³); pertimbangkan masker atau kurangi olahraga berat di luar.`;
  return {
    ...card,
    detail: `${card.detail}${note}`,
    confidence:
      card.confidence?.tone === "agree" || !card.confidence
        ? { tone: "caution", label: "Waspada PM2.5" }
        : card.confidence,
  };
}

const PERSISTENCE_WINDOW_MS = 3.5 * 3_600_000;

function applyCalibrationToRecommendations(
  cards: AdviceCard[],
  active: ForecastSlot,
  activeComparison: SlotComparison | undefined,
  calibrationContext?: RecommendationCalibrationContext | null,
): AdviceCard[] {
  if (!calibrationContext) return cards;
  const { currentConfirmation, calibration } = calibrationContext;

  let pakaian = cards[0];
  let hujan = cards[1];
  const makanan = cards[2];
  let jemuran = cards[3];
  let aktivitas = cards[4];

  let hujanOverridden = false;
  let pakaianAnnotated = false;

  const isCurrentSlotMismatch = Boolean(
    currentConfirmation &&
      currentConfirmation.slotDatetime === active.datetime &&
      currentConfirmation.verdict === "mismatch",
  );

  if (isCurrentSlotMismatch && currentConfirmation) {
    const cond = currentConfirmation.actualCondition;
    if (cond === "storm" || cond === "heavy_rain" || cond === "light_rain") {
      const condLabel = actualConditionInfo(cond).label.toLowerCase();
      hujanOverridden = true;

      if (cond === "storm") {
        hujan = {
          ...hujan,
          title: "Pakai jas hujan",
          detail: `Berdasarkan laporan Anda saat ini (${condLabel}), kondisi lebih berat dari prakiraan ${active.weatherDesc.toLowerCase()}. Hindari payung saat angin atau petir.`,
          confidence: { tone: "caution", label: "Laporan Anda saat ini" },
        };
      } else if (cond === "heavy_rain") {
        hujan = {
          ...hujan,
          title: "Jas hujan lebih aman",
          detail: `Berdasarkan laporan Anda saat ini (${condLabel}), hujan turun lebih kuat dari prakiraan ${active.weatherDesc.toLowerCase()}. Jas hujan lebih melindungi.`,
          confidence: { tone: "caution", label: "Laporan Anda saat ini" },
        };
      } else {
        const shouldKeepRaincoat =
          hujan.title === "Pakai jas hujan" || hujan.title === "Jas hujan lebih aman";
        hujan = {
          ...hujan,
          title: shouldKeepRaincoat ? hujan.title : "Bawa payung",
          detail: `Berdasarkan laporan Anda saat ini (${condLabel}), siapkan perlindungan meski prakiraan mencatat ${active.weatherDesc.toLowerCase()}.`,
          confidence: { tone: "caution", label: "Laporan Anda saat ini" },
        };
      }

      const alreadyPostponingLaundry =
        jemuran.title === "Tunda menjemur" ||
        jemuran.title === "Tunda menjemur atau siapkan penutup" ||
        jemuran.title === "Jemur besok pagi";
      if (!alreadyPostponingLaundry) {
        jemuran = {
          ...jemuran,
          title: "Angkat atau tunda jemuran",
          detail: `Laporan Anda mencatat ${condLabel} saat ini. Amankan jemuran di tempat beratap terlebih dulu.`,
          confidence: { tone: "caution", label: "Laporan Anda saat ini" },
        };
      }

      if (cond === "storm") {
        aktivitas = {
          ...aktivitas,
          title: "Lebih aman di dalam ruangan",
          detail: `Laporan Anda mencatat ${condLabel} saat ini. Tunda aktivitas luar ruangan sampai kondisi mereda.`,
          confidence: { tone: "caution", label: "Laporan Anda saat ini" },
        };
      } else if (
        aktivitas.title === "Cocok untuk kegiatan luar" ||
        aktivitas.title === "Jalan santai masih nyaman" ||
        aktivitas.title === "Olahraga pagi atau sore"
      ) {
        aktivitas = {
          ...aktivitas,
          title: "Pilih kegiatan singkat di luar",
          detail: `Laporan Anda mencatat ${condLabel} saat ini. Pilih aktivitas dekat tempat berteduh.`,
          confidence: { tone: "caution", label: "Laporan Anda saat ini" },
        };
      }
    } else if (cond !== null && actualConditionIsRain(cond) === false && isRain(active.weather)) {
      const condLabel = actualConditionInfo(cond).label.toLowerCase();
      hujanOverridden = true;
      hujan = {
        ...hujan,
        detail: `${hujan.detail} Catatan laporan Anda: saat ini masih ${condLabel}; tetap waspada jika awan kembali menebal.`,
      };
    }

    if (currentConfirmation.actualTempFeel === "warmer") {
      pakaianAnnotated = true;
      pakaian = {
        ...pakaian,
        detail: `${pakaian.detail} Laporan Anda: udara terasa lebih panas dari prakiraan, pilih bahan yang lebih adem.`,
      };
    } else if (currentConfirmation.actualTempFeel === "cooler") {
      pakaianAnnotated = true;
      pakaian = {
        ...pakaian,
        detail: `${pakaian.detail} Laporan Anda: udara terasa lebih dingin dari prakiraan, pertimbangkan lapisan tambahan.`,
      };
    }
  } else if (
    currentConfirmation &&
    currentConfirmation.slotDatetime !== active.datetime &&
    currentConfirmation.verdict === "mismatch" &&
    actualConditionIsRain(currentConfirmation.actualCondition) === true
  ) {
    const activeMs = Date.parse(active.datetime);
    const confSlotMs = Date.parse(currentConfirmation.slotDatetime);
    const diffMs = activeMs - confSlotMs;
    if (Number.isFinite(diffMs) && diffMs > 0 && diffMs <= PERSISTENCE_WINDOW_MS) {
      if (hujan.title === "Tidak perlu payung" && currentConfirmation.actualCondition) {
        const condLabel = actualConditionInfo(currentConfirmation.actualCondition).label.toLowerCase();
        const prevHour = currentConfirmation.localDatetime.slice(11, 16);
        hujanOverridden = true;
        hujan = {
          ...hujan,
          title: "Sedia payung lipat",
          detail: `${hujan.detail} Anda melaporkan ${condLabel} pada slot pukul ${prevHour}, sehingga sisa hujan masih mungkin terjadi.`,
          confidence: { tone: "info", label: "Laporan terbaru Anda" },
        };
      }
    }
  }

  if (calibration?.isCalibrationActive) {
    if (!hujanOverridden) {
      const extProb = activeComparison?.external.precipitationProbability ?? 0;
      const humidOrCloudy = active.cloudCover >= 65 || active.humidity >= 80 || extProb >= 20;

      if (
        calibration.rainBias === "underpredicts_rain" &&
        hujan.title === "Tidak perlu payung" &&
        humidOrCloudy
      ) {
        hujan = {
          ...hujan,
          title: "Pertimbangkan payung lipat",
          detail: `${hujan.detail} Riwayat lokal mencatat hujan ${calibration.missedRainCount} kali saat prakiraan BMKG kering.`,
          confidence: { tone: "info", label: "Kalibrasi lokal" },
        };
      } else if (
        activeComparison?.rainDisagreement &&
        (calibration.preferredSource === "open-meteo" || calibration.preferredSource === "bmkg")
      ) {
        const betterName = calibration.preferredSource === "open-meteo" ? "Open-Meteo" : "BMKG";
        hujan = {
          ...hujan,
          detail: `${hujan.detail} Di lokasi ini, riwayat Anda (${calibration.comparedCount} laporan) menunjukkan ${betterName} lebih sering sesuai.`,
        };
      }
    }

    if (!pakaianAnnotated) {
      if (calibration.tempFeelBias === "warmer") {
        pakaian = {
          ...pakaian,
          detail: `${pakaian.detail} Riwayat Anda di sini sering terasa lebih panas dari prakiraan.`,
        };
      } else if (calibration.tempFeelBias === "cooler") {
        pakaian = {
          ...pakaian,
          detail: `${pakaian.detail} Riwayat Anda di sini sering terasa lebih dingin dari prakiraan.`,
        };
      }
    }
  }

  return [pakaian, hujan, makanan, jemuran, aktivitas];
}

export function buildRecommendations(
  active: ForecastSlot,
  slots: ForecastSlot[],
  comparisons?: ReadonlyMap<string, SlotComparison>,
  airQuality?: { effectivePm25: number | null } | null,
  calibrationContext?: RecommendationCalibrationContext | null,
): AdviceCard[] {
  const upcoming = sameDaySlots(active, slots);
  const activeComparison = comparisons?.get(active.datetime);
  const rawActivity = activityAdvice(active, upcoming, comparisons);
  const rainOrStorm =
    isRain(active.weather) ||
    isStorm(active.weather) ||
    Boolean(activeComparison?.externalPredictsRain) ||
    activeComparison?.external.rainTier === "storm";
  const activity = rainOrStorm ? rawActivity : withAirQualityNote(rawActivity, airQuality);

  const cards: AdviceCard[] = [
    clothingAdvice(active, activeComparison),
    rainAdvice(active, upcoming, comparisons),
    foodAdvice(active, activeComparison),
    laundryAdvice(active, upcoming, comparisons),
    activity,
  ];

  return applyCalibrationToRecommendations(cards, active, activeComparison, calibrationContext);
}

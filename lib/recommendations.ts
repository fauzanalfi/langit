import type { ForecastSlot } from "@/lib/types";
import { isNightHour, weatherMood } from "@/lib/weather-theme";

export type AdviceCard = {
  id: "pakaian" | "hujan" | "makanan" | "jemuran" | "aktivitas";
  label: string;
  title: string;
  detail: string;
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
  return slots.filter(
    (slot) =>
      slot.localDatetime.slice(0, 10) === day &&
      new Date(slot.datetime).getTime() >= new Date(active.datetime).getTime(),
  );
}

function clothingAdvice(slot: ForecastSlot): AdviceCard {
  const night = isNightHour(slot.localDatetime);
  const humid = slot.humidity >= 85;
  const sunny = weatherMood(slot.weather) === "clear" || weatherMood(slot.weather) === "partly";
  const windy = slot.windSpeed >= 20;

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
  if (windy && slot.temperature < 28) detail += " Angin cukup kencang, jadi lapisan tipis berguna.";

  return { id: "pakaian", label: "Pakaian", title, detail };
}

function rainAdvice(active: ForecastSlot, upcoming: ForecastSlot[]): AdviceCard {
  const laterRain = upcoming.find((slot) => slot.datetime !== active.datetime && isRain(slot.weather));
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

function foodAdvice(slot: ForecastSlot): AdviceCard {
  const hour = hourOf(slot);
  const mood = weatherMood(slot.weather);
  const hot = slot.temperature >= 31;
  const night = isNightHour(slot.localDatetime);

  if (mood === "storm" || mood === "rain") {
    if (night || hour < 10) {
      return {
        id: "makanan",
        label: "Makanan",
        title: "Soto atau bubur hangat",
        detail: "Hujan membuat makanan berkuah lebih pas, terutama pagi atau malam.",
      };
    }
    return {
      id: "makanan",
      label: "Makanan",
      title: "Bakso atau mie ayam",
      detail: "Cuaca basah cocok untuk makanan hangat yang mengenyangkan.",
    };
  }

  if (hot && !night) {
    return {
      id: "makanan",
      label: "Makanan",
      title: "Es kelapa muda atau rujak",
      detail: "Siang panas. Minuman dingin dan buah lebih menyegarkan daripada makanan berat.",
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
    return {
      id: "makanan",
      label: "Makanan",
      title: slot.temperature < 26 ? "Wedang jahe dan pecel" : "Ikan bakar atau pecel",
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

function laundryAdvice(active: ForecastSlot, upcoming: ForecastSlot[]): AdviceCard {
  const rainSoon = upcoming.some((slot) => isRain(slot.weather));
  const sunny = weatherMood(active.weather) === "clear" || weatherMood(active.weather) === "partly";
  const night = isNightHour(active.localDatetime);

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

function activityAdvice(active: ForecastSlot, upcoming: ForecastSlot[]): AdviceCard {
  const rainSoon = isRain(active.weather) || upcoming.some((slot) => isRain(slot.weather));
  const storm = isStorm(active.weather) || upcoming.some((slot) => isStorm(slot.weather));
  const hot = active.temperature >= 32;
  const night = isNightHour(active.localDatetime);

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

export function buildRecommendations(active: ForecastSlot, slots: ForecastSlot[]): AdviceCard[] {
  const upcoming = sameDaySlots(active, slots);
  return [
    clothingAdvice(active),
    rainAdvice(active, upcoming),
    foodAdvice(active),
    laundryAdvice(active, upcoming),
    activityAdvice(active, upcoming),
  ];
}

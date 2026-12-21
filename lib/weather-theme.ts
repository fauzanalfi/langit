export type WeatherMood = "clear" | "partly" | "cloudy" | "fog" | "rain" | "storm";

export type SkyColors = {
  from: string;
  via: string;
  to: string;
};

export type RainIntensity = "none" | "light" | "heavy";

export type SkyScene = {
  mood: WeatherMood;
  night: boolean;
  rainIntensity: RainIntensity;
  windFactor: number;
  cloudDensity: number;
  colors: SkyColors;
};

const DEFAULT_COLORS: SkyColors = {
  from: "#1d6fb8",
  via: "#4aa3dc",
  to: "#f6d48a",
};

function clamp(value: number, min: number, max: number) {
  return Math.min(max, Math.max(min, value));
}

export function weatherMood(code: number): WeatherMood {
  if (code === 0 || code === 1) return "clear";
  if (code === 2) return "partly";
  if (code === 3 || code === 4) return "cloudy";
  if (code === 10 || code === 45) return "fog";
  if (code === 17 || code >= 95) return "storm";
  if (code >= 60) return "rain";
  return "cloudy";
}

export function isNightHour(localDatetime: string) {
  const hour = Number(localDatetime.slice(11, 13));
  return hour < 6 || hour >= 18;
}

export function themeColors(code: number, localDatetime: string): SkyColors {
  const night = isNightHour(localDatetime);
  const mood = weatherMood(code);

  if (mood === "storm") {
    return night
      ? { from: "#12081f", via: "#1c1633", to: "#2a1840" }
      : { from: "#243044", via: "#3a465c", to: "#5b4b63" };
  }
  if (mood === "rain") {
    return night
      ? { from: "#071526", via: "#12304a", to: "#1b4660" }
      : { from: "#3d5c73", via: "#4f7388", to: "#6d8ea0" };
  }
  if (mood === "fog") {
    return night
      ? { from: "#1a2228", via: "#2c383f", to: "#44545c" }
      : { from: "#8b9aa3", via: "#a7b4ba", to: "#c5ced2" };
  }
  if (mood === "cloudy") {
    return night
      ? { from: "#101826", via: "#1c2a3d", to: "#2b3d52" }
      : { from: "#5d7388", via: "#7d93a6", to: "#a9bcc8" };
  }
  if (mood === "partly") {
    return night
      ? { from: "#0b1730", via: "#173056", to: "#244872" }
      : { from: "#3d7eb5", via: "#6aa7d4", to: "#f0c27a" };
  }
  return night
    ? { from: "#050814", via: "#101a38", to: "#1c2d5a" }
    : DEFAULT_COLORS;
}

export function themeGradient(code: number, localDatetime: string) {
  const night = isNightHour(localDatetime);
  const mood = weatherMood(code);

  if (mood === "storm") {
    return night
      ? "from-[#12081f] via-[#1c1633] to-[#2a1840]"
      : "from-[#243044] via-[#3a465c] to-[#5b4b63]";
  }
  if (mood === "rain") {
    return night
      ? "from-[#071526] via-[#12304a] to-[#1b4660]"
      : "from-[#3d5c73] via-[#4f7388] to-[#6d8ea0]";
  }
  if (mood === "fog") {
    return night
      ? "from-[#1a2228] via-[#2c383f] to-[#44545c]"
      : "from-[#8b9aa3] via-[#a7b4ba] to-[#c5ced2]";
  }
  if (mood === "cloudy") {
    return night
      ? "from-[#101826] via-[#1c2a3d] to-[#2b3d52]"
      : "from-[#5d7388] via-[#7d93a6] to-[#a9bcc8]";
  }
  if (mood === "partly") {
    return night
      ? "from-[#0b1730] via-[#173056] to-[#244872]"
      : "from-[#3d7eb5] via-[#6aa7d4] to-[#f0c27a]";
  }
  return night
    ? "from-[#050814] via-[#101a38] to-[#1c2d5a]"
    : "from-[#1d6fb8] via-[#4aa3dc] to-[#f6d48a]";
}

export function getSkyScene(
  slot: { weather: number; localDatetime: string; windSpeed?: number; cloudCover?: number } | null,
): SkyScene {
  if (!slot) {
    return {
      mood: "clear",
      night: false,
      rainIntensity: "none",
      windFactor: 0.25,
      cloudDensity: 0,
      colors: DEFAULT_COLORS,
    };
  }

  const mood = weatherMood(slot.weather);
  const night = isNightHour(slot.localDatetime);
  const rainIntensity: RainIntensity =
    mood === "storm" || (mood === "rain" && slot.weather >= 63)
      ? "heavy"
      : mood === "rain"
        ? "light"
        : "none";
  const windFactor = clamp((slot.windSpeed ?? 8) / 35, 0.15, 1);

  let cloudDensity = 0;
  if (mood === "partly") {
    cloudDensity = clamp((slot.cloudCover ?? 50) / 100, 0.35, 0.65);
  } else if (mood === "cloudy") {
    cloudDensity = clamp((slot.cloudCover ?? 85) / 100, 0.7, 1);
  } else if (mood === "rain" || mood === "storm") {
    cloudDensity = clamp((slot.cloudCover ?? 95) / 100, 0.85, 1);
  } else if (mood === "fog") {
    cloudDensity = 0.25;
  }

  return {
    mood,
    night,
    rainIntensity,
    windFactor,
    cloudDensity,
    colors: themeColors(slot.weather, slot.localDatetime),
  };
}

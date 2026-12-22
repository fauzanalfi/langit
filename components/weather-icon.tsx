import {
  Cloud,
  CloudFog,
  CloudLightning,
  CloudMoon,
  CloudRain,
  CloudSun,
  Moon,
  Sun,
} from "lucide-react";
import { isNightHour, weatherMood, type WeatherMood } from "@/lib/weather-theme";
import { cn } from "@/lib/utils";

export function WeatherIcon({
  code,
  mood,
  localDatetime,
  className,
  animate = false,
}: {
  code?: number;
  mood?: WeatherMood;
  localDatetime: string;
  className?: string;
  animate?: boolean;
}) {
  const resolvedMood = mood ?? weatherMood(code ?? 3);
  const night = isNightHour(localDatetime);
  const motionClass = animate
    ? resolvedMood === "clear"
      ? "weather-icon-glow"
      : "weather-icon-float"
    : undefined;
  const iconClass = cn("shrink-0", motionClass, className);

  if (resolvedMood === "storm") return <CloudLightning className={iconClass} aria-hidden />;
  if (resolvedMood === "rain") return <CloudRain className={iconClass} aria-hidden />;
  if (resolvedMood === "fog") return <CloudFog className={iconClass} aria-hidden />;
  if (resolvedMood === "cloudy") return <Cloud className={iconClass} aria-hidden />;
  if (resolvedMood === "partly") {
    return night ? <CloudMoon className={iconClass} aria-hidden /> : <CloudSun className={iconClass} aria-hidden />;
  }
  return night ? <Moon className={iconClass} aria-hidden /> : <Sun className={iconClass} aria-hidden />;
}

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
import { isNightHour, weatherMood } from "@/lib/weather-theme";
import { cn } from "@/lib/utils";

export function WeatherIcon({
  code,
  localDatetime,
  className,
  animate = false,
}: {
  code: number;
  localDatetime: string;
  className?: string;
  animate?: boolean;
}) {
  const mood = weatherMood(code);
  const night = isNightHour(localDatetime);
  const motionClass = animate
    ? mood === "clear"
      ? "weather-icon-glow"
      : "weather-icon-float"
    : undefined;
  const iconClass = cn("shrink-0", motionClass, className);

  if (mood === "storm") return <CloudLightning className={iconClass} aria-hidden />;
  if (mood === "rain") return <CloudRain className={iconClass} aria-hidden />;
  if (mood === "fog") return <CloudFog className={iconClass} aria-hidden />;
  if (mood === "cloudy") return <Cloud className={iconClass} aria-hidden />;
  if (mood === "partly") {
    return night ? <CloudMoon className={iconClass} aria-hidden /> : <CloudSun className={iconClass} aria-hidden />;
  }
  return night ? <Moon className={iconClass} aria-hidden /> : <Sun className={iconClass} aria-hidden />;
}

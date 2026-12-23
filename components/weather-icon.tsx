"use client";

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
import { useWeatherIconStyle } from "@/lib/icon-preferences";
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
  const iconStyle = useWeatherIconStyle();
  const resolvedMood = mood ?? weatherMood(code ?? 3);
  const night = isNightHour(localDatetime);
  const motionClass = animate
    ? resolvedMood === "clear"
      ? "weather-icon-glow"
      : "weather-icon-float"
    : undefined;
  const iconClass = cn("shrink-0", motionClass, className);

  if (iconStyle === "color") {
    return (
      <ColoredWeatherIcon
        mood={resolvedMood}
        night={night}
        className={iconClass}
      />
    );
  }

  if (resolvedMood === "storm") return <CloudLightning className={iconClass} aria-hidden />;
  if (resolvedMood === "rain") return <CloudRain className={iconClass} aria-hidden />;
  if (resolvedMood === "fog") return <CloudFog className={iconClass} aria-hidden />;
  if (resolvedMood === "cloudy") return <Cloud className={iconClass} aria-hidden />;
  if (resolvedMood === "partly") {
    return night ? <CloudMoon className={iconClass} aria-hidden /> : <CloudSun className={iconClass} aria-hidden />;
  }
  return night ? <Moon className={iconClass} aria-hidden /> : <Sun className={iconClass} aria-hidden />;
}

function ColoredWeatherIcon({
  mood,
  night,
  className,
}: {
  mood: WeatherMood;
  night: boolean;
  className?: string;
}) {
  return (
    <svg viewBox="0 0 64 64" className={className} aria-hidden>
      {mood === "clear" && !night ? <SunShape /> : null}
      {mood === "clear" && night ? <MoonShape /> : null}
      {mood === "partly" && !night ? (
        <>
          <SunShape cx={24} cy={22} scale={0.72} />
          <CloudShape y={8} />
        </>
      ) : null}
      {mood === "partly" && night ? (
        <>
          <MoonShape cx={24} cy={20} scale={0.7} />
          <CloudShape y={8} />
        </>
      ) : null}
      {mood === "cloudy" ? (
        <>
          <CloudShape x={-6} y={2} opacity={0.72} />
          <CloudShape x={4} y={8} />
        </>
      ) : null}
      {mood === "fog" ? (
        <>
          <CloudShape y={-2} />
          <FogLines />
        </>
      ) : null}
      {mood === "rain" ? (
        <>
          <CloudShape y={-4} />
          <RainDrops />
        </>
      ) : null}
      {mood === "storm" ? (
        <>
          <CloudShape y={-6} />
          <RainDrops short />
          <LightningBolt />
        </>
      ) : null}
    </svg>
  );
}

function SunShape({
  cx = 32,
  cy = 32,
  scale = 1,
}: {
  cx?: number;
  cy?: number;
  scale?: number;
}) {
  return (
    <g transform={`translate(${cx} ${cy}) scale(${scale}) translate(-32 -32)`}>
      <circle cx="32" cy="32" r="11" fill="#FFD15C" />
      {[0, 45, 90, 135, 180, 225, 270, 315].map((angle) => (
        <rect
          key={angle}
          x="30.4"
          y="8"
          width="3.2"
          height="8"
          rx="1.6"
          fill="#FFC53D"
          transform={`rotate(${angle} 32 32)`}
        />
      ))}
    </g>
  );
}

function MoonShape({
  cx = 32,
  cy = 32,
  scale = 1,
}: {
  cx?: number;
  cy?: number;
  scale?: number;
}) {
  return (
    <g transform={`translate(${cx} ${cy}) scale(${scale}) translate(-32 -32)`}>
      <path
        d="M38.5 14.5c-9.2 1.4-16 9.3-16 18.8 0 10.4 8.4 18.8 18.8 18.8 3.4 0 6.6-.9 9.3-2.5-3.8 6.3-10.7 10.4-18.6 10.4C18.8 60 9 50.2 9 38.1 9 26.4 18.1 16.8 29.6 16c3.1-.2 6.1.3 8.9 1.5Z"
        fill="#F0D978"
        stroke="#C4A84A"
        strokeWidth="1.2"
      />
      <circle cx="24" cy="30" r="1.6" fill="#D4B85A" opacity="0.85" />
      <circle cx="30" cy="40" r="2.1" fill="#D4B85A" opacity="0.75" />
    </g>
  );
}

function CloudShape({
  x = 0,
  y = 0,
  opacity = 1,
}: {
  x?: number;
  y?: number;
  opacity?: number;
}) {
  return (
    <g transform={`translate(${x} ${y})`} opacity={opacity}>
      <path
        d="M20 42c-6.1 0-11-4.7-11-10.5 0-5.2 3.8-9.5 8.8-10.3C19.4 15.4 24.8 12 31 12c7.3 0 13.4 5 14.7 11.7 4.8.7 8.3 4.8 8.3 9.7 0 5.4-4.4 9.6-9.8 9.6H20Z"
        fill="#D5E3EF"
        stroke="#3E5568"
        strokeWidth="1.8"
      />
    </g>
  );
}

function RainDrops({ short = false }: { short?: boolean }) {
  const drops = short
    ? [
        [22, 46, 22, 52],
        [32, 48, 32, 54],
      ]
    : [
        [20, 46, 18, 56],
        [32, 47, 30, 58],
        [44, 46, 42, 56],
      ];
  return (
    <g stroke="#6EC4F5" strokeWidth="2.6" strokeLinecap="round">
      {drops.map(([x1, y1, x2, y2]) => (
        <line key={`${x1}-${y1}`} x1={x1} y1={y1} x2={x2} y2={y2} />
      ))}
    </g>
  );
}

function FogLines() {
  return (
    <g stroke="#C5D4E0" strokeWidth="2.8" strokeLinecap="round">
      <line x1="16" y1="46" x2="48" y2="46" />
      <line x1="20" y1="52" x2="44" y2="52" />
      <line x1="18" y1="58" x2="40" y2="58" />
    </g>
  );
}

function LightningBolt() {
  return (
    <path
      d="M34 40.5 27.5 52h6.2L30 61.5 42.5 47.2h-6.4L39.8 40.5H34Z"
      fill="#FFE066"
      stroke="#F5C542"
      strokeWidth="0.8"
      strokeLinejoin="round"
    />
  );
}

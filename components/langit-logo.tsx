import { useId } from "react";
import { cn } from "@/lib/utils";

const CLOUD_PATH =
  "M 171 379 A 62 62 0 0 1 165.35 255.26 A 84 84 0 0 1 330.97 272.85 A 54 54 0 1 1 345 379 Z";

export function LangitLogo({
  className,
  variant = "mark",
}: {
  className?: string;
  variant?: "mark" | "tile";
}) {
  const uid = useId().replace(/[^a-zA-Z0-9_-]/g, "");
  const skyId = `langit-sky-${uid}`;
  const auraId = `langit-aura-${uid}`;
  const sunId = `langit-sun-${uid}`;
  const cloudId = `langit-cloud-${uid}`;
  const shadowId = `langit-shadow-${uid}`;
  const tileId = `langit-tile-${uid}`;

  if (variant === "tile") {
    return (
      <svg
        xmlns="http://www.w3.org/2000/svg"
        viewBox="0 0 512 512"
        fill="none"
        aria-hidden="true"
        className={cn("shrink-0", className)}
      >
        <defs>
          <linearGradient id={skyId} x1="0" y1="0" x2="512" y2="512" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#165FA8" />
            <stop offset="52%" stopColor="#2F8CD6" />
            <stop offset="100%" stopColor="#68BCEB" />
          </linearGradient>
          <radialGradient id={auraId} cx="327" cy="209" r="196" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#FFF1B8" stopOpacity="0.42" />
            <stop offset="55%" stopColor="#F6D48A" stopOpacity="0.14" />
            <stop offset="100%" stopColor="#F6D48A" stopOpacity="0" />
          </radialGradient>
          <linearGradient id={sunId} x1="274" y1="156" x2="380" y2="262" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#FFF3BD" />
            <stop offset="52%" stopColor="#F8CB5C" />
            <stop offset="100%" stopColor="#EE9F36" />
          </linearGradient>
          <linearGradient id={cloudId} x1="256" y1="191" x2="256" y2="379" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#FFFFFF" />
            <stop offset="100%" stopColor="#EDF5FC" />
          </linearGradient>
          <filter
            id={shadowId}
            x="70"
            y="160"
            width="372"
            height="260"
            filterUnits="userSpaceOnUse"
            colorInterpolationFilters="sRGB"
          >
            <feDropShadow
              dx="0"
              dy="10"
              stdDeviation="12"
              floodColor="#0D3E6E"
              floodOpacity="0.22"
            />
          </filter>
          <clipPath id={tileId}>
            <rect width="512" height="512" rx="116" />
          </clipPath>
        </defs>
        <g clipPath={`url(#${tileId})`}>
          <rect width="512" height="512" fill={`url(#${skyId})`} />
          <g transform="translate(256 256) scale(1.15) translate(-256 -256)">
            <circle cx="327" cy="209" r="196" fill={`url(#${auraId})`} />
            <circle cx="327" cy="209" r="76" fill={`url(#${sunId})`} />
            <path d={CLOUD_PATH} fill={`url(#${cloudId})`} filter={`url(#${shadowId})`} />
          </g>
        </g>
        <rect
          x="1.5"
          y="1.5"
          width="509"
          height="509"
          rx="114.5"
          fill="none"
          stroke="#ffffff"
          strokeOpacity="0.16"
          strokeWidth="3"
        />
      </svg>
    );
  }

  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="92 112 328 292"
      fill="none"
      aria-hidden="true"
      className={cn("shrink-0", className)}
    >
      <defs>
        <linearGradient id={sunId} x1="274" y1="156" x2="380" y2="262" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#FFF3BD" />
          <stop offset="52%" stopColor="#F8CB5C" />
          <stop offset="100%" stopColor="#EE9F36" />
        </linearGradient>
        <linearGradient id={cloudId} x1="256" y1="191" x2="256" y2="379" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#FFFFFF" />
          <stop offset="100%" stopColor="#EDF5FC" />
        </linearGradient>
        <filter
          id={shadowId}
          x="70"
          y="160"
          width="372"
          height="260"
          filterUnits="userSpaceOnUse"
          colorInterpolationFilters="sRGB"
        >
          <feDropShadow
            dx="0"
            dy="8"
            stdDeviation="10"
            floodColor="#0D3E6E"
            floodOpacity="0.24"
          />
        </filter>
      </defs>
      <circle cx="327" cy="209" r="76" fill={`url(#${sunId})`} />
      <path d={CLOUD_PATH} fill={`url(#${cloudId})`} filter={`url(#${shadowId})`} />
    </svg>
  );
}

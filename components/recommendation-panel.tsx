import {
  Footprints,
  Shirt,
  Soup,
  SunMedium,
  Umbrella,
} from "lucide-react";
import type { AdviceCard, AdviceConfidence } from "@/lib/recommendations";
import { cn } from "@/lib/utils";

const icons = {
  pakaian: Shirt,
  hujan: Umbrella,
  makanan: Soup,
  jemuran: SunMedium,
  aktivitas: Footprints,
};

function confidenceClasses(tone: AdviceConfidence["tone"]) {
  if (tone === "agree") {
    return "border-emerald-300/30 bg-emerald-400/15 text-emerald-50";
  }
  if (tone === "caution") {
    return "border-amber-300/40 bg-amber-400/20 text-amber-50";
  }
  return "border-white/20 bg-white/15 text-white/90";
}

export function RecommendationPanel({
  items,
  context,
  onOpenComparison,
}: {
  items: AdviceCard[];
  context: string;
  onOpenComparison?: () => void;
}) {
  return (
    <section className="mt-6 rounded-3xl bg-white/10 p-4 backdrop-blur">
      <div className="flex flex-wrap items-end justify-between gap-2">
        <h2 className="text-sm font-medium tracking-wide text-white/75">SARAN HARIAN</h2>
        <p className="text-xs text-white/60">{context}</p>
      </div>
      <div className="mt-3 grid gap-3 sm:grid-cols-2">
        {items.map((item, index) => {
          const Icon = icons[item.id];
          return (
            <article
              key={item.id}
              className={`rounded-2xl bg-black/15 px-4 py-3 ${index === items.length - 1 ? "sm:col-span-2" : ""}`}
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2 text-sm text-white/70">
                  <Icon className="size-4 shrink-0" aria-hidden />
                  <span>{item.label}</span>
                </div>
                {item.confidence ? (
                  <span
                    className={cn(
                      "rounded-full border px-2 py-0.5 text-[11px] leading-tight font-medium",
                      confidenceClasses(item.confidence.tone),
                    )}
                  >
                    {item.confidence.label}
                  </span>
                ) : null}
              </div>
              <p className="mt-2 text-lg font-medium">{item.title}</p>
              <p className="mt-1 text-sm text-white/75">{item.detail}</p>
            </article>
          );
        })}
      </div>
      <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-xs text-white/55">
        <p>Saran ini membantu kegiatan sehari-hari. Ikuti peringatan resmi BMKG jika ada.</p>
        {onOpenComparison ? (
          <button
            type="button"
            onClick={onOpenComparison}
            className="shrink-0 font-medium text-white/80 underline underline-offset-4 transition hover:text-white"
          >
            Lihat perbandingan sumber
          </button>
        ) : null}
      </div>
    </section>
  );
}

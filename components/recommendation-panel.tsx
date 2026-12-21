import {
  Footprints,
  Shirt,
  Soup,
  SunMedium,
  Umbrella,
} from "lucide-react";
import type { AdviceCard } from "@/lib/recommendations";

const icons = {
  pakaian: Shirt,
  hujan: Umbrella,
  makanan: Soup,
  jemuran: SunMedium,
  aktivitas: Footprints,
};

export function RecommendationPanel({
  items,
  context,
}: {
  items: AdviceCard[];
  context: string;
}) {
  return (
    <section className="mt-6 rounded-3xl bg-white/10 p-4 backdrop-blur">
      <div className="flex items-end justify-between gap-3">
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
              <div className="flex items-center gap-2 text-sm text-white/70">
                <Icon className="size-4" aria-hidden />
                {item.label}
              </div>
              <p className="mt-2 text-lg font-medium">{item.title}</p>
              <p className="mt-1 text-sm text-white/75">{item.detail}</p>
            </article>
          );
        })}
      </div>
      <p className="mt-3 text-xs text-white/55">
        Saran ini membantu kegiatan sehari-hari. Ikuti peringatan resmi BMKG jika ada.
      </p>
    </section>
  );
}

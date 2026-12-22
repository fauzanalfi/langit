import type { Metadata } from "next";
import { WeatherEmbed } from "@/components/weather-embed";

export const metadata: Metadata = {
  title: "Widget Cuaca — Langit BMKG",
  description: "Widget cuaca ringkas tingkat kelurahan dari Data Terbuka BMKG oleh Langit.",
  robots: {
    index: false,
    follow: false,
  },
};

export default function EmbedPage() {
  return <WeatherEmbed />;
}

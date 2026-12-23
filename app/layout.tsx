import type { Metadata, Viewport } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import { PwaRegistrar } from "@/components/pwa-controls";
import { withBasePath } from "@/lib/base-path";
import "./globals.css";

const geistSans = Geist({
  variable: "--font-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

export const viewport: Viewport = {
  themeColor: "#14548c",
  viewportFit: "cover",
};

const siteUrl = process.env.NEXT_PUBLIC_SITE_URL?.trim() || "https://fauzan.ai.id/langit/";

export const metadata: Metadata = {
  metadataBase: new URL(siteUrl),
  applicationName: "Langit",
  title: "Langit — Cuaca Indonesia dari BMKG",
  description:
    "Prakiraan cuaca kelurahan di Indonesia, peringatan dini, dan gempa terkini dari data resmi BMKG.",
  openGraph: {
    title: "Langit — Cuaca Indonesia dari BMKG",
    description:
      "Prakiraan cuaca kelurahan di Indonesia, peringatan dini, dan gempa terkini dari Data Terbuka BMKG.",
    locale: "id_ID",
    type: "website",
    siteName: "Langit",
    images: [
      {
        url: withBasePath("/icons/icon-512.png"),
        width: 512,
        height: 512,
        alt: "Logo Langit",
      },
    ],
  },
  twitter: {
    card: "summary",
    title: "Langit — Cuaca Indonesia dari BMKG",
    description:
      "Prakiraan cuaca kelurahan di Indonesia, peringatan dini, dan gempa terkini dari Data Terbuka BMKG.",
    images: [withBasePath("/icons/icon-512.png")],
  },
  icons: {
    icon: [
      { url: withBasePath("/favicon.ico"), sizes: "48x48", type: "image/x-icon" },
      { url: withBasePath("/icon.svg"), type: "image/svg+xml", sizes: "any" },
    ],
    apple: [
      { url: withBasePath("/apple-icon.png"), sizes: "180x180", type: "image/png" },
    ],
  },
  appleWebApp: {
    capable: true,
    statusBarStyle: "black-translucent",
    title: "Langit",
  },
  formatDetection: {
    telephone: false,
  },
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="id"
      className={`${geistSans.variable} ${geistMono.variable} h-full antialiased`}
    >
      <body className="min-h-full flex flex-col">
        <PwaRegistrar />
        {children}
      </body>
    </html>
  );
}

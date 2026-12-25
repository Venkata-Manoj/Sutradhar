import type { Metadata, Viewport } from "next";
import {
  JetBrains_Mono,
  Noto_Sans,
  Noto_Sans_Devanagari,
  Noto_Sans_Kannada,
  Noto_Sans_Malayalam,
  Noto_Sans_Tamil,
  Noto_Sans_Telugu,
  Noto_Serif,
  Noto_Serif_Devanagari,
} from "next/font/google";
import { PwaRegister } from "@/components/PwaRegister";
import "./globals.css";

const notoSerif = Noto_Serif({
  subsets: ["latin"],
  variable: "--font-display",
  display: "swap",
});

const notoSerifDeva = Noto_Serif_Devanagari({
  subsets: ["devanagari"],
  variable: "--font-display-deva",
  display: "swap",
});

const notoSans = Noto_Sans({
  subsets: ["latin"],
  variable: "--font-sans",
  display: "swap",
});

const notoDeva = Noto_Sans_Devanagari({
  subsets: ["devanagari"],
  variable: "--font-deva",
  display: "swap",
});

const notoTamil = Noto_Sans_Tamil({
  subsets: ["tamil"],
  variable: "--font-tamil",
  display: "swap",
});

const notoTelugu = Noto_Sans_Telugu({
  subsets: ["telugu"],
  variable: "--font-telugu",
  display: "swap",
});

const notoKannada = Noto_Sans_Kannada({
  subsets: ["kannada"],
  variable: "--font-kannada",
  display: "swap",
});

const notoMalayalam = Noto_Sans_Malayalam({
  subsets: ["malayalam"],
  variable: "--font-malayalam",
  display: "swap",
});

const jetbrainsMono = JetBrains_Mono({
  subsets: ["latin"],
  variable: "--font-mono",
  display: "swap",
});

function resolveSiteUrl(): string {
  const explicit = process.env.NEXT_PUBLIC_SITE_URL?.trim();
  if (explicit) return explicit;
  const vercelProd = process.env.VERCEL_PROJECT_PRODUCTION_URL?.trim();
  if (vercelProd) return `https://${vercelProd.replace(/^https?:\/\//, "")}`;
  return "http://localhost:3000";
}

export const viewport: Viewport = {
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#141414" },
    { media: "(prefers-color-scheme: dark)", color: "#141414" },
  ],
};

export const metadata: Metadata = {
  metadataBase: new URL(resolveSiteUrl()),
  title: {
    default: "Sutradhar: Every plaque has a story. Hear it your way.",
    template: "%s · Sutradhar",
  },
  description:
    "Point at any plaque, sign or book page. Sutradhar explains it like a scholar, a friend or a storyteller, in 7 Indian languages.",
  openGraph: {
    type: "website",
    siteName: "Sutradhar",
    locale: "en_IN",
    title: "Sutradhar: Every plaque has a story. Hear it your way.",
    description:
      "Point at any plaque, sign or book page. Sutradhar explains it like a scholar, a friend or a storyteller, in your language.",
  },
  twitter: {
    card: "summary_large_image",
    title: "Sutradhar: Every plaque has a story. Hear it your way.",
    description:
      "Point at any plaque, sign or book page. Sutradhar explains it like a scholar, a friend or a storyteller, in your language.",
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  const fontVars = [
    notoSerif.variable,
    notoSerifDeva.variable,
    notoSans.variable,
    notoDeva.variable,
    notoTamil.variable,
    notoTelugu.variable,
    notoKannada.variable,
    notoMalayalam.variable,
    jetbrainsMono.variable,
  ].join(" ");

  return (
    <html lang="en" className={fontVars}>
      <body className="min-h-screen antialiased">
        {children}
        <PwaRegister />
      </body>
    </html>
  );
}

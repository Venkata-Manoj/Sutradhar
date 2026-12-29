import type { Metadata, Viewport } from "next";
import { Analytics } from "@vercel/analytics/react";
import {
  Atkinson_Hyperlegible,
  JetBrains_Mono,
  Noto_Sans,
  Noto_Sans_Bengali,
  Noto_Sans_Devanagari,
  Noto_Sans_Gujarati,
  Noto_Sans_Gurmukhi,
  Noto_Sans_Kannada,
  Noto_Sans_Malayalam,
  Noto_Sans_Oriya,
  Noto_Sans_Tamil,
  Noto_Sans_Telugu,
  Noto_Serif,
  Noto_Serif_Devanagari,
} from "next/font/google";
import { PwaRegister } from "@/components/PwaRegister";
import { OUTPUT_LANGUAGE_COUNT } from "@/lib/languages";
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
  preload: false,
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
  preload: false,
});

const notoBengali = Noto_Sans_Bengali({
  subsets: ["bengali"],
  variable: "--font-bengali",
  display: "swap",
  preload: false,
});

const notoGujarati = Noto_Sans_Gujarati({
  subsets: ["gujarati"],
  variable: "--font-gujarati",
  display: "swap",
  preload: false,
});

const notoGurmukhi = Noto_Sans_Gurmukhi({
  subsets: ["gurmukhi"],
  variable: "--font-gurmukhi",
  display: "swap",
  preload: false,
});

const notoOriya = Noto_Sans_Oriya({
  subsets: ["oriya"],
  variable: "--font-oriya",
  display: "swap",
  preload: false,
});

const notoTamil = Noto_Sans_Tamil({
  subsets: ["tamil"],
  variable: "--font-tamil",
  display: "swap",
  preload: false,
});

const notoTelugu = Noto_Sans_Telugu({
  subsets: ["telugu"],
  variable: "--font-telugu",
  display: "swap",
  preload: false,
});

const notoKannada = Noto_Sans_Kannada({
  subsets: ["kannada"],
  variable: "--font-kannada",
  display: "swap",
  preload: false,
});

const notoMalayalam = Noto_Sans_Malayalam({
  subsets: ["malayalam"],
  variable: "--font-malayalam",
  display: "swap",
  preload: false,
});

const atkinson = Atkinson_Hyperlegible({
  subsets: ["latin"],
  weight: ["400", "700"],
  variable: "--font-atkinson",
  display: "swap",
  preload: false,
});

const jetbrainsMono = JetBrains_Mono({
  subsets: ["latin"],
  variable: "--font-mono",
  display: "swap",
  preload: false,
});

function resolveSiteUrl(): string {
  const isVercel = Boolean(process.env.VERCEL);
  const explicit = process.env.NEXT_PUBLIC_SITE_URL?.trim();
  if (explicit && !(isVercel && /localhost|127\.0\.0\.1/i.test(explicit))) {
    return explicit;
  }
  const vercelProd = process.env.VERCEL_PROJECT_PRODUCTION_URL?.trim();
  if (vercelProd) return `https://${vercelProd.replace(/^https?:\/\//, "")}`;
  const vercelUrl = process.env.VERCEL_URL?.trim();
  if (vercelUrl) return `https://${vercelUrl.replace(/^https?:\/\//, "")}`;
  return "http://localhost:3000";
}

export const viewport: Viewport = {
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#4250d5" },
    { media: "(prefers-color-scheme: dark)", color: "#1d2248" },
  ],
};

export const metadata: Metadata = {
  metadataBase: new URL(resolveSiteUrl()),
  title: {
    default: "Sutradhar: Read any page in your language. Then actually remember it.",
    template: "%s · Sutradhar",
  },
  description: `Snap a book page, PDF chapter or notes. Hear it explained like a scholar, a friend or a storyteller across ${OUTPUT_LANGUAGE_COUNT} language modes, then quiz, teach it back and review.`,
  openGraph: {
    type: "website",
    siteName: "Sutradhar",
    locale: "en_IN",
    title: "Sutradhar: Read any page in your language. Then actually remember it.",
    description:
      "Snap a book page, PDF chapter or notes. Hear it explained in your language, then quiz yourself, teach it back and review.",
  },
  twitter: {
    card: "summary_large_image",
    title: "Sutradhar: Read any page in your language. Then actually remember it.",
    description:
      "Snap a book page, PDF chapter or notes. Hear it explained in your language, then quiz yourself, teach it back and review.",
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
    notoBengali.variable,
    notoGujarati.variable,
    notoGurmukhi.variable,
    notoOriya.variable,
    notoTamil.variable,
    notoTelugu.variable,
    notoKannada.variable,
    notoMalayalam.variable,
    atkinson.variable,
    jetbrainsMono.variable,
  ].join(" ");

  return (
    <html lang="en" className={fontVars} suppressHydrationWarning>
      <head>
        <script
          dangerouslySetInnerHTML={{
            __html:
              "(function(){try{var p=localStorage.getItem('sutradhar_theme')||'system';var d=p==='dark'||(p==='system'&&window.matchMedia('(prefers-color-scheme: dark)').matches);document.documentElement.dataset.theme=d?'dark':'light';document.documentElement.dataset.themePref=p;}catch(e){}})();",
          }}
        />
      </head>
      <body className="min-h-screen antialiased">
        {children}
        <PwaRegister />
        <Analytics />
      </body>
    </html>
  );
}

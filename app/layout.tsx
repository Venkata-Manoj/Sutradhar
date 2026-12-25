import type { Metadata, Viewport } from "next";
import { Archivo, Hanken_Grotesk, JetBrains_Mono } from "next/font/google";
import { PwaRegister } from "@/components/PwaRegister";
import "./globals.css";

const archivo = Archivo({
  subsets: ["latin"],
  variable: "--font-display",
  display: "swap",
});

const hankenGrotesk = Hanken_Grotesk({
  subsets: ["latin"],
  variable: "--font-sans",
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
  themeColor: "#1d4ed8",
};

export const metadata: Metadata = {
  metadataBase: new URL(resolveSiteUrl()),
  title: {
    default: "Omni Guide: One guide. Three voices. Same context.",
    template: "%s · Omni Guide",
  },
  description:
    "Point at any plaque, sign, or page. Hear it explained your way in 7 Indian languages using Sarvam AI.",
  openGraph: {
    type: "website",
    siteName: "Omni Guide",
    locale: "en_IN",
    title: "Omni Guide: One guide. Three voices. Same context.",
    description:
      "Point at any plaque or page. Hear it explained your way, in 7 Indian languages.",
  },
  twitter: {
    card: "summary_large_image",
    title: "Omni Guide: One guide. Three voices. Same context.",
    description:
      "Point at any plaque or page. Hear it explained your way, in 7 Indian languages.",
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="en"
      className={`${archivo.variable} ${hankenGrotesk.variable} ${jetbrainsMono.variable}`}
    >
      <body className="min-h-screen antialiased">
        {children}
        <PwaRegister />
      </body>
    </html>
  );
}

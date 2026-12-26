import type { MetadataRoute } from "next";
import { OUTPUT_LANGUAGE_COUNT } from "@/lib/languages";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Sutradhar",
    short_name: "Sutradhar",
    description: `Read any page in your language. Then actually remember it with Acharya, Mitra and Kathakaar across ${OUTPUT_LANGUAGE_COUNT} language modes.`,
    start_url: "/",
    display: "standalone",
    background_color: "#fcfcfc",
    theme_color: "#141414",
    icons: [
      {
        src: "/icons/192",
        sizes: "192x192",
        type: "image/png",
      },
      {
        src: "/icons/512",
        sizes: "512x512",
        type: "image/png",
      },
      {
        src: "/icons/maskable-512",
        sizes: "512x512",
        type: "image/png",
        purpose: "maskable",
      },
    ],
  };
}

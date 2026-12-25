import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Sutradhar",
    short_name: "Sutradhar",
    description:
      "Every plaque has a story. Hear it your way through Acharya, Mitra and Kathakaar in 7 Indian languages.",
    start_url: "/",
    display: "standalone",
    background_color: "#FBF7EE",
    theme_color: "#2B3A8C",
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

import type { MetadataRoute } from "next";

function getBaseUrl(): string {
  const isVercel = Boolean(process.env.VERCEL);
  const explicit = process.env.NEXT_PUBLIC_SITE_URL?.trim();
  if (explicit && !(isVercel && /localhost|127\.0\.0\.1/i.test(explicit))) {
    return explicit.replace(/\/$/, "");
  }
  const vercelProd = process.env.VERCEL_PROJECT_PRODUCTION_URL?.trim();
  if (vercelProd) return `https://${vercelProd.replace(/^https?:\/\//, "")}`;
  return "http://localhost:3000";
}

export default function robots(): MetadataRoute.Robots {
  const base = getBaseUrl();
  return {
    rules: [
      {
        userAgent: "*",
        allow: "/",
        disallow: ["/api/"],
      },
    ],
    sitemap: `${base}/sitemap.xml`,
  };
}

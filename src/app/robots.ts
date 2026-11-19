import type { MetadataRoute } from "next";
import { publicEnv } from "@/lib/env/public";

/** Index the marketing site and the public community; keep private and functional areas out. */
export default function robots(): MetadataRoute.Robots {
  return {
    rules: [
      {
        userAgent: "*",
        allow: "/",
        disallow: ["/dashboard", "/admin", "/api/", "/media/logos/", "/mfa", "/share/", "/tr/share/", "/en/share/", "/poll/", "/brand-guide/", "/login", "/register", "/forgot-password", "/reset-password", "/verify-email", "/tr/dashboard", "/tr/admin"],
      },
    ],
    sitemap: new URL("/sitemap.xml", publicEnv.siteUrl).toString(),
  };
}

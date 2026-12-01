import type { MetadataRoute } from "next";
import { siteConfig } from "@/config/site";
import { getDictionary } from "@/i18n";

/** Web app manifest: Cab Ai can be installed to the home screen / dock and opens like an app. */
export default function manifest(): MetadataRoute.Manifest {
  const t = getDictionary("en");
  return {
    name: siteConfig.name,
    short_name: "Cab Ai",
    description: t.meta.description,
    id: "/",
    start_url: "/dashboard",
    scope: "/",
    display: "standalone",
    background_color: "#09090f",
    theme_color: "#09090f",
    categories: ["productivity", "design", "business"],
    icons: [
      { src: "/icons/icon-192.png", sizes: "192x192", type: "image/png", purpose: "any" },
      { src: "/icons/icon-512.png", sizes: "512x512", type: "image/png", purpose: "any" },
      { src: "/icons/maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
    shortcuts: [
      { name: t.nav.campaignStudio, url: "/dashboard/create" },
      { name: t.nav.threeDLab, url: "/dashboard/3d-lab" },
      { name: t.nav.community, url: "/community" },
    ],
  };
}

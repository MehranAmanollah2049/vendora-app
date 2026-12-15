import type { MetadataRoute } from "next";

// PWA basics (PRD §14.4): standalone, white theme, icons from the logo.
// shortcut: one scalable SVG icon plus the 180px Apple icon; add 192/512 PNGs
// if an install audit asks for them.
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Vendora",
    short_name: "Vendora",
    start_url: "/",
    display: "standalone",
    background_color: "#FFFFFF",
    theme_color: "#FFFFFF",
    icons: [
      { src: "/icon.svg", sizes: "any", type: "image/svg+xml" },
      { src: "/apple-icon", sizes: "180x180", type: "image/png" },
    ],
  };
}

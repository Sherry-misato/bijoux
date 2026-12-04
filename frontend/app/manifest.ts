import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    id: "/", name: "bijoux", short_name: "bijoux", lang: "ja",
    description: "練習と休憩の記録", start_url: "/", scope: "/", display: "standalone",
    background_color: "#f8f4ed", theme_color: "#60333e",
    icons: [
      { src: "/icons/bijoux-192.png", sizes: "192x192", type: "image/png" },
      { src: "/icons/bijoux-512.png", sizes: "512x512", type: "image/png", purpose: "any" },
    ],
  };
}

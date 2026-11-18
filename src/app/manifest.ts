import type { MetadataRoute } from "next";

// Colours mirror --color-bg / --color-primary in src/app/theme.css (light theme).
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "CodeStreak",
    short_name: "CodeStreak",
    description: "Train to review AI-written Python code.",
    start_url: "/learn",
    display: "standalone",
    background_color: "#f3f5f2",
    theme_color: "#1e5bd8",
    icons: [
      { src: "/icons/icon-192.png", sizes: "192x192", type: "image/png" },
      { src: "/icons/icon-512.png", sizes: "512x512", type: "image/png" },
      { src: "/icons/icon-maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  };
}

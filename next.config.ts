import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Lets a second dev server (SW e2e on another port) use its own build dir.
  distDir: process.env.NEXT_DIST_DIR || ".next",
  cacheComponents: true,
  // The floating dev badge covered bottom action buttons on phones.
  devIndicators: false,
  partialPrefetching: true,
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;

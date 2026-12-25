import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  /* Cache Components and Partial Prefetching are disabled for Cloudflare Workers
     compatibility (@opennextjs/cloudflare: Cache Components not fully supported yet). */
  cacheComponents: false,
  partialPrefetching: false,
  allowedDevOrigins: ["127.0.0.1", "localhost"],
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

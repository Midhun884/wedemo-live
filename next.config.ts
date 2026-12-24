/**
 * Proprietary and confidential — © 2026 JEZT Technologies.
 * Do not copy, modify or redistribute without permission.
 */

import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Static export keeps the demo deployable on GitHub Pages. Cache Components
  // and Partial Prefetching are intentionally disabled because Next.js does
  // not yet support them together with `output: "export"`.
  output: "export",
  trailingSlash: true,
  // Never ship readable browser source maps with the public demo.
  productionBrowserSourceMaps: false,
  basePath: process.env.PAGES_BASE_PATH ?? "",
  env: {
    NEXT_PUBLIC_BASE_PATH: process.env.PAGES_BASE_PATH ?? "",
  },
  images: {
    unoptimized: true,
  },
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

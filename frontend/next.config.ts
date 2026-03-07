import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  output: "export",
  trailingSlash: true,
  // Use relative asset paths so the app works when loaded from file:// in Electron.
  // Without this, all /_next/static/... paths resolve to the filesystem root and fail.
  assetPrefix: "./",
  images: {
    unoptimized: true,
  },
};

export default nextConfig;

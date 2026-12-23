import type { NextConfig } from "next";

const KERNEL_API_URL = (
  process.env.KERNEL_API_URL ||
  process.env.NEXT_PUBLIC_API_URL ||
  (process.env.NODE_ENV === "production" ? "https://api.tharo.tech" : "http://localhost:5000")
).replace(/\/+$/, "");

const nextConfig: NextConfig = {
  devIndicators: false,
  images: {
    unoptimized: true,
  },
  experimental: {
    agentUpgrade: "security",
  },
  allowedDevOrigins: [
    "192.168.29.3",
    "192.168.29.3:3000",
    "192.168.29.161",
    "192.168.29.161:3000",
    "192.168.0.152",
    "192.168.0.152:3000",
    "192.168.0.96",
    "192.168.0.96:3000",
    "192.168.0.42",
    "192.168.0.42:3000",
    "localhost",
    "localhost:3000",
    "weds.localhost",
    "weds.localhost:3000",
    "127.0.0.1",
    "127.0.0.1:3000",
  ],
  async rewrites() {
    return [
      {
        // Same-origin first-party proxy for Wedding OS (`weds.tharo.tech` & local dev)
        // Ensures iOS Safari ITP preserves `wed_sid_<weddingId>` HttpOnly cookies.
        source: "/api/wedding/:path*",
        destination: `${KERNEL_API_URL}/api/wedding/:path*`,
      },
      {
        source: "/api/:path*",
        destination: `${KERNEL_API_URL}/api/:path*`,
      },
    ];
  },
};

export default nextConfig;

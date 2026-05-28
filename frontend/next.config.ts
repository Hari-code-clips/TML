import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  images: {
    remotePatterns: [
      {
        protocol: "https",
        hostname: "s7ap1.scene7.com",
      },
    ],
  },
};

export default nextConfig;

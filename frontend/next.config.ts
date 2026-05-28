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

  /** Redirect /concierge (legacy) to /explore with a 301 permanent redirect. */
  async redirects() {
    return [
      {
        source: "/concierge",
        destination: "/explore",
        permanent: true,
      },
    ];
  },
};

export default nextConfig;

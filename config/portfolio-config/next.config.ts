import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  output: "standalone",
  async rewrites() {
    return [
      {
        source: "/api/homepage_status.php",
        destination: "/api/homepage_status",
      },
    ];
  },
};

export default nextConfig;

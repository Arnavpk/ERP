const BACKEND_URL = (process.env.BACKEND_URL || "http://localhost:4000").replace(/\/$/, "");

/** @type {import('next').NextConfig} */
const nextConfig = {
  transpilePackages: ["@oms/shared"],
  poweredByHeader: false,
  agentRules: false,
  // Excel imports are uploaded through a server action and passed on to the backend (limit checked again there).
  experimental: { agentUpgrade: false, serverActions: { bodySizeLimit: "6mb" } },
  // Browser requests to /api/* (notification bell, Excel and CSV downloads) go straight to the backend.
  async rewrites() {
    return [{ source: "/api/:path*", destination: `${BACKEND_URL}/api/:path*` }];
  },
};

export default nextConfig;

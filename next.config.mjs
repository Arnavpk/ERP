/** @type {import('next').NextConfig} */
const nextConfig = {
  serverExternalPackages: ["@prisma/client", "@prisma/adapter-pg", "pg", "bcryptjs", "exceljs", "nodemailer"],
  poweredByHeader: false,
  agentRules: false,
  // Excel imports are uploaded through a server action (limit checked again in the action).
  experimental: { agentUpgrade: false, serverActions: { bodySizeLimit: "6mb" } },
};

export default nextConfig;

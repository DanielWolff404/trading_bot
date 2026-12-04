/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  serverExternalPackages: ["pino", "pino-pretty", "@stoqey/ib", "unpdf"],
};

module.exports = nextConfig;

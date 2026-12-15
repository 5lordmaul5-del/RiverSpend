/** @type {import('next').NextConfig} */
const nextConfig = {
  // Docker uses the standalone server; Vercel manages its own output tracing.
  output: process.env.VERCEL ? undefined : "standalone",
  outputFileTracingRoot: __dirname,
};

module.exports = nextConfig;

/** @type {import('next').NextConfig} */
const nextConfig = {
  output: "standalone",
  outputFileTracingRoot: __dirname,
  async headers() {
    return [
      {
        source: '/scrollchat',
        headers: [{ key: 'Cache-Control', value: 'no-store, no-cache, must-revalidate, proxy-revalidate' }]
      },
      {
        source: '/app',
        headers: [{ key: 'Cache-Control', value: 'no-store, no-cache, must-revalidate, proxy-revalidate' }]
      },
      {
        source: '/manifest-scrollchat.json',
        headers: [{ key: 'Cache-Control', value: 'no-store, no-cache, must-revalidate' }]
      },
      {
        source: '/sw.js',
        headers: [{ key: 'Cache-Control', value: 'no-store, no-cache, must-revalidate' }]
      }
    ];
  }
};

module.exports = nextConfig;

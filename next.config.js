/** @type {import('next').NextConfig} */
const nextConfig = {
  outputFileTracingRoot: __dirname,
  async redirects() {
    return [
      {
        source: '/riverspace-signals',
        destination: '/spacesignals-in-aggiornamento',
        permanent: false,
      },
    ];
  },
};

module.exports = nextConfig;

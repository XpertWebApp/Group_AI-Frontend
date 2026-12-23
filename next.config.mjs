/** @type {import('next').NextConfig} */
const nextConfig = {
  distDir: '.next_build',
  reactStrictMode: true,
  experimental: {
    // Sending an offer places supplier holds and can take longer than the
    // 30 s default of the /api/v1 rewrite proxy. On timeout the proxy answers
    // 500 while the backend still finishes, so staff see an error for an
    // offer that was sent.
    proxyTimeout: 120_000,
  },
  images: {
    remotePatterns: [
      {
        protocol: 'https',
        hostname: '**',
      },
      {
        protocol: 'http',
        hostname: '**',
      },
    ],
  },
  async rewrites() {
    const apiUrl = process.env.BACKEND_URL || 'https://89bc-223-178-215-86.ngrok-free.app';
    return [
      {
        source: '/api/v1/:path*',
        destination: `${apiUrl}/api/v1/:path*`,
      },
    ];
  },
};

export default nextConfig;

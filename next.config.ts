import type { NextConfig } from 'next';

const nextConfig: NextConfig = {
  devIndicators: false,
  poweredByHeader: false,
  reactStrictMode: true,
  serverExternalPackages: ['ffmpeg-static'],
  outputFileTracingIncludes: {
    '/api/stickers/create': [
      './node_modules/ffmpeg-static/ffmpeg',
      './node_modules/ffmpeg-static/ffmpeg.LICENSE',
      './node_modules/ffmpeg-static/ffmpeg.README',
    ],
    '/api/stickers/[id]/video': [
      './node_modules/ffmpeg-static/ffmpeg',
      './node_modules/ffmpeg-static/ffmpeg.LICENSE',
      './node_modules/ffmpeg-static/ffmpeg.README',
    ],
  },
  async headers() {
    return [
      {
        source: '/:path*',
        headers: [
          { key: 'Referrer-Policy', value: 'no-referrer' },
          { key: 'X-Content-Type-Options', value: 'nosniff' },
          { key: 'X-Frame-Options', value: 'DENY' },
          { key: 'X-DNS-Prefetch-Control', value: 'off' },
          { key: 'X-Permitted-Cross-Domain-Policies', value: 'none' },
          { key: 'Cross-Origin-Opener-Policy', value: 'same-origin' },
          { key: 'Cross-Origin-Resource-Policy', value: 'same-origin' },
          { key: 'Permissions-Policy', value: 'camera=(), microphone=(), geolocation=(), payment=(), usb=()' },
        ],
      },
    ];
  },
};

export default nextConfig;

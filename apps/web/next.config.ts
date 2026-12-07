import type { NextConfig } from 'next';

const nextConfig: NextConfig = {
  transpilePackages: ['@laboncall/shared'],
  images: {
    unoptimized: true,
  },
};

export default nextConfig;

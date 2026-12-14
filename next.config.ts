import type { NextConfig } from 'next';

const nextConfig: NextConfig = {
  // Embedded Postgres is only for local testing; never bundled.
  serverExternalPackages: ['@electric-sql/pglite'],
  turbopack: { root: __dirname },
};

export default nextConfig;

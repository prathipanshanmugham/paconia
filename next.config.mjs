/** @type {import('next').NextConfig} */
const nextConfig = {
  output: 'standalone',
  poweredByHeader: false,
  experimental: { serverActions: { bodySizeLimit: '45mb' } },
  // addresses from before the restructure
  async redirects() {
    return [
      { source: '/desk/accounts/export', destination: '/desk/money/export', permanent: false }, { source: '/desk/accounts', destination: '/desk/money', permanent: false },
      { source: '/desk/catalogue/rates', destination: '/desk/products/rates', permanent: false }, { source: '/desk/catalogue/:slug', destination: '/desk/products/:slug', permanent: false }, { source: '/desk/catalogue', destination: '/desk/products', permanent: false },
    ];
  },
  // private order and quote links must not leak through the browser's referrer
  async headers() { return ['/o/:t', '/q/:t', '/print/:p*'].map((source) => ({ source, headers: [{ key: 'Referrer-Policy', value: 'no-referrer' }, { key: 'X-Robots-Tag', value: 'noindex, nofollow' }] })); },
};
export default nextConfig;

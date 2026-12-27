import type { MetadataRoute } from 'next';
export default function robots(): MetadataRoute.Robots {
  const site = process.env.NEXT_PUBLIC_SITE_URL || '';
  return { rules: [{ userAgent: '*', allow: '/', disallow: ['/desk', '/account', '/print', '/api', '/pay', '/checkout', '/cart', '/render', '/mcp', '/o/', '/q/'] }], ...(site ? { sitemap: `${site}/sitemap.xml` } : {}) };
}

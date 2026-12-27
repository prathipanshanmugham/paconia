import Header from '@/components/site/Header';
import Footer from '@/components/site/Footer';

// every page shows live prices, settings or the visitor's cart, so none are built ahead of time
export const dynamic = 'force-dynamic';

export default function SiteLayout({ children }: { children: React.ReactNode }) {
  return <><a href="#main" className="sr-only focus:not-sr-only focus:absolute focus:left-3 focus:top-3 focus:z-[70] focus:rounded-lg focus:bg-white focus:px-4 focus:py-2 focus:shadow-menu">Skip to the page</a><Header /><main id="main" className="min-h-[60vh] bg-white">{children}</main><Footer /></>;
}

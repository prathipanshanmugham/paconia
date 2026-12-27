import type { Metadata, Viewport } from 'next';
import '@fontsource-variable/figtree';
import '@fontsource-variable/lora';
import '@fontsource/great-vibes';
import '@fontsource-variable/noto-serif-tamil';
import './globals.css';

export const metadata: Metadata = {
  metadataBase: new URL(process.env.NEXT_PUBLIC_SITE_URL || 'http://localhost:3000'),
  title: { default: 'Paconia: photo frames, labels, boxes and cards, made in Perundurai', template: '%s | Paconia' },
  description: 'Customised photo frames, labels, stickers, boxes, pouches, cards and engraved gifts, made in our own studio in Perundurai, Erode. See your price at once and order online.',
  openGraph: { siteName: 'Paconia', locale: 'en_IN', type: 'website' },
};
export const viewport: Viewport = { themeColor: '#FFFFFF', width: 'device-width', initialScale: 1 };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en-IN" suppressHydrationWarning>
      <head><script dangerouslySetInnerHTML={{ __html: "document.documentElement.classList.add('js')" }} /></head>
      <body className="min-h-screen">{children}</body>
    </html>
  );
}

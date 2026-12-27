import Link from 'next/link';
import ProductArt from '@/components/ProductArt';
import { shown, unitPrice } from '@/components/site/money';
import type { Card } from '@/lib/shop';

export default function ProductCard({ p, withGst }: { p: Card; withGst: boolean }) {
  return (
    <Link href={`/p/${p.slug}`} className="group block">
      <div className="bg-studio aspect-[4/3] overflow-hidden rounded-2xl ring-1 ring-line transition-shadow duration-300 group-hover:shadow-lift">
        {p.image ? /* eslint-disable-next-line @next/next/no-img-element */ <img src={p.image.src} alt="" loading="lazy" decoding="async" className={`h-full w-full transition-transform duration-500 ease-out group-hover:scale-[1.04] ${p.image.photo ? 'object-cover' : 'object-contain'}`} />
          : <ProductArt shape={p.shape} colour={p.colour} w={p.w} h={p.h} d={p.d} round={p.round} className="h-full w-full" label={p.name} />}
      </div>
      <h3 className="mt-3.5 text-[17px] group-hover:text-sky-700">{p.name}</h3>
      <p className="mt-0.5 text-sm text-ink-soft">{p.tagline}</p>
      <p className="mt-1.5 text-sm">{p.fromUnit !== null ? <>From <b className="num text-base">{unitPrice(shown(p.fromUnit, p.gstRate, withGst))}</b>{p.fromQty > 1 && <span className="text-ink-soft"> each for {p.fromQty.toLocaleString('en-IN')}</span>}</> : 'Price on request'}</p>
    </Link>
  );
}

import Link from 'next/link';
import ProductCard from '@/components/site/ProductCard';
import ShopPick from '@/components/site/ShopPick';
import { productCards } from '@/lib/shop';
import { FAMILIES } from '@/lib/catalog';
import { getShop } from '@/lib/settings';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'All products', description: 'Photo frames, engraved gifts, invitations, labels, stickers, boxes, tags and pouches, made in Perundurai. Every price is online.' };

export default async function Shop() {
  const [cards, shop] = await Promise.all([productCards(), getShop()]);
  return (
    <div className="wrap py-8 lg:py-12">
      <div className="flex flex-wrap items-end justify-between gap-5"><div><h1 className="text-[2.1rem] sm:text-[2.6rem]">Everything we make</h1><p className="mt-2 max-w-xl text-ink-soft">{shop.priceWithGst ? 'Prices include GST.' : 'GST is added at checkout.'} Open a product to see it in 3D and get your exact price.</p></div><ShopPick current="" /></div>
      {FAMILIES.slice().sort((a, z) => Number(z.door === 'gift') - Number(a.door === 'gift')).map((f) => { const list = cards.filter((c) => c.family === f.key); return list.length ? (
        <section key={f.key} className="mt-12"><div className="mb-5 flex flex-wrap items-end justify-between gap-x-6 gap-y-1 border-t border-line pt-7"><div><h2 className="text-2xl">{f.name}</h2><p className="mt-1 text-ink-soft">{f.blurb}</p></div>{list.length > 3 && <Link href={`/shop/${f.slug}`} className="font-semibold text-sky-700 hover:underline">See all</Link>}</div><div className="grid gap-x-6 gap-y-10 sm:grid-cols-2 lg:grid-cols-3">{list.map((p) => <ProductCard key={p.id} p={p} withGst={shop.priceWithGst} />)}</div></section>) : null; })}
    </div>
  );
}

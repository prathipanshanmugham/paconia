import Link from 'next/link';
import { notFound } from 'next/navigation';
import ProductCard from '@/components/site/ProductCard';
import ShopPick from '@/components/site/ShopPick';
import { productCards } from '@/lib/shop';
import { familyBySlug } from '@/lib/catalog';
import { getShop } from '@/lib/settings';

export const dynamic = 'force-dynamic';
export async function generateMetadata({ params }: { params: { family: string } }) { const f = familyBySlug(params.family); return { title: f?.name || 'Products', description: f?.blurb }; }

export default async function FamilyPage({ params }: { params: { family: string } }) {
  const fam = familyBySlug(params.family);
  if (!fam) notFound();
  const [cards, shop] = await Promise.all([productCards({ family: fam.key }), getShop()]);
  return (
    <div className="wrap py-8 lg:py-12">
      <div className="flex flex-wrap items-end justify-between gap-5"><div><h1 className="text-[2.1rem] sm:text-[2.6rem]">{fam.name}</h1><p className="mt-2 max-w-xl text-ink-soft">{fam.blurb}</p></div><ShopPick current={fam.slug} /></div>
      {cards.length ? <div className="mt-9 grid gap-x-6 gap-y-10 sm:grid-cols-2 lg:grid-cols-3">{cards.map((p) => <ProductCard key={p.id} p={p} withGst={shop.priceWithGst} />)}</div> : <p className="mt-10 text-ink-soft">Nothing here yet. <Link href="/quote" className="font-semibold text-sky-700 hover:underline">Tell us what you need</Link></p>}
      <p className="mt-14 border-t border-line pt-7 text-ink-soft">Need something different, or a large number? <Link href="/quote" className="font-semibold text-sky-700 hover:underline">Ask for a quote</Link></p>
    </div>
  );
}

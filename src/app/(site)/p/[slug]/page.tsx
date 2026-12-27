import Link from 'next/link';
import { notFound } from 'next/navigation';
import { db } from '@/lib/db';
import { familyByKey, materialsFor, publicMats, publicPricing } from '@/lib/catalog';
import { getPricing, getShipping, getShop } from '@/lib/settings';
import { readCartToken } from '@/lib/cart';
import { fileUrl } from '@/lib/files';
import { mockupFor, productImage } from '@/lib/images';
import { addWorkingDays, inr } from '@/lib/format';
import { FRAME_DESIGNS, FRAME_MOUNTS, FRAME_WINDOWS } from '@/lib/frames';
import { siteUrl } from '@/lib/links';
import { productCards } from '@/lib/shop';
import type { ProductConfig, Spec } from '@/lib/pricing';
import Configurator, { type EditLine } from '@/components/site/Configurator';
import ProductCard from '@/components/site/ProductCard';

export const dynamic = 'force-dynamic';
type Q = Record<string, string | undefined>;
export async function generateMetadata({ params }: { params: { slug: string } }) {
  const p = await db.product.findUnique({ where: { slug: params.slug }, include: { photos: { where: { kind: 'PRODUCT' }, take: 1, orderBy: { sort: 'asc' } } } });
  if (!p) return {};
  const img = productImage(p.slug, p.photos[0]?.id);
  return { title: p.name, description: `${p.tagline}. ${p.description}`.slice(0, 180), openGraph: { title: p.name, description: p.tagline, images: img ? [img.src] : undefined } };
}

/** Choices carried in the address, such as ?design=wedding. Anything that is not offered is ignored. */
function fromQuery(cfg: ProductConfig, q: Q): Partial<Spec> {
  const out: Partial<Spec> = {}, f = cfg.frame, n = (v?: string) => (v && /^\d+$/.test(v) ? Number(v) : undefined);
  if (q.size === 'custom' && cfg.custom) out.size = 'custom'; else if (n(q.size) !== undefined && cfg.sizes[n(q.size)!]) out.size = n(q.size);
  if (q.material && cfg.materials.includes(q.material)) out.material = q.material;
  if (q.finish && cfg.finishes.includes(q.finish)) out.finish = q.finish;
  if (n(q.qty) && n(q.qty)! >= cfg.minQty) out.qty = n(q.qty);
  if (f) {
    if (q.design && FRAME_DESIGNS[q.design] && f.designs.includes(q.design)) out.design = q.design;
    if (q.window && FRAME_WINDOWS[q.window] && f.windows.includes(q.window)) out.window = q.window;
    if (q.mount && FRAME_MOUNTS[q.mount] && f.mounts.includes(q.mount)) out.mount = q.mount;
    if (q.orient === 'landscape') out.orient = 'landscape';
  }
  if ((f || cfg.text) && q.font) out.font = q.font;
  return out;
}

export default async function ProductPage({ params, searchParams }: { params: { slug: string }; searchParams: Q }) {
  const p = await db.product.findUnique({ where: { slug: params.slug }, include: { photos: { where: { kind: 'PRODUCT' }, orderBy: [{ sort: 'asc' }, { createdAt: 'asc' }], select: { id: true, name: true } } } });
  if (!p || !p.active) notFound();
  const cfg = p.config as unknown as ProductConfig, token = readCartToken();
  const [mats, ps, ship, shop, cards, row] = await Promise.all([materialsFor(cfg), getPricing(), getShipping(), getShop(), productCards({ family: p.family }), searchParams.line && token ? db.cartLine.findFirst({ where: { id: searchParams.line, cartToken: token, productId: p.id } }) : null]);
  const spec = row?.spec as unknown as Spec | undefined, photoIds = new Set((spec?.photos || []).flatMap((x) => (x ? [x.id] : [])));
  const files = row ? await db.fileAsset.findMany({ where: { id: { in: row.artworkIds.filter((id) => !photoIds.has(id)) } }, select: { id: true, name: true, mime: true } }) : [];
  const line: EditLine | undefined = row && spec ? { id: row.id, spec, notes: row.notes || '', files: files.map((f) => ({ id: f.id, name: f.name, preview: /^image\/(png|jpe?g|svg\+xml|webp)$/.test(f.mime) ? fileUrl(f.id) : undefined })) } : undefined;
  const fam = familyByKey(p.family), me = cards.find((c) => c.id === p.id), more = cards.filter((c) => c.id !== p.id).slice(0, 3), img = productImage(p.slug, p.photos[0]?.id);
  const ld = { '@context': 'https://schema.org', '@type': 'Product', name: p.name, description: p.description, brand: { '@type': 'Brand', name: 'Paconia' }, ...(img ? { image: siteUrl() + img.src } : {}), ...(me?.fromUnit ? { offers: { '@type': 'AggregateOffer', priceCurrency: 'INR', lowPrice: (me.fromUnit * (1 + p.gstRate / 100)).toFixed(2), availability: 'https://schema.org/InStock', url: `${siteUrl()}/p/${p.slug}` } } : {}) };
  return (
    <div className="wrap pb-10 lg:pt-8">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(ld).replace(/</g, '\\u003c') }} />
      <nav className="mb-5 hidden text-sm text-ink-soft lg:block" aria-label="Breadcrumb"><Link href="/shop" className="hover:text-ink hover:underline">All products</Link><span className="mx-2 text-ink-faint" aria-hidden>/</span><Link href={`/shop/${fam?.slug}`} className="hover:text-ink hover:underline">{fam?.name}</Link></nav>
      <Configurator key={row?.id || p.id} product={{ id: p.id, slug: p.slug, name: p.name, tagline: p.tagline, description: p.description, model: p.model, shape: p.shape, gstRate: p.gstRate, leadDays: p.leadDays }} cfg={cfg} mats={publicMats(mats)} ps={publicPricing(ps)}
        photos={p.photos.map((f) => ({ url: fileUrl(f.id), name: f.name }))} still={mockupFor(p.slug)} initial={fromQuery(cfg, searchParams)} line={line} withGst={shop.priceWithGst}
        readyBy={addWorkingDays(new Date(), p.leadDays).toLocaleDateString('en-IN', { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'Asia/Kolkata' })}
        delivery={`Collect it free in Perundurai, or courier from ${inr(ship.tamilNadu)}${ship.freeAbove ? `, free above ${inr(ship.freeAbove)}` : ''}.`} />
      {more.length > 0 && <section className="mt-14 border-t border-line pt-10"><h2 className="mb-5 text-2xl">More {fam?.name.toLowerCase()}</h2><div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">{more.map((c) => <ProductCard key={c.id} p={c} withGst={shop.priceWithGst} />)}</div></section>}
    </div>
  );
}

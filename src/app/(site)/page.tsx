import Link from 'next/link';
import Doors, { type DoorProduct } from '@/components/site/Doors';
import InstantPrice from '@/components/site/InstantPrice';
import Shelf, { type OnShelf } from '@/components/site/Shelf';
import Reveal from '@/components/motion/Reveal';
import ProductStrip from '@/components/motion/ProductStrip';
import StepsTimeline from '@/components/motion/StepsTimeline';
import FoldingStory from '@/components/motion/FoldingStory';
import { productCards, type Card } from '@/lib/shop';
import { allMaterialInfo, familyByKey, publicMats, publicPricing } from '@/lib/catalog';
import { getBusiness, getPricing, getShipping, getShop } from '@/lib/settings';
import { mockupFor } from '@/lib/images';
import { inr } from '@/lib/format';
import { fitSpec, price, startSpec, type ProductConfig, type Spec } from '@/lib/pricing';
import { shown, unitPrice } from '@/components/site/money';

export const dynamic = 'force-dynamic';

const SAY: Record<string, string> = { 'product-labels': 'On a jar label', 'product-boxes': 'On a product box', 'printed-pouches': 'On a pouch', 'die-cut-stickers': 'As stickers', 'hang-tags': 'On hang tags' };
/** Frames on the shelf: where each one opens, and its real height. */
const SHELF: { name: string; image: string; slug: string; pick: Partial<Spec>; mm: number; ratio: number }[] = [
  { name: 'Weddings', image: 'wedding', slug: 'acrylic-photo-frames', pick: { size: 3, design: 'wedding', font: 'script' }, mm: 314, ratio: 0.889 }, { name: 'New baby', image: 'baby', slug: 'wooden-photo-frames', pick: { size: 1, design: 'baby', window: 'round', material: 'PLY-3' }, mm: 248, ratio: 0.85 },
  { name: 'Family', image: 'family', slug: 'collage-photo-frames', pick: { size: 1, design: 'family', mount: 'stand' }, mm: 372, ratio: 0.792 }, { name: 'Festivals', image: 'festival', slug: 'wooden-photo-frames', pick: { size: 2, design: 'festival', orient: 'landscape' }, mm: 222, ratio: 1.235 },
  { name: 'Farewells and thanks', image: 'office', slug: 'acrylic-photo-frames', pick: { size: 1, design: 'office', material: 'ACR-3-GLD' }, mm: 238, ratio: 0.842 },
];
const STEPS: [string, string][] = [
  ['Make it on screen', 'Choose the size and look, and add your photo, words or logo. You see it in 3D with the full price.'],
  ['Order without an account', 'Pay by UPI or online. You get one private link to follow the order, pay and see your bill.'],
  ['Check your proof', 'For printed work we send a proof first and change it until you are happy. Photo frames are made just as you set them.'],
  ['Collect or receive', 'Pick it up in Perundurai, or we send it by courier anywhere in India with a tracking number.'],
];
const CAN: [string, string][] = [['Full-colour printing with white', 'Bright colour on clear, kraft, metallic and black paper, because white goes underneath.'], ['Cutting to any shape', 'Labels, stickers, tags and boxes, all cut to the same line every time.'], ['Laser cutting and engraving', 'Wood, acrylic and leather, down to half a millimetre.'], ['Lamination and hand finishing', 'Gloss, matte and soft-touch. Every frame is assembled and packed by hand.']];

export default async function Home() {
  const [cards, b, mats, ps, shop, ship] = await Promise.all([productCards(), getBusiness(), allMaterialInfo(), getPricing(), getShop(), getShipping()]), g = shop.priceWithGst;
  const door = (c: Card): DoorProduct => ({ slug: c.slug, name: c.name, say: SAY[c.slug] || c.name, shape: c.shape, model: c.model, gstRate: c.gstRate, leadDays: c.leadDays, config: c.config as unknown as ProductConfig, still: mockupFor(c.slug) });
  const frame = cards.find((c) => c.slug === 'wooden-photo-frames') || cards.find((c) => c.model === 'FRAME'), brand = Object.keys(SAY).map((s) => cards.find((c) => c.slug === s)).filter((c): c is Card => !!c), business = cards.filter((c) => familyByKey(c.family)?.door === 'brand');
  const shelf: OnShelf[] = SHELF.flatMap((x) => {
    const c = cards.find((p) => p.slug === x.slug); if (!c) return [];
    const cfg = c.config as unknown as ProductConfig, spec = fitSpec(cfg, { ...startSpec(cfg, mats), ...x.pick }), r = price(c.model, cfg, spec, mats, ps), q = new URLSearchParams(Object.entries(x.pick).map(([k, v]) => [k, String(v)] as [string, string]));
    return [{ name: x.name, image: `/frames/${x.image}.webp`, href: `/p/${c.slug}?${q}`, tall: Math.round(x.mm * 0.78), ratio: x.ratio, price: r.ok ? unitPrice(shown(r.unit, c.gstRate, g)) : null }];
  });
  const strip = [...cards].sort((a, z) => Number(z.featured) - Number(a.featured)).filter((c) => c.image && c.model !== 'FRAME').map((c) => ({ slug: c.slug, name: c.name, image: c.image!.src, from: c.fromUnit !== null ? unitPrice(shown(c.fromUnit, c.gstRate, g)) : null }));
  const least = (s: string) => (cards.find((c) => c.slug === s)?.config as unknown as ProductConfig | undefined)?.minQty;
  const FAQ: [string, string][] = [
    ['Can I order just one?', `Yes, for photo frames, name boards and cake toppers. ${least('product-labels') ? `Labels start at ${least('product-labels')} pieces` : 'Labels start at small numbers'}${least('product-boxes') ? ` and boxes at ${least('product-boxes')}` : ''}.`],
    ['How do I pay?', `By UPI or online when you order. If you collect a printed order up to ${inr(shop.pickupLimit)}, you can pay at the studio.`],
    ['I have no design. Can I still order?', 'Yes. Send your logo, or even a clear phone photo of it. Our designer arranges it and sends you a proof before we print.'],
    ['Do you deliver?', `Anywhere in India, from ${inr(ship.tamilNadu)} in Tamil Nadu${ship.freeAbove ? ` and free above ${inr(ship.freeAbove)}` : ''}. Collecting from our Perundurai studio is always free.`],
    ['What if something is wrong?', 'Tell us within 7 days with a photo. If it does not match what you approved, we make it again free or refund you.'],
  ];
  return (
    <>
      <section className="bg-white"><div className="wrap pb-14 pt-8 lg:pb-20 lg:pt-10">
        <div className="hero-in mb-7 lg:mb-9 lg:flex lg:items-end lg:justify-between lg:gap-12"><h1 className="max-w-3xl text-[2.15rem] leading-[1.06] sm:text-[3.3rem]">Photo frames for your people, packaging for your brand.</h1><p className="mt-4 max-w-xl text-lg text-ink-soft lg:mb-1.5 lg:max-w-[330px]">Made in our own studio in Perundurai. Try your photo or logo here and see it before you order.</p></div>
        {frame && brand.length > 0 && <div className="hero-in hero-in-2"><Doors frame={door(frame)} brand={brand.map(door)} mats={publicMats(mats)} ps={publicPricing(ps)} withGst={g} /></div>}
      </div></section>

      {shelf.length > 0 && <section className="overflow-hidden py-14 lg:py-20"><div className="wrap mb-10 lg:mb-12"><Reveal><h2 className="text-[1.9rem] sm:text-[2.2rem]">A frame for every occasion</h2><p className="mt-2 max-w-xl text-ink-soft">Wood or acrylic, for the table or the wall. Pick one to start and make it yours.</p></Reveal></div><Shelf items={shelf} /></section>}

      <section className="overflow-hidden border-t border-line bg-white py-14 lg:py-20"><div className="wrap flex flex-wrap items-end justify-between gap-4"><Reveal><h2 className="text-[1.9rem] sm:text-[2.2rem]">Everything else we make</h2><p className="mt-2 max-w-xl text-ink-soft">Every price is online. Open one to choose the size, material and quantity.</p></Reveal><Link href="/shop" className="btn-secondary">See all products</Link></div><Reveal className="mt-8" variant="fade" delay={120}><ProductStrip items={strip} /></Reveal></section>

      <FoldingStory />

      {business.length > 0 && <section className="py-14 lg:py-20"><div className="wrap"><Reveal><h2 className="text-[1.9rem] sm:text-[2.2rem]">Know the price before you ask</h2><p className="mb-8 mt-2 max-w-xl text-ink-soft">Labels, boxes and pouches for your business. The price here is the price you pay.</p></Reveal><Reveal variant="scale"><InstantPrice products={business.map(door)} mats={publicMats(mats)} ps={publicPricing(ps)} withGst={g} /></Reveal><p className="mt-5 text-ink-soft">Large or regular orders? <Link href="/quote" className="font-semibold text-sky-700 hover:underline">Ask for a bulk quote</Link></p></div></section>}

      <section className="border-t border-line bg-white"><div className="wrap py-14 lg:py-20"><Reveal><h2 className="text-[1.9rem] sm:text-[2.2rem]">How an order works</h2></Reveal><StepsTimeline steps={STEPS} /></div></section>

      <section className="border-t border-line"><div className="wrap grid gap-12 py-14 lg:grid-cols-[1fr_1.1fr] lg:py-20">
        <Reveal variant="left"><h2 className="text-[1.9rem] sm:text-[2.2rem]">Made here, not sent out</h2><p className="mt-3 max-w-md text-ink-soft">Everything is printed, cut and packed in our Perundurai studio. Come and see your order, or bring your logo on your phone.</p>
          <dl className="mt-7 divide-y divide-line border-y border-line">{CAN.map(([t, d]) => <div key={t} className="py-4"><dt className="font-semibold">{t}</dt><dd className="mt-0.5 text-sm text-ink-soft">{d}</dd></div>)}</dl>
          <address className="mt-7 not-italic"><b>{b.tradeName} studio</b><span className="mt-1 block text-ink-soft">{b.address}, {b.city} {b.pincode}<br />{b.hours}</span><span className="mt-4 flex flex-wrap gap-2.5"><a href={`https://wa.me/${b.whatsapp}`} className="btn-primary">WhatsApp us</a><a href={`tel:${b.phone.replace(/\s/g, '')}`} className="btn-secondary">Call {b.phone}</a></span></address></Reveal>
        <Reveal delay={100}><h2 className="text-[1.9rem] sm:text-[2.2rem]">Questions people ask</h2><div className="mt-6 divide-y divide-line border-y border-line">{FAQ.map(([q, a], i) => <details key={q} className="fold group py-1" open={i === 0}><summary className="flex cursor-pointer list-none items-center justify-between gap-4 py-3.5 text-[17px] font-semibold">{q}<svg viewBox="0 0 20 20" className="h-5 w-5 shrink-0 text-ink-faint transition-transform group-open:rotate-180" fill="none" stroke="currentColor" strokeWidth={1.8} aria-hidden><path d="M5.5 8l4.5 4.5L14.5 8" strokeLinecap="round" strokeLinejoin="round" /></svg></summary><p className="max-w-prose pb-4 text-ink-soft">{a}</p></details>)}</div></Reveal>
      </div></section>
    </>
  );
}

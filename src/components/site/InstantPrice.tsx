'use client';
/* eslint-disable @next/next/no-img-element */
import Link from 'next/link';
import dynamic from 'next/dynamic';
import { useMemo, useState } from 'react';
import { price, startSpec, tierPrices, type MaterialInfo, type PricingSettings, type Spec } from '@/lib/pricing';
import { mockupProps } from '@/lib/mockupProps';
import SpecFields, { Sel } from '@/components/SpecFields';
import { rupees, shown, unitPrice } from './money';
import type { DoorProduct } from './Doors';

const Mockup3D = dynamic(() => import('@/components/three/Mockup3D'), { ssr: false });

/** Price a business order in four dropdowns. The choices carry over to the product page. */
export default function InstantPrice({ products, mats, ps, withGst }: { products: DoorProduct[]; mats: Record<string, MaterialInfo>; ps: PricingSettings; withGst: boolean }) {
  const [slug, setSlug] = useState(products[0].slug), p = products.find((x) => x.slug === slug) || products[0], [spec, setSpec] = useState<Spec>(() => startSpec(p.config, mats));
  const r = useMemo(() => price(p.model, p.config, spec, mats, ps), [p, spec, mats, ps]), tiers = useMemo(() => tierPrices(p.model, p.config, spec, mats, ps), [p, spec, mats, ps]);
  const pick = (v: string) => { const n = products.find((x) => x.slug === v)!; setSlug(v); setSpec(startSpec(n.config, mats)); };
  return (
    <div className="swoosh-frame shadow-lift"><div className="grid overflow-hidden rounded-[20px] bg-white md:grid-cols-[1fr_1.05fr]">
      <div className="bg-studio relative min-h-[260px] border-b border-line md:border-b-0 md:border-r"><Mockup3D key={slug} {...mockupProps(p, p.config, spec, true)} scrollTurn={0.9} className="absolute inset-0" label={p.name} fallback={p.still ? <img src={p.still} alt="" className="h-full w-full object-contain" /> : undefined} /></div>
      <div className="p-5 sm:p-7"><div className="grid gap-4 sm:grid-cols-2"><Sel className="sm:col-span-2" label="What do you need?" value={slug} onChange={pick}>{products.map((x) => <option key={x.slug} value={x.slug}>{x.name}</option>)}</Sel></div>
        <SpecFields cfg={p.config} spec={spec} mats={mats} onChange={setSpec} show={['size', 'material', 'finish']} className="mt-4 grid gap-4 sm:grid-cols-2" />
        <Sel className="mt-4" label="Quantity" value={spec.qty} onChange={(v) => setSpec({ ...spec, qty: Number(v) })}>{tiers.map((t) => <option key={t.qty} value={t.qty}>{t.qty.toLocaleString('en-IN')} pieces{t.unit !== null ? `, ${unitPrice(shown(t.unit, p.gstRate, withGst))} each` : ''}</option>)}</Sel>
        <div className="mt-5 border-t border-line pt-5" aria-live="polite">{r.ok ? <><p className="num text-[2.3rem] font-extrabold leading-none tracking-tight">{rupees(shown(r.total, p.gstRate, withGst))}</p><p className="num mt-2 text-sm text-ink-soft">{withGst ? `Includes ${p.gstRate}% GST.` : `Plus ${p.gstRate}% GST.`} Ready {p.leadDays} working days after you approve the proof.</p></> : <p className="text-sm font-semibold text-amber-800">{r.error}</p>}</div>
        <Link href={`/p/${p.slug}?size=${spec.size}&material=${encodeURIComponent(spec.material)}&finish=${spec.finish}&qty=${spec.qty}`} className="btn-primary btn-lg mt-5 w-full">Continue with these</Link></div>
    </div></div>
  );
}

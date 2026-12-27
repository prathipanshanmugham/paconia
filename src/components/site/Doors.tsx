'use client';
/* eslint-disable @next/next/no-img-element */
import Link from 'next/link';
import dynamic from 'next/dynamic';
import { useEffect, useRef, useState } from 'react';
import { fitSpec, price, startSpec, type MaterialInfo, type Model, type PricingSettings, type ProductConfig } from '@/lib/pricing';
import { FRAME_DESIGNS } from '@/lib/frames';
import { mockupProps } from '@/lib/mockupProps';
import { shown, unitPrice } from './money';
import { keepFile, triedFile } from './tryStore';

const Mockup3D = dynamic(() => import('@/components/three/Mockup3D'), { ssr: false });
export type DoorProduct = { slug: string; name: string; say: string; shape: string; model: Model; gstRate: number; leadDays: number; config: ProductConfig; still: string | null };
type Rates = { mats: Record<string, MaterialInfo>; ps: PricingSettings; withGst: boolean };

/** Picks a picture from the visitor's device and shows it at once. Nothing is uploaded here. */
function usePick(kind: 'photo' | 'logo') {
  const [url, setUrl] = useState<string | null>(null), [bad, setBad] = useState(''), ref = useRef<HTMLInputElement>(null);
  useEffect(() => { setUrl(triedFile(kind)?.url || null); }, [kind]);
  const take = (f?: File | null) => { if (!f) return; if (!/^image\/(jpeg|png|webp|svg\+xml)$/.test(f.type)) { setBad('Please choose a JPG or PNG picture.'); return; } setBad(''); setUrl(keepFile(kind, f).url); if (ref.current) ref.current.value = ''; };
  const input = <input ref={ref} type="file" accept={kind === 'photo' ? 'image/jpeg,image/png,image/webp' : 'image/png,image/jpeg,image/webp,image/svg+xml'} className="sr-only" tabIndex={-1} aria-label={kind === 'photo' ? 'Choose a photo' : 'Choose a logo'} onChange={(e) => take(e.target.files?.[0])} />;
  return { url, bad, input, open: () => ref.current?.click() };
}

/** Home page: two live previews, one for people and one for brands. Try your own photo or logo before anything else. */
export default function Doors({ frame, brand, mats, ps, withGst }: { frame: DoorProduct; brand: DoorProduct[] } & Rates) {
  const photo = usePick('photo'), logo = usePick('logo');
  const [design, setDesign] = useState(frame.config.frame!.designs[0]), [slug, setSlug] = useState(brand[0].slug);
  const fSpec = fitSpec(frame.config, { ...startSpec(frame.config, mats), design, text1: photo.url ? '' : 'Arun and Divya', text2: photo.url ? '' : '14 February 2027' }), fp = price(frame.model, frame.config, fSpec, mats, ps);
  const b = brand.find((x) => x.slug === slug) || brand[0], bSpec = startSpec(b.config, mats), bp = price(b.model, b.config, bSpec, mats, ps);
  const Door = ({ tint, children }: { tint: string; children: React.ReactNode }) => <div className={`flex min-w-0 flex-col overflow-hidden rounded-[24px] ${tint}`}>{children}</div>;
  return (
    <div className="grid gap-5 lg:grid-cols-2">
      {Door({ tint: 'bg-sky-50', children: <>
        <div className="relative h-[290px] sm:h-[350px]"><Mockup3D {...mockupProps(frame, frame.config, fSpec)} photoUrls={photo.url ? [photo.url] : undefined} scrollTurn={0.7} className="absolute inset-0" label={photo.url ? 'Your photo in a wooden frame' : 'A wooden photo frame'} fallback={frame.still ? <img src={frame.still} alt="" className="h-full w-full object-contain" /> : undefined} /></div>
        <div className="flex flex-1 flex-col p-5 pt-3 sm:p-7 sm:pt-3"><h2 className="text-[1.6rem]">Photo frames and gifts</h2><p className="mt-1.5 text-ink-soft">Your photo with names in English or Tamil. One piece is fine.</p>
          <div className="mt-5 grid gap-3 sm:grid-cols-2">{photo.input}<button type="button" className="btn-secondary w-full" onClick={photo.open}>{photo.url ? 'Try another photo' : 'Try your photo'}</button><select className="input" aria-label="Pattern on the frame" value={design} onChange={(e) => setDesign(e.target.value)}>{frame.config.frame!.designs.map((d) => <option key={d} value={d}>{FRAME_DESIGNS[d]?.label || d}</option>)}</select></div>
          {photo.bad && <p role="alert" className="mt-2 text-sm text-rose-700">{photo.bad}</p>}
          <div className="mt-auto flex flex-wrap items-center gap-x-5 gap-y-3 pt-5"><Link href={`/p/${frame.slug}?design=${design}`} className="btn-primary btn-lg">Make this frame{fp.ok ? `, ${unitPrice(shown(fp.unit, frame.gstRate, withGst))}` : ''}</Link><Link href="/shop/photo-frames" className="font-semibold text-sky-700 hover:underline">All frames</Link></div></div></> })}
      {Door({ tint: 'bg-leaf-50', children: <>
        <div className="relative h-[290px] sm:h-[350px]"><Mockup3D key={b.slug} {...mockupProps(b, b.config, bSpec, true)} logoUrl={logo.url} scrollTurn={0.7} className="absolute inset-0" label={`${b.name}${logo.url ? ' with your logo' : ''}`} fallback={b.still ? <img src={b.still} alt="" className="h-full w-full object-contain" /> : undefined} /></div>
        <div className="flex flex-1 flex-col p-5 pt-3 sm:p-7 sm:pt-3"><h2 className="text-[1.6rem]">Labels, boxes and pouches</h2><p className="mt-1.5 text-ink-soft">Packaging with your logo, in small runs your business can start with.</p>
          <div className="mt-5 grid gap-3 sm:grid-cols-2">{logo.input}<button type="button" className="btn-secondary w-full" onClick={logo.open}>{logo.url ? 'Try another logo' : 'Try your logo'}</button><select className="input" aria-label="Show it on" value={slug} onChange={(e) => setSlug(e.target.value)}>{brand.map((x) => <option key={x.slug} value={x.slug}>{x.say}</option>)}</select></div>
          {logo.bad && <p role="alert" className="mt-2 text-sm text-rose-700">{logo.bad}</p>}
          <div className="mt-auto flex flex-wrap items-center gap-x-5 gap-y-3 pt-5"><Link href={`/p/${b.slug}`} className="btn-primary btn-lg">Make these{bp.ok ? `, ${unitPrice(shown(bp.unit, b.gstRate, withGst))} each` : ''}</Link>{bp.ok && <span className="num text-sm text-ink-soft">for {bSpec.qty.toLocaleString('en-IN')} pieces</span>}</div></div></> })}
    </div>
  );
}

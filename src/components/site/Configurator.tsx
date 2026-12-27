'use client';
/* eslint-disable @next/next/no-img-element */
import { useEffect, useMemo, useRef, useState, useTransition } from 'react';
import dynamic from 'next/dynamic';
import { useRouter } from 'next/navigation';
import { fitSpec, price, startSpec, tierPrices, type MaterialInfo, type Model, type PricingSettings, type ProductConfig, type Spec } from '@/lib/pricing';
import { cropFor, frameLayout, photosAdded, sharpness } from '@/lib/frames';
import { mockupProps } from '@/lib/mockupProps';
import { saveCartLine } from '@/app/actions/shop';
import SpecFields, { LOOK_FIELDS } from '@/components/SpecFields';
import PhotoSlots, { sendPhotos, type PhotoUrls } from '@/components/PhotoSlots';
import { rupees, shown, unitPrice } from './money';
import { dropFile, triedFile } from './tryStore';

const Mockup3D = dynamic(() => import('@/components/three/Mockup3D'), { ssr: false });
type Prod = { id: string; slug: string; name: string; tagline: string; description: string; model: Model; shape: string; gstRate: number; leadDays: number };
type Up = { id: string; name: string; preview?: string };
export type EditLine = { id: string; spec: Spec; notes: string; files: Up[] };

const Step = ({ n, title, children, id }: { n: number; title: string; children: React.ReactNode; id?: string }) => (
  <section id={id} className="scroll-mt-[42svh] border-t border-line py-6 first:border-t-0 first:pt-0 lg:scroll-mt-28"><h2 className="mb-4 flex items-center gap-3 text-lg"><span className="num grid h-7 w-7 shrink-0 place-items-center rounded-full bg-sky-100 text-sm font-bold text-sky-700">{n}</span>{title}</h2>{children}</section>
);

/** Make one product: a live 3D view beside three or four short steps, with the price always in sight. */
export default function Configurator({ product: p, cfg, mats, ps, photos, still, initial, line, withGst, readyBy, delivery }: {
  product: Prod; cfg: ProductConfig; mats: Record<string, MaterialInfo>; ps: PricingSettings; photos: { url: string; name: string }[]; still: string | null; initial: Partial<Spec>; line?: EditLine; withGst: boolean; readyBy: string; delivery: string;
}) {
  const router = useRouter(), frame = cfg.frame;
  const [spec, setSpec] = useState<Spec>(() => fitSpec(cfg, { ...startSpec(cfg, mats), ...initial, ...(line?.spec || {}) }));
  const [urls, setUrls] = useState<PhotoUrls>(() => Object.fromEntries((line?.spec.photos || []).flatMap((x) => (x ? [[x.id, `/api/files/${x.id}`]] : []))));
  const [files, setFiles] = useState<Up[]>(line?.files || []), [notes, setNotes] = useState(line?.notes || '');
  const [otherQty, setOtherQty] = useState(!cfg.qtyTiers.includes(spec.qty)), [checked, setChecked] = useState(false);
  const [error, setError] = useState<string | null>(null), [busy, setBusy] = useState(''), [view, setView] = useState<number | null>(null), [borrowed, setBorrowed] = useState<string | null>(null);
  const [saving, start] = useTransition(), picker = useRef<HTMLInputElement>(null), errBox = useRef<HTMLParagraphElement>(null);

  const r = useMemo(() => price(p.model, cfg, spec, mats, ps), [p.model, cfg, spec, mats, ps]);
  const tiers = useMemo(() => tierPrices(p.model, cfg, spec, mats, ps), [p.model, cfg, spec, mats, ps]);
  const size = spec.size === 'custom' ? null : cfg.sizes[spec.size], lay = frame && size ? frameLayout(frame, size, spec) : null, slots = lay?.n || 0, added = photosAdded(spec, slots);
  const soft = lay ? (spec.photos || []).slice(0, slots).some((x) => sharpness(x, lay.photo)?.level === 'soft') : false;
  const total = r.ok ? shown(r.total, p.gstRate, withGst) : 0, each = r.ok ? shown(r.unit, p.gstRate, withGst) : 0, tax = withGst ? `Includes ${p.gstRate}% GST` : `Plus ${p.gstRate}% GST`;

  // a photo or logo tried on the home page comes along
  const once = useRef(false);
  useEffect(() => {
    if (once.current || line) return; once.current = true;
    const t = triedFile(frame ? 'photo' : 'logo'); if (!t) return;
    setBorrowed(t.url);
    if (frame) {
      setBusy('Adding your photo…');
      sendPhotos([t.file]).then(([x]) => { if (!x) return; setUrls((u) => ({ ...u, [x.id]: t.url })); setSpec((s) => { const z = cfg.sizes[s.size as number], ph = frameLayout(frame, z, s).photo, n = z.n || 1; return fitSpec(cfg, { ...s, photos: Array.from({ length: n }, (_, i) => (i ? null : { id: x.id, ...cropFor(x.w, x.h, ph.w / ph.h), pw: x.w, ph: x.h })) }); }); dropFile('photo'); })
        .catch((e) => setError((e as Error).message)).finally(() => { setBusy(''); setBorrowed(null); });
    } else upload([t.file]).then(() => { dropFile('logo'); setBorrowed(null); });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function upload(list: File[]) {
    if (!list.length) return;
    setBusy('Uploading…'); setError(null);
    const fd = new FormData(); list.forEach((f) => fd.append('files', f));
    try {
      const res = await fetch('/api/upload', { method: 'POST', body: fd }), data = await res.json().catch(() => ({ error: 'The upload did not finish. Check your connection and try again.' }));
      if (!res.ok) throw new Error(data.error || 'The upload did not finish. Please try again.');
      const shots = list.map((f) => (/^image\/(png|jpe?g|svg\+xml|webp)$/.test(f.type) ? URL.createObjectURL(f) : undefined));
      setFiles((o) => [...o, ...data.files.map((x: Up, i: number) => ({ id: x.id, name: x.name, preview: shots[i] }))]);
      if (data.errors?.length) setError(data.errors.join(' '));
    } catch (e) { setError((e as Error).message); } finally { setBusy(''); if (picker.current) picker.current.value = ''; }
  }
  const stop = (msg: string, at?: string) => { setError(msg); document.getElementById(at || '')?.scrollIntoView({ behavior: 'smooth' }); if (!at) setTimeout(() => errBox.current?.scrollIntoView({ behavior: 'smooth', block: 'center' }), 50); };
  function save() {
    if (!r.ok) return stop(r.error);
    if (frame && added < slots) return stop(slots === 1 ? 'Add your photo first.' : `Add all ${slots} photos first. ${added} added so far.`, 'photo');
    if (cfg.text && !spec.text1?.trim() && !spec.text2?.trim() && !files.length) return stop('Type the words, or upload your logo or design.', 'design');
    if (frame && !checked) return stop('Please tick the box to confirm the photo and the words.', 'check');
    setError(null);
    start(async () => { const res = await saveCartLine(p.id, spec, files.map((f) => f.id), notes, line?.id); if (res?.error) setError(res.error); else router.push('/cart'); });
  }
  const setQty = (qty: number) => setSpec((s) => ({ ...s, qty: Math.max(0, Math.floor(qty)) }));
  const logo = files.find((f) => f.preview)?.preview || (!frame ? borrowed : null);
  const action = saving ? 'One moment…' : busy ? busy : line ? 'Save changes' : 'Add to cart';
  const others = cfg.extras?.length ? <SpecFields cfg={cfg} spec={spec} mats={mats} onChange={setSpec} show={['extras']} className="mt-4 grid gap-4 sm:grid-cols-2" /> : null;
  const quantity = (
    <div className="grid gap-4 sm:grid-cols-2">
      <label className="block text-sm"><span className="label">Quantity</span><select className="input" value={otherQty ? 'other' : spec.qty} onChange={(e) => { if (e.target.value === 'other') setOtherQty(true); else { setOtherQty(false); setQty(Number(e.target.value)); } }}>{tiers.map((t) => <option key={t.qty} value={t.qty}>{t.qty.toLocaleString('en-IN')} {t.qty === 1 ? 'piece' : 'pieces'}{t.unit !== null ? `, ${unitPrice(shown(t.unit, p.gstRate, withGst))} each` : ''}</option>)}<option value="other">Another quantity</option></select></label>
      {otherQty && <label className="block text-sm"><span className="label">How many pieces?</span><input type="number" inputMode="numeric" min={cfg.minQty} className="input num" value={spec.qty || ''} onChange={(e) => setQty(Number(e.target.value))} />{cfg.minQty > 1 && <span className="hint block">At least {cfg.minQty}</span>}</label>}
    </div>
  );

  return (
    <div className="lg:grid lg:grid-cols-[1.08fr_1fr] lg:gap-12">
      <div className="sticky top-0 z-20 -mx-4 bg-white sm:-mx-6 lg:static lg:mx-0 lg:bg-transparent">
        <div className="lg:sticky lg:top-24">
          <div className="bg-studio relative h-[36svh] max-h-[340px] min-h-[210px] overflow-hidden border-b border-line lg:h-[min(74vh,620px)] lg:max-h-none lg:rounded-[20px] lg:border">
            {view === null ? <Mockup3D {...mockupProps(p, cfg, spec)} logoUrl={logo} photoUrls={frame ? (added ? Array.from({ length: slots }, (_, i) => { const x = spec.photos?.[i]; return x ? urls[x.id] : null; }) : borrowed ? [borrowed] : undefined) : undefined} interactive className="absolute inset-0" label={`${p.name}, as you have chosen it`} fallback={still ? <img src={still} alt="" className="h-full w-full object-contain" /> : undefined} />
              : <img src={photos[view].url} alt={photos[view].name} className="h-full w-full object-cover" />}
            {frame && !added && !borrowed && view === null && <p className="absolute bottom-3 left-1/2 -translate-x-1/2 whitespace-nowrap rounded-full bg-white/90 px-3.5 py-1.5 text-xs font-semibold text-ink-soft">Sample photo. Add yours below.</p>}
          </div>
          <div className={`mt-3 items-center justify-between gap-3 ${photos.length ? 'flex px-4 sm:px-6 lg:px-0' : 'hidden lg:flex'}`}>
            {photos.length > 0 ? <div className="flex gap-2">{[null, ...photos.map((_, i) => i)].map((k) => <button key={String(k)} type="button" onClick={() => setView(k)} aria-pressed={view === k} className={`h-14 w-14 overflow-hidden rounded-lg border-2 text-xs font-semibold ${view === k ? 'border-sky-600' : 'border-line'}`}>{k === null ? '3D' : <img src={photos[k].url} alt={photos[k].name} className="h-full w-full object-cover" />}</button>)}</div> : null}
            <p className="hidden text-sm text-ink-faint lg:block">Drag to turn it, scroll to zoom.</p>
          </div>
        </div>
      </div>

      <div className="pb-28 pt-6 lg:pb-0 lg:pt-0">
        <h1 className="text-[1.9rem] sm:text-[2.3rem]">{p.name}</h1><p className="mt-2 max-w-prose text-ink-soft">{p.description}</p>
        <div className="mt-7">
          {frame && size ? <>
            <Step n={1} id="photo" title={slots > 1 ? `Your ${slots} photos` : 'Your photo'}>{busy ? <p className="rounded-xl bg-sky-50 px-4 py-6 text-center text-sm font-semibold text-sky-700">{busy}</p> : <PhotoSlots cfg={frame} size={size} spec={spec} urls={urls} onUrls={setUrls} onPhotos={(photos) => { setSpec((s) => ({ ...s, photos })); setError(null); }} />}</Step>
            <Step n={2} title="The frame"><SpecFields cfg={cfg} spec={spec} mats={mats} onChange={setSpec} show={LOOK_FIELDS} className="grid grid-cols-1 gap-4 min-[420px]:grid-cols-2" /></Step>
            <Step n={3} title="Names or a message"><SpecFields cfg={cfg} spec={spec} mats={mats} onChange={setSpec} show={['text', 'font']} className="grid gap-4 sm:grid-cols-2" /></Step>
            <Step n={4} title="How many">{quantity}{others}
              <label id="check" className="mt-5 flex scroll-mt-[42svh] cursor-pointer items-start gap-3 rounded-xl bg-paper p-4 text-sm"><input type="checkbox" className="check mt-0.5" checked={checked} onChange={(e) => { setChecked(e.target.checked); if (e.target.checked) setError(null); }} /><span><b className="block">I have checked the photo and the words.</b><span className="text-ink-soft">We make the frame exactly as shown. {soft ? 'One photo is small and will look soft in print.' : 'Spelling and dates cannot be changed after it is cut.'}</span></span></label></Step>
          </> : <>
            <Step n={1} title={p.model === 'POUCH' ? 'Pouch and label' : 'Size and material'}><SpecFields cfg={cfg} spec={spec} mats={mats} onChange={setSpec} show={LOOK_FIELDS} className="grid gap-4 sm:grid-cols-2" />{others}</Step>
            <Step n={2} id="design" title={cfg.text ? 'Your words or logo' : 'Your design'}>
              {cfg.text && <SpecFields cfg={cfg} spec={spec} mats={mats} onChange={setSpec} show={['text', 'font']} className="mb-5 grid gap-4 sm:grid-cols-2" />}
              <input ref={picker} type="file" multiple className="sr-only" tabIndex={-1} aria-label="Choose files" accept=".pdf,.ai,.eps,.psd,.cdr,.svg,.png,.jpg,.jpeg,.tif,.tiff,.webp,.zip" onChange={(e) => upload(Array.from(e.target.files || []))} />
              {files.length > 0 && <ul className="mb-3 space-y-2">{files.map((f) => <li key={f.id} className="flex items-center gap-3 rounded-xl border border-line p-2.5 text-sm">{f.preview ? <img src={f.preview} alt="" className="h-11 w-11 rounded-lg bg-paper object-contain" /> : <span className="grid h-11 w-11 place-items-center rounded-lg bg-paper text-xs font-bold text-ink-soft">{f.name.split('.').pop()?.slice(0, 4).toUpperCase()}</span>}<span className="min-w-0 flex-1 truncate">{f.name}</span><button type="button" className="px-2 py-1 text-xs text-rose-700 hover:underline" onClick={() => setFiles((o) => o.filter((x) => x.id !== f.id))}>Remove</button></li>)}</ul>}
              <button type="button" disabled={!!busy} onClick={() => picker.current?.click()} onDragOver={(e) => e.preventDefault()} onDrop={(e) => { e.preventDefault(); upload(Array.from(e.dataTransfer.files)); }} className={`flex w-full flex-col items-center gap-1 rounded-2xl border-2 border-dashed border-sky-300 bg-sky-50 px-4 text-center hover:border-sky-500 disabled:opacity-70 ${files.length ? 'py-4' : 'py-7'}`}><span className="text-[15px] font-semibold text-sky-700">{busy || (files.length ? 'Add another file' : 'Upload your logo or design')}</span>{!files.length && <span className="text-xs text-ink-soft">PDF, AI, CDR, PNG or JPG. It shows on the product straight away.</span>}</button>
              <p className="mt-3 text-sm text-ink-soft">Not ready? Order now and send it later. Our designer arranges it and sends you a proof. Nothing is {p.model === 'LASER' ? 'cut' : 'printed'} until you approve it.</p>
              <label className="mt-4 block text-sm"><span className="label">Anything we should know?</span><textarea className="input min-h-[72px]" maxLength={800} value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Colours, deadline, number of designs" /></label></Step>
            <Step n={3} title="How many">{quantity}</Step>
          </>}
        </div>

        <div className="z-20 lg:sticky lg:bottom-4">
          {error && <p ref={errBox} role="alert" className="mb-3 rounded-xl bg-rose-50 px-4 py-3 text-sm text-rose-700">{error}</p>}
          <div className="hidden rounded-2xl border border-line bg-white p-5 shadow-lift lg:block" aria-live="polite">
            {r.ok ? <div className="flex items-center justify-between gap-5"><div><p className="num text-[2.1rem] font-extrabold leading-none tracking-tight">{rupees(total)}</p><p className="num mt-1.5 text-sm text-ink-soft">{spec.qty > 1 && `${unitPrice(each)} each. `}{tax}</p></div><button type="button" className="btn-primary btn-lg" disabled={saving || !!busy} onClick={save}>{action}</button></div> : <p className="text-sm font-semibold text-amber-800">{r.error}</p>}
            <p className="mt-3 border-t border-line pt-3 text-sm text-ink-soft">{frame ? `Order and pay today, and it is ready by ${readyBy}.` : `Ready ${p.leadDays} working days after you approve the proof.`} {delivery}</p>
          </div>
        </div>
        <p className="mt-2 text-sm text-ink-soft lg:hidden">{frame ? `Order and pay today, and it is ready by ${readyBy}.` : `Ready ${p.leadDays} working days after you approve the proof.`} {delivery}</p>
        <p className="mt-5 text-sm text-ink-soft">Need more than {cfg.qtyTiers[cfg.qtyTiers.length - 1].toLocaleString('en-IN')}, or something different? <a className="font-semibold text-sky-700 hover:underline" href={`/quote?for=${p.slug}`}>Ask for a quote</a></p>
      </div>

      <div className="fixed inset-x-0 bottom-0 z-30 border-t border-line bg-white px-4 pb-[max(0.75rem,env(safe-area-inset-bottom))] pt-3 lg:hidden" aria-live="polite">
        {r.ok ? <div className="flex items-center justify-between gap-4"><div className="min-w-0"><p className="num text-2xl font-extrabold leading-none tracking-tight">{rupees(total)}</p><p className="num mt-1 truncate text-xs text-ink-soft">{spec.qty > 1 ? `${unitPrice(each)} each. ` : ''}{tax}</p></div><button type="button" className="btn-primary px-6 py-3 text-base" disabled={saving || !!busy} onClick={save}>{action}</button></div> : <p className="py-1.5 text-sm font-semibold text-amber-800">{r.error}</p>}
      </div>
    </div>
  );
}

'use client';
import { useMemo, useState } from 'react';
import { useFormState } from 'react-dom';
import SubmitButton from '@/components/SubmitButton';
import SpecFields, { LOOK_FIELDS, Sel } from '@/components/SpecFields';
import PhotoSlots, { type PhotoUrls } from '@/components/PhotoSlots';
import FrameArt from '@/components/FrameArt';
import type { FormResult } from '@/components/FormMessage';
import { margin, price, priceForMargin, startSpec, type MaterialInfo, type Model, type PricingSettings, type ProductConfig, type Spec } from '@/lib/pricing';
import { GST_RATES, STATES, checkGstin, computeTax, stateFromPin } from '@/lib/gst';
import { TERMS_LABEL, advanceFor } from '@/lib/flow';
import SheetLayout from './SheetLayout';

export type ProductLite = { id: string; name: string; family: string; model: Model; hsn: string; gstRate: number; leadDays: number; config: ProductConfig };
export type CustomerLite = { id: string; code: string; name: string; company: string | null; phone: string; gstin: string | null; stateCode: string | null; creditDays: number; line1: string | null; line2: string | null; city: string | null; pincode: string | null };
type Terms = 'PREPAID' | 'ADVANCE' | 'PAY_ON_PICKUP' | 'CREDIT';
export type PLine = { kind: 'product'; itemId?: string; productId: string; spec: Spec; override: string; note: string; artworkIds?: string[] };
export type CLine = { kind: 'custom'; itemId?: string; name: string; summary: string; hsn: string; gstRate: number; qty: number; rate: number; cost: number; made: boolean; note: string };
export type BuilderLine = PLine | CLine;
export type BuilderStart = {
  customerId?: string; newCustomer?: { name: string; phone: string; company: string; email: string }; enquiryId?: string; lines?: BuilderLine[]; notes?: string; discount?: number; fulfilment?: 'PICKUP' | 'COURIER'; terms?: Terms; shipping?: number | null;
  ship?: { line1: string; line2: string; city: string; pincode: string; stateCode: string }; artworkOk?: boolean; rush?: boolean; promise?: string; validDays?: number; lockCustomer?: boolean;
};
type Keyed = BuilderLine & { key: number };

const rs2 = (n: number) => (n < 0 ? '-₹' : '₹') + Math.abs(n).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const rs0 = (n: number) => (n < 0 ? '-₹' : '₹') + Math.abs(Math.round(n)).toLocaleString('en-IN');
const FAMILY: Record<string, string> = { FRAMES: 'Photo frames', LABELS: 'Labels and stickers', PACKAGING: 'Boxes and packaging', POUCHES: 'Pouches', CARDS: 'Cards and invitations', LASER: 'Engraved and laser-cut' };
const STEPS = [20, 25, 30, 35, 40, 45, 50, 55, 60, 65];

export function MarginTag({ pct, ps }: { pct: number; ps: Pick<PricingSettings, 'minMargin' | 'targetMargin'> }) {
  return <span className={`badge ${pct < ps.minMargin ? 'tone-bad' : pct < ps.targetMargin ? 'tone-warn' : 'tone-good'}`}>{pct.toLocaleString('en-IN', { maximumFractionDigits: 1 })}% margin</span>;
}
const Txt = ({ label, value, onChange, className = '', optional, ...rest }: { label: string; value: string; onChange: (v: string) => void; className?: string; optional?: boolean } & Omit<React.InputHTMLAttributes<HTMLInputElement>, 'value' | 'onChange' | 'className'>) => (
  <label className={`block text-sm ${className}`}><span className="label">{label}{optional && <span className="font-normal text-ink-faint"> (optional)</span>}</span><input className="input" value={value} onChange={(e) => onChange(e.target.value)} {...rest} /></label>
);
const Step = ({ n, title, children, aside }: { n: number; title: string; children: React.ReactNode; aside?: React.ReactNode }) => (
  <section className="card-pad"><div className="mb-4 flex flex-wrap items-center justify-between gap-2"><h2 className="flex items-center gap-2.5 text-lg"><span className="num grid h-7 w-7 place-items-center rounded-full bg-sky-600 text-sm font-bold text-white">{n}</span>{title}</h2>{aside}</div>{children}</section>
);

export default function Builder({ mode, products, mats, ps, customers, shipping, action, start = {}, showCost = true, hidden = {}, submit }: {
  mode: 'order' | 'quote'; products: ProductLite[]; mats: Record<string, MaterialInfo>; ps: PricingSettings; customers: CustomerLite[]; shipping: { tamilNadu: number; otherStates: number; freeAbove: number }; showCost?: boolean;
  action: (p: FormResult, fd: FormData) => Promise<FormResult>; start?: BuilderStart; hidden?: Record<string, string>; submit: string;
}) {
  const [state, run] = useFormState(action, null);
  const editing = !!start.lines?.length;
  const fresh = (id = products[0]?.id): PLine => { const p = products.find((x) => x.id === id)!; return { kind: 'product', productId: p.id, spec: startSpec(p.config, mats), override: '', note: '' }; };
  const [lines, setLines] = useState<Keyed[]>(() => (start.lines?.length ? start.lines : products.length ? [fresh()] : []).map((l, i) => ({ ...l, key: i + 1 })));
  const [seq, setSeq] = useState(100);
  const [urls, setUrls] = useState<PhotoUrls>(() => Object.fromEntries((start.lines || []).flatMap((l) => (l.kind === 'product' ? (l.spec.photos || []).filter(Boolean).map((p) => [p!.id, `/api/files/${p!.id}`]) : []))));
  const first = customers.find((c) => c.id === start.customerId) || null;
  const [custId, setCustId] = useState(first?.id || ''), [query, setQuery] = useState(''), [isNew, setIsNew] = useState(!!start.newCustomer);
  const [nc, setNc] = useState({ name: '', phone: '', company: '', email: '', gstin: '', line1: '', city: '', pincode: '', ...(start.newCustomer || {}) });
  const [fulfilment, setFulfilment] = useState<'PICKUP' | 'COURIER'>(start.fulfilment || 'PICKUP');
  const [terms, setTerms] = useState<Terms>(start.terms || (first?.creditDays ? 'CREDIT' : 'ADVANCE'));
  const [artworkOk, setArtworkOk] = useState(!!start.artworkOk), [rush, setRush] = useState(!!start.rush), [promise, setPromise] = useState(start.promise || '');
  const [discount, setDiscount] = useState(start.discount ? String(start.discount) : ''), [shipOwn, setShipOwn] = useState(start.shipping != null ? String(start.shipping) : '');
  const [paidNow, setPaidNow] = useState(''), [payMethod, setPayMethod] = useState('UPI'), [payRef, setPayRef] = useState('');
  const addressOf = (c: CustomerLite | null) => ({ line1: c?.line1 || '', line2: c?.line2 || '', city: c?.city || '', pincode: c?.pincode || '', stateCode: c?.stateCode || '33' });
  const [ship, setShip] = useState(start.ship || addressOf(first)), [notes, setNotes] = useState(start.notes || ''), [validDays, setValidDays] = useState(String(start.validDays || 15)), [costOpen, setCostOpen] = useState<number | null>(null);

  const cust = customers.find((c) => c.id === custId) || null;
  const matches = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return customers.slice(0, 5);
    return customers.filter((c) => [c.name, c.company, c.phone, c.phone.replace(/\s/g, ''), c.code, c.gstin].some((v) => v && v.toLowerCase().includes(q))).slice(0, 8);
  }, [query, customers]);
  const pick = (c: CustomerLite) => { setCustId(c.id); setIsNew(false); setQuery(''); setShip(addressOf(c)); setTerms((t) => (c.creditDays > 0 ? 'CREDIT' : t === 'CREDIT' ? 'ADVANCE' : t)); };
  const clear = (toNew: boolean) => { setCustId(''); setIsNew(toNew); setShip(addressOf(null)); setTerms((t) => (t === 'CREDIT' ? 'ADVANCE' : t)); };

  const priced = lines.map((l) => {
    if (l.kind === 'custom') { const total = Math.round(l.qty * l.rate * 100) / 100; return { ok: true as const, unit: l.rate, total, cost: Math.round(l.qty * l.cost * 100) / 100, gstRate: l.gstRate, error: '', r: null }; }
    const p = products.find((x) => x.id === l.productId);
    if (!p) return { ok: false as const, unit: 0, total: 0, cost: 0, gstRate: 18, error: 'This product is no longer offered. Choose another.', r: null };
    const r = price(p.model, p.config, l.spec, mats, ps);
    if (!r.ok) return { ok: false as const, unit: 0, total: 0, cost: 0, gstRate: p.gstRate, error: r.error, r: null };
    const own = Number(l.override), unit = own > 0 ? own : r.unit;
    return { ok: true as const, unit, total: Math.round(unit * r.qty * 100) / 100, cost: r.cost, gstRate: p.gstRate, error: '', r };
  });
  const sub = Math.round(priced.reduce((a, p) => a + p.total, 0) * 100) / 100, costTotal = priced.reduce((a, p) => a + p.cost, 0), courier = fulfilment === 'COURIER';
  const ownState = cust?.stateCode || (nc.gstin.length >= 2 ? nc.gstin.slice(0, 2) : nc.pincode.length === 6 ? stateFromPin(nc.pincode) : '33');
  const buyerState = courier && mode === 'order' ? ship.stateCode : ownState;
  const autoShip = courier && sub > 0 && sub < shipping.freeAbove ? (buyerState === '33' ? shipping.tamilNadu : shipping.otherStates) : 0;
  const shipCost = courier ? (shipOwn !== '' ? Math.max(0, Number(shipOwn) || 0) : autoShip) : 0;
  const disc = Math.min(Math.max(0, Number(discount) || 0), sub), tax = computeTax(priced.map((p) => ({ amount: p.total, gstRate: p.gstRate })), shipCost, disc, buyerState), all = margin(sub - disc, costTotal);
  const bad = priced.some((p) => !p.ok), gstOk = !nc.gstin || checkGstin(nc.gstin).ok;

  const patch = (key: number, p: Partial<PLine> | Partial<CLine>) => setLines((ls) => ls.map((l) => (l.key === key ? ({ ...l, ...p } as Keyed) : l)));
  const add = (l: BuilderLine) => { setLines((ls) => [...ls, { ...l, key: seq }]); setSeq(seq + 1); };
  const canPickupPay = !courier, canCredit = (cust?.creditDays || 0) > 0;
  const setDelivery = (v: 'PICKUP' | 'COURIER') => { setFulfilment(v); if (v === 'COURIER' && terms === 'PAY_ON_PICKUP') setTerms('ADVANCE'); };

  const payload = JSON.stringify({
    customer: isNew ? { new: nc } : { id: custId },
    lines: lines.map((l) => (l.kind === 'product'
      ? { kind: 'product', itemId: l.itemId, productId: l.productId, spec: l.spec, unitOverride: Number(l.override) > 0 ? Number(l.override) : null, note: l.note || undefined, artworkIds: l.itemId ? undefined : (l.spec.photos || []).filter(Boolean).map((p) => p!.id) }
      : { kind: 'custom', itemId: l.itemId, name: l.name, summary: l.summary, hsn: l.hsn, gstRate: l.gstRate, qty: l.qty, rate: l.rate, cost: l.cost, made: l.made, note: l.note || undefined })),
    discount: disc, notes, fulfilment, terms, shipping: shipCost,
    ...(mode === 'order' ? { artworkOk, rush, promise: promise || undefined, ship: courier ? ship : null, paidNow: editing ? 0 : Number(paidNow) || 0, payMethod, payRef } : { validDays: Number(validDays) || 15, enquiryId: start.enquiryId }),
  });

  return (
    <form action={run} className="grid items-start gap-6 xl:grid-cols-[1fr_340px]">
      <input type="hidden" name="payload" value={payload} />
      {Object.entries(hidden).map(([k, v]) => <input key={k} type="hidden" name={k} value={v} />)}
      <div className="space-y-5">
        <Step n={1} title="Customer" aside={!start.lockCustomer && !cust && <button type="button" className="btn-secondary btn-sm" onClick={() => clear(!isNew)}>{isNew ? 'Find an existing customer' : 'New customer'}</button>}>
          {cust ? (
            <div className="flex flex-wrap items-start justify-between gap-3 rounded-xl bg-paper p-3.5 text-sm">
              <div><b className="text-[15px]">{cust.company || cust.name}</b> <span className="text-xs text-ink-faint">{cust.code}</span><br /><span className="text-ink-soft">{cust.company ? `${cust.name}, ` : ''}{cust.phone}{cust.gstin ? `, GSTIN ${cust.gstin}` : ''}</span>{cust.creditDays > 0 && <><br /><span className="text-leaf-700">Can buy on account, {cust.creditDays} days</span></>}</div>
              {!start.lockCustomer && <button type="button" className="btn-ghost btn-sm" onClick={() => clear(false)}>Change</button>}
            </div>
          ) : isNew ? (
            <div className="grid gap-3 sm:grid-cols-2">
              <Txt label="Name" value={nc.name} onChange={(v) => setNc({ ...nc, name: v })} autoComplete="off" /><Txt label="Mobile" value={nc.phone} onChange={(v) => setNc({ ...nc, phone: v })} inputMode="tel" autoComplete="off" />
              <Txt label="Business name" optional value={nc.company} onChange={(v) => setNc({ ...nc, company: v })} autoComplete="off" /><Txt label="GSTIN" optional value={nc.gstin} onChange={(v) => setNc({ ...nc, gstin: v.toUpperCase() })} maxLength={15} autoComplete="off" />
              {!gstOk && <p className="text-sm text-rose-700 sm:col-span-2">{checkGstin(nc.gstin).error}</p>}
              <p className="text-xs text-ink-faint sm:col-span-2">If this mobile is already saved, the order goes to that customer.</p>
            </div>
          ) : (
            <div>
              <input className="input" placeholder="Type a name, business or mobile number" value={query} onChange={(e) => setQuery(e.target.value)} aria-label="Find a customer" />
              <ul className="mt-2 divide-y divide-line overflow-hidden rounded-xl border border-line">
                {matches.map((c) => <li key={c.id}><button type="button" onClick={() => pick(c)} className="flex w-full items-center justify-between gap-3 px-3.5 py-2.5 text-left text-sm hover:bg-sky-50"><span><b>{c.company || c.name}</b>{c.company && <span className="text-ink-soft">, {c.name}</span>}</span><span className="num shrink-0 text-xs text-ink-soft">{c.phone}</span></button></li>)}
                {!matches.length && <li className="px-3.5 py-3 text-sm text-ink-soft">Nobody found. <button type="button" className="font-semibold text-sky-700 underline" onClick={() => { const q = query.trim(); clear(true); setNc((x) => ({ ...x, ...(/^[+\d\s-]{6,}$/.test(q) ? { phone: q } : { name: q }) })); }}>Add as a new customer</button></li>}
              </ul>
            </div>
          )}
        </Step>

        <Step n={2} title="Items">
          <div className="space-y-4">
            {lines.map((l, idx) => {
              const pr = priced[idx], m = margin(pr.total, pr.cost);
              const head = (label: string) => <div className="mb-3 flex items-center justify-between"><span className="text-sm font-semibold text-ink-soft">{label}</span>{lines.length > 1 && <button type="button" className="text-sm text-rose-700 hover:underline" onClick={() => setLines(lines.filter((x) => x.key !== l.key))}>Remove</button>}</div>;
              if (l.kind === 'custom') return (
                <div key={l.key} className="rounded-2xl border border-line p-4">
                  {head(`Item ${idx + 1}, not from the product list`)}
                  <div className="grid gap-3 sm:grid-cols-6">
                    <Txt className="sm:col-span-3" label="Item" value={l.name} onChange={(v) => patch(l.key, { name: v })} placeholder="Logo design, sample kit" /><Txt className="sm:col-span-3" label="Details" optional value={l.summary} onChange={(v) => patch(l.key, { summary: v })} />
                    <Txt label="Quantity" type="number" min={1} value={String(l.qty || '')} onChange={(v) => patch(l.key, { qty: Math.max(0, Math.floor(Number(v))) })} /><Txt label="Rate ₹" type="number" min={0} step="0.01" value={String(l.rate || '')} onChange={(v) => patch(l.key, { rate: Number(v) })} />
                    {showCost && <Txt label="Our cost ₹" type="number" min={0} step="0.01" value={String(l.cost || '')} onChange={(v) => patch(l.key, { cost: Number(v) })} />}
                    <Txt label="HSN or SAC" value={l.hsn} onChange={(v) => patch(l.key, { hsn: v.replace(/\D/g, '') })} /><Sel label="GST" value={l.gstRate} onChange={(v) => patch(l.key, { gstRate: Number(v) })}>{GST_RATES.map((g) => <option key={g} value={g}>{g}%</option>)}</Sel>
                    <Sel label="Work" value={l.made ? 'made' : 'service'} onChange={(v) => patch(l.key, { made: v === 'made', ...(v === 'service' && l.hsn === '4911' ? { hsn: '9983' } : {}) })}><option value="made">Made here</option><option value="service">Service or bought</option></Sel>
                  </div>
                  <div className="mt-3 flex items-center justify-end gap-3 border-t border-line pt-3">{showCost && pr.total > 0 && l.cost > 0 && <MarginTag pct={m.pct} ps={ps} />}<b className="num">{rs2(pr.total)}</b></div>
                </div>
              );
              const p = products.find((x) => x.id === l.productId), cfg = p?.config, r = pr.r, own = Number(l.override) > 0;
              const step = r && own ? STEPS.find((x) => priceForMargin(pr.cost, r.qty, x) === Number(l.override)) : undefined, size = cfg && l.spec.size !== 'custom' ? cfg.sizes[l.spec.size] : null;
              const setSpec = (s: Spec) => patch(l.key, { spec: s });
              return (
                <div key={l.key} className="rounded-2xl border border-line p-4">
                  {head(`Item ${idx + 1}`)}
                  <div className="grid gap-3 sm:grid-cols-3">
                    <Sel className="sm:col-span-2" label="Product" value={l.productId} onChange={(v) => patch(l.key, { ...fresh(v), itemId: l.itemId })}>
                      {!p && <option value={l.productId}>Choose a product</option>}
                      {Object.entries(FAMILY).map(([f, label]) => { const list = products.filter((x) => x.family === f); return list.length ? <optgroup key={f} label={label}>{list.map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}</optgroup> : null; })}
                    </Sel>
                    {cfg && <label className="block text-sm"><span className="label">Quantity</span><input type="number" min={cfg.minQty} className="input" value={l.spec.qty || ''} onChange={(e) => setSpec({ ...l.spec, qty: Math.max(0, Math.floor(Number(e.target.value))) })} list={`q-${l.key}`} /><datalist id={`q-${l.key}`}>{cfg.qtyTiers.map((q) => <option key={q} value={q} />)}</datalist></label>}
                  </div>
                  {cfg && <SpecFields cfg={cfg} spec={l.spec} mats={mats} onChange={setSpec} show={[...LOOK_FIELDS, 'extras']} className="mt-3 grid gap-3 sm:grid-cols-3" />}
                  {cfg?.frame && size && (
                    <div className="mt-4 grid gap-5 rounded-xl bg-paper p-4 md:grid-cols-[1fr_220px]">
                      <div className="space-y-4"><SpecFields cfg={cfg} spec={l.spec} mats={mats} onChange={setSpec} show={['text', 'font']} className="grid gap-3 sm:grid-cols-2" />
                        <PhotoSlots cfg={cfg.frame} size={size} spec={l.spec} urls={urls} onUrls={setUrls} uploadUrl="/api/upload?desk=1" onPhotos={(photos) => setSpec({ ...l.spec, photos })} /></div>
                      <FrameArt cfg={cfg.frame} size={size} spec={l.spec} material={l.spec.material} src={(id) => urls[id] || `/api/files/${id}`} id={`b${l.key}`} className="mx-auto max-h-72 w-full" />
                    </div>
                  )}
                  <Txt className="mt-3" label="Note for this item" optional value={l.note} onChange={(v) => patch(l.key, { note: v })} placeholder="3 designs, 100 of each" />
                  {pr.ok && r ? (
                    <div className="mt-4 rounded-xl bg-sky-50/70 p-3.5">
                      <div className="flex flex-wrap items-end justify-between gap-3">
                        <div className="flex flex-wrap items-end gap-3">
                          <Sel className="w-40" label="Price" value={!own ? 'list' : step ?? 'own'} onChange={(v) => patch(l.key, { override: v === 'list' ? '' : v === 'own' ? String(r.unit) : String(priceForMargin(pr.cost, r.qty, Number(v))) })}>
                            <option value="list">List price</option>{showCost && STEPS.map((x) => <option key={x} value={x}>{x}% margin</option>)}<option value="own">My own rate</option>
                          </Sel>
                          {own && <Txt className="w-32" label="Rate each ₹" type="number" min={0} step="0.01" value={l.override} onChange={(v) => patch(l.key, { override: v })} />}
                        </div>
                        <div className="text-right"><p className="num text-sm text-ink-soft">{r.qty.toLocaleString('en-IN')} × {rs2(pr.unit)}{own && ` (list ${rs2(r.unit)})`}</p><p className="mt-0.5 flex items-center justify-end gap-2">{showCost && <MarginTag pct={m.pct} ps={ps} />}<b className="num text-lg">{rs2(pr.total)}</b></p></div>
                      </div>
                      {showCost && <button type="button" className="mt-2 text-xs font-semibold text-sky-700 hover:underline" onClick={() => setCostOpen(costOpen === l.key ? null : l.key)}>{costOpen === l.key ? 'Hide the costing' : `Costs us ${rs2(pr.cost)}. See the costing`}</button>}
                      {showCost && costOpen === l.key && (
                        <div className="mt-3 grid gap-4 border-t border-sky-100 pt-3 sm:grid-cols-[auto_1fr]">
                          {r.ups && r.sheet ? <div className="text-center"><SheetLayout sw={r.sheet.w} sh={r.sheet.h} pw={r.piece.w} ph={r.piece.h} n={r.ups} className="mx-auto h-24 w-auto" /><p className="num mt-1 text-xs text-ink-soft">{r.ups} on a sheet, {r.sheets} sheet{r.sheets === 1 ? '' : 's'}</p></div> : <div />}
                          <ul className="num space-y-1 text-xs text-ink-soft">{r.costLines.map((c, i) => <li key={i} className="flex justify-between gap-3"><span>{c.label}</span><span>{rs2(c.amount)}</span></li>)}</ul>
                        </div>
                      )}
                    </div>
                  ) : <p className="mt-3 rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-800">{pr.error}</p>}
                </div>
              );
            })}
          </div>
          <div className="mt-4 flex flex-wrap gap-2"><button type="button" className="btn-secondary btn-sm" onClick={() => add(fresh())}>Add another product</button><button type="button" className="btn-ghost btn-sm" onClick={() => add({ kind: 'custom', name: '', summary: '', hsn: '4911', gstRate: 18, qty: 1, rate: 0, cost: 0, made: true, note: '' })}>Add something not on the list</button></div>
        </Step>

        <Step n={3} title="Delivery and payment">
          <div className="grid gap-4 sm:grid-cols-2">
            <Sel label="How they get it" value={fulfilment} onChange={(v) => setDelivery(v as 'PICKUP')}><option value="PICKUP">Pickup from the studio</option><option value="COURIER">Courier</option></Sel>
            <Sel label="Payment" value={terms} onChange={(v) => setTerms(v as Terms)} hint={terms === 'ADVANCE' && tax.total > 0 ? `${rs0(advanceFor(tax.total))} before printing, the rest before it leaves` : terms === 'PREPAID' ? 'Printing starts when it is fully paid' : terms === 'CREDIT' ? 'Goes out with an invoice' : 'Nothing is needed before printing'}>
              <option value="ADVANCE">{TERMS_LABEL.ADVANCE}</option><option value="PREPAID">{TERMS_LABEL.PREPAID}</option><option value="PAY_ON_PICKUP" disabled={!canPickupPay}>{TERMS_LABEL.PAY_ON_PICKUP}{canPickupPay ? '' : ' (pickup orders only)'}</option><option value="CREDIT" disabled={!canCredit}>{TERMS_LABEL.CREDIT}{canCredit ? '' : ' (no credit set up)'}</option>
            </Sel>
            {courier && mode === 'order' && <>
              <Txt className="sm:col-span-2" label="Delivery address" value={ship.line1} onChange={(v) => setShip({ ...ship, line1: v })} /><Txt className="sm:col-span-2" label="Area or landmark" optional value={ship.line2} onChange={(v) => setShip({ ...ship, line2: v })} />
              <Txt label="City" value={ship.city} onChange={(v) => setShip({ ...ship, city: v })} /><Txt label="Pincode" inputMode="numeric" maxLength={6} value={ship.pincode} onChange={(x) => { const v = x.replace(/\D/g, ''); setShip({ ...ship, pincode: v, ...(v.length === 6 ? { stateCode: stateFromPin(v) } : {}) }); }} />
              <Sel label="State" value={ship.stateCode} onChange={(v) => setShip({ ...ship, stateCode: v })}>{STATES.map((s) => <option key={s.code} value={s.code}>{s.name}</option>)}</Sel>
            </>}
            {courier && mode === 'quote' && <p className="text-xs text-ink-faint sm:col-span-2">The customer enters or confirms the delivery address when they accept.</p>}
            {mode === 'order' ? <>
              <Sel label="Artwork" value={artworkOk ? 'ok' : 'proof'} onChange={(v) => setArtworkOk(v === 'ok')}><option value="proof">Send a proof first</option><option value="ok">Already approved, print it</option></Sel>
              <Sel label="Priority" value={rush ? 'rush' : 'normal'} onChange={(v) => setRush(v === 'rush')}><option value="normal">Normal</option><option value="rush">Urgent</option></Sel>
              <label className="block text-sm"><span className="label">Promised date <span className="font-normal text-ink-faint">(optional)</span></span><input type="date" className="input" value={promise} onChange={(e) => setPromise(e.target.value)} /><span className="hint block">Leave empty to have it worked out when printing starts.</span></label>
              {!editing && <div className="grid grid-cols-2 gap-3"><Txt label="Received now ₹" type="number" min={0} step="0.01" value={paidNow} onChange={setPaidNow} placeholder="0" /><Sel label="Paid by" value={payMethod} onChange={setPayMethod}>{[['UPI', 'UPI'], ['CASH', 'Cash'], ['CARD', 'Card'], ['BANK', 'Bank transfer'], ['CHEQUE', 'Cheque']].map(([v, t]) => <option key={v} value={v}>{t}</option>)}</Sel>
                {Number(paidNow) > 0 && payMethod !== 'CASH' && <Txt className="col-span-2" label="Reference" optional value={payRef} onChange={setPayRef} />}</div>}
            </> : <Sel label="Valid for" value={validDays} onChange={setValidDays} hint="It expires by itself after this">{[7, 15, 30, 45, 60].map((d) => <option key={d} value={d}>{d} days</option>)}</Sel>}
            <label className="block text-sm sm:col-span-2"><span className="label">{mode === 'quote' ? 'Note printed on the quote' : 'Note for the team'} <span className="font-normal text-ink-faint">(optional)</span></span><textarea className="input min-h-[64px]" value={notes} onChange={(e) => setNotes(e.target.value)} /></label>
          </div>
        </Step>
      </div>

      <aside className="card-pad xl:sticky xl:top-20">
        <h2 className="text-lg">Total</h2>
        <div className="num mt-3 space-y-2 text-sm">
          <div className="flex justify-between"><span>{lines.length} item{lines.length > 1 ? 's' : ''}</span><span>{rs2(sub)}</span></div>
          <label className="flex items-center justify-between gap-3"><span>Discount ₹</span><input type="number" min={0} step="0.01" className="input w-28 py-1.5 text-right" value={discount} placeholder="0" onChange={(e) => setDiscount(e.target.value)} /></label>
          {courier && <label className="flex items-center justify-between gap-3"><span>Courier ₹</span><input type="number" min={0} step="0.01" className="input w-28 py-1.5 text-right" value={shipOwn !== '' ? shipOwn : String(autoShip)} onChange={(e) => setShipOwn(e.target.value)} /></label>}
          <div className="flex justify-between text-ink-soft"><span>GST</span><span>{rs2(tax.cgst + tax.sgst + tax.igst)}</span></div>
          {Math.abs(tax.roundOff) > 0 && <div className="flex justify-between text-ink-soft"><span>Round off</span><span>{rs2(tax.roundOff)}</span></div>}
          <div className="flex justify-between border-t border-line pt-2 text-xl font-bold"><span>To pay</span><span>{rs0(tax.total)}</span></div>
          {Number(paidNow) > 0 && <div className="flex justify-between text-ink-soft"><span>Balance after this payment</span><span>{rs0(Math.max(0, tax.total - Number(paidNow)))}</span></div>}
        </div>
        {showCost && sub > 0 && (
          <div className="mt-4 rounded-xl bg-paper p-3.5 text-sm">
            <div className="flex items-center justify-between"><span className="font-semibold">Your margin</span><MarginTag pct={all.pct} ps={ps} /></div>
            <div className="num mt-2 flex justify-between text-ink-soft"><span>Profit before rent and salaries</span><span className="font-semibold text-ink">{rs0(all.amount)}</span></div>
            {all.pct < ps.minMargin && <p className="mt-2 text-xs text-rose-700">Below your {ps.minMargin}% minimum. Check the rates or the discount.</p>}
          </div>
        )}
        {state?.error && <p role="alert" className="mt-3 rounded-lg bg-rose-50 px-3 py-2 text-sm text-rose-700">{state.error}</p>}
        {bad && <p className="mt-3 text-sm text-amber-800">Fix the item marked in yellow first.</p>}
        <SubmitButton className="btn-primary btn-lg mt-4 w-full" pendingText="Saving…">{submit}</SubmitButton>
      </aside>
    </form>
  );
}

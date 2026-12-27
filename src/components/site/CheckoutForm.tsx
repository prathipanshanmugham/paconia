'use client';
import { useEffect, useMemo, useRef, useState } from 'react';
import { useFormState } from 'react-dom';
import SubmitButton from '@/components/SubmitButton';
import { Sel } from '@/components/SpecFields';
import { placeOrder } from '@/app/actions/shop';
import { STATES, computeTax, stateFromPin } from '@/lib/gst';
import type { Shipping } from '@/lib/settings';

type Item = { name: string; qty: number; total: number; gstRate: number };
type Opt = { code: string; label: string; hint: string };
type Init = Record<'name' | 'phone' | 'email' | 'company' | 'gstin' | 'line1' | 'line2' | 'city' | 'pincode' | 'stateCode', string>;
const rs2 = (n: number) => (n < 0 ? '-₹' : '₹') + Math.abs(n).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 }), rs = (n: number) => '₹' + n.toLocaleString('en-IN', { maximumFractionDigits: 0 });
const T = ({ name, label, value, className = '', ...rest }: { name: string; label: string; value: string; className?: string } & React.InputHTMLAttributes<HTMLInputElement>) => <label className={`block text-sm ${className}`}><span className="label">{label}</span><input name={name} defaultValue={value} className="input" {...rest} /></label>;

/** One page, no account needed. Only ways to pay that really work for this order are listed. */
export default function CheckoutForm({ items, shipping, studio, pay, initial, selfProof }: { items: Item[]; shipping: Shipping; studio: { address: string; hours: string }; pay: Record<'PICKUP' | 'COURIER', Opt[]>; initial: Init; selfProof: boolean }) {
  const [state, run] = useFormState(placeOrder, null), err = useRef<HTMLParagraphElement>(null);
  const [how, setHow] = useState<'COURIER' | 'PICKUP'>('COURIER'), [st, setSt] = useState(initial.stateCode || '33'), [biz, setBiz] = useState(!!(initial.gstin || initial.company)), [code, setCode] = useState('');
  const options = pay[how], chosen = options.find((o) => o.code === code) || options[0];
  const sub = items.reduce((a, i) => a + i.total, 0), free = !!shipping.freeAbove && sub >= shipping.freeAbove, fee = how === 'PICKUP' || free ? 0 : st === '33' ? shipping.tamilNadu : shipping.otherStates;
  const tax = useMemo(() => computeTax(items.map((i) => ({ amount: i.total, gstRate: i.gstRate })), fee, 0, how === 'PICKUP' ? '33' : st), [items, fee, st, how]);
  useEffect(() => { if (state?.error) err.current?.scrollIntoView({ behavior: 'smooth', block: 'center' }); }, [state]);
  return (
    <form action={run} className="mt-7 grid items-start gap-8 lg:grid-cols-[1fr_380px]">
      <div className="space-y-8">
        <section><h2 className="mb-4 text-lg">Your details</h2><div className="grid gap-4 sm:grid-cols-2">
          <T name="name" label="Name" value={initial.name} required autoComplete="name" /><T name="phone" label="Mobile number" value={initial.phone} required type="tel" inputMode="tel" autoComplete="tel" placeholder="98765 43210" /><T name="email" label="Email (optional)" value={initial.email} type="email" autoComplete="email" />
          <Sel label="GST bill for a business?" value={biz ? 'yes' : 'no'} onChange={(v) => setBiz(v === 'yes')}><option value="no">No, it is for me</option><option value="yes">Yes, add my business name</option></Sel>
          {biz && <><T name="company" label="Business name" value={initial.company} autoComplete="organization" /><T name="gstin" label="GSTIN (optional)" value={initial.gstin} maxLength={15} className="[&_input]:uppercase" placeholder="33ABCDE1234F1Z5" /></>}</div></section>
        <section className="border-t border-line pt-7"><h2 className="mb-4 text-lg">Delivery</h2><input type="hidden" name="fulfilment" value={how} />
          <Sel label="How do you want it?" value={how} onChange={(v) => setHow(v as 'PICKUP')}><option value="COURIER">Courier to my address{free ? ', free' : `, ${rs(shipping.tamilNadu)} in Tamil Nadu`}</option><option value="PICKUP">I will collect it from the studio, free</option></Sel>
          {how === 'PICKUP' ? <p className="mt-3 rounded-xl bg-paper p-4 text-sm"><b>{studio.address}</b><span className="mt-0.5 block text-ink-soft">{studio.hours}. We message you when it is ready.</span></p> : (
            <div className="mt-4 grid gap-4 sm:grid-cols-2"><T name="line1" label="Address" value={initial.line1} required autoComplete="address-line1" className="sm:col-span-2" placeholder="Door number and street" /><T name="line2" label="Area or landmark (optional)" value={initial.line2} autoComplete="address-line2" className="sm:col-span-2" />
              <T name="pincode" label="Pincode" value={initial.pincode} required inputMode="numeric" maxLength={6} autoComplete="postal-code" onChange={(e) => { const v = e.target.value.replace(/\D/g, ''); if (v.length === 6) setSt(stateFromPin(v)); }} /><T name="city" label="City or town" value={initial.city} required autoComplete="address-level2" />
              <label className="block text-sm sm:col-span-2"><span className="label">State</span><select name="stateCode" className="input" value={st} onChange={(e) => setSt(e.target.value)}>{STATES.map((s) => <option key={s.code} value={s.code}>{s.name}</option>)}</select></label></div>)}</section>
        <section className="border-t border-line pt-7"><h2 className="mb-4 text-lg">Payment</h2><input type="hidden" name="pay" value={chosen?.code || ''} />
          <Sel label="How will you pay?" value={chosen?.code || ''} onChange={setCode} hint={chosen?.hint}>{options.map((o) => <option key={o.code} value={o.code}>{o.label}</option>)}</Sel>
          <label className="mt-4 block text-sm"><span className="label">Note for us (optional)</span><textarea name="notes" className="input min-h-[72px]" maxLength={800} placeholder="A deadline, or a delivery instruction" /></label><input name="website" tabIndex={-1} autoComplete="off" className="hidden" aria-hidden /></section>
      </div>
      <aside className="card-pad lg:sticky lg:top-24"><h2 className="text-lg">Your order</h2>
        <ul className="mt-3 divide-y divide-line text-sm">{items.map((i, k) => <li key={k} className="flex justify-between gap-4 py-2.5"><span><b>{i.name}</b><span className="num block text-ink-soft">{i.qty.toLocaleString('en-IN')} {i.qty === 1 ? 'piece' : 'pieces'}</span></span><span className="num">{rs2(i.total)}</span></li>)}</ul>
        <dl className="num space-y-1.5 border-t border-line pt-3 text-sm"><div className="flex justify-between"><dt>Delivery</dt><dd>{fee ? rs2(fee) : 'Free'}</dd></div><div className="flex justify-between text-ink-soft"><dt>GST</dt><dd>{rs2(tax.cgst + tax.sgst + tax.igst)}</dd></div><div className="flex items-baseline justify-between border-t border-line pt-3 text-base font-bold"><dt>Total</dt><dd className="text-2xl">{rs(tax.total)}</dd></div></dl>
        {state?.error && <p ref={err} role="alert" className="mt-4 rounded-xl bg-rose-50 px-4 py-3 text-sm text-rose-700">{state.error}</p>}
        <SubmitButton className="btn-primary btn-lg mt-5 w-full" pendingText="Placing your order…">{chosen?.code === 'ONLINE' ? 'Place order and pay' : 'Place order'}</SubmitButton>
        <p className="mt-3 text-sm text-ink-soft">{selfProof ? 'We start making it as soon as the payment arrives.' : 'We send a proof to check. Nothing is printed until you approve it.'}</p></aside>
    </form>
  );
}

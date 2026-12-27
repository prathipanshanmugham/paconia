import Link from 'next/link';
import { notFound } from 'next/navigation';
import { db } from '@/lib/db';
import { getBusiness } from '@/lib/settings';
import { FULFIL_LABEL, TERMS_LABEL } from '@/lib/flow';
import { dateFmt, daysUntil, inr2, num } from '@/lib/format';
import { waLink } from '@/lib/links';
import type { Spec } from '@/lib/pricing';
import ActionForm from '@/components/FormMessage';
import SubmitButton from '@/components/SubmitButton';
import LinePicture from '@/components/site/LinePicture';
import { acceptQuote } from '@/app/actions/shop';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'Your quote', robots: { index: false, follow: false }, referrer: 'no-referrer' as const };

export default async function QuotePage({ params }: { params: { token: string } }) {
  const q = await db.quote.findUnique({ where: { token: params.token }, include: { customer: true, order: true, lines: { orderBy: { sort: 'asc' }, include: { product: true } } } });
  if (!q || q.status === 'DRAFT') notFound();
  const biz = await getBusiness(), c = q.customer, ended = q.status === 'EXPIRED' || (q.status === 'SENT' && q.validUntil < new Date()), left = daysUntil(q.validUntil), ask = waLink(biz.whatsapp || biz.phone, `Hello, this is about quote ${q.number}. `), courier = q.fulfilment === 'COURIER', noAddress = courier && !c.line1;
  return (
    <div className="wrap max-w-5xl py-8 lg:py-12">
      <p className="num text-ink-soft">Quote {q.number}, {dateFmt(q.createdAt)}</p><h1 className="mt-1 text-[2rem] sm:text-[2.4rem]">Your quote, {c.company || c.name}</h1>
      <p className="mt-1.5 text-ink-soft">{q.order ? 'You accepted this quote.' : q.status === 'DECLINED' ? 'This quote was closed.' : ended ? `This quote ended on ${dateFmt(q.validUntil)}. Ask us and we will renew it.` : left <= 0 ? 'This price ends today.' : `This price is held till ${dateFmt(q.validUntil)}, ${left} more day${left === 1 ? '' : 's'}.`}</p>
      <div className="mt-8 grid items-start gap-8 lg:grid-cols-[1fr_360px]">
        <div><ul className="divide-y divide-line border-y border-line">{q.lines.map((l) => <li key={l.id} className="flex gap-4 py-5"><LinePicture product={l.product} spec={l.spec as unknown as Spec | null} id={l.id} className="h-24 w-24 sm:h-28 sm:w-28" /><div className="min-w-0 flex-1"><div className="flex items-start justify-between gap-3"><h2 className="text-[17px]">{l.name}</h2><p className="num shrink-0 font-semibold">{inr2(l.lineTotal)}</p></div><p className="mt-1 text-sm text-ink-soft">{l.summary}</p><p className="num mt-1 text-sm">{l.qty.toLocaleString('en-IN')} pieces at {inr2(l.unitPrice)}, plus {l.gstRate}% GST</p></div></li>)}</ul>
          {q.notes && <p className="mt-5 whitespace-pre-line text-sm">{q.notes}</p>}<a href={`/print/quote/${q.number}?t=${q.token}`} className="btn-secondary mt-6">Print or save as PDF</a></div>
        <aside className="space-y-5 lg:sticky lg:top-24">
          <section className="card-pad"><dl className="num space-y-1.5 text-sm"><div className="flex justify-between"><dt>Items</dt><dd>{inr2(q.subtotal)}</dd></div>{num(q.discount) > 0 && <div className="flex justify-between"><dt>Discount</dt><dd>{inr2(-num(q.discount))}</dd></div>}<div className="flex justify-between"><dt>Delivery</dt><dd>{num(q.shipping) ? inr2(q.shipping) : 'Free'}</dd></div><div className="flex justify-between text-ink-soft"><dt>GST</dt><dd>{inr2(num(q.cgst) + num(q.sgst) + num(q.igst))}</dd></div><div className="flex items-baseline justify-between border-t border-line pt-2.5 text-base font-bold"><dt>Total</dt><dd className="text-2xl">{inr2(q.total)}</dd></div></dl><p className="mt-3 text-sm text-ink-soft">{TERMS_LABEL[q.terms]}. {FULFIL_LABEL[q.fulfilment]}.</p></section>
          {q.order ? <Link href={`/o/${q.order.token}`} className="btn-primary btn-lg w-full">Go to your order</Link> : q.status === 'SENT' && !ended ? (
            <section className="swoosh-frame"><div className="rounded-[20px] bg-white p-5"><h2 className="text-lg">Accept this quote</h2><ActionForm action={acceptQuote} className="mt-3 space-y-3"><input type="hidden" name="token" value={q.token} /><label className="block text-sm"><span className="label">Your name</span><input name="by" required className="input" defaultValue={c.name} autoComplete="name" /></label>
              {courier && <><label className="block text-sm"><span className="label">Delivery address</span><input name="line1" required={noAddress} className="input" defaultValue={c.line1 || ''} autoComplete="address-line1" /></label><input name="line2" className="input" defaultValue={c.line2 || ''} aria-label="Area or landmark" placeholder="Area or landmark" autoComplete="address-line2" /><div className="grid grid-cols-2 gap-3"><label className="block text-sm"><span className="label">City</span><input name="city" required={noAddress} className="input" defaultValue={c.city || ''} /></label><label className="block text-sm"><span className="label">Pincode</span><input name="pincode" required={noAddress} inputMode="numeric" maxLength={6} className="input num" defaultValue={c.pincode || ''} /></label></div></>}
              <SubmitButton className="btn-primary btn-lg w-full" pendingText="One moment…">Accept and order</SubmitButton></ActionForm><p className="mt-3 text-sm text-ink-soft">We then send a proof. Nothing is made until you approve it.</p></div></section>) : null}
          <a href={ask} target="_blank" rel="noreferrer" className="btn-secondary w-full">{ended ? 'Ask us to renew it' : 'Ask a question on WhatsApp'}</a>
        </aside>
      </div>
    </div>
  );
}

import { notFound } from 'next/navigation';
import { db } from '@/lib/db';
import { can, getSession } from '@/lib/auth';
import { getBusiness } from '@/lib/settings';
import { SELLER_STATE_CODE } from '@/lib/gst';
import { FULFIL_LABEL, TERMS_LABEL } from '@/lib/flow';
import { quoteLink } from '@/lib/links';
import { num } from '@/lib/format';
import { Block, Desk, Foot, Lines, Qr, Sheet, Totals, Words, dateFmt } from '@/components/Paper';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'Quote', robots: { index: false } };
export default async function PrintQuote({ params, searchParams }: { params: { number: string }; searchParams: { t?: string } }) {
  const [s, q, biz] = await Promise.all([getSession(), db.quote.findUnique({ where: { number: params.number }, include: { customer: true, lines: { orderBy: { sort: 'asc' } } } }), getBusiness()]);
  const staff = can(s?.role, 'quotes');
  if (!q || (!staff && !(searchParams.t && searchParams.t === q.token && q.status !== 'DRAFT'))) notFound();
  const c = q.customer;
  return (
    <Desk back={staff ? { href: `/desk/quotes/${q.number}`, label: `Back to ${q.number}` } : { href: `/q/${q.token}`, label: 'Back to the quote' }}>
      <Sheet title="Quotation" biz={biz} stamp={q.status === 'EXPIRED' ? 'EXPIRED' : undefined} facts={[['Number', q.number], ['Date', dateFmt(q.createdAt)], ['Valid till', dateFmt(q.validUntil)]]}>
        <div className="mt-5 grid grid-cols-2 gap-5"><Block title="For"><p className="font-bold">{c.company || c.name}</p><p className="text-ink-soft">{[c.company ? c.name : '', c.phone, c.city].filter(Boolean).join(', ')}</p>{c.gstin && <p className="num font-semibold">GSTIN {c.gstin}</p>}</Block><Block title="Payment and delivery"><p>{TERMS_LABEL[q.terms]}</p><p className="text-ink-soft">{FULFIL_LABEL[q.fulfilment]}{q.fulfilment === 'COURIER' ? (num(q.shipping) ? ', charge included below' : ', free') : ''}</p></Block></div>
        <Lines lines={[...q.lines.map((l) => ({ name: l.name, summary: l.summary, hsn: l.hsn, qty: l.qty, rate: num(l.unitPrice), amount: num(l.lineTotal), gstRate: l.gstRate })), ...(num(q.shipping) ? [{ name: 'Packing and delivery', hsn: q.lines[0]?.hsn || '', qty: 1, rate: num(q.shipping), amount: num(q.shipping), gstRate: [...q.lines].sort((a, b) => num(b.lineTotal) - num(a.lineTotal))[0]?.gstRate || 18 }] : [])]} />
        <div className="mt-5 grid gap-6 sm:grid-cols-[1fr_auto] print:grid-cols-[1fr_auto]"><div className="text-sm">{q.notes && <p className="mb-3 whitespace-pre-line">{q.notes}</p>}<p className="text-ink-soft">Prices cover printing, cutting and finishing as described. We print after you approve the artwork.</p><Words n={num(q.total)} /></div><Totals t={{ subtotal: num(q.subtotal) + num(q.shipping), discount: num(q.discount), taxable: q.taxable, cgst: q.cgst, sgst: q.sgst, igst: q.igst, roundOff: q.roundOff, total: q.total, interstate: (c.stateCode || SELLER_STATE_CODE) !== SELLER_STATE_CODE }} /></div>
        <Foot biz={biz}>{q.status === 'SENT' && <div className="flex items-center gap-4"><Qr value={quoteLink(q)} label="Code to open this quote online" className="h-24 w-24 shrink-0" /><p className="max-w-[230px] text-ink">Scan to view this quote on your phone and accept it.</p></div>}</Foot>
      </Sheet>
    </Desk>
  );
}

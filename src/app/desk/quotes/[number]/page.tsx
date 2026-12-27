import Link from 'next/link';
import { notFound } from 'next/navigation';
import { db } from '@/lib/db';
import { can, requireStaff, seesCost, type Role } from '@/lib/auth';
import { getPricing } from '@/lib/settings';
import { QUOTE_LABEL, QUOTE_TONE } from '@/lib/quotes';
import { FULFIL_LABEL, TERMS_LABEL } from '@/lib/flow';
import { quoteLink, quoteMessage, waLink } from '@/lib/links';
import { margin } from '@/lib/pricing';
import { ago, dateFmt, daysUntil, inr, inr2, num } from '@/lib/format';
import { Badge, Notice, PageHead } from '@/components/ui';
import ActionForm from '@/components/FormMessage';
import SubmitButton from '@/components/SubmitButton';
import CopyLink from '@/components/CopyLink';
import Act from '@/components/Act';
import Icon from '@/components/desk/Icon';
import { MarginTag } from '@/components/desk/Builder';
import { Fold } from '@/components/desk/OrderForms';
import { convertQuote, renewQuoteAction, setQuoteStatus } from '@/app/actions/desk-quotes';

export const generateMetadata = ({ params }: { params: { number: string } }) => ({ title: params.number });
export default async function QuotePage({ params, searchParams }: { params: { number: string }; searchParams: { new?: string; changed?: string } }) {
  const s = await requireStaff('quotes'), role = s.role as Role;
  const q = await db.quote.findUnique({ where: { number: params.number }, include: { customer: true, lines: { orderBy: { sort: 'asc' } }, order: true } });
  if (!q) notFound();
  const [ps, log] = await Promise.all([getPricing(), db.activity.findMany({ where: { entity: 'quote', entityId: q.id }, orderBy: { createdAt: 'desc' }, take: 20 })]);
  const c = q.customer, name = c.company || c.name, money = seesCost(role), m = margin(num(q.subtotal) - num(q.discount), num(q.cost)), left = daysUntil(q.validUntil), open = !q.orderId && ['DRAFT', 'SENT'].includes(q.status);
  const wa = waLink(c.phone, quoteMessage(q, c.name)), n = q.number;
  const renew = <ActionForm action={renewQuoteAction} className="flex flex-wrap items-end gap-3"><input type="hidden" name="number" value={n} /><label className="block text-sm"><span className="label">New validity</span><select name="days" className="input w-40" defaultValue="15">{[7, 15, 30, 45, 60].map((d) => <option key={d} value={d}>{d} days</option>)}</select></label><SubmitButton className={open ? 'btn-secondary' : 'btn-primary'}>Renew at today’s prices</SubmitButton></ActionForm>;
  return (
    <>
      <PageHead back={{ href: '/desk/quotes', label: 'Quotes' }} title={<>{name} <span className="num font-normal text-ink-faint">{n}</span></>} sub={`Made ${dateFmt(q.createdAt)}. ${q.orderId ? '' : q.status === 'EXPIRED' ? `Expired on ${dateFmt(q.validUntil)}.` : `Valid till ${dateFmt(q.validUntil)}${left <= 3 ? `, ${left <= 0 ? 'ends today' : `${left} day${left > 1 ? 's' : ''} left`}` : ''}.`}`}
        actions={<><span className="num text-2xl font-bold">{inr(q.total)}</span><Badge tone={QUOTE_TONE[q.status]}>{QUOTE_LABEL[q.status]}</Badge></>} />
      {searchParams.new && <div className="mb-4"><Notice tone="good">Quote saved. Send it on WhatsApp: the customer can accept it from the link.</Notice></div>}
      {searchParams.changed && <div className="mb-4"><Notice tone="good">The changes are saved.</Notice></div>}

      <section className={`mb-6 rounded-2xl border-2 p-5 sm:p-6 ${q.orderId ? 'border-leaf-300 bg-leaf-50' : open ? 'border-sky-300 bg-sky-50' : 'border-amber-300 bg-amber-50/70'}`}>
        {q.order ? <><h2 className="text-xl">Accepted, now order {q.order.number}</h2><p className="mb-4 mt-1 text-sm text-ink-soft">{q.acceptedBy ? `Accepted by ${q.acceptedBy}` : ''}{q.acceptedAt ? `, ${dateFmt(q.acceptedAt)}` : ''}</p><Link href={`/desk/orders/${q.order.number}`} className="btn-primary">Open the order</Link></>
          : open ? <><h2 className="text-xl">{q.status === 'DRAFT' ? 'Send it to the customer' : 'Waiting for the customer'}</h2><p className="mb-4 mt-1 text-sm text-ink-soft">{q.status === 'DRAFT' ? 'They see the quote only after you mark it as sent.' : `Sent ${q.sentAt ? ago(q.sentAt) : ''}. They can accept it from the link, and it becomes an order by itself.`}</p>
            <div className="flex flex-wrap gap-2">{q.status === 'DRAFT' ? <Act action={setQuoteStatus} fields={{ number: n, status: 'SENT' }}>Mark as sent</Act> : <><a href={wa} target="_blank" rel="noreferrer" className="btn-primary"><Icon name="whatsapp" />Send on WhatsApp</a><CopyLink url={quoteLink(q)} className="btn-secondary" /></>}<Link href={`/print/quote/${n}`} className="btn-secondary">Print or save as PDF</Link><Link href={`/desk/quotes/${n}/edit`} className="btn-secondary">Change</Link></div>
            {can(role, 'orders') && <div className="mt-4 grid gap-3 md:grid-cols-2"><Fold title="They said yes: make the order"><ActionForm action={convertQuote} className="space-y-3"><input type="hidden" name="number" value={n} /><label className="block text-sm"><span className="label">Artwork</span><select name="artwork" className="input"><option value="proof">Send a proof first</option><option value="ok">Already approved</option></select></label><SubmitButton>Make the order</SubmitButton></ActionForm></Fold><Fold title="Extend it, or close it"><div className="space-y-4">{renew}<Act action={setQuoteStatus} fields={{ number: n, status: 'DECLINED' }} className="btn-danger btn-sm">The customer said no</Act></div></Fold></div>}</>
            : <><h2 className="text-xl">{q.status === 'EXPIRED' ? 'This quote has expired' : 'The customer said no'}</h2><p className="mb-4 mt-1 text-sm text-ink-soft">Renew it to use it again. Prices move to today’s rates, except the ones you set by hand.</p>{renew}</>}
      </section>

      <div className="grid items-start gap-6 lg:grid-cols-[1fr_340px]">
        <div className="space-y-6">
          <section className="card overflow-hidden"><div className="panel-head"><h2 className="text-lg">Items</h2></div><ul className="divide-y divide-line">{q.lines.map((l) => { const lm = margin(num(l.lineTotal), num(l.lineCost)); return <li key={l.id} className="p-5"><div className="flex flex-wrap justify-between gap-x-4"><p className="font-semibold">{l.name}</p><p className="num font-semibold">{inr2(l.lineTotal)}</p></div><p className="text-sm text-ink-soft">{l.summary}</p><p className="num mt-1 flex flex-wrap items-center gap-3 text-sm">{l.qty.toLocaleString('en-IN')} × {inr2(l.unitPrice)}{l.special && <span className="text-xs text-ink-faint">your rate</span>}{money && num(l.lineCost) > 0 && <MarginTag pct={lm.pct} ps={ps} />}</p>{l.note && <p className="mt-2 rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-800">{l.note}</p>}</li>; })}</ul></section>
          {q.notes && <section className="card p-5 text-sm"><h2 className="mb-2 text-lg">Note on the quote</h2><p className="whitespace-pre-line">{q.notes}</p></section>}
          <Fold title={`History (${log.length})`}><ul className="space-y-2 text-sm">{log.map((a) => <li key={a.id} className="flex justify-between gap-4"><span><b className="font-semibold capitalize">{a.action}</b>{a.detail && <span className="text-ink-soft">: {a.detail}</span>}</span><span className="shrink-0 text-right text-xs text-ink-faint">{a.userName}<br />{ago(a.createdAt)}</span></li>)}</ul></Fold>
        </div>
        <div className="space-y-6">
          <section className="card p-5"><h2 className="text-lg">Money</h2><dl className="num mt-3 space-y-1.5 text-sm">{[['Items', q.subtotal], ...(num(q.discount) ? [['Discount', -num(q.discount)]] : []), ...(num(q.shipping) ? [['Courier', q.shipping]] : []), ['GST', num(q.cgst) + num(q.sgst) + num(q.igst)], ...(num(q.roundOff) ? [['Round off', q.roundOff]] : [])].map(([k, v]) => <div key={String(k)} className="flex justify-between text-ink-soft"><dt>{String(k)}</dt><dd>{inr2(v)}</dd></div>)}<div className="flex justify-between border-t border-line pt-1.5 font-semibold"><dt>Total</dt><dd>{inr2(q.total)}</dd></div></dl>
            <p className="mt-3 text-sm text-ink-soft">{TERMS_LABEL[q.terms]}. {FULFIL_LABEL[q.fulfilment]}.</p>{money && num(q.cost) > 0 && <div className="mt-4 flex items-center justify-between rounded-xl bg-paper px-3.5 py-3 text-sm"><span>Your margin <b className="num">{inr(m.amount)}</b></span><MarginTag pct={m.pct} ps={ps} /></div>}</section>
          <section className="card p-5 text-sm"><h2 className="mb-2 text-lg">Customer</h2><p className="font-semibold">{name}</p>{c.company && <p>{c.name}</p>}<p className="num"><a href={`tel:${c.phone}`} className="font-semibold text-sky-700">{c.phone}</a></p>{can(role, 'customers') && <Link href={`/desk/customers/${c.code}`} className="mt-2 inline-block font-semibold text-sky-700 hover:underline">Open customer</Link>}</section>
          <Link href={`/desk/quotes/new?copy=${n}`} className="btn-ghost w-full">Copy into a new quote</Link>
        </div>
      </div>
    </>
  );
}

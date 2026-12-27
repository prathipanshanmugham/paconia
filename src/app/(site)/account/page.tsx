import Link from 'next/link';
import { db } from '@/lib/db';
import { requireUser } from '@/lib/auth';
import { Badge } from '@/components/ui';
import { nextStep, statusText } from '@/lib/flow';
import { dateFmt, inr2 } from '@/lib/format';
import type { Spec } from '@/lib/pricing';
import LinePicture from '@/components/site/LinePicture';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'My orders' };
export default async function Account() {
  const s = await requireUser('/account'), c = await db.customer.findUnique({ where: { userId: s.userId } });
  const [orders, quotes] = c ? await Promise.all([db.order.findMany({ where: { customerId: c.id }, orderBy: { placedAt: 'desc' }, take: 100, include: { items: { orderBy: { sort: 'asc' }, include: { product: true, job: true } } } }), db.quote.findMany({ where: { customerId: c.id, status: 'SENT', validUntil: { gt: new Date() } }, orderBy: { createdAt: 'desc' } })]) : [[], []];
  if (!orders.length && !quotes.length) return <div className="py-14 text-center"><h2 className="text-xl">No orders yet</h2><p className="mt-1.5 text-ink-soft">Your orders and bills will show here.</p><Link href="/shop" className="btn-primary btn-lg mt-6">See what we make</Link></div>;
  return (
    <div className="space-y-10">
      {quotes.length > 0 && <section><h2 className="mb-3 text-lg">Quotes to answer</h2><ul className="divide-y divide-line border-y border-line">{quotes.map((q) => <li key={q.id}><Link href={`/q/${q.token}`} className="flex flex-wrap items-center justify-between gap-3 py-4 hover:text-sky-700"><span className="num font-semibold">{q.number}</span><span className="text-ink-soft">Valid till {dateFmt(q.validUntil)}</span><span className="num font-semibold">{inr2(q.total)}</span></Link></li>)}</ul></section>}
      <section>{quotes.length > 0 && <h2 className="mb-3 text-lg">Orders</h2>}<ul className="divide-y divide-line border-y border-line">{orders.map((o) => { const n = nextStep(o), st = statusText(o), i = o.items[0], act = n.who === 'customer' || (n.key === 'collect' && o.fulfilment === 'PICKUP'); return (
        <li key={o.id}><Link href={`/o/${o.token}`} className="group flex items-center gap-4 py-4">{i && <LinePicture product={i.product} spec={i.spec as unknown as Spec | null} id={o.id} className="h-16 w-16 sm:h-20 sm:w-20" />}<span className="min-w-0 flex-1"><span className="block truncate font-semibold group-hover:text-sky-700">{o.items.map((x) => x.name).join(', ')}</span><span className="num block text-sm text-ink-soft">{o.number}, {dateFmt(o.placedAt)}, {inr2(o.total)}</span>{act && <span className="mt-1 block text-sm font-semibold text-sky-700">{n.customer.title}</span>}</span><Badge tone={st.tone}>{st.text}</Badge></Link></li>); })}</ul></section>
    </div>
  );
}

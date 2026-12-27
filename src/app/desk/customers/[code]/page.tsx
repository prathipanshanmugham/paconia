import Link from 'next/link';
import { notFound } from 'next/navigation';
import { db } from '@/lib/db';
import { can, requireStaff, type Role } from '@/lib/auth';
import { itemsLine } from '@/lib/desk';
import { creditState, balanceOf, statusText } from '@/lib/orders';
import { QUOTE_LABEL, QUOTE_TONE } from '@/lib/quotes';
import { waLink } from '@/lib/links';
import { dateShort, inr, num } from '@/lib/format';
import { Badge, PageHead } from '@/components/ui';
import CustomerForm from '@/components/desk/CustomerForm';
import { Fold } from '@/components/desk/OrderForms';

export default async function CustomerPage({ params }: { params: { code: string } }) {
  const s = await requireStaff('customers'), role = s.role as Role;
  const c = await db.customer.findUnique({ where: { code: params.code }, include: { user: { select: { email: true } }, orders: { orderBy: { placedAt: 'desc' }, take: 60, include: { items: { include: { job: true }, orderBy: { sort: 'asc' } } } }, quotes: { orderBy: { createdAt: 'desc' }, take: 20, include: { lines: { orderBy: { sort: 'asc' } } } } } });
  if (!c) notFound();
  const st = await creditState(c), name = c.company || c.name, live = c.orders.filter((o) => o.status !== 'CANCELLED' && (num(o.amountPaid) > 0 || o.status !== 'PLACED')), owes = live.filter((o) => o.handedAt).reduce((a, o) => a + balanceOf(o), 0), spent = live.reduce((a, o) => a + num(o.total) - num(o.credited), 0);
  return (
    <>
      <PageHead back={{ href: '/desk/customers', label: 'Customers' }} title={<>{name} <span className="num font-normal text-ink-faint">{c.code}</span></>} sub={`${c.company ? `${c.name}, ` : ''}${c.phone}${c.gstin ? `, GSTIN ${c.gstin}` : ''}${c.user ? `. Signs in with ${c.user.email}` : ''}`}
        actions={<><a href={waLink(c.phone, `Hello ${c.name.split(' ')[0]}, `)} target="_blank" rel="noreferrer" className="btn-secondary">WhatsApp</a>{can(role, 'quotes') && <Link href={`/desk/quotes/new?customer=${c.id}`} className="btn-secondary">New quote</Link>}{can(role, 'orders') && <Link href={`/desk/orders/new?customer=${c.id}`} className="btn-primary">New order</Link>}</>} />
      <dl className="mb-6 grid grid-cols-2 gap-3 sm:grid-cols-4">{[['Bought so far', inr(spent)], ['Orders', String(live.length)], ['Owes us', inr(owes)], ['Credit', st.allowed ? `${st.days} days${st.limit ? `, ${inr(st.left || 0)} left` : ''}` : 'None']].map(([k, v]) => <div key={k} className="card p-4"><dt className="text-xs text-ink-soft">{k}</dt><dd className={`num mt-1 text-lg font-bold ${k === 'Owes us' && owes > 0.5 ? 'text-amber-800' : ''}`}>{v}</dd></div>)}</dl>
      <div className="grid items-start gap-6 lg:grid-cols-[1fr_400px]">
        <div className="space-y-6">
          <section className="card overflow-hidden"><h2 className="px-5 pb-2 pt-4 text-lg">Orders</h2>{!c.orders.length ? <p className="px-5 pb-5 text-sm text-ink-soft">No orders yet.</p> : <ul className="divide-y divide-line">{c.orders.map((o) => { const t = statusText(o); return <li key={o.id}><Link href={`/desk/orders/${o.number}`} className="flex items-center justify-between gap-4 px-5 py-3 hover:bg-sky-50/60"><span className="min-w-0"><span className="num block font-semibold">{o.number}<span className="ml-2 text-sm font-normal text-ink-faint">{dateShort(o.placedAt)}</span></span><span className="block truncate text-sm text-ink-soft">{itemsLine(o.items)}</span></span><span className="shrink-0 text-right"><span className="num block font-semibold">{inr(o.total)}</span><Badge tone={t.tone}>{t.text}</Badge></span></Link></li>; })}</ul>}</section>
          {c.quotes.length > 0 && <section className="card overflow-hidden"><h2 className="px-5 pb-2 pt-4 text-lg">Quotes</h2><ul className="divide-y divide-line">{c.quotes.map((q) => <li key={q.id}><Link href={`/desk/quotes/${q.number}`} className="flex items-center justify-between gap-4 px-5 py-3 hover:bg-sky-50/60"><span className="min-w-0"><span className="num block font-semibold">{q.number}<span className="ml-2 text-sm font-normal text-ink-faint">{dateShort(q.createdAt)}</span></span><span className="block truncate text-sm text-ink-soft">{itemsLine(q.lines)}</span></span><span className="shrink-0 text-right"><span className="num block font-semibold">{inr(q.total)}</span><Badge tone={QUOTE_TONE[q.status]}>{QUOTE_LABEL[q.status]}</Badge></span></Link></li>)}</ul></section>}
        </div>
        <Fold title="Details, address and credit" open><CustomerForm c={{ ...c, creditLimit: num(c.creditLimit) }} money={['OWNER', 'MANAGER', 'ACCOUNTS'].includes(role)} /></Fold>
      </div>
    </>
  );
}

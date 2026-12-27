import Link from 'next/link';
import { db } from '@/lib/db';
import { requireStaff } from '@/lib/auth';
import { custName, itemsLine, openOrders } from '@/lib/desk';
import { nextStep, statusText, isLate } from '@/lib/flow';
import { dateShort, inr } from '@/lib/format';
import { Badge, Empty, PageHead } from '@/components/ui';
import FilterSelect from '@/components/desk/FilterSelect';
import type { Prisma } from '@/generated/prisma/client';

export const metadata = { title: 'Orders' };
const SHOW = [['open', 'Open orders'], ['us', 'Waiting for us'], ['customer', 'Waiting for the customer'], ['making', 'In production'], ['ready', 'Ready to go'], ['late', 'Late'], ['closed', 'Completed'], ['cancelled', 'Cancelled'], ['all', 'All orders']] as const;
const PAGE = 50;

export default async function Orders({ searchParams }: { searchParams: { show?: string; q?: string; page?: string } }) {
  await requireStaff('orders');
  const show = SHOW.some(([k]) => k === searchParams.show) ? searchParams.show! : searchParams.q ? 'all' : 'open', q = searchParams.q?.trim() || '', page = Math.max(1, Number(searchParams.page) || 1);
  const include = { customer: true, items: { include: { job: true }, orderBy: { sort: 'asc' as const } } };
  let rows, more = false;
  if (['open', 'us', 'customer', 'making', 'ready', 'late'].includes(show) && !q) {
    const open = (await openOrders()).slice().reverse();
    rows = open.filter((o) => show === 'open' || (show === 'us' ? o.step.who === 'us' && o.step.key !== 'produce' : show === 'customer' ? o.step.who === 'customer' : show === 'making' ? o.step.key === 'produce' : show === 'ready' ? o.status === 'READY' : o.late));
  } else {
    const digits = q.replace(/\D/g, '');
    const where: Prisma.OrderWhereInput = { ...(show === 'closed' ? { status: 'COMPLETED' } : show === 'cancelled' ? { status: 'CANCELLED' } : {}), ...(q ? { OR: [{ number: { contains: q, mode: 'insensitive' } }, { customer: { name: { contains: q, mode: 'insensitive' } } }, { customer: { company: { contains: q, mode: 'insensitive' } } }, ...(digits.length >= 4 ? [{ customer: { phone: { contains: q } } }] : []), { items: { some: { name: { contains: q, mode: 'insensitive' } } } }, { awb: { contains: q, mode: 'insensitive' } }] } : {}) };
    const found = await db.order.findMany({ where, include, orderBy: { placedAt: 'desc' }, skip: (page - 1) * PAGE, take: PAGE + 1 });
    more = found.length > PAGE; rows = found.slice(0, PAGE);
  }
  const link = (p: number) => `/desk/orders?${new URLSearchParams({ show, ...(q ? { q } : {}), page: String(p) })}`;
  return (
    <>
      <PageHead title="Orders" actions={<Link href="/desk/orders/new" className="btn-primary">New order</Link>} />
      <form className="mb-4 flex flex-wrap gap-3"><FilterSelect name="show" value={show} options={SHOW.map(([v, l]) => [v, l])} label="Show" className="w-full sm:w-64" /><input name="q" defaultValue={q} className="input flex-1 sm:max-w-sm" placeholder="Order number, name, mobile or product" aria-label="Search orders" /><button className="btn-secondary">Search</button></form>
      <div className="card overflow-hidden">
        {!rows.length ? <Empty title={q ? `Nothing found for “${q}”` : 'No orders here'}>{show === 'open' ? 'New website and counter orders appear here.' : ''}</Empty> : (
          <ul className="divide-y divide-line">
            {rows.map((o) => {
              const st = statusText(o), n = nextStep(o), late = isLate(o);
              return (
                <li key={o.id}><Link href={`/desk/orders/${o.number}`} className="row4 sm:grid-cols-[1.2fr_1.4fr_230px_110px]">
                  <span className="min-w-0"><span className="block truncate font-semibold">{custName(o.customer)}</span><span className="num text-sm text-ink-faint">{o.number}, {dateShort(o.placedAt)}</span></span>
                  <span className="min-w-0 truncate text-sm text-ink-soft">{itemsLine(o.items)}</span>
                  <span className="flex flex-wrap items-center gap-2 sm:justify-end"><Badge tone={late ? 'bad' : st.tone}>{late ? `Late, was due ${dateShort(o.dueDate)}` : st.text}</Badge>{o.status === 'IN_PRODUCTION' && !late && o.dueDate && <span className="text-xs text-ink-faint">by {dateShort(o.dueDate)}</span>}</span>
                  <span className="num text-right font-semibold">{inr(o.total)}{n.amount && ['collect', 'collect-later'].includes(n.key) ? <span className="block text-xs font-normal text-amber-800">{inr(n.amount)} due</span> : null}</span>
                </Link></li>
              );
            })}
          </ul>
        )}
      </div>
      {(page > 1 || more) && <div className="mt-4 flex justify-between">{page > 1 ? <Link href={link(page - 1)} className="btn-secondary btn-sm">Newer</Link> : <span />}{more && <Link href={link(page + 1)} className="btn-secondary btn-sm">Older</Link>}</div>}
    </>
  );
}

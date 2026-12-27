import Link from 'next/link';
import { db } from '@/lib/db';
import { requireStaff } from '@/lib/auth';
import { balanceOf } from '@/lib/flow';
import { dateShort, inr, num, plural } from '@/lib/format';
import { Empty, PageHead } from '@/components/ui';
import FilterSelect from '@/components/desk/FilterSelect';

export const metadata = { title: 'Customers' };
export default async function Customers({ searchParams }: { searchParams: { q?: string; show?: string } }) {
  await requireStaff('customers');
  const q = searchParams.q?.trim() || '', show = searchParams.show || 'recent', digits = q.replace(/\D/g, '');
  const rows = await db.customer.findMany({ where: q ? { OR: [{ name: { contains: q, mode: 'insensitive' } }, { company: { contains: q, mode: 'insensitive' } }, { phone: { contains: q } }, ...(digits.length >= 4 ? [{ phone: { contains: digits.slice(-4) } }] : []), { code: { contains: q, mode: 'insensitive' } }, { gstin: { contains: q, mode: 'insensitive' } }, { city: { contains: q, mode: 'insensitive' } }] } : show === 'credit' ? { creditDays: { gt: 0 } } : {}, include: { orders: { where: { status: { not: 'CANCELLED' } }, select: { total: true, amountPaid: true, credited: true, status: true, placedAt: true, handedAt: true } } }, orderBy: { createdAt: 'desc' }, take: 1500 });
  const list = rows.map((c) => { const real = c.orders.filter((o) => num(o.amountPaid) > 0 || o.status !== 'PLACED'); return { c, n: real.length, spent: real.reduce((a, o) => a + num(o.total) - num(o.credited), 0), owes: real.filter((o) => o.handedAt).reduce((a, o) => a + balanceOf(o), 0), last: real.reduce<Date | null>((a, o) => (!a || o.placedAt > a ? o.placedAt : a), null) }; })
    .filter((r) => show !== 'owes' || r.owes > 0.5).sort((a, b) => (show === 'best' ? b.spent - a.spent : show === 'owes' ? b.owes - a.owes : (b.last?.getTime() || b.c.createdAt.getTime()) - (a.last?.getTime() || a.c.createdAt.getTime()))).slice(0, 100);
  return (
    <>
      <PageHead title="Customers" actions={<Link href="/desk/customers/new" className="btn-primary">New customer</Link>} />
      <form className="mb-4 flex flex-wrap gap-3"><FilterSelect name="show" value={show} options={[['recent', 'Most recent'], ['best', 'Biggest buyers'], ['owes', 'Owe us money'], ['credit', 'Buy on account']]} label="Show" className="w-full sm:w-56" /><input name="q" defaultValue={q} className="input flex-1 sm:max-w-sm" placeholder="Name, business, mobile, GSTIN or city" aria-label="Search customers" /><button className="btn-secondary">Search</button></form>
      <div className="card overflow-hidden">{!list.length ? <Empty title={q ? `Nobody found for “${q}”` : 'Nobody here yet'} action={<Link href="/desk/customers/new" className="btn-primary">New customer</Link>} /> : <ul className="divide-y divide-line">{list.map(({ c, n, spent, owes, last }) => <li key={c.id}><Link href={`/desk/customers/${c.code}`} className="row4 sm:grid-cols-[1.4fr_1.2fr_180px_130px]"><span className="min-w-0"><span className="block truncate font-semibold">{c.company || c.name}</span><span className="num block truncate text-sm text-ink-soft">{c.company ? `${c.name}, ` : ''}{c.phone}</span></span><span className="truncate text-sm text-ink-soft">{[c.city, c.creditDays ? `${c.creditDays} days credit` : ''].filter(Boolean).join(', ')}</span><span className="text-sm text-ink-soft">{n ? `${plural(n, 'order')}, last ${dateShort(last)}` : 'No orders yet'}</span><span className="num text-right font-semibold">{spent > 0 ? inr(spent) : ''}{owes > 0.5 && <span className="block text-xs font-normal text-amber-800">owes {inr(owes)}</span>}</span></Link></li>)}</ul>}</div>
    </>
  );
}

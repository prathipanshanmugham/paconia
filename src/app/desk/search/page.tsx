import Link from 'next/link';
import { db } from '@/lib/db';
import { can, requireStaff, type Role } from '@/lib/auth';
import { custName, itemsLine } from '@/lib/desk';
import { statusText } from '@/lib/flow';
import { QUOTE_LABEL } from '@/lib/quotes';
import { inr, phone10, units } from '@/lib/format';
import { Empty, PageHead } from '@/components/ui';

export const metadata = { title: 'Search' };
const PAGES: { words: string; href: string; label: string; area: Parameters<typeof can>[1] }[] = [
  { words: 'gst tax return gstr invoice', href: '/desk/money?tab=gst', label: 'GST report', area: 'accounts' }, { words: 'expense rent bill', href: '/desk/money?tab=expenses', label: 'Expenses', area: 'accounts' }, { words: 'collect owe balance pending receivable', href: '/desk/money?tab=collect', label: 'Money to collect', area: 'accounts' }, { words: 'margin profit', href: '/desk/money', label: 'Profit and margins', area: 'accounts' },
  { words: 'rate price cost lamination click laser', href: '/desk/products/rates', label: 'Rates and costs', area: 'catalogue' }, { words: 'calculator sheet ups wastage', href: '/desk/tools', label: 'Calculators', area: 'tools' }, { words: 'machine service laser cutter printer', href: '/desk/settings?tab=machines', label: 'Machines', area: 'settings' }, { words: 'team login password staff user', href: '/desk/settings?tab=team', label: 'Team logins', area: 'users' },
  { words: 'ai claude mcp api key', href: '/desk/settings?tab=ai', label: 'AI access', area: 'users' }, { words: 'upi bank address gstin business shipping courier', href: '/desk/settings', label: 'Business details', area: 'settings' }, { words: 'purchase po vendor buy', href: '/desk/stock?tab=purchases', label: 'Purchases', area: 'stock' }, { words: 'count shelf opening stock', href: '/desk/stock/count', label: 'Count the shelf', area: 'stock' },
];

export default async function Search({ searchParams }: { searchParams: { q?: string } }) {
  const s = await requireStaff('today'), role = s.role as Role, q = (searchParams.q || '').trim(), like = { contains: q, mode: 'insensitive' as const }, digits = q.replace(/\D/g, ''), tail = digits.length >= 4 ? phone10(digits).slice(-4) : '';
  const none = !q;
  const [customers, orders, quotes, products, mats] = none ? [[], [], [], [], []] as const : await Promise.all([
    can(role, 'customers') ? db.customer.findMany({ where: { OR: [{ name: like }, { company: like }, { code: like }, { gstin: like }, { email: like }, ...(tail ? [{ phone: { contains: tail } }] : [])] }, take: 40 }).then((r) => r.filter((c) => [c.name, c.company, c.code, c.gstin, c.email].some((v) => v?.toLowerCase().includes(q.toLowerCase())) || (digits.length >= 4 && c.phone.replace(/\D/g, '').includes(digits.slice(-10)))).slice(0, 8)) : [],
    can(role, 'orders') ? db.order.findMany({ where: { OR: [{ number: like }, ...(digits ? [{ number: `PAC-${digits}` }] : []), { customer: { name: like } }, { customer: { company: like } }, { awb: like }, { items: { some: { job: { number: like } } } }] }, include: { customer: true, items: { include: { job: true }, orderBy: { sort: 'asc' } } }, orderBy: { placedAt: 'desc' }, take: 10 }) : [],
    can(role, 'quotes') ? db.quote.findMany({ where: { OR: [{ number: like }, { customer: { name: like } }, { customer: { company: like } }] }, include: { customer: true }, orderBy: { createdAt: 'desc' }, take: 6 }) : [],
    can(role, 'catalogue') ? db.product.findMany({ where: { name: like }, take: 6 }) : [],
    can(role, 'stock') ? db.material.findMany({ where: { OR: [{ name: like }, { code: like }] }, take: 6 }) : [],
  ]);
  const pages = none ? [] : PAGES.filter((p) => can(role, p.area) && q.toLowerCase().split(/\s+/).some((w) => w.length > 2 && `${p.words} ${p.label.toLowerCase()}`.includes(w)));
  const groups: { title: string; rows: { href: string; a: string; b: string; c?: string }[] }[] = [
    { title: 'Orders', rows: orders.map((o) => ({ href: `/desk/orders/${o.number}`, a: `${o.number}, ${custName(o.customer)}`, b: `${itemsLine(o.items)}. ${statusText(o).text}`, c: inr(o.total) })) },
    { title: 'Customers', rows: customers.map((c) => ({ href: `/desk/customers/${c.code}`, a: custName(c), b: `${c.company ? `${c.name}, ` : ''}${c.phone}` })) },
    { title: 'Quotes', rows: quotes.map((x) => ({ href: `/desk/quotes/${x.number}`, a: `${x.number}, ${custName(x.customer)}`, b: QUOTE_LABEL[x.status], c: inr(x.total) })) },
    { title: 'Products', rows: products.map((p) => ({ href: `/desk/products/${p.slug}`, a: p.name, b: p.active ? 'On the website' : 'Hidden' })) },
    { title: 'Stock', rows: mats.map((m) => ({ href: `/desk/stock/${m.code}`, a: m.name, b: `${Number(m.onHand).toLocaleString('en-IN', { maximumFractionDigits: 2 })} ${units(Number(m.onHand), m.uom)} here` })) },
    { title: 'Pages', rows: pages.map((p) => ({ href: p.href, a: p.label, b: '' })) },
  ].filter((g) => g.rows.length);
  return (
    <>
      <PageHead title={q ? `Results for “${q}”` : 'Search'} />
      {!groups.length ? <div className="card"><Empty title={q ? 'Nothing found' : 'Type something in the search box above'}>Try an order number, a mobile number, a name or a product.</Empty></div> : <div className="grid items-start gap-5 lg:grid-cols-2">{groups.map((g) => <section key={g.title} className="card overflow-hidden"><h2 className="px-5 pb-2 pt-4 text-lg">{g.title}</h2><ul className="divide-y divide-line">{g.rows.map((r) => <li key={r.href}><Link href={r.href} className="flex items-center justify-between gap-4 px-5 py-3 hover:bg-sky-50/60"><span className="min-w-0"><span className="block truncate font-semibold">{r.a}</span><span className="block truncate text-sm text-ink-soft">{r.b}</span></span>{r.c && <span className="num shrink-0 font-semibold">{r.c}</span>}</Link></li>)}</ul></section>)}</div>}
    </>
  );
}

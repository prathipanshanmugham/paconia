import Link from 'next/link';
import { db } from '@/lib/db';
import { requireStaff } from '@/lib/auth';
import { stockNeeds } from '@/lib/stock';
import { ago, dateShort, inr, inr2, num, plural, units } from '@/lib/format';
import { Badge, Empty, Notice, PageHead, Tabs } from '@/components/ui';
import FilterSelect from '@/components/desk/FilterSelect';
import { Fold } from '@/components/desk/OrderForms';
import { VendorForm } from '@/components/desk/StockForms';

export const metadata = { title: 'Stock' };
const CATS = [['MEDIA', 'Paper and sticker sheets'], ['BLANK', 'Pouches'], ['LASER', 'Laser sheets'], ['FILM', 'Lamination film'], ['TONER', 'Toner'], ['CONSUMABLE', 'Fittings and small parts'], ['PACKING', 'Packing']] as const;
const PO = { DRAFT: ['muted', 'Note only'], ORDERED: ['info', 'On order'], RECEIVED: ['good', 'Received'], CANCELLED: ['muted', 'Cancelled'] } as const;
const n2 = (n: number) => n.toLocaleString('en-IN', { maximumFractionDigits: 2 });

export default async function Stock({ searchParams }: { searchParams: { tab?: string; show?: string; q?: string } }) {
  await requireStaff('stock');
  const tab = ['purchases', 'vendors'].includes(searchParams.tab || '') ? searchParams.tab! : 'items';
  return (
    <>
      <PageHead title="Stock" actions={<><Link href="/desk/stock/count" className="btn-secondary">Count the shelf</Link><Link href="/desk/stock/po/new" className="btn-primary">New purchase</Link></>} />
      <Tabs current={tab === 'items' ? '/desk/stock' : `/desk/stock?tab=${tab}`} items={[{ href: '/desk/stock', label: 'Materials' }, { href: '/desk/stock?tab=purchases', label: 'Purchases' }, { href: '/desk/stock?tab=vendors', label: 'Vendors' }]} />
      {tab === 'items' ? <Items show={searchParams.show || 'all'} q={searchParams.q?.trim() || ''} /> : tab === 'purchases' ? <Purchases /> : <Vendors />}
    </>
  );
}

async function Items({ show, q }: { show: string; q: string }) {
  const all = await stockNeeds(show === 'off'), low = all.filter((m) => m.low), empty = all.every((m) => m.onHand <= 0);
  const rows = all.filter((m) => (show === 'low' ? m.low : show === 'off' ? !m.active : show === 'all' ? true : m.category === show) && (!q || `${m.name} ${m.code}`.toLowerCase().includes(q.toLowerCase())));
  const value = all.reduce((a, m) => a + Math.max(0, m.onHand) * m.cost, 0);
  return (
    <>
      {empty && <div className="mb-5"><Notice tone="info">Nothing is counted yet. <Link href="/desk/stock/count" className="font-semibold underline">Count the shelf once</Link> to enter your opening stock; after that, jobs and purchases keep it up to date.</Notice></div>}
      <form className="mb-4 flex flex-wrap items-center gap-3"><FilterSelect name="show" value={show} options={[['all', 'All materials'], ['low', `Running low (${low.length})`], ...CATS, ['off', 'No longer used']]} label="Show" className="w-full sm:w-64" /><input name="q" defaultValue={q} className="input flex-1 sm:max-w-xs" placeholder="Name or code" aria-label="Search materials" /><button className="btn-secondary">Search</button><span className="num ml-auto text-sm text-ink-soft">Worth {inr(value)} at cost</span></form>
      <div className="card overflow-hidden">
        {!rows.length ? <Empty title={show === 'low' ? 'Nothing is running low' : 'No materials here'} action={<Link href="/desk/stock/new" className="btn-secondary">Add a material</Link>} /> : (
          <table className="tbl"><thead><tr><th>Material</th><th className="text-right">Here now</th><th className="hidden text-right md:table-cell">Jobs need</th><th className="hidden text-right md:table-cell">On order</th><th className="hidden text-right lg:table-cell">Cost each</th><th className="text-right">Buy</th></tr></thead>
            <tbody>{rows.map((m) => <tr key={m.id} className="rowlink"><td><Link href={`/desk/stock/${m.code}`} className="flex items-center gap-3 font-medium hover:text-sky-700"><span aria-hidden className="h-6 w-6 shrink-0 rounded-md border border-line-strong" style={{ background: m.colour || '#fff' }} /><span>{m.name}<span className="block text-xs font-normal text-ink-faint">{m.code}</span></span></Link></td>
              <td className="num text-right"><span className={`font-semibold ${m.short ? 'text-rose-700' : m.low ? 'text-amber-800' : ''}`}>{n2(m.onHand)}</span> <span className="text-xs text-ink-faint">{units(m.onHand, m.uom)}</span>{m.onHand < 0 && !empty && <Link href={`/desk/stock/${m.code}`} className="block text-xs font-semibold text-sky-700 hover:underline">Count this</Link>}</td><td className={`num hidden text-right md:table-cell ${m.short ? 'font-semibold text-rose-700' : 'text-ink-soft'}`}>{m.needed ? n2(m.needed) : ''}</td><td className="num hidden text-right text-ink-soft md:table-cell">{m.onOrder ? n2(m.onOrder) : ''}</td><td className="num hidden text-right text-ink-soft lg:table-cell">{inr2(m.cost)}</td>
              <td className="text-right">{m.low ? <Link href={`/desk/stock/po/new?buy=${m.code}`} className="btn-secondary btn-sm">Buy {n2(m.buy)}</Link> : <span className="text-xs text-ink-faint">Enough</span>}</td></tr>)}</tbody></table>
        )}
      </div>
      <div className="mt-4"><Link href="/desk/stock/new" className="btn-ghost btn-sm">Add a material</Link></div>
    </>
  );
}

async function Purchases() {
  const rows = await db.purchaseOrder.findMany({ include: { vendor: true, lines: { include: { material: true } } }, orderBy: { createdAt: 'desc' }, take: 120 });
  return <div className="card overflow-hidden">{!rows.length ? <Empty title="No purchases yet" action={<Link href="/desk/stock/po/new" className="btn-primary">New purchase</Link>} /> : <ul className="divide-y divide-line">{rows.map((p) => { const [t, l] = PO[p.status], part = p.status === 'ORDERED' && p.lines.some((x) => num(x.receivedQty) > 0); return <li key={p.id}><Link href={`/desk/stock/po/${p.number}`} className="row4 sm:grid-cols-[1.2fr_1.5fr_170px_110px]"><span><span className="block font-semibold">{p.vendor.name}</span><span className="num text-sm text-ink-faint">{p.number}, {dateShort(p.orderedAt || p.createdAt)}</span></span><span className="truncate text-sm text-ink-soft">{p.lines.slice(0, 2).map((x) => x.material.name).join(', ')}{p.lines.length > 2 ? ` and ${p.lines.length - 2} more` : ''}</span><span className="flex flex-wrap gap-2 sm:justify-end"><Badge tone={t}>{part ? 'Part received' : l}</Badge>{p.status !== 'CANCELLED' && p.status !== 'DRAFT' && <Badge tone={p.paidAt ? 'good' : 'warn'}>{p.paidAt ? 'Paid' : 'Not paid'}</Badge>}</span><span className="num text-right font-semibold">{inr(p.total)}</span></Link></li>; })}</ul>}</div>;
}

async function Vendors() {
  const rows = await db.vendor.findMany({ orderBy: { name: 'asc' }, include: { _count: { select: { materials: true } }, pos: { orderBy: { createdAt: 'desc' }, take: 1, select: { createdAt: true } } } });
  return <div className="grid items-start gap-6 lg:grid-cols-[1fr_400px]"><div className="space-y-3">{!rows.length && <div className="card"><Empty title="No vendors yet">Add the people you buy paper, pouches and acrylic from.</Empty></div>}{rows.map((v) => <Fold key={v.id} title={<>{v.name}<span className="ml-2 text-sm font-normal text-ink-soft">{[v.city, v.phone, v._count.materials ? plural(v._count.materials, 'material') : '', v.pos[0] ? `last order ${ago(v.pos[0].createdAt)}` : ''].filter(Boolean).join(', ')}</span></>}><VendorForm v={v} /></Fold>)}</div><section className="card-pad"><h2 className="mb-4 text-lg">Add a vendor</h2><VendorForm /></section></div>;
}

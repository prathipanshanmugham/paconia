import Link from 'next/link';
import { notFound } from 'next/navigation';
import { db } from '@/lib/db';
import { requireStaff } from '@/lib/auth';
import { stockNeeds } from '@/lib/stock';
import { Badge, PageHead } from '@/components/ui';
import { dateTime, inr2, num, qtyFmt, units } from '@/lib/format';
import { AdjustForm, MaterialForm } from '@/components/desk/StockForms';
import { Fold } from '@/components/desk/OrderForms';

export const metadata = { title: 'Material' };
const MOVE = { PURCHASE: ['good', 'Received'], ISSUE: ['info', 'Used'], ADJUST: ['muted', 'Corrected'], RETURN: ['good', 'Returned'] } as Record<string, ['good' | 'info' | 'muted', string]>;
export default async function MaterialPage({ params }: { params: { code: string } }) {
  await requireStaff('stock');
  const m = await db.material.findUnique({ where: { code: decodeURIComponent(params.code) }, include: { moves: { orderBy: { createdAt: 'desc' }, take: 60 }, vendor: true } });
  if (!m) notFound();
  const [vendors, used, row] = await Promise.all([db.vendor.findMany({ orderBy: { name: 'asc' }, select: { id: true, name: true } }), db.stockMove.aggregate({ where: { materialId: m.id, type: 'ISSUE', createdAt: { gt: new Date(Date.now() - 30 * 86400000) } }, _sum: { qty: true } }), stockNeeds(true).then((r) => r.find((x) => x.id === m.id)!)]);
  const u = -num(used._sum.qty), q = (n: number) => n.toLocaleString('en-IN', { maximumFractionDigits: 2 }), days = u > 0 ? Math.max(0, Math.floor(row.onHand / (u / 30))) : null;
  return (
    <>
      <PageHead back={{ href: '/desk/stock', label: 'Stock' }} title={m.name} sub={`${m.code}${m.vendor ? `, from ${m.vendor.name}` : ''}${m.active ? '' : ', no longer used'}`} actions={<Link href={`/desk/stock/po/new?buy=${m.code}`} className="btn-primary">Buy more</Link>} />
      <dl className="mb-6 grid grid-cols-2 gap-3 lg:grid-cols-4">{[['Here now', `${q(row.onHand)} ${units(row.onHand, m.uom)}`, row.onHand < 0 ? 'Jobs used more than was counted. Enter the right number below.' : row.low ? `Low: buy at ${q(row.reorderLevel)}` : `Buy again at ${q(row.reorderLevel)}`], ['Open jobs need', q(row.needed), row.onOrder ? `${q(row.onOrder)} on order` : row.short ? 'More than you have' : ''], ['Used in 30 days', q(u), days !== null && row.onHand > 0 ? `Lasts about ${days} days` : ''], ['Cost each', inr2(m.cost), num(m.price) ? `${inr2(m.price)} in quotes` : '']].map(([k, v, h]) => <div key={k} className="card p-4"><dt className="text-xs text-ink-soft">{k}</dt><dd className="num mt-1 text-lg font-bold">{v}</dd>{h && <dd className={`text-xs ${row.short && k === 'Open jobs need' ? 'text-rose-700' : 'text-ink-faint'}`}>{h}</dd>}</div>)}</dl>
      <div className="grid items-start gap-6 lg:grid-cols-[1fr_360px]">
        <section className="card overflow-x-auto"><h2 className="px-5 pb-2 pt-4 text-lg">What came in and went out</h2>{!m.moves.length ? <p className="px-5 pb-5 text-sm text-ink-soft">Nothing yet.</p> : <table className="tbl"><tbody>{m.moves.map((x) => { const [t, l] = MOVE[x.type]; return <tr key={x.id}><td className="whitespace-nowrap text-sm text-ink-soft">{dateTime(x.createdAt)}</td><td><Badge tone={t}>{l}</Badge></td><td className={`num text-right font-semibold ${num(x.qty) < 0 ? 'text-ink' : 'text-leaf-700'}`}>{num(x.qty) > 0 ? '+' : '−'}{qtyFmt(Math.abs(num(x.qty)), 2)}</td><td className="text-sm text-ink-soft">{x.note}{x.ref ? ` (${x.ref})` : ''}</td></tr>; })}</tbody></table>}</section>
        <div className="space-y-5"><section className="card-pad"><h2 className="mb-3 text-lg">Correct the quantity</h2><AdjustForm id={m.id} uom={m.uom} /></section><Fold title="Name, cost, price and reorder level"><MaterialForm m={m} vendors={vendors} /></Fold></div>
      </div>
    </>
  );
}

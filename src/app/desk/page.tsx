import Link from 'next/link';
import { requireStaff, can, type Role } from '@/lib/auth';
import { custName, endingQuotes, itemsLine, newEnquiries, openOrders, type DeskOrder } from '@/lib/desk';
import { orderMessage, waLink } from '@/lib/links';
import { stockNeeds } from '@/lib/stock';
import { STAGE_LABEL, type StepKey } from '@/lib/flow';
import { ago, dateShort, daysUntil, inr, units } from '@/lib/format';
import { Notice } from '@/components/ui';
import Icon from '@/components/desk/Icon';

/** The order in which work should be done, and what each group is about. */
const GROUPS: { key: StepKey; title: string; go: string }[] = [
  { key: 'check-payment', title: 'Payments to check', go: 'Check' },
  { key: 'refund', title: 'Refunds to make', go: 'Refund' },
  { key: 'revise', title: 'Proofs to correct', go: 'Send again' },
  { key: 'proof', title: 'Proofs to send', go: 'Send proof' },
  { key: 'dispatch', title: 'Ready to send', go: 'Send' },
  { key: 'handover', title: 'Ready for pickup', go: 'Hand over' },
  { key: 'collect', title: 'Ready, balance due', go: 'Collect' },
  { key: 'deliver', title: 'On the way', go: 'Delivered?' },
];
const DENIED: Record<string, string> = { accounts: 'the money pages', stock: 'stock', catalogue: 'products and prices', settings: 'settings', users: 'team logins', customers: 'customers', quotes: 'quotes', production: 'production' };

export default async function Today({ searchParams }: { searchParams: { denied?: string } }) {
  const s = await requireStaff('today'), role = s.role as Role;
  const [open, enquiries, ending, stock] = await Promise.all([openOrders(), can(role, 'quotes') ? newEnquiries() : [], can(role, 'quotes') ? endingQuotes() : [], can(role, 'stock') ? stockNeeds() : []]);
  const groups = GROUPS.map((g) => ({ ...g, list: open.filter((o) => o.step.key === g.key) })).filter((g) => g.list.length);
  const making = open.filter((o) => o.step.key === 'produce'), waiting = open.filter((o) => o.step.who === 'customer' && o.step.key !== 'collect'), low = stock.filter((m) => m.low), short = stock.filter((m) => m.short);
  const jobs = making.flatMap((o) => o.items.map((i) => ({ o, j: i.job! })).filter((x) => x.j && x.j.stage !== 'DONE')), late = making.filter((o) => o.late), dueToday = making.filter((o) => o.dueDate && daysUntil(o.dueDate) === 0);
  const total = groups.reduce((a, g) => a + g.list.length, 0) + enquiries.length + (short.length ? 1 : 0);
  return (
    <>
      <div className="mb-6"><h1 className="text-2xl font-bold sm:text-3xl">{new Date().toLocaleDateString('en-IN', { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'Asia/Kolkata' })}</h1>
        <p className="mt-1 text-ink-soft">{total ? `${total} thing${total > 1 ? 's' : ''} to do.` : 'Nothing is waiting for you.'}{late.length ? ` ${late.length} order${late.length > 1 ? 's are' : ' is'} late.` : ''}</p></div>
      {searchParams.denied && <div className="mb-5"><Notice tone="warn">Your login cannot open {DENIED[searchParams.denied] || 'that page'}. The owner can change this in Settings.</Notice></div>}

      <div className="grid items-start gap-6 lg:grid-cols-[1fr_340px]">
        <div className="space-y-5">
          {enquiries.length > 0 && (
            <Block title="New enquiries" count={enquiries.length}>
              {enquiries.map((e) => <Row key={e.id} href={`/desk/quotes/new?enquiry=${e.id}`} title={e.company || e.name} sub={`${e.product}, ${e.qty}`} side={ago(e.createdAt)} go="Quote" />)}
            </Block>
          )}
          {groups.map((g) => <Block key={g.key} title={g.title} count={g.list.length}>{g.list.map((o) => <OrderRow key={o.id} o={o} go={g.go} />)}</Block>)}
          {short.length > 0 && <Block title="Stock short for jobs already taken" count={short.length}>{short.slice(0, 6).map((m) => <Row key={m.id} href={`/desk/stock/po/new?buy=${m.code}`} title={m.name} sub={`${m.onHand > 0 ? `${m.onHand.toLocaleString('en-IN')} ${units(m.onHand, m.uom)}` : 'None'} here, jobs need ${m.needed.toLocaleString('en-IN')}`} side={m.onOrder ? `${m.onOrder.toLocaleString('en-IN')} on order` : ''} go="Buy" />)}</Block>}
          {!total && <div className="card px-6 py-14 text-center"><span className="mx-auto grid h-12 w-12 place-items-center rounded-full bg-leaf-50 text-leaf-600"><Icon name="check" className="h-6 w-6" /></span><p className="mt-3 text-lg font-semibold">All caught up</p><p className="mt-1 text-sm text-ink-soft">New orders and enquiries appear here by themselves.</p></div>}
        </div>

        <div className="space-y-5">
          {can(role, 'production') && (
            <section className="card p-5">
              <div className="flex items-center justify-between"><h2 className="text-lg">On the machines</h2><Link href="/desk/production" className="text-sm font-semibold text-sky-700 hover:underline">Open board</Link></div>
              <dl className="mt-3 grid grid-cols-4 gap-2 text-center">{(['PRINT', 'CUT', 'FINISH', 'PACK'] as const).map((st) => <div key={st} className="rounded-xl bg-paper py-2.5"><dd className="num text-xl font-bold">{jobs.filter((x) => x.j.stage === st).length}</dd><dt className="text-xs text-ink-soft">{STAGE_LABEL[st]}</dt></div>)}</dl>
              {late.length > 0 && <p className="mt-3 rounded-lg bg-rose-50 px-3 py-2 text-sm text-rose-700">Late: {late.map((o, i) => <span key={o.id}>{i > 0 && ', '}<Link href={`/desk/orders/${o.number}`} className="font-semibold underline">{o.number}</Link></span>)}</p>}
              {dueToday.length > 0 && <p className="mt-2 text-sm text-ink-soft">Due today: {dueToday.map((o, i) => <span key={o.id}>{i > 0 && ', '}<Link href={`/desk/orders/${o.number}`} className="font-semibold text-ink underline">{o.number}</Link></span>)}</p>}
            </section>
          )}
          {waiting.length > 0 && (
            <section className="card p-5">
              <h2 className="text-lg">Waiting for customers</h2>
              <ul className="mt-2 divide-y divide-line">
                {waiting.slice(0, 10).map((o) => (
                  <li key={o.id} className="flex items-center justify-between gap-3 py-2.5 text-sm">
                    <Link href={`/desk/orders/${o.number}`} className="min-w-0 hover:text-sky-700"><span className="block truncate font-semibold">{custName(o.customer)}</span><span className="text-ink-soft">{o.step.key === 'approval' ? 'to approve the proof' : `to pay ${inr(o.step.amount)}`}, {ago(o.updatedAt)}</span></Link>
                    <a href={waLink(o.shipPhone || o.customer.phone, orderMessage(o, o.shipName && o.channel === 'ONLINE' ? o.shipName : o.customer.name))} target="_blank" rel="noreferrer" className="btn-secondary btn-sm shrink-0">Remind</a>
                  </li>
                ))}
              </ul>
              {waiting.length > 10 && <Link href="/desk/orders?show=customer" className="mt-2 block text-sm font-semibold text-sky-700">All {waiting.length}</Link>}
            </section>
          )}
          {ending.length > 0 && (
            <section className="card p-5"><h2 className="text-lg">Quotes ending soon</h2><ul className="mt-2 divide-y divide-line">{ending.map((q) => <li key={q.id}><Link href={`/desk/quotes/${q.number}`} className="flex justify-between gap-3 py-2.5 text-sm hover:text-sky-700"><span className="font-semibold">{custName(q.customer)}</span><span className="num text-ink-soft">{inr(q.total)}, till {dateShort(q.validUntil)}</span></Link></li>)}</ul></section>
          )}
          {low.length > 0 && <section className="card p-5 text-sm"><h2 className="text-lg">Stock</h2><p className="mt-1 text-ink-soft">{low.length} item{low.length > 1 ? 's are' : ' is'} running low.</p><Link href="/desk/stock?show=low" className="btn-secondary btn-sm mt-3">See what to buy</Link></section>}
        </div>
      </div>
    </>
  );
}

const Block = ({ title, count, children }: { title: string; count: number; children: React.ReactNode }) => (
  <section className="card overflow-hidden"><h2 className="flex items-center gap-2 px-5 pb-2 pt-4 text-lg">{title}<span className="num text-base font-normal text-ink-faint">{count}</span></h2><ul className="divide-y divide-line">{children}</ul></section>
);
const Row = ({ href, title, sub, side, go }: { href: string; title: string; sub: string; side?: string; go: string }) => (
  <li><Link href={href} className="group flex items-center gap-4 px-5 py-3 hover:bg-sky-50/60"><span className="min-w-0 flex-1"><span className="block truncate font-semibold">{title}</span><span className="block truncate text-sm text-ink-soft">{sub}</span></span>{side && <span className="num hidden shrink-0 text-right text-sm text-ink-soft sm:block">{side}</span>}<span className="btn-secondary btn-sm shrink-0 group-hover:border-sky-600 group-hover:text-sky-700">{go}</span></Link></li>
);
function OrderRow({ o, go }: { o: DeskOrder; go: string }) {
  const side = o.step.key === 'proof' || o.step.key === 'revise' ? ago(o.placedAt) : o.step.amount ? inr(o.step.amount) : o.step.key === 'deliver' ? `${o.courier || ''}` : inr(o.total);
  return <Row href={`/desk/orders/${o.number}`} title={custName(o.customer)} sub={`${o.number}, ${itemsLine(o.items)}`} side={side} go={go} />;
}

import Link from 'next/link';
import { db } from '@/lib/db';
import { requireStaff } from '@/lib/auth';
import { custName } from '@/lib/desk';
import { gstSummary } from '@/lib/gstReport';
import { monthMoney, toCollect, toPay } from '@/lib/money';
import { monthRange } from '@/lib/period';
import { METHOD_LABEL } from '@/lib/flow';
import { margin } from '@/lib/pricing';
import { orderMessage, waLink } from '@/lib/links';
import { dateShort, daysUntil, inr, inr2, isoDate, num, plural } from '@/lib/format';
import { Badge, Empty, PageHead, Tabs } from '@/components/ui';
import ActionForm from '@/components/FormMessage';
import SubmitButton from '@/components/SubmitButton';
import { addExpense, deleteExpense } from '@/app/actions/desk-admin';

export const metadata = { title: 'Money' };
const CATEGORIES = ['Rent', 'Salaries', 'Electricity', 'Courier', 'Machine service', 'Internet and phone', 'Travel', 'Marketing', 'Office supplies', 'Bank charges', 'Professional fees', 'Other'];

export default async function Money({ searchParams }: { searchParams: { tab?: string; month?: string } }) {
  const s = await requireStaff('accounts'), tab = ['collect', 'payments', 'invoices', 'expenses', 'gst'].includes(searchParams.tab || '') ? searchParams.tab! : 'profit', p = monthRange(searchParams.month);
  const url = (t: string, m = searchParams.month) => `/desk/money${t !== 'profit' || m ? '?' : ''}${new URLSearchParams({ ...(t !== 'profit' ? { tab: t } : {}), ...(m ? { month: m } : {}) })}`;
  const monthly = tab !== 'collect';
  const Months = <form className="flex items-center gap-2"><input type="hidden" name="tab" value={tab} /><Link href={url(tab, p.prev)} className="btn-secondary btn-sm" aria-label="Month before">‹</Link><span className="num min-w-[130px] text-center text-sm font-semibold">{p.label}</span>{p.end < new Date() ? <Link href={url(tab, p.next)} className="btn-secondary btn-sm" aria-label="Month after">›</Link> : <span className="btn-secondary btn-sm invisible">›</span>}</form>;
  return (
    <>
      <PageHead title="Money" actions={monthly ? Months : undefined} />
      <Tabs current={url(tab)} items={[['profit', 'Profit'], ['collect', 'To collect and pay'], ['payments', 'Payments'], ['invoices', 'Invoices'], ['expenses', 'Expenses'], ['gst', 'GST']].map(([k, l]) => ({ href: url(k), label: l }))} />
      {tab === 'profit' && <Profit start={p.start} end={p.end} />}
      {tab === 'collect' && <Collect />}
      {tab === 'payments' && <Payments start={p.start} end={p.end} ym={p.ym} />}
      {tab === 'invoices' && <Invoices start={p.start} end={p.end} ym={p.ym} />}
      {tab === 'expenses' && <Expenses start={p.start} end={p.end} ym={p.ym} boss={['OWNER', 'MANAGER'].includes(s.role)} />}
      {tab === 'gst' && <Gst start={p.start} end={p.end} ym={p.ym} label={p.label} />}
    </>
  );
}
type P = { start: Date; end: Date };
const Csv = ({ type, ym, label = 'Download for Excel' }: { type: string; ym: string; label?: string }) => <a href={`/desk/money/export?type=${type}&month=${ym}`} className="btn-secondary btn-sm">{label}</a>;
const Line = ({ k, v, strong, minus, hint }: { k: string; v: number; strong?: boolean; minus?: boolean; hint?: string }) => <div className={`flex items-baseline justify-between gap-4 py-2.5 ${strong ? 'border-t border-line text-lg font-bold' : ''}`}><dt>{k}{hint && <span className="block text-xs font-normal text-ink-faint">{hint}</span>}</dt><dd className={`num ${strong && v < 0 ? 'text-rose-700' : ''}`}>{minus && v ? '−' : ''}{inr(Math.abs(v) * (strong && v < 0 ? -1 : 1))}</dd></div>;

async function Profit({ start, end }: P) {
  const back = (n: number) => { let r = monthRange(isoDate(start).slice(0, 7)); for (let i = 0; i < n; i++) r = monthRange(r.prev); return r; };
  const [m, collect, pay, trend] = await Promise.all([monthMoney(start, end), toCollect(), toPay(), Promise.all([5, 4, 3, 2, 1, 0].map(async (n) => { const r = back(n), x = await monthMoney(r.start, r.end); return { label: r.label.slice(0, 3), sales: x.sales, profit: x.profit }; }))]);
  const top = Math.max(1, ...trend.map((t) => t.sales)), g = margin(m.sales, m.jobCost);
  return (
    <div className="grid items-start gap-6 lg:grid-cols-2">
      <section className="card p-5 sm:p-6"><h2 className="text-lg">Profit this month</h2>
        <dl className="mt-3"><Line k="Sales" v={m.sales} hint={`${plural(m.invoices, 'invoice')}, before GST${m.credited ? `, after ${inr(m.credited)} of credit notes` : ''}`} /><Line k="What those jobs cost" v={m.jobCost} minus hint="Material, printing and labour on the job" /><Line k="Left after making them" v={m.gross} strong /><Line k="Overheads" v={m.overheads} minus hint="Rent, salaries, power and other expenses" /><Line k="Profit" v={m.profit} strong /></dl>
        {m.noCost > 0 && <p className="mt-3 text-xs text-amber-800">{plural(m.noCost, 'invoice')} had no cost recorded, so the real profit is lower than this.</p>}<p className="mt-3 text-xs text-ink-faint">Counted when goods are invoiced. Buying stock is not a cost until a job uses it.</p></section>
      <div className="space-y-6">
        <section className="card p-5 sm:p-6"><h2 className="text-lg">Sales, last six months</h2>
          <ul className="mt-4 space-y-2.5">{trend.map((t, i) => <li key={i} className="grid grid-cols-[38px_1fr_auto] items-center gap-3 text-sm" title={`${t.label}: sales ${inr(t.sales)}, profit ${inr(t.profit)}`}><span className="text-ink-soft">{t.label}</span><span className="h-5 rounded-r bg-mist"><span className="block h-full rounded-r bg-sky-400" style={{ width: `${Math.max(t.sales > 0 ? 1.5 : 0, (t.sales / top) * 100)}%` }} /></span><span className="num min-w-[84px] text-right font-semibold">{inr(t.sales)}</span></li>)}</ul></section>
        <section className="card p-5 sm:p-6"><h2 className="text-lg">Money in and out</h2><dl className="mt-3 text-sm"><Line k="Received from customers" v={m.cashIn} hint={m.byMethod.map(([k, v]) => `${METHOD_LABEL[k] || k} ${inr(v)}`).join(', ')} /><Line k="Expenses paid" v={m.spent} minus /><Line k="Vendor bills paid" v={m.toVendors} minus /><Line k="Left over" v={m.cashLeft} strong /></dl>
          <div className="mt-4 grid grid-cols-2 gap-3"><Link href="/desk/money?tab=collect" className="rounded-xl bg-paper p-3.5 hover:bg-sky-50"><span className="text-xs text-ink-soft">Customers owe you</span><span className="num block text-lg font-bold">{inr(collect.reduce((a, r) => a + r.balance, 0))}</span></Link><Link href="/desk/money?tab=collect#pay" className="rounded-xl bg-paper p-3.5 hover:bg-sky-50"><span className="text-xs text-ink-soft">You owe vendors</span><span className="num block text-lg font-bold">{inr(pay.reduce((a, r) => a + num(r.total), 0))}</span></Link></div></section>
      </div>
      <section className="card overflow-x-auto lg:col-span-2"><div className="panel-head"><h2 className="text-lg">Margin by product</h2>{m.sales > 0 && !m.noCost && <span className="num text-sm text-ink-soft">{g.pct}% overall</span>}</div>{!m.products.length ? <p className="p-5 text-sm text-ink-soft">Nothing was invoiced this month yet.</p> : <table className="tbl"><thead><tr><th>Product</th><th className="text-right">Sales</th><th className="hidden text-right sm:table-cell">Cost</th><th className="text-right">Margin</th></tr></thead><tbody>{m.products.map((x) => { const mm = margin(x.sales, x.cost); return <tr key={x.name}><td className="font-medium">{x.name}</td><td className="num text-right">{inr(x.sales)}</td><td className="num hidden text-right text-ink-soft sm:table-cell">{inr(x.cost)}</td><td className="num text-right font-semibold">{x.cost > 0 ? `${mm.pct}%` : 'No cost'}</td></tr>; })}</tbody></table>}</section>
    </div>
  );
}

async function Collect() {
  const [rows, bills] = await Promise.all([toCollect(), toPay()]), late = rows.filter((r) => r.due && daysUntil(r.due) < 0);
  return (
    <div className="grid items-start gap-6 lg:grid-cols-[1.4fr_1fr]">
      <section className="card overflow-hidden"><div className="panel-head"><h2 className="text-lg">Customers owe you <span className="num">{inr(rows.reduce((a, r) => a + r.balance, 0))}</span></h2>{late.length > 0 && <Badge tone="bad">{inr(late.reduce((a, r) => a + r.balance, 0))} overdue</Badge>}</div>
        {!rows.length ? <Empty title="Nobody owes you anything" /> : <ul className="divide-y divide-line">{rows.map(({ o, balance, due }) => { const d = due ? daysUntil(due) : null; return <li key={o.id} className="flex flex-wrap items-center justify-between gap-3 px-5 py-3.5"><Link href={`/desk/orders/${o.number}`} className="min-w-0 hover:text-sky-700"><span className="block truncate font-semibold">{custName(o.customer)}</span><span className="text-sm text-ink-soft">{o.number}. {d === null ? 'Due before it leaves' : d < 0 ? <b className="text-rose-700">{plural(-d, 'day')} late</b> : d === 0 ? 'Due today' : `Due ${dateShort(due)}`}</span></Link><span className="flex items-center gap-3"><b className="num">{inr(balance)}</b><a href={waLink(o.shipPhone || o.customer.phone, orderMessage(o, o.customer.name))} target="_blank" rel="noreferrer" className="btn-secondary btn-sm">Remind</a></span></li>; })}</ul>}</section>
      <section id="pay" className="card scroll-mt-24 overflow-hidden"><div className="panel-head"><h2 className="text-lg">You owe vendors <span className="num">{inr(bills.reduce((a, r) => a + num(r.total), 0))}</span></h2></div>{!bills.length ? <Empty title="No unpaid vendor bills" /> : <ul className="divide-y divide-line">{bills.map((b) => <li key={b.id}><Link href={`/desk/stock/po/${b.number}`} className="flex items-center justify-between gap-3 px-5 py-3.5 hover:bg-sky-50/60"><span className="min-w-0"><span className="block truncate font-semibold">{b.vendor.name}</span><span className="text-sm text-ink-soft">{b.billNo ? `Bill ${b.billNo}` : b.number}{b.receivedAt ? `, ${dateShort(b.receivedAt)}` : ''}</span></span><b className="num">{inr(b.total)}</b></Link></li>)}</ul>}</section>
    </div>
  );
}

async function Payments({ start, end, ym }: P & { ym: string }) {
  const rows = await db.payment.findMany({ where: { receivedAt: { gte: start, lt: end } }, include: { customer: true, order: true }, orderBy: { receivedAt: 'desc' } });
  return <section className="card overflow-x-auto"><div className="panel-head"><h2 className="text-lg">Received <span className="num">{inr(rows.reduce((a, r) => a + num(r.amount), 0))}</span></h2><Csv type="payments" ym={ym} /></div>{!rows.length ? <Empty title="No payments this month" /> : <table className="tbl"><thead><tr><th>Date</th><th>Customer</th><th className="hidden sm:table-cell">How</th><th className="text-right">Amount</th></tr></thead><tbody>{rows.map((r) => <tr key={r.id}><td className="num whitespace-nowrap">{dateShort(r.receivedAt)}</td><td><span className="font-medium">{custName(r.customer)}</span>{r.order && <Link href={`/desk/orders/${r.order.number}`} className="num ml-2 text-sm text-sky-700 hover:underline">{r.order.number}</Link>}</td><td className="hidden text-ink-soft sm:table-cell">{r.refund ? 'Refund, ' : ''}{METHOD_LABEL[r.method]}{r.reference ? `, ${r.reference}` : ''}</td><td className={`num text-right font-semibold ${r.refund ? 'text-rose-700' : ''}`}><Link href={`/print/receipt/${r.id}`} className="hover:underline">{inr2(r.amount)}</Link></td></tr>)}</tbody></table>}</section>;
}

async function Invoices({ start, end, ym }: P & { ym: string }) {
  const [rows, notes] = await Promise.all([db.invoice.findMany({ where: { issuedAt: { gte: start, lt: end } }, include: { order: true }, orderBy: { issuedAt: 'desc' } }), db.creditNote.findMany({ where: { issuedAt: { gte: start, lt: end } }, include: { invoice: true, order: true }, orderBy: { issuedAt: 'desc' } })]);
  const st = (r: (typeof rows)[number]) => (r.cancelled ? ['muted', 'Cancelled'] : r.order.paymentStatus === 'PAID' ? ['good', 'Paid'] : r.order.paymentStatus === 'REFUNDED' ? ['muted', 'Refunded'] : daysUntil(r.dueDate) < 0 ? ['bad', 'Overdue'] : ['warn', `Due ${dateShort(r.dueDate)}`]) as ['good', string];
  return <div className="space-y-6"><section className="card overflow-x-auto"><div className="panel-head"><h2 className="text-lg">Invoices</h2><Csv type="invoices" ym={ym} /></div>{!rows.length ? <Empty title="No invoices this month">They are made by themselves when goods are handed over.</Empty> : <table className="tbl"><thead><tr><th>Invoice</th><th>Billed to</th><th className="hidden sm:table-cell">Date</th><th>Status</th><th className="text-right">Total</th></tr></thead><tbody>{rows.map((r) => { const [t, l] = st(r); return <tr key={r.id}><td><Link href={`/print/invoice/${r.id}`} className="num whitespace-nowrap font-semibold text-sky-700 hover:underline">{r.number}</Link></td><td>{r.billName}</td><td className="num hidden whitespace-nowrap sm:table-cell">{dateShort(r.issuedAt)}</td><td><Badge tone={t}>{l}</Badge></td><td className={`num text-right font-semibold ${r.cancelled ? 'text-ink-faint line-through' : ''}`}>{inr(r.total)}</td></tr>; })}</tbody></table>}</section>
    {notes.length > 0 && <section className="card overflow-x-auto"><div className="panel-head"><h2 className="text-lg">Credit notes</h2></div><table className="tbl"><tbody>{notes.map((c) => <tr key={c.id}><td><Link href={`/print/credit-note/${c.id}`} className="num whitespace-nowrap font-semibold text-sky-700 hover:underline">{c.number}</Link></td><td>{c.invoice.billName}<span className="block text-xs text-ink-faint">For invoice {c.invoice.number}, {c.reason.toLowerCase()}</span></td><td className="num text-right font-semibold">{inr(c.total)}</td></tr>)}</tbody></table></section>}</div>;
}

async function Expenses({ start, end, ym, boss }: P & { ym: string; boss: boolean }) {
  const rows = await db.expense.findMany({ where: { date: { gte: start, lt: end } }, orderBy: { date: 'desc' } }), by = new Map<string, number>(); for (const r of rows) by.set(r.category, (by.get(r.category) || 0) + num(r.amount));
  return (
    <div className="grid items-start gap-6 lg:grid-cols-[1fr_360px]">
      <section className="card overflow-x-auto"><div className="panel-head"><h2 className="text-lg">Expenses <span className="num">{inr(rows.reduce((a, r) => a + num(r.amount), 0))}</span></h2><Csv type="expenses" ym={ym} /></div>{!rows.length ? <Empty title="No expenses this month">Add rent, salaries, power and other bills here. Buying material goes under Stock, as a purchase.</Empty> : <><p className="px-5 py-3 text-sm text-ink-soft">{[...by].sort((a, b) => b[1] - a[1]).map(([k, v]) => `${k} ${inr(v)}`).join(', ')}</p><table className="tbl"><tbody>{rows.map((r) => <tr key={r.id}><td className="num whitespace-nowrap">{dateShort(r.date)}</td><td><span className="font-medium">{r.description}</span><span className="block text-xs text-ink-faint">{r.category}, {METHOD_LABEL[r.method]}{r.reference ? `, ${r.reference}` : ''}{num(r.gst) ? `, includes ${inr2(r.gst)} GST` : ''}</span></td><td className="num text-right font-semibold">{inr2(r.amount)}</td>{boss && <td className="w-10"><form action={deleteExpense}><input type="hidden" name="id" value={r.id} /><SubmitButton className="text-xs text-rose-700 hover:underline" confirm="Delete this expense?" pendingText="…">Delete</SubmitButton></form></td>}</tr>)}</tbody></table></>}</section>
      <section className="card-pad"><h2 className="mb-3 text-lg">Add an expense</h2><ActionForm action={addExpense} className="space-y-3" resetOnOk>
        <label className="block text-sm"><span className="label">What for</span><select name="category" className="input">{CATEGORIES.map((c) => <option key={c}>{c}</option>)}</select></label><label className="block text-sm"><span className="label">Details</span><input name="description" required className="input" placeholder="January rent" /></label>
        <div className="grid grid-cols-2 gap-3"><label className="block text-sm"><span className="label">Amount ₹</span><input name="amount" type="number" step="0.01" min="0" required className="input num" /></label><label className="block text-sm"><span className="label">GST in it ₹</span><input name="gst" type="number" step="0.01" min="0" className="input num" placeholder="0" /></label></div>
        <div className="grid grid-cols-2 gap-3"><label className="block text-sm"><span className="label">Paid by</span><select name="method" className="input">{[['UPI', 'UPI'], ['CASH', 'Cash'], ['BANK', 'Bank transfer'], ['CARD', 'Card'], ['CHEQUE', 'Cheque']].map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select></label><label className="block text-sm"><span className="label">Date</span><input name="date" type="date" defaultValue={isoDate(new Date())} className="input" /></label></div>
        <label className="block text-sm"><span className="label">Bill or reference <span className="font-normal text-ink-faint">(optional)</span></span><input name="reference" className="input" /></label><SubmitButton className="btn-primary w-full">Add expense</SubmitButton></ActionForm></section>
    </div>
  );
}

async function Gst({ start, end, ym, label }: P & { ym: string; label: string }) {
  const g = await gstSummary(start, end), pay = g.outputTax - g.inputTax;
  return (
    <div className="space-y-6">
      <section className="card p-5 sm:p-6"><h2 className="text-lg">GST for {label}</h2><dl className="mt-2 max-w-xl"><Line k="GST you charged" v={g.outputTax} hint={`CGST ${inr2(g.cgst)}, SGST ${inr2(g.sgst)}, IGST ${inr2(g.igst)}`} /><Line k="GST you paid" v={g.inputTax} minus hint={`Purchases ${inr2(g.purchaseTax)}, expenses ${inr2(g.expenseTax)}`} /><Line k={pay >= 0 ? 'To pay' : 'Credit to carry forward'} v={Math.abs(pay)} strong /></dl><p className="mt-3 text-xs text-ink-faint">A working figure for your CA. Input credit counts only when the vendor’s bill appears in your GSTR-2B.</p><div className="mt-4 flex flex-wrap gap-2"><Csv type="invoices" ym={ym} label="Invoices for Excel" /><Csv type="hsn" ym={ym} label="HSN summary" /><Csv type="purchases" ym={ym} label="Purchases" /></div></section>
      <div className="grid items-start gap-6 lg:grid-cols-2">
        <section className="card overflow-x-auto"><div className="panel-head"><h2 className="text-lg">Sales by GST rate</h2></div><table className="tbl"><thead><tr><th>Rate</th><th className="text-right">Taxable</th><th className="text-right">GST</th></tr></thead><tbody>{g.byRate.map((r) => <tr key={r.rate}><td>{r.rate}%</td><td className="num text-right">{inr2(r.taxable)}</td><td className="num text-right">{inr2(r.tax)}</td></tr>)}<tr className="font-semibold"><td>Total</td><td className="num text-right">{inr2(g.taxable)}</td><td className="num text-right">{inr2(g.outputTax)}</td></tr></tbody></table><p className="border-t border-line px-5 py-3 text-sm text-ink-soft">To businesses with GSTIN {inr2(g.b2b)}, to others {inr2(g.b2c)}. {plural(g.invoices.length, 'invoice')}{g.notes.length ? `, ${plural(g.notes.length, 'credit note')}` : ''}{g.cancelled.length ? `, cancelled: ${g.cancelled.join(', ')}` : ''}.</p></section>
        <section className="card overflow-x-auto"><div className="panel-head"><h2 className="text-lg">HSN summary</h2></div><table className="tbl"><thead><tr><th>HSN</th><th>Rate</th><th className="text-right">Quantity</th><th className="text-right">Taxable</th></tr></thead><tbody>{g.hsn.map((h) => <tr key={h.hsn + h.rate}><td className="num">{h.hsn}</td><td>{h.rate}%</td><td className="num text-right">{h.qty.toLocaleString('en-IN')}</td><td className="num text-right">{inr2(h.taxable)}</td></tr>)}</tbody></table>{!g.hsn.length && <p className="p-5 text-sm text-ink-soft">No invoices this month.</p>}</section>
      </div>
    </div>
  );
}

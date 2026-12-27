import { notFound, redirect } from 'next/navigation';
import { db } from '@/lib/db';
import { getSession, isStaff } from '@/lib/auth';
import { getBusiness } from '@/lib/settings';
import { inr2, num } from '@/lib/format';
import { Block, Desk, Foot, Sheet, TaxTable, Totals, Words, dateFmt } from '@/components/Paper';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'Credit note', robots: { index: false } };
export default async function PrintCreditNote({ params, searchParams }: { params: { id: string }; searchParams: { t?: string } }) {
  const [s, c, biz] = await Promise.all([getSession(), db.creditNote.findUnique({ where: { id: params.id }, include: { invoice: { include: { customer: true } }, order: true } }), getBusiness()]);
  const staff = isStaff(s?.role), link = !!searchParams.t && c?.order.token === searchParams.t;
  if (!c || (s && !staff && !link && c.invoice.customer.userId !== s.userId)) notFound();
  if (!s && !link) redirect('/signin');
  const lines = c.lines as unknown as { name: string; hsn: string; gstRate: number; taxable: number }[];
  return (
    <Desk back={staff ? { href: `/desk/orders/${c.order.number}`, label: `Back to ${c.order.number}` } : { href: `/o/${c.order.token}`, label: 'Back to the order' }}>
      <Sheet title="Credit note" biz={biz} facts={[['Number', c.number], ['Date', dateFmt(c.issuedAt)], ['For invoice', c.invoice.number], ['Invoice date', dateFmt(c.invoice.issuedAt)]]}>
        <div className="mt-5 grid grid-cols-2 gap-5"><Block title="To"><p className="font-bold">{c.invoice.billName}</p><p className="text-ink-soft">{c.invoice.billAddress}</p>{c.invoice.billGstin && <p className="num font-semibold">GSTIN {c.invoice.billGstin}</p>}</Block><div className="space-y-3"><Block title="Reason"><p>{c.reason}</p></Block><Block title="Place of supply"><p>{c.invoice.placeOfSupply}</p></Block></div></div>
        <table className="mt-5 w-full"><thead><tr className="border-b border-ink text-left text-xs text-ink-soft"><th className="py-2 font-semibold">Item</th><th className="py-2 text-right font-semibold">GST</th><th className="py-2 text-right font-semibold">Value credited</th></tr></thead><tbody>{lines.map((l, i) => <tr key={i} className="border-b border-line"><td className="py-2.5 font-semibold">{l.name}</td><td className="num py-2.5 text-right">{l.gstRate}%</td><td className="num py-2.5 text-right">{inr2(l.taxable)}</td></tr>)}</tbody></table>
        <div className="mt-5 grid gap-6 sm:grid-cols-[1fr_auto] print:grid-cols-[1fr_auto]"><div><TaxTable lines={lines} interstate={c.invoice.interstate} /><Words n={num(c.total)} /></div><Totals t={{ subtotal: num(c.taxable), discount: 0, taxable: c.taxable, cgst: c.cgst, sgst: c.sgst, igst: c.igst, roundOff: c.roundOff, total: c.total, interstate: c.invoice.interstate }} /></div>
        <Foot biz={biz} />
      </Sheet>
    </Desk>
  );
}

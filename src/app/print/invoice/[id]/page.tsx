import { notFound, redirect } from 'next/navigation';
import { db } from '@/lib/db';
import { getSession, isStaff } from '@/lib/auth';
import { getBusiness, getInvoicePrefs } from '@/lib/settings';
import { upiLink } from '@/lib/links';
import { balanceOf } from '@/lib/flow';
import { num, round2 } from '@/lib/format';
import { Block, Desk, Foot, Lines, PayTo, Qr, Sheet, TaxTable, Totals, Words, dateFmt, invoiceLines } from '@/components/Paper';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'Invoice', robots: { index: false } };
export default async function PrintInvoice({ params, searchParams }: { params: { id: string }; searchParams: { t?: string } }) {
  const [s, inv] = await Promise.all([getSession(), db.invoice.findUnique({ where: { id: params.id }, include: { order: true, customer: true } })]);
  const staff = isStaff(s?.role), link = !!searchParams.t && inv?.order.token === searchParams.t;
  if (!inv || (s && !staff && !link && inv.customer.userId !== s.userId)) notFound();
  if (!s && !link) redirect(`/signin?next=/print/invoice/${params.id}`);
  const [biz, prefs] = await Promise.all([getBusiness(), getInvoicePrefs()]), o = inv.order, lines = invoiceLines(inv.lines, num(inv.taxable)), gross = round2(lines.reduce((a, l) => a + l.amount, 0)), bal = balanceOf(o);
  return (
    <Desk back={staff ? { href: `/desk/orders/${o.number}`, label: `Back to ${o.number}` } : { href: `/o/${o.token}`, label: 'Back to the order' }}>
      <Sheet title="Tax invoice" biz={biz} stamp={inv.cancelled ? 'CANCELLED' : undefined} facts={[['Number', inv.number], ['Date', dateFmt(inv.issuedAt)], ['Order', o.number], ['Due', dateFmt(inv.dueDate)]]}>
        <div className="mt-5 grid gap-5 sm:grid-cols-2 print:grid-cols-2"><Block title="Bill to"><p className="font-bold">{inv.billName}</p><p className="text-ink-soft">{inv.billAddress}</p>{inv.billGstin && <p className="num font-semibold">GSTIN {inv.billGstin}</p>}</Block><div className="space-y-3">{o.fulfilment === 'COURIER' && o.shipLine1 && <Block title="Deliver to"><p>{o.shipName}</p><p className="text-ink-soft">{[o.shipLine1, o.shipLine2, o.shipCity, o.shipState, o.shipPincode].filter(Boolean).join(', ')}</p></Block>}<Block title="Place of supply"><p>{inv.placeOfSupply}</p></Block></div></div>
        <Lines lines={lines} />
        <div className="mt-5 grid gap-6 sm:grid-cols-[1fr_auto] print:grid-cols-[1fr_auto]"><div><TaxTable lines={lines} interstate={inv.interstate} /><Words n={num(inv.total)} /></div><Totals t={{ subtotal: gross, discount: round2(gross - num(inv.taxable)), taxable: inv.taxable, cgst: inv.cgst, sgst: inv.sgst, igst: inv.igst, roundOff: inv.roundOff, total: inv.total, interstate: inv.interstate }} paid={num(o.amountPaid)} credited={num(o.credited)} /></div>
        <Foot biz={biz} terms={prefs.terms}><div className="flex items-start gap-4">{biz.upiId && bal > 0.5 && !inv.cancelled && <Qr value={upiLink(biz.upiId, biz.tradeName || biz.legalName, bal, o.number)} label="UPI code to pay this invoice" className="h-24 w-24 shrink-0" />}<PayTo biz={biz} /></div></Foot>
      </Sheet>
    </Desk>
  );
}

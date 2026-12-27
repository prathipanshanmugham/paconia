import Link from 'next/link';
import { notFound } from 'next/navigation';
import { db } from '@/lib/db';
import { requireStaff } from '@/lib/auth';
import { waLink } from '@/lib/links';
import { METHOD_LABEL } from '@/lib/flow';
import { dateFmt, inr2, isoDate, num, qtyFmt, units } from '@/lib/format';
import { Badge, PageHead } from '@/components/ui';
import ActionForm from '@/components/FormMessage';
import SubmitButton from '@/components/SubmitButton';
import Act from '@/components/Act';
import { Fold } from '@/components/desk/OrderForms';
import { closePo, orderPo, payPo, receivePO } from '@/app/actions/desk-purchase';

export const generateMetadata = ({ params }: { params: { number: string } }) => ({ title: params.number });
export default async function PoPage({ params }: { params: { number: string } }) {
  await requireStaff('stock');
  const po = await db.purchaseOrder.findUnique({ where: { number: params.number }, include: { vendor: true, lines: { include: { material: true } } } });
  if (!po) notFound();
  const open = po.status === 'ORDERED', got = po.lines.some((l) => num(l.receivedQty) > 0), n = po.number, live = po.status !== 'CANCELLED';
  const text = `Hello, this is Paconia. Please send us:\n${po.lines.map((l) => `${qtyFmt(l.qty, 2)} ${units(num(l.qty), l.material.uom)} ${l.material.name}`).join('\n')}\nOur order number is ${n}.`;
  return (
    <>
      <PageHead back={{ href: '/desk/stock?tab=purchases', label: 'Purchases' }} title={<>{po.vendor.name} <span className="num font-normal text-ink-faint">{n}</span></>} sub={`${po.orderedAt ? `Ordered ${dateFmt(po.orderedAt)}` : `Noted ${dateFmt(po.createdAt)}`}${open && po.expectedAt ? `, expected ${dateFmt(po.expectedAt)}` : ''}${po.billNo ? `. Bill ${po.billNo}` : ''}`}
        actions={<><span className="num text-2xl font-bold">{inr2(po.total)}</span><Badge tone={po.status === 'RECEIVED' ? 'good' : open ? 'info' : 'muted'}>{po.status === 'DRAFT' ? 'Note only' : open ? (got ? 'Part received' : 'On order') : live ? 'Received' : 'Cancelled'}</Badge></>} />
      <div className="grid items-start gap-6 lg:grid-cols-[1fr_360px]">
        <div className="space-y-6">
          {open ? (
            <section className="rounded-2xl border-2 border-sky-300 bg-sky-50 p-5 sm:p-6"><h2 className="text-xl">Goods arrived?</h2><p className="mb-4 mt-1 text-sm text-ink-soft">Check the quantities, then add them to stock.</p>
              <ActionForm action={receivePO}><input type="hidden" name="number" value={n} /><ul className="space-y-2">{po.lines.map((l) => { const left = Math.max(0, num(l.qty) - num(l.receivedQty)); return <li key={l.id} className="flex flex-wrap items-center justify-between gap-3 rounded-xl bg-white px-4 py-3 text-sm"><span><span className="font-semibold">{l.material.name}</span><span className="num block text-ink-soft">{left > 0 ? `${qtyFmt(left, 2)} of ${qtyFmt(l.qty, 2)} ${l.material.uom} still to come` : 'All received'}</span></span>{left > 0 && <label className="flex items-center gap-2"><input name={`qty_${l.id}`} type="number" step="0.01" min="0" max={left} defaultValue={left} className="input num w-28 text-right" aria-label={`Received ${l.material.name}`} />{l.material.uom}</label>}</li>; })}</ul><div className="mt-4 flex flex-wrap items-end gap-3"><label className="block text-sm"><span className="label">Vendor’s bill number</span><input name="billNo" defaultValue={po.billNo || ''} className="input w-52" /></label><SubmitButton>Add to stock</SubmitButton></div></ActionForm></section>
          ) : po.status === 'DRAFT' && <section className="rounded-2xl border-2 border-sky-300 bg-sky-50 p-5 sm:p-6"><h2 className="text-xl">Not ordered yet</h2><p className="mb-4 mt-1 text-sm text-ink-soft">Send it to the vendor, then mark it as ordered.</p><div className="flex flex-wrap gap-2"><Act action={orderPo} fields={{ number: n }}>I ordered it</Act>{po.vendor.phone && <a href={waLink(po.vendor.phone, text)} target="_blank" rel="noreferrer" className="btn-secondary">Send on WhatsApp</a>}</div></section>}
          <section className="card overflow-x-auto"><table className="tbl"><thead><tr><th>Material</th><th className="text-right">Ordered</th><th className="text-right">Received</th><th className="text-right">Rate</th><th className="hidden text-right sm:table-cell">GST</th><th className="text-right">Amount</th></tr></thead><tbody>{po.lines.map((l) => <tr key={l.id}><td><Link href={`/desk/stock/${l.material.code}`} className="font-medium hover:text-sky-700">{l.material.name}</Link></td><td className="num text-right">{qtyFmt(l.qty, 2)}</td><td className="num text-right">{qtyFmt(l.receivedQty, 2)}</td><td className="num text-right">{inr2(l.rate)}</td><td className="num hidden text-right sm:table-cell">{l.gstRate}%</td><td className="num text-right">{inr2(num(l.qty) * num(l.rate))}</td></tr>)}</tbody></table>
            <dl className="num ml-auto max-w-xs space-y-1 p-5 text-sm"><div className="flex justify-between text-ink-soft"><dt>Items</dt><dd>{inr2(po.subtotal)}</dd></div><div className="flex justify-between text-ink-soft"><dt>GST</dt><dd>{inr2(po.gst)}</dd></div><div className="flex justify-between border-t border-line pt-1 font-semibold"><dt>Total</dt><dd>{inr2(po.total)}</dd></div></dl></section>
          {(po.notes || po.closeNote) && <section className="card p-5 text-sm">{po.notes && <p>{po.notes}</p>}{po.closeNote && <p className="text-ink-soft">Closed: {po.closeNote}</p>}</section>}
        </div>
        <div className="space-y-5">
          {live && po.status !== 'DRAFT' && <section className="card-pad"><h2 className="mb-2 text-lg">Vendor’s bill</h2>{po.paidAt ? <p className="text-sm">Paid {dateFmt(po.paidAt)}, {METHOD_LABEL[po.paidBy || ''] || ''}{po.paidRef ? `, ${po.paidRef}` : ''}</p> : <ActionForm action={payPo} className="space-y-3"><input type="hidden" name="number" value={n} /><p className="text-sm text-ink-soft">{inr2(po.total)} not paid yet.</p>{!po.billNo && <label className="block text-sm"><span className="label">Bill number</span><input name="billNo" className="input" /></label>}<div className="grid grid-cols-2 gap-3"><label className="block text-sm"><span className="label">Paid by</span><select name="method" className="input">{[['BANK', 'Bank transfer'], ['UPI', 'UPI'], ['CASH', 'Cash'], ['CARD', 'Card'], ['CHEQUE', 'Cheque']].map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select></label><label className="block text-sm"><span className="label">Date</span><input name="date" type="date" defaultValue={isoDate(new Date())} className="input" /></label></div><label className="block text-sm"><span className="label">Reference</span><input name="reference" className="input" /></label><SubmitButton className="btn-primary w-full">I paid it</SubmitButton></ActionForm>}</section>}
          <section className="card p-5 text-sm"><h2 className="mb-2 text-lg">Vendor</h2><p className="font-semibold">{po.vendor.name}</p><p className="text-ink-soft">{[po.vendor.contact, po.vendor.city].filter(Boolean).join(', ')}</p>{po.vendor.phone && <p className="num"><a href={`tel:${po.vendor.phone}`} className="font-semibold text-sky-700">{po.vendor.phone}</a></p>}{open && po.vendor.phone && <a href={waLink(po.vendor.phone, text)} target="_blank" rel="noreferrer" className="btn-secondary btn-sm mt-3">Message on WhatsApp</a>}</section>
          {['DRAFT', 'ORDERED'].includes(po.status) && <Fold title={got ? 'The rest will not come' : 'Cancel this purchase'}><ActionForm action={closePo} className="space-y-3"><input type="hidden" name="number" value={n} /><p className="text-sm text-ink-soft">{got ? 'Closes it with what arrived. The bill total is corrected to match.' : 'Nothing has arrived, so stock does not change.'}</p><label className="block text-sm"><span className="label">Why</span><input name="note" className="input" placeholder="Vendor is out of stock" /></label><SubmitButton className="btn-danger w-full">{got ? 'Close with what arrived' : 'Cancel purchase'}</SubmitButton></ActionForm></Fold>}
        </div>
      </div>
    </>
  );
}

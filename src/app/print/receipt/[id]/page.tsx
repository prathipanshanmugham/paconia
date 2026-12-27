import { notFound, redirect } from 'next/navigation';
import { db } from '@/lib/db';
import { getSession, isStaff } from '@/lib/auth';
import { getBusiness } from '@/lib/settings';
import { METHOD_LABEL, balanceOf } from '@/lib/flow';
import { inr2, num } from '@/lib/format';
import { Block, Desk, Foot, Sheet, Words, dateFmt } from '@/components/Paper';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'Receipt', robots: { index: false } };
export default async function PrintReceipt({ params, searchParams }: { params: { id: string }; searchParams: { t?: string } }) {
  const [s, p, biz] = await Promise.all([getSession(), db.payment.findUnique({ where: { id: params.id }, include: { order: true, customer: true } }), getBusiness()]);
  const staff = isStaff(s?.role), link = !!searchParams.t && p?.order?.token === searchParams.t;
  if (!p || (s && !staff && !link && p.customer.userId !== s.userId)) notFound();
  if (!s && !link) redirect('/signin');
  const o = p.order, amt = Math.abs(num(p.amount)), name = o?.billName || p.customer.company || p.customer.name;
  return (
    <Desk back={staff && o ? { href: `/desk/orders/${o.number}`, label: `Back to ${o.number}` } : { href: o ? `/o/${o.token}` : '/account', label: 'Back to the order' }}>
      <Sheet title={p.refund ? 'Refund voucher' : 'Payment receipt'} biz={biz} facts={[['Number', p.number], ['Date', dateFmt(p.receivedAt)], ...(o ? [['Order', o.number] as [string, string]] : [])]}>
        <div className="mt-6 grid grid-cols-2 gap-5"><Block title={p.refund ? 'Returned to' : 'Received from'}><p className="font-bold">{name}</p></Block><Block title={p.refund ? 'Returned by' : 'Paid by'}><p>{METHOD_LABEL[p.method]}{p.reference ? `, reference ${p.reference}` : ''}</p></Block></div>
        <div className="mt-6 rounded-xl bg-paper p-5"><p className="num text-3xl font-bold">{inr2(amt)}</p><Words n={amt} /></div>
        {o && <p className="num mt-4 text-sm text-ink-soft">Order total {inr2(o.total)}. {balanceOf(o) > 0.5 ? `Balance ${inr2(balanceOf(o))}.` : 'Nothing more to pay.'}{p.refund ? '' : ' This is a receipt for money received. The GST invoice comes with the goods.'}</p>}
        <Foot biz={biz} />
      </Sheet>
    </Desk>
  );
}

import { notFound } from 'next/navigation';
import { db } from '@/lib/db';
import { getBusiness } from '@/lib/settings';
import { METHOD_LABEL, balanceOf, beforeProduction, neededToStart, nextStep, refundDueOf, stepIndex } from '@/lib/flow';
import { dateFmt, inr2, num } from '@/lib/format';
import { fileUrl } from '@/lib/files';
import { waLink } from '@/lib/links';
import type { Spec } from '@/lib/pricing';
import Steps from '@/components/Steps';
import SubmitButton from '@/components/SubmitButton';
import OrderFileUpload from '@/components/OrderFileUpload';
import LinePicture from '@/components/site/LinePicture';
import PayPanel from '@/components/site/PayPanel';
import ProofAnswer from '@/components/site/ProofAnswer';
import { orderAgain } from '@/app/actions/shop';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'Your order', robots: { index: false, follow: false }, referrer: 'no-referrer' as const };

/** The customer's own page for one order. Whoever has the link can see it, so it never appears in search or menus. */
export default async function OrderPage({ params, searchParams }: { params: { token: string }; searchParams: { new?: string; paid?: string; done?: string } }) {
  const o = await db.order.findUnique({ where: { token: params.token }, include: { customer: true, items: { orderBy: { sort: 'asc' }, include: { product: true, artwork: { where: { kind: 'ARTWORK' } }, job: true } }, proofs: { orderBy: { version: 'desc' }, include: { file: true } }, files: { where: { kind: 'ARTWORK' }, orderBy: { createdAt: 'asc' } }, payments: { orderBy: { receivedAt: 'asc' } }, invoices: { orderBy: { issuedAt: 'asc' }, include: { creditNotes: true } } } });
  if (!o) notFound();
  const biz = await getBusiness(), n = nextStep(o), start = neededToStart(o), bal = balanceOf(o), back = refundDueOf(o), t = `?t=${o.token}`, proof = o.proofs[0], reviewing = o.status === 'PROOF_SENT' && proof?.status === 'SENT';
  const due = start || bal, open = beforeProduction(o.status), canPay = due > 0.5 && !o.claim && o.status !== 'CANCELLED', payFirst = canPay && ['pay', 'collect', 'collect-later'].includes(n.key), frames = o.items.length > 0 && o.items.every((i) => i.product?.model === 'FRAME'), name = o.shipName || o.billName || o.customer.name;
  const note = searchParams.paid ? <b>Thank you. We have your payment.</b> : searchParams.done === 'approved' ? <b>Thank you. Your approval is saved.</b> : searchParams.done === 'changes' ? <><b>Thank you.</b> We will send a corrected proof here.</> : searchParams.done === 'told' ? <><b>Thank you.</b> We match the payment and start your order.</> : searchParams.new ? <><b>Thank you, your order is in.</b> Keep this page: it is where you follow the order, and only people with the link can see it.</> : null;
  const laser = o.items.every((i) => i.product?.model === 'LASER'), help = waLink(biz.whatsapp || biz.phone, `Hello, this is about my order ${o.number}. `), sent = ['DISPATCHED', 'COMPLETED'].includes(o.status) && o.fulfilment === 'COURIER';
  const pay = <PayPanel o={o} amount={due} biz={biz} contact={{ name, email: o.customer.email || '', phone: o.shipPhone || o.customer.phone || '' }} />;
  return (
    <div className="wrap max-w-5xl py-8 lg:py-12">
      {note && <p role="status" className="mb-6 rounded-xl bg-leaf-50 px-4 py-3 text-leaf-700">{note}</p>}
      <p className="num text-ink-soft">Order {o.number}, placed {dateFmt(o.placedAt)}</p>
      <h1 className="mt-1 text-[2rem] sm:text-[2.4rem]">{n.customer.title}</h1><p className="mt-1.5 max-w-xl text-ink-soft">{n.customer.detail}{n.key === 'produce' && o.dueDate ? ` It should be ready by ${dateFmt(o.dueDate)}.` : ''}</p>
      <div className="mt-7"><Steps at={stepIndex(o)} cancelled={o.status === 'CANCELLED'} /></div>
      {sent && <p className="num mt-6 rounded-xl bg-sky-50 px-4 py-3">Sent by <b>{o.courier || 'courier'}</b>{o.awb && <>, tracking number <b>{o.awb}</b></>}</p>}

      <div className="mt-9 grid items-start gap-8 lg:grid-cols-[1fr_340px]">
        <div className="min-w-0 space-y-8">
          {reviewing && proof && (
            <section className="swoosh-frame"><div className="rounded-[20px] bg-white p-5 sm:p-6"><h2 className="text-lg">Your proof{proof.version > 1 ? `, version ${proof.version}` : ''}</h2>
              {proof.file && (/^image\//.test(proof.file.mime) ? /* eslint-disable-next-line @next/next/no-img-element */ <a href={fileUrl(proof.file.id) + t} target="_blank" rel="noreferrer" className="mt-4 block"><img src={fileUrl(proof.file.id) + t} alt="Proof of your print" className="max-h-[560px] w-full rounded-xl border border-line bg-paper object-contain" /></a> : <a href={fileUrl(proof.file.id) + t} target="_blank" rel="noreferrer" className="btn-secondary mt-4">Open the proof</a>)}
              {proof.note && <p className="mt-4 rounded-xl bg-paper p-4 text-sm"><b>From our designer.</b> {proof.note}</p>}
              <div className="mt-5"><ProofAnswer token={o.token} making={laser ? 'We make' : 'We print'} /></div></div></section>)}
          {payFirst && <section className="swoosh-frame"><div className="rounded-[20px] bg-white p-5 sm:p-6"><h2 className="mb-4 text-lg">Pay {inr2(due)}</h2>{pay}</div></section>}

          <section><h2 className="mb-1 text-lg">{o.items.length === 1 ? 'What we are making' : `${o.items.length} items`}</h2>
            <ul className="divide-y divide-line border-b border-line">{o.items.map((i) => <li key={i.id} className="flex gap-4 py-5"><LinePicture product={i.product} spec={i.spec as unknown as Spec | null} id={i.id} token={o.token} files={i.artwork} className="h-24 w-24 sm:h-28 sm:w-28" /><div className="min-w-0 flex-1"><div className="flex items-start justify-between gap-3"><h3 className="text-[17px]">{i.name}</h3><p className="num shrink-0 font-semibold">{inr2(i.lineTotal)}</p></div><p className="mt-1 text-sm text-ink-soft">{i.summary}</p><p className="num mt-1 text-sm">{i.qty.toLocaleString('en-IN')} {i.qty === 1 ? 'piece' : 'pieces'}</p>{i.note && <p className="mt-1 text-sm text-ink-soft">Your note: {i.note}</p>}</div></li>)}</ul></section>

          {!frames && (open || o.files.length > 0) && <section><h2 className="text-lg">Your files</h2>
            {o.files.length > 0 ? <ul className="mt-2 space-y-1.5 text-sm">{o.files.map((f) => <li key={f.id}><a href={fileUrl(f.id) + t} target="_blank" rel="noreferrer" className="text-sky-700 hover:underline">{f.name}</a></li>)}</ul> : <p className="mt-1 text-sm text-ink-soft">Send your logo or design here. Any file works, even a clear phone photo.</p>}
            {open && <div className="mt-3"><OrderFileUpload order={o.number} token={o.token} label={o.files.length ? 'Add another file' : 'Send your files'} /></div>}</section>}
          {o.proofs.length > (reviewing ? 1 : 0) && <details className="rounded-xl border border-line px-4 py-3 text-sm"><summary className="cursor-pointer font-semibold">Earlier proofs</summary><ul className="mt-2 space-y-2">{o.proofs.slice(reviewing ? 1 : 0).map((p) => <li key={p.id}>Version {p.version}, {dateFmt(p.createdAt)}: {p.status === 'APPROVED' ? 'approved' : p.status === 'CHANGES' ? 'changes asked' : 'sent'}{p.file && <> <a href={fileUrl(p.file.id) + t} target="_blank" rel="noreferrer" className="text-sky-700 hover:underline">Open</a></>}{p.response && <span className="block text-ink-soft">{p.response}</span>}</li>)}</ul></details>}
        </div>

        <aside className="space-y-5">
          <section className="card-pad"><dl className="num space-y-1.5 text-sm"><div className="flex justify-between"><dt>Items</dt><dd>{inr2(o.subtotal)}</dd></div>{num(o.discount) > 0 && <div className="flex justify-between"><dt>Discount</dt><dd>{inr2(-num(o.discount))}</dd></div>}<div className="flex justify-between"><dt>Delivery</dt><dd>{num(o.shipping) ? inr2(o.shipping) : 'Free'}</dd></div><div className="flex justify-between text-ink-soft"><dt>GST</dt><dd>{inr2(num(o.cgst) + num(o.sgst) + num(o.igst))}</dd></div><div className="flex justify-between border-t border-line pt-2.5 text-base font-bold"><dt>Total</dt><dd>{inr2(o.total)}</dd></div>{num(o.credited) > 0 && <div className="flex justify-between"><dt>Credited</dt><dd>{inr2(-num(o.credited))}</dd></div>}{num(o.amountPaid) > 0 && <div className="flex justify-between text-leaf-700"><dt>Paid</dt><dd>{inr2(o.amountPaid)}</dd></div>}{bal > 0.5 && <div className="flex justify-between font-semibold"><dt>To pay</dt><dd>{inr2(bal)}</dd></div>}{back > 0 && <div className="flex justify-between font-semibold"><dt>We return</dt><dd>{inr2(back)}</dd></div>}</dl>
            {canPay && !payFirst && <details className="mt-4 border-t border-line pt-4"><summary className="cursor-pointer text-sm font-semibold text-sky-700">Pay {inr2(due)} now</summary><div className="mt-4">{pay}</div></details>}</section>
          <section className="card-pad text-sm"><h2 className="text-base">{o.fulfilment === 'PICKUP' ? 'Collect from our studio' : 'Deliver to'}</h2>{o.fulfilment === 'PICKUP' ? <p className="mt-1.5 text-ink-soft">{biz.address}, {biz.city} {biz.pincode}<br />{biz.hours}<br /><a className="font-semibold text-sky-700 hover:underline" target="_blank" rel="noreferrer" href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(`${biz.address}, ${biz.city} ${biz.pincode}`)}`}>Open in Maps</a></p> : <p className="mt-1.5 text-ink-soft">{o.shipName}<br />{[o.shipLine1, o.shipLine2, o.shipCity, o.shipState, o.shipPincode].filter(Boolean).join(', ')}<br />{o.shipPhone}</p>}</section>
          {(o.payments.length > 0 || o.invoices.some((i) => !i.cancelled)) && <section className="card-pad text-sm"><h2 className="text-base">Bills and receipts</h2><ul className="mt-2 space-y-2">{o.invoices.filter((i) => !i.cancelled).map((i) => <li key={i.id}><a href={`/print/invoice/${i.id}${t}`} className="font-semibold text-sky-700 hover:underline">GST invoice {i.number}</a>{i.creditNotes.map((c) => <a key={c.id} href={`/print/credit-note/${c.id}${t}`} className="mt-2 block font-semibold text-sky-700 hover:underline">Credit note {c.number}</a>)}</li>)}{o.payments.map((p) => <li key={p.id} className="num flex justify-between gap-3"><a href={`/print/receipt/${p.id}${t}`} className="text-sky-700 hover:underline">{p.refund ? 'Refund' : 'Receipt'}, {dateFmt(p.receivedAt)}</a><span>{inr2(p.amount)} {METHOD_LABEL[p.method]}</span></li>)}</ul></section>}
          <section className="card-pad text-sm"><h2 className="text-base">Need to change something?</h2><p className="mt-1.5 text-ink-soft">{open ? 'Message us before we start making it.' : 'Message us with the order number.'}</p><a href={help} target="_blank" rel="noreferrer" className="btn-secondary mt-3 w-full">WhatsApp us</a>{['COMPLETED', 'DISPATCHED'].includes(o.status) && o.items.some((i) => i.product?.active) && <form action={orderAgain} className="mt-2.5"><input type="hidden" name="token" value={o.token} /><SubmitButton className="btn-primary w-full" pendingText="Adding to cart…">Order this again</SubmitButton></form>}</section>
        </aside>
      </div>
    </div>
  );
}

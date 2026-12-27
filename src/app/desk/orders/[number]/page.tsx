import Link from 'next/link';
import { notFound } from 'next/navigation';
import { db } from '@/lib/db';
import { can, requireStaff, seesCost, type Role } from '@/lib/auth';
import { getPricing } from '@/lib/settings';
import { CAN_CANCEL, CHANNEL_LABEL, METHOD_LABEL, STAGE_LABEL, TERMS_LABEL, balanceOf, beforeProduction, isLate, neededToHandOver, nextStep, refundDueOf, statusText, stepIndex, type Claim } from '@/lib/orders';
import { fileUrl, prettySize } from '@/lib/files';
import { productImage } from '@/lib/images';
import { orderLink, orderMessage, waLink } from '@/lib/links';
import { margin, type Estimate, type ProductConfig, type Spec } from '@/lib/pricing';
import { sharpness } from '@/lib/frames';
import { ago, dateFmt, dateShort, dateTime, inr, inr2, isoDate, num } from '@/lib/format';
import { Badge, KV, Notice, PageHead } from '@/components/ui';
import ActionForm from '@/components/FormMessage';
import SubmitButton from '@/components/SubmitButton';
import OrderFileUpload from '@/components/OrderFileUpload';
import CopyLink from '@/components/CopyLink';
import Steps from '@/components/Steps';
import Act from '@/components/Act';
import FrameArt from '@/components/FrameArt';
import FrameFiles from '@/components/desk/FrameFiles';
import Icon from '@/components/desk/Icon';
import { MarginTag } from '@/components/desk/Builder';
import { COURIERS, Fold, MoneyForm } from '@/components/desk/OrderForms';
import {
  approveAction, cancelAction, cancelInvoiceAction, changesAction, claimAction, creditNoteAction, deliveredAction, finishJobsAction, handOverAction, makeInvoiceAction, noteAction, paymentAction, promiseAction, refundAction, sendProof,
} from '@/app/actions/desk-orders';

export async function generateMetadata({ params }: { params: { number: string } }) { return { title: params.number }; }

export default async function OrderPage({ params, searchParams }: { params: { number: string }; searchParams: { new?: string; changed?: string; err?: string } }) {
  const s = await requireStaff('orders'), role = s.role as Role;
  const o = await db.order.findUnique({ where: { number: params.number }, include: {
    customer: true, quote: { select: { number: true } }, payments: { orderBy: { receivedAt: 'asc' } }, invoices: { orderBy: { issuedAt: 'desc' } }, creditNotes: { orderBy: { issuedAt: 'desc' } }, proofs: { orderBy: { version: 'desc' }, include: { file: true } },
    files: { where: { kind: 'ARTWORK' }, orderBy: { createdAt: 'asc' } }, items: { orderBy: { sort: 'asc' }, include: { job: { include: { machine: true } }, artwork: { where: { kind: 'ARTWORK' } }, product: { include: { photos: { where: { kind: 'PRODUCT' }, orderBy: { sort: 'asc' }, take: 1, select: { id: true } } } } } },
  } });
  if (!o) notFound();
  const [ps, log] = await Promise.all([getPricing(), db.activity.findMany({ where: { entity: 'order', entityId: o.id }, orderBy: { createdAt: 'desc' }, take: 60 })]);
  const step = nextStep(o), st = statusText(o), bal = balanceOf(o), back = refundDueOf(o), inv = o.invoices.find((i) => !i.cancelled), money = seesCost(role), m = margin(num(o.subtotal) - num(o.discount), num(o.cost));
  const name = o.customer.company || o.customer.name, contact = o.shipName && o.channel === 'ONLINE' ? o.shipName : o.customer.name, phone = o.shipPhone || o.customer.phone, wa = waLink(phone, orderMessage(o, contact));
  const proof = o.proofs[0], claim = o.claim as Claim, boss = role === 'OWNER' || role === 'MANAGER', n = o.number, late = isLate(o), loose = o.files.filter((f) => !f.orderItemId);
  const wait = <a href={wa} target="_blank" rel="noreferrer" className="btn-secondary"><Icon name="whatsapp" />Message on WhatsApp</a>;

  const approvedAlready = (
    <ActionForm action={approveAction} className="grid items-end gap-3 sm:grid-cols-[1fr_auto]"><input type="hidden" name="number" value={n} />
      <label className="block text-sm"><span className="label">How did they approve?</span><select name="how" className="input"><option value="whatsapp">On WhatsApp</option><option value="phone">On the phone</option><option value="counter">In person</option><option value="print">They sent a print-ready file</option></select></label>
      <SubmitButton className="btn-secondary">Record approval</SubmitButton></ActionForm>
  );
  const next = {
    pay: <><div className="mb-4 flex flex-wrap gap-2">{wait}<CopyLink url={orderLink(o)} label="Copy payment link" className="btn-secondary" /></div><MoneyForm action={paymentAction} number={n} amount={step.amount || bal} button="Record payment" />{!o.artworkOkAt && <div className="mt-4"><Fold title="Send the proof before they pay"><ProofForm n={n} again={false} /></Fold></div>}</>,
    'check-payment': <div className="flex flex-wrap items-end gap-3"><ActionForm action={claimAction} className="flex flex-wrap items-end gap-3"><input type="hidden" name="number" value={n} /><input type="hidden" name="found" value="yes" />
      <label className="block text-sm"><span className="label">Amount in your account ₹</span><input name="amount" type="number" step="0.01" min="1" defaultValue={claim?.amount} className="input num w-44" /></label><label className="block text-sm"><span className="label">Came by</span><select name="method" className="input w-40"><option value="UPI">UPI</option><option value="BANK">Bank transfer</option></select></label><SubmitButton>Yes, it arrived</SubmitButton></ActionForm>
      <Act action={claimAction} fields={{ number: n, found: 'no' }} className="btn-secondary">Not found</Act></div>,
    proof: <>{!o.files.length && !o.items.some((i) => { const w = i.spec as { text1?: string; text2?: string } | null; return !!(w?.text1 || w?.text2); }) && <p className="mb-4 rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-800">The customer has not sent any artwork yet. They can add it on their order page.</p>}<ProofForm n={n} again={false} /><div className="mt-4 flex flex-wrap gap-2">{wait}</div><div className="mt-3"><Fold title="Artwork is already approved">{approvedAlready}</Fold></div></>,
    revise: <>{proof?.response && <blockquote className="mb-4 rounded-xl bg-rose-50 px-4 py-3 text-sm text-rose-700">{proof.response}</blockquote>}<ProofForm n={n} again /><div className="mt-3"><Fold title="They approved after all">{approvedAlready}</Fold></div></>,
    approval: <><div className="flex flex-wrap gap-2">{wait}{proof?.file && <a href={fileUrl(proof.file.id)} target="_blank" rel="noreferrer" className="btn-secondary">See the proof</a>}</div><div className="mt-4 grid gap-3 md:grid-cols-2"><Fold title="They approved it another way">{approvedAlready}</Fold><Fold title="They want changes"><ActionForm action={changesAction}><input type="hidden" name="number" value={n} /><label className="block text-sm"><span className="label">What should change?</span><textarea name="comment" required className="input min-h-[70px]" /></label><SubmitButton className="btn-secondary mt-3">Save</SubmitButton></ActionForm></Fold></div></>,
    produce: <><ul className="grid gap-2 sm:grid-cols-2">{o.items.filter((i) => i.job).map((i) => <li key={i.id} className="flex items-center justify-between gap-3 rounded-xl bg-white px-4 py-3 text-sm"><span className="min-w-0"><span className="block truncate font-semibold">{i.name}</span><span className="text-ink-soft">{i.job!.number}{i.job!.machine ? `, ${i.job!.machine.name}` : ''}</span></span><Badge tone={i.job!.stage === 'DONE' ? 'good' : 'info'}>{STAGE_LABEL[i.job!.stage]}</Badge></li>)}</ul>
      <div className="mt-4 flex flex-wrap gap-2">{can(role, 'production') && <Link href="/desk/production" className="btn-primary">Open the production board</Link>}{can(role, 'production') && <Link href={`/print/job/${n}`} className="btn-secondary">Print job tickets</Link>}{can(role, 'production') && <Act action={finishJobsAction} fields={{ number: n }} className="btn-ghost" confirm="Mark every job on this order as finished?">Mark it all finished</Act>}</div></>,
    collect: <><MoneyForm action={paymentAction} number={n} amount={step.amount || bal} button="Record payment" /><div className="mt-4 flex flex-wrap gap-2">{wait}</div>{boss && <div className="mt-3"><Fold title="Hand over now, collect later"><HandForm n={n} courier={o.fulfilment === 'COURIER'} later /></Fold></div>}</>,
    handover: <div className="flex flex-wrap gap-2"><HandForm n={n} courier={false} />{wait}</div>,
    dispatch: <HandForm n={n} courier />,
    deliver: <><p className="mb-4 text-sm">{o.courier}, tracking number <b className="num">{o.awb}</b></p><div className="flex flex-wrap gap-2"><Act action={deliveredAction} fields={{ number: n }}>It was delivered</Act>{wait}</div>{bal > 0.5 && <div className="mt-4"><Fold title={`Record a payment, ${inr2(bal)} due`}><MoneyForm action={paymentAction} number={n} amount={bal} button="Record payment" /></Fold></div>}</>,
    'collect-later': <><p className="mb-4 text-sm text-ink-soft">{inv ? `Due on ${dateFmt(inv.dueDate)}.` : ''}</p><MoneyForm action={paymentAction} number={n} amount={bal} button="Record payment" /><div className="mt-4">{wait}</div></>,
    refund: CAN_CANCEL.includes(role) ? <><MoneyForm action={refundAction} number={n} amount={back} button="Refund done" methods={[['UPI', 'UPI'], ['BANK', 'Bank transfer'], ['CASH', 'Cash'], ['RAZORPAY', 'Razorpay refund'], ['CHEQUE', 'Cheque']]} /><p className="mt-2 text-xs text-ink-faint">Send the money first, then record it here. For online payments, refund from the Razorpay dashboard.</p></> : <p className="text-sm text-ink-soft">The owner, a manager or accounts records refunds.</p>,
    done: <div className="flex flex-wrap gap-2"><Link href={`/desk/orders/new?again=${n}`} className="btn-secondary">Order the same again</Link>{inv && <Link href={`/print/invoice/${inv.id}`} className="btn-secondary">Print the invoice</Link>}</div>,
    cancelled: <p className="text-sm text-ink-soft">{o.cancelReason}</p>,
  }[step.key];
  const tone = { info: 'border-sky-300 bg-sky-50', warn: 'border-amber-300 bg-amber-50/70', bad: 'border-rose-300 bg-rose-50/60', good: 'border-leaf-300 bg-leaf-50', muted: 'border-line bg-white' }[step.tone];

  return (
    <>
      <PageHead back={{ href: '/desk/orders', label: 'Orders' }} title={<>{name} <span className="num font-normal text-ink-faint">{n}</span></>}
        sub={<>{CHANNEL_LABEL[o.channel]} order, {dateFmt(o.placedAt)}{o.quote ? <>, from quote <Link href={`/desk/quotes/${o.quote.number}`} className="underline">{o.quote.number}</Link></> : ''}{o.items.some((i) => i.job?.rush) ? ', urgent' : ''}</>}
        actions={<><span className="num text-2xl font-bold">{inr(o.total)}</span><Badge tone={st.tone}>{st.text}</Badge></>} />
      {searchParams.err && <div className="mb-4"><Notice tone="bad">{searchParams.err}</Notice></div>}
      {searchParams.new && <div className="mb-4"><Notice tone="good">Order {n} is saved. Send the customer their link so they can follow it, approve the proof and pay.</Notice></div>}
      {searchParams.changed && <div className="mb-4"><Notice tone="good">The changes are saved.</Notice></div>}

      <section className="card mb-5 p-5 sm:p-6"><Steps at={stepIndex(o)} cancelled={o.status === 'CANCELLED'} /></section>
      <section id="next" className={`mb-6 rounded-2xl border-2 p-5 sm:p-6 ${tone}`} aria-label="Next step">
        <p className="text-sm text-ink-soft">{step.who === 'us' ? 'Next step' : step.who === 'customer' ? 'Waiting for the customer' : 'Nothing to do'}{late ? <b className="text-rose-700">, late since {dateShort(o.dueDate)}</b> : ''}</p>
        <h2 className="mt-0.5 text-xl">{step.title}</h2><p className="mb-4 mt-1 text-sm text-ink-soft">{step.detail}</p><div key={step.key}>{next}</div>
      </section>

      <div className="grid items-start gap-6 lg:grid-cols-[1fr_340px]">
        <div className="space-y-6">
          <section className="card overflow-hidden">
            <div className="panel-head"><h2 className="text-lg">Items</h2>{beforeProduction(o.status) && !inv && <Link href={`/desk/orders/${n}/edit`} className="btn-secondary btn-sm">Change the order</Link>}</div>
            <ul className="divide-y divide-line">
              {o.items.map((i) => {
                const cfg = i.product?.config as unknown as ProductConfig | undefined, sp = i.spec as unknown as Spec | null, size = cfg?.frame && sp && sp.size !== 'custom' ? cfg.sizes[sp.size] : null, est = i.estimate as Estimate | null, im = margin(num(i.lineTotal), num(i.lineCost)), pic = i.product ? productImage(i.product.slug, i.product.photos[0]?.id) : null;
                const soft = size ? (sp!.photos || []).map((p) => sharpness(p, { w: sp!.orient === 'landscape' ? size.h : size.w, h: sp!.orient === 'landscape' ? size.w : size.h })).find((q) => q?.level === 'soft') : null;
                return (
                  <li key={i.id} className="flex gap-4 p-5">
                    <div className="hidden w-24 shrink-0 sm:block">{size && cfg?.frame ? <FrameArt cfg={cfg.frame} size={size} spec={sp!} material={sp!.material} src={fileUrl} id={`o${i.id}`} className="w-24" /> : pic ? /* eslint-disable-next-line @next/next/no-img-element */ <img src={pic.src} alt="" className="bg-studio aspect-square w-24 rounded-xl object-cover" /> : <span className="grid aspect-square w-24 place-items-center rounded-xl bg-paper text-ink-faint"><Icon name="orders" /></span>}</div>
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-start justify-between gap-x-4"><p className="font-semibold">{i.name}</p><p className="num font-semibold">{inr2(i.lineTotal)}</p></div>
                      <p className="text-sm text-ink-soft">{i.summary}</p>
                      <p className="num mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-sm">{i.qty.toLocaleString('en-IN')} × {inr2(i.unitPrice)}{money && num(i.lineCost) > 0 && <MarginTag pct={im.pct} ps={ps} />}{est?.sheets ? <span className="text-ink-faint">{est.sheets} sheet{est.sheets > 1 ? 's' : ''}</span> : null}{i.job && i.job.stage !== 'PREPRESS' && <Badge tone={i.job.stage === 'DONE' ? 'good' : 'info'}>{STAGE_LABEL[i.job.stage]}</Badge>}</p>
                      {i.note && <p className="mt-2 rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-800">{i.note}</p>}
                      {soft && <p className="mt-2 rounded-lg bg-rose-50 px-3 py-2 text-sm text-rose-700">A photo is small for this size (about {soft.dpi} dpi). Ask for a larger one before printing.</p>}
                      {!!i.artwork.length && <ul className="mt-2 flex flex-wrap gap-2">{i.artwork.map((f) => <li key={f.id}><a href={fileUrl(f.id)} target="_blank" rel="noreferrer" className="chip max-w-[230px] py-1 text-xs"><span className="truncate">{f.name}</span><span className="shrink-0 text-ink-faint">{prettySize(f.size)}</span></a></li>)}</ul>}
                      {size && cfg?.frame && <FrameFiles cfg={cfg.frame} size={size} spec={sp!} qty={i.qty} name={i.job?.number || n} />}
                    </div>
                  </li>
                );
              })}
            </ul>
            <div className="flex flex-wrap items-center gap-2 border-t border-line px-5 py-3.5"><OrderFileUpload order={n} label="Add a file" />{loose.map((f) => <a key={f.id} href={fileUrl(f.id)} target="_blank" rel="noreferrer" className="chip max-w-[230px] py-1 text-xs"><span className="truncate">{f.name}</span></a>)}</div>
          </section>

          {o.proofs.length > 0 && (
            <section className="card overflow-hidden"><div className="panel-head"><h2 className="text-lg">Proofs</h2></div>
              <ul className="divide-y divide-line">{o.proofs.map((p) => <li key={p.id} className="flex flex-wrap items-start justify-between gap-3 px-5 py-3.5 text-sm"><div className="min-w-0"><p className="font-semibold">Proof {p.version}{p.file && <a href={fileUrl(p.file.id)} target="_blank" rel="noreferrer" className="ml-3 font-semibold text-sky-700 underline">Open</a>}</p>{p.note && <p className="text-ink-soft">{p.note}</p>}{p.response && <p className="mt-1">“{p.response}”</p>}</div><div className="text-right"><Badge tone={p.status === 'APPROVED' ? 'good' : p.status === 'CHANGES' ? 'bad' : 'info'}>{p.status === 'APPROVED' ? 'Approved' : p.status === 'CHANGES' ? 'Changes asked' : 'With customer'}</Badge><p className="mt-1 text-xs text-ink-faint">{dateTime(p.respondedAt || p.createdAt)}</p></div></li>)}</ul></section>
          )}
          <Fold title={`History (${log.length})`}><ul className="space-y-2.5 text-sm">{log.map((a) => <li key={a.id} className="flex justify-between gap-4"><span className="min-w-0"><b className="font-semibold capitalize">{a.action}</b>{a.detail && <span className="text-ink-soft">: {a.detail}</span>}</span><span className="shrink-0 text-right text-xs text-ink-faint">{a.userName === 'System' ? 'Customer or system' : a.userName}<br />{ago(a.createdAt)}</span></li>)}</ul></Fold>
        </div>

        <div className="space-y-6">
          <section className="card p-5">
            <h2 className="text-lg">Money</h2>
            <dl className="num mt-3 space-y-1.5 text-sm">
              {[['Items', o.subtotal], ...(num(o.discount) ? [['Discount', -num(o.discount)]] : []), ...(num(o.shipping) ? [['Courier', o.shipping]] : []), ['GST', num(o.cgst) + num(o.sgst) + num(o.igst)], ...(num(o.roundOff) ? [['Round off', o.roundOff]] : [])].map(([k, v]) => <div key={String(k)} className="flex justify-between text-ink-soft"><dt>{String(k)}</dt><dd>{inr2(v)}</dd></div>)}
              <div className="flex justify-between border-t border-line pt-1.5 font-semibold"><dt>Total</dt><dd>{inr2(o.total)}</dd></div>
              {num(o.credited) > 0 && <div className="flex justify-between text-ink-soft"><dt>Credit notes</dt><dd>{inr2(-num(o.credited))}</dd></div>}
              <div className="flex justify-between text-ink-soft"><dt>Received</dt><dd>{inr2(o.amountPaid)}</dd></div>
              {back > 0 ? <div className="flex justify-between font-semibold text-rose-700"><dt>To refund</dt><dd>{inr2(back)}</dd></div> : <div className={`flex justify-between font-semibold ${bal > 0.5 ? 'text-amber-800' : 'text-leaf-700'}`}><dt>{bal > 0.5 ? 'Balance' : o.status === 'CANCELLED' ? 'Nothing due' : 'Fully paid'}</dt><dd>{bal > 0.5 ? inr2(bal) : ''}</dd></div>}
            </dl>
            <p className="mt-3 text-sm text-ink-soft">{TERMS_LABEL[o.terms]}</p>
            {o.payments.length > 0 && <ul className="mt-3 space-y-1.5 border-t border-line pt-3 text-sm">{o.payments.map((p) => <li key={p.id} className="flex justify-between gap-3"><span className="min-w-0"><Link href={`/print/receipt/${p.id}`} className="font-medium hover:text-sky-700 hover:underline">{p.refund ? 'Refund, ' : ''}{METHOD_LABEL[p.method]}</Link><span className="block truncate text-xs text-ink-faint">{dateShort(p.receivedAt)}{p.reference ? `, ${p.reference}` : ''}</span></span><span className="num">{inr2(p.amount)}</span></li>)}</ul>}
            <div className="mt-4 space-y-2">
              {inv ? <Link href={`/print/invoice/${inv.id}`} className="btn-secondary w-full">Invoice {inv.number}</Link> : o.status !== 'CANCELLED' && <form action={makeInvoiceAction}><input type="hidden" name="number" value={n} /><SubmitButton className="btn-secondary w-full" pendingText="Making…">Make the invoice now</SubmitButton></form>}
              {!inv && o.status !== 'CANCELLED' && <p className="text-xs text-ink-faint">Otherwise it is made by itself at hand-over.</p>}
              {o.creditNotes.map((c) => <Link key={c.id} href={`/print/credit-note/${c.id}`} className="btn-secondary w-full">Credit note {c.number}</Link>)}
              {bal > 0.5 && !['pay', 'collect', 'collect-later', 'check-payment', 'deliver'].includes(step.key) && <Fold title="Record a payment"><ActionForm action={paymentAction} className="space-y-3"><input type="hidden" name="number" value={n} /><label className="block text-sm"><span className="label">Amount ₹</span><input name="amount" type="number" step="0.01" defaultValue={bal} className="input num" /></label><label className="block text-sm"><span className="label">Paid by</span><select name="method" className="input">{[['UPI', 'UPI'], ['CASH', 'Cash'], ['CARD', 'Card'], ['BANK', 'Bank transfer'], ['CHEQUE', 'Cheque']].map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select></label><label className="block text-sm"><span className="label">Reference</span><input name="reference" className="input" /></label><SubmitButton className="btn-primary w-full">Record payment</SubmitButton></ActionForm></Fold>}
            </div>
            {money && num(o.cost) > 0 && <div className="mt-4 flex items-center justify-between rounded-xl bg-paper px-3.5 py-3 text-sm"><span>Your margin <b className="num">{inr(m.amount)}</b></span><MarginTag pct={m.pct} ps={ps} /></div>}
          </section>

          <section className="card p-5 text-sm">
            <h2 className="mb-3 text-lg">{o.fulfilment === 'COURIER' ? 'Send to' : 'Pickup from the studio'}</h2>
            <p className="font-semibold">{o.shipName || name}</p>
            {o.fulfilment === 'COURIER' && <p className="text-ink-soft">{[o.shipLine1, o.shipLine2, o.shipCity, o.shipState, o.shipPincode].filter(Boolean).join(', ')}</p>}
            <p className="num mt-1"><a href={`tel:${phone}`} className="font-semibold text-sky-700">{phone}</a></p>
            {can(role, 'customers') && <Link href={`/desk/customers/${o.customer.code}`} className="mt-2 inline-block font-semibold text-sky-700 hover:underline">Open customer</Link>}
            {o.courier && <div className="mt-3 border-t border-line pt-3"><KV rows={[['Courier', o.courier], ['Tracking', <b key="a" className="num">{o.awb}</b>]]} /></div>}
            <div className="mt-4 flex flex-wrap gap-2 border-t border-line pt-4"><CopyLink url={orderLink(o)} label="Copy the customer’s link" /><a href={`/o/${o.token}`} target="_blank" rel="noreferrer" className="btn-ghost btn-sm">See what they see</a></div>
          </section>

          <section className="card space-y-4 p-5 text-sm">
            <h2 className="text-lg">Date and notes</h2>
            {o.notes && <p className="rounded-lg bg-paper px-3 py-2">{o.channel === 'ONLINE' ? 'From the customer: ' : ''}{o.notes}</p>}
            {!['COMPLETED', 'CANCELLED', 'DISPATCHED'].includes(o.status) && <ActionForm action={promiseAction}><input type="hidden" name="number" value={n} /><label className="block"><span className="label">{o.dueFixed ? 'Promised for' : 'Ready by'}</span><span className="flex gap-2"><input type="date" name="date" className="input" defaultValue={o.dueDate ? isoDate(o.dueDate) : ''} /><SubmitButton className="btn-secondary">Save</SubmitButton></span></label>{!o.dueDate && <p className="hint">Worked out by itself when printing starts.</p>}</ActionForm>}
            <ActionForm action={noteAction}><input type="hidden" name="number" value={n} /><label className="block"><span className="label">Team note</span><textarea name="internalNotes" defaultValue={o.internalNotes || ''} className="input min-h-[64px]" placeholder="Only staff see this" /></label><SubmitButton className="btn-secondary btn-sm mt-2">Save note</SubmitButton></ActionForm>
          </section>

          {(CAN_CANCEL.includes(role)) && o.status !== 'CANCELLED' && (
            <Fold title="Cancel, return or correct">
              {!o.handedAt ? (
                <ActionForm action={cancelAction} className="space-y-3"><input type="hidden" name="number" value={n} />
                  <label className="block text-sm"><span className="label">Why is it cancelled?</span><input name="reason" required className="input" placeholder="Customer changed their mind" /></label>
                  {o.items.some((i) => i.job?.materialsIssued) && <label className="block text-sm"><span className="label">Material already taken</span><select name="returnStock" className="input"><option value="no">Used, keep it out of stock</option><option value="yes">Unused, put it back in stock</option></select></label>}
                  <SubmitButton className="btn-danger w-full" confirm={`Cancel order ${n}?`}>Cancel this order</SubmitButton>{num(o.amountPaid) > 0 && <p className="text-xs text-ink-faint">{inr2(o.amountPaid)} was paid. It will show as a refund to make.</p>}</ActionForm>
              ) : inv && can(role, 'accounts') ? (
                <ActionForm action={creditNoteAction} className="space-y-3"><input type="hidden" name="number" value={n} />
                  <p className="text-sm text-ink-soft">The goods have left, so a return or a price correction needs a GST credit note.</p>
                  <label className="block text-sm"><span className="label">Reason</span><select name="reason" className="input"><option>Goods returned</option><option>Short or damaged</option><option>Price corrected</option><option>Order cancelled after delivery</option></select></label>
                  <label className="block text-sm"><span className="label">Amount with GST ₹</span><input name="amount" type="number" min="1" step="1" required className="input num" placeholder={String(num(inv.total) - num(o.credited))} /></label>
                  <SubmitButton className="btn-secondary w-full">Make credit note</SubmitButton></ActionForm>
              ) : <p className="text-sm text-ink-soft">Ask accounts to make a credit note for a return.</p>}
              {inv && !o.handedAt && can(role, 'accounts') && <ActionForm action={cancelInvoiceAction} className="mt-4 border-t border-line pt-4"><input type="hidden" name="number" value={n} /><p className="mb-2 text-sm text-ink-soft">To change the items, cancel the invoice first.</p><SubmitButton className="btn-secondary w-full" confirm={`Cancel invoice ${inv.number}?`}>Cancel invoice {inv.number}</SubmitButton></ActionForm>}
            </Fold>
          )}
          {neededToHandOver(o) > 0 && o.status === 'IN_PRODUCTION' && <p className="px-1 text-xs text-ink-faint">{inr2(neededToHandOver(o))} is still due before this order can leave.</p>}
        </div>
      </div>
    </>
  );
}

const ProofForm = ({ n, again }: { n: string; again: boolean }) => (
  <ActionForm action={sendProof} className="grid items-end gap-3 sm:grid-cols-[1.2fr_1.5fr_auto]"><input type="hidden" name="number" value={n} />
    <label className="block text-sm"><span className="label">Proof file</span><input type="file" name="file" required accept=".pdf,.png,.jpg,.jpeg,.webp,.svg" className="input py-2 file:mr-3 file:rounded-md file:border-0 file:bg-mist file:px-3 file:py-1 file:text-sm file:font-semibold" /></label>
    <label className="block text-sm"><span className="label">Note to the customer <span className="font-normal text-ink-faint">(optional)</span></span><input name="note" className="input" placeholder="Please check the spelling and colours" /></label>
    <SubmitButton pendingText="Sending…">{again ? 'Send corrected proof' : 'Send proof'}</SubmitButton></ActionForm>
);
const HandForm = ({ n, courier, later = false }: { n: string; courier: boolean; later?: boolean }) => (
  <ActionForm action={handOverAction} className="flex flex-wrap items-end gap-3"><input type="hidden" name="number" value={n} />
    {courier && <><label className="block text-sm"><span className="label">Courier</span><select name="courier" className="input w-52">{COURIERS.map((c) => <option key={c}>{c}</option>)}</select></label><label className="block text-sm"><span className="label">Tracking number</span><input name="awb" required className="input w-52" /></label></>}
    {later && <label className="block text-sm"><span className="label">Collect the balance within</span><select name="laterDays" className="input w-40"><option value="3">3 days</option><option value="7">7 days</option><option value="15">15 days</option><option value="30">30 days</option></select></label>}
    <SubmitButton className={later ? 'btn-secondary' : 'btn-primary'}>{courier ? 'Sent by courier' : 'Handed over'}</SubmitButton></ActionForm>
);

import { notFound } from 'next/navigation';
import { db } from '@/lib/db';
import { requireStaff } from '@/lib/auth';
import { FULFIL_LABEL, STAGE_LABEL, routeOf } from '@/lib/flow';
import { dateFmt, dateTime, qtyFmt, units } from '@/lib/format';
import { fileUrl } from '@/lib/files';
import { wordsOf, type Estimate, type ProductConfig, type Spec } from '@/lib/pricing';
import { frameLayout } from '@/lib/frames';
import { siteUrl } from '@/lib/links';
import { Desk, Qr } from '@/components/Paper';
import FrameArt from '@/components/FrameArt';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'Job tickets', robots: { index: false } };
export default async function JobTickets({ params }: { params: { number: string } }) {
  await requireStaff('production');
  const o = await db.order.findUnique({ where: { number: params.number }, include: { customer: true, items: { orderBy: { sort: 'asc' }, include: { product: true, artwork: { where: { kind: 'ARTWORK' } }, job: { include: { machine: true } } } }, proofs: { where: { status: 'APPROVED' }, orderBy: { version: 'desc' }, take: 1, include: { file: true } }, files: { where: { kind: 'ARTWORK', orderItemId: null } } } });
  if (!o) notFound();
  const mats = await db.material.findMany({ select: { code: true, name: true, uom: true } }), mat = (c: string) => mats.find((m) => m.code === c), proof = o.proofs[0];
  const Row = ({ k, children }: { k: string; children: React.ReactNode }) => <tr className="border-b border-line align-top"><th className="w-36 py-2 pr-4 text-left font-semibold text-ink-soft">{k}</th><td className="py-2">{children}</td></tr>;
  return (
    <Desk back={{ href: `/desk/orders/${o.number}`, label: `Back to ${o.number}` }} button="Print tickets">
      {o.items.map((it) => {
        const j = it.job; if (!j) return null;
        const est = (it.estimate || {}) as Estimate, cfg = it.product?.config as unknown as ProductConfig | undefined, sp = it.spec as unknown as Spec | null, size = cfg?.frame && sp && sp.size !== 'custom' ? cfg.sizes[sp.size] : null, lay = size ? frameLayout(cfg!.frame!, size, sp!) : null;
        return (
          <article key={it.id} className="print-sheet mx-auto mb-6 max-w-[210mm] break-after-page bg-white p-6 text-[14px] shadow-card sm:p-9 print:mb-0 print:p-0">
            <header className="flex items-start justify-between gap-4 border-b-2 border-ink pb-4"><div><h1 className="num text-4xl font-bold">{j.number}</h1><p className="num mt-1 text-ink-soft">Order {o.number}, {o.customer.company || o.customer.name}</p></div><div className="flex items-start gap-4"><div className="text-right">{j.rush && <p className="mb-1 inline-block bg-ink px-3 py-1 text-base font-bold text-white">URGENT</p>}<p className="text-ink-soft">Ready by</p><p className="text-xl font-bold">{j.dueDate ? dateFmt(j.dueDate) : 'Not set'}</p></div><Qr value={`${siteUrl()}/desk/orders/${o.number}`} label="Open this order in the Desk" className="h-20 w-20" /></div></header>
            <div className="mt-5 grid grid-cols-[1fr_230px] gap-6">
              <div><p className="text-2xl font-bold">{(j.reprintQty || it.qty).toLocaleString('en-IN')} {it.name}</p>{j.reprintQty > 0 && <p className="mt-1 font-semibold">Making again, {j.reprintQty} of {it.qty}</p>}
                <table className="mt-3 w-full"><tbody><Row k="Details">{it.summary}</Row>{!lay && sp && cfg?.text && wordsOf(sp) && <Row k="Words"><b className="text-lg">{wordsOf(sp)}</b></Row>}{it.note && <Row k="Note"><b>{it.note}</b></Row>}
                  {lay && <><Row k="Frame size">{lay.outer.w} × {lay.outer.h} mm outside</Row><Row k="Photo">{lay.photo.w} × {lay.photo.h} mm{lay.n > 1 ? `, ${lay.n} photos` : ''}, print with 3 mm extra on each side</Row>{lay.text && <Row k="Engrave"><b className="text-lg">{lay.text.lines.join(' / ')}</b></Row>}</>}
                  {!!est.sheets && (routeOf(it.estimate).includes('PRINT') ? <Row k="Print">{est.sheets} SRA3 sheet{est.sheets > 1 ? 's' : ''}{est.ups && !lay ? `, ${est.ups} on each` : ''}{est.white ? ', with white' : ''}. Test and spare sheets are included.</Row> : <Row k="Cut from">{est.sheets} sheet{est.sheets > 1 ? 's' : ''}{est.sheet ? ` of ${est.sheet.w} × ${est.sheet.h} mm` : ''}{est.ups ? `, up to ${est.ups} on each` : ''}</Row>)}{!!est.minutes && <Row k="Laser">About {Math.ceil(est.minutes)} minutes</Row>}<Row k="Goes by">{FULFIL_LABEL[o.fulfilment]}{o.fulfilment === 'COURIER' ? `, ${[o.shipCity, o.shipPincode].filter(Boolean).join(' ')}` : ''}</Row></tbody></table></div>
              <div>{size && cfg?.frame ? <FrameArt cfg={cfg.frame} size={size} spec={sp!} material={sp!.material} src={fileUrl} id={`t${it.id}`} className="w-full" /> : proof?.file && /^image\//.test(proof.file.mime) ? <><p className="mb-1 text-xs text-ink-faint">Approved proof {proof.version}</p>{/* eslint-disable-next-line @next/next/no-img-element */}<img src={fileUrl(proof.file.id)} alt="Approved proof" className="w-full border border-line" /></> : null}</div>
            </div>
            <div className="mt-6 grid grid-cols-2 gap-8"><div><p className="mb-2 font-bold">Steps</p><ol className="space-y-3">{routeOf(it.estimate).filter((x) => x !== 'PREPRESS').map((x) => <li key={x} className="flex items-center gap-3"><span className="h-5 w-5 shrink-0 border-2 border-ink" /><span className="w-16 font-semibold">{STAGE_LABEL[x]}</span><span className="flex-1 border-b border-ink-faint pt-4" /></li>)}</ol></div><div><p className="mb-2 font-bold">Take from stock</p><ul>{(est.materials || []).map((m) => <li key={m.code} className="num flex justify-between gap-3 border-b border-line py-1.5"><span>{mat(m.code)?.name || m.code}</span><b>{qtyFmt(m.qty, m.qty < 0.1 ? 3 : 2)} {units(m.qty, mat(m.code)?.uom)}</b></li>)}</ul></div></div>
            {(it.artwork.length > 0 || o.files.length > 0 || o.notes || o.internalNotes) && <div className="mt-6 grid grid-cols-2 gap-8 text-[13px]"><div>{(it.artwork.length > 0 || o.files.length > 0) && <><p className="font-bold">Files</p>{[...it.artwork, ...o.files].map((f) => <p key={f.id} className="truncate">{f.name}</p>)}</>}</div><div>{o.notes && <><p className="font-bold">From the customer</p><p>{o.notes}</p></>}{o.internalNotes && <><p className="mt-2 font-bold">Team note</p><p>{o.internalNotes}</p></>}</div></div>}
            <p className="mt-6 text-[11px] text-ink-faint">Printed {dateTime(new Date())}</p>
          </article>
        );
      })}
    </Desk>
  );
}

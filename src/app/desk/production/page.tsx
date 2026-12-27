import Link from 'next/link';
import { db } from '@/lib/db';
import { can, requireStaff, type Role } from '@/lib/auth';
import { custName } from '@/lib/desk';
import { STAGE_LABEL, isLate, nextStage, routeOf } from '@/lib/flow';
import { roleFor } from '@/lib/orders';
import type { Estimate, ProductConfig, Spec } from '@/lib/pricing';
import { productImage } from '@/lib/images';
import { fileUrl } from '@/lib/files';
import { dateShort, daysUntil } from '@/lib/format';
import { Badge, Notice, PageHead } from '@/components/ui';
import ActionForm from '@/components/FormMessage';
import SubmitButton from '@/components/SubmitButton';
import Act from '@/components/Act';
import FrameArt from '@/components/FrameArt';
import FilterSelect from '@/components/desk/FilterSelect';
import { backJob, moveJob, redoJob, setJobMachine, toggleRush } from '@/app/actions/desk-orders';
import type { JobStage } from '@/generated/prisma/client';

export const metadata = { title: 'Production' };
const STAGES: JobStage[] = ['PRINT', 'CUT', 'FINISH', 'PACK'];
const DONE_WORD: Record<string, string> = { PRINT: 'Printed', CUT: 'Cut', FINISH: 'Finished', PACK: 'Packed' };

export default async function Production({ searchParams }: { searchParams: { stage?: string; machine?: string } }) {
  const s = await requireStaff('production'), role = s.role as Role, only = STAGES.find((x) => x === searchParams.stage), mac = searchParams.machine || '';
  const [all, machines, coming] = await Promise.all([
    db.job.findMany({ where: { stage: { notIn: ['PREPRESS', 'DONE'] }, orderItem: { order: { status: 'IN_PRODUCTION' } } }, include: { machine: true, orderItem: { include: { product: { include: { photos: { where: { kind: 'PRODUCT' }, orderBy: { sort: 'asc' }, take: 1, select: { id: true } } } }, order: { include: { customer: true } } } } }, orderBy: [{ rush: 'desc' }, { dueDate: 'asc' }, { createdAt: 'asc' }] }),
    db.machine.findMany({ where: { status: { not: 'RETIRED' } }, orderBy: { name: 'asc' } }),
    db.job.count({ where: { stage: 'PREPRESS', orderItem: { order: { status: { in: ['PLACED', 'PROOF_SENT', 'CHANGES_REQUESTED', 'APPROVED'] } } } } }),
  ]);
  const jobs = mac ? all.filter((j) => j.machineId === mac) : all, down = machines.filter((m) => m.status === 'MAINTENANCE'), show = only ? [only] : STAGES;
  return (
    <>
      <PageHead title="Production" sub={`${all.length} job${all.length === 1 ? '' : 's'} on the board. ${coming ? `${coming} more waiting for the customer or a proof.` : ''}`} />
      {down.map((m) => <div key={m.id} className="mb-4"><Notice tone="warn"><b>{m.name}</b> is under repair. New jobs go to another machine of the same kind, if there is one.</Notice></div>)}
      <form className="mb-5 grid gap-3 sm:flex"><FilterSelect name="stage" value={only || ''} options={[['', 'All stages'], ...STAGES.map((x) => [x, `${STAGE_LABEL[x]} (${all.filter((j) => j.stage === x).length})`] as const)]} label="Stage" className="sm:w-52" /><FilterSelect name="machine" value={mac} options={[['', 'All machines'], ...machines.map((m) => [m.id, m.name] as const)]} label="Machine" className="sm:w-64" /></form>
      <div className={`grid items-start gap-4 ${only ? 'md:grid-cols-2 xl:grid-cols-3' : 'md:grid-cols-2 xl:grid-cols-4'}`}>
        {show.map((st) => {
          const list = jobs.filter((j) => j.stage === st);
          const cards = list.map((j) => {
            const i = j.orderItem, o = i.order, est = i.estimate as Estimate | null, late = isLate({ status: o.status, dueDate: j.dueDate }), left = j.dueDate ? daysUntil(j.dueDate) : null, after = nextStage(routeOf(i.estimate), j.stage), need = roleFor(j.stage, est?.cut);
            const cfg = i.product?.config as unknown as ProductConfig | undefined, sp = i.spec as unknown as Spec | null, size = cfg?.frame && sp && sp.size !== 'custom' ? cfg.sizes[sp.size] : null, pic = i.product ? productImage(i.product.slug, i.product.photos[0]?.id) : null, same = machines.filter((m) => m.role === need || m.id === j.machineId);
            return (
              <article key={j.id} className={`card p-4 ${late ? 'border-rose-300' : j.rush ? 'border-amber-300' : ''}`}>
                <div className="flex gap-3">
                  {size && cfg?.frame ? <FrameArt cfg={cfg.frame} size={size} spec={sp!} material={sp!.material} src={fileUrl} id={`p${j.id}`} className="h-16 w-14 shrink-0" /> : pic ? /* eslint-disable-next-line @next/next/no-img-element */ <img src={pic.src} alt="" className="bg-studio h-14 w-14 shrink-0 rounded-lg object-cover" /> : null}
                  <div className="min-w-0 flex-1"><div className="flex items-start justify-between gap-2"><p className="font-semibold leading-snug">{i.name}</p>{(late || j.rush) && <Badge tone={late ? 'bad' : 'warn'}>{late ? 'Late' : 'Urgent'}</Badge>}</div>
                    <p className="truncate text-sm text-ink-soft">{custName(o.customer)}</p></div>
                </div>
                <p className="num mt-2.5 text-sm"><b>{(j.reprintQty || i.qty).toLocaleString('en-IN')} {(j.reprintQty || i.qty) === 1 ? 'piece' : 'pieces'}</b>{est?.sheets && !j.reprintQty ? `, ${est.sheets} sheet${est.sheets > 1 ? 's' : ''}` : ''}{est?.minutes && st === 'CUT' ? `, ${Math.ceil(est.minutes)} min laser` : ''}</p>
                {j.reprintQty > 0 && <p className="mt-1 rounded-md bg-amber-50 px-2 py-1 text-xs text-amber-800">Making {j.reprintQty} of {i.qty} again</p>}
                <p className="mt-0.5 text-sm text-ink-soft">{i.summary}</p>{i.note && <p className="mt-1.5 rounded-md bg-amber-50 px-2 py-1 text-xs text-amber-800">{i.note}</p>}
                <p className="mt-2 text-xs text-ink-faint">{j.machine?.name || (st === 'PACK' ? 'Packing table' : 'No working machine for this')}{left !== null && `. ${late ? `Was due ${dateShort(j.dueDate)}` : left === 0 ? 'Due today' : left === 1 ? 'Due tomorrow' : `Due ${dateShort(j.dueDate)}`}`}</p>
                <div className="mt-3 flex items-center gap-2"><Act action={moveJob} fields={{ jobId: j.id }} className="btn-primary btn-sm">{DONE_WORD[st]}{after !== 'DONE' ? `, to ${STAGE_LABEL[after].toLowerCase()}` : ''}</Act><Link href={`/print/job/${o.number}`} className="btn-ghost btn-sm">Ticket</Link></div>
                <details className="fold mt-2 text-sm"><summary className="cursor-pointer list-none text-xs font-semibold text-ink-soft hover:text-ink">More</summary>
                  <div className="mt-3 space-y-3 border-t border-line pt-3">
                    {can(role, 'orders') && <Link href={`/desk/orders/${o.number}`} className="block font-semibold text-sky-700 hover:underline">Open order {o.number}</Link>}
                    {same.length > 1 && <ActionForm action={setJobMachine}><input type="hidden" name="jobId" value={j.id} /><FilterSelect name="machineId" value={j.machineId || ''} options={[['', 'No machine'], ...same.map((m) => [m.id, m.name] as const)]} label="Machine" /></ActionForm>}
                    <div className="flex flex-wrap gap-2"><Act action={backJob} fields={{ jobId: j.id }} className="btn-secondary btn-sm">Undo last step</Act><Act action={toggleRush} fields={{ jobId: j.id }} className="btn-secondary btn-sm">{j.rush ? 'Not urgent' : 'Mark urgent'}</Act></div>
                    <ActionForm action={redoJob} className="space-y-2"><input type="hidden" name="jobId" value={j.id} /><p className="font-semibold">Something went wrong? Make pieces again</p><div className="grid grid-cols-[90px_1fr] gap-2"><input name="qty" type="number" min={1} max={i.qty} required className="input py-2" placeholder="How many" aria-label="How many to make again" /><select name="reason" className="input py-2" aria-label="What went wrong"><option>Misprint</option><option>Cut wrong</option><option>Damaged</option><option>Colour is off</option><option>Short count</option></select></div><SubmitButton className="btn-secondary btn-sm">Make again</SubmitButton></ActionForm>
                  </div></details>
              </article>
            );
          });
          return only ? cards : <section key={st} aria-label={STAGE_LABEL[st]} className="space-y-3"><h2 className="flex items-center gap-2 text-lg">{STAGE_LABEL[st]}<span className="num text-base font-normal text-ink-faint">{list.length}</span></h2>{cards.length ? cards : <p className="rounded-2xl border border-dashed border-line-strong px-4 py-8 text-center text-sm text-ink-faint">Nothing to {STAGE_LABEL[st].toLowerCase()}</p>}</section>;
        })}
      </div>
    </>
  );
}

import { units } from '@/lib/format';
import { requireStaff } from '@/lib/auth';
import { stockNeeds } from '@/lib/stock';
import { PageHead } from '@/components/ui';
import ActionForm from '@/components/FormMessage';
import SubmitButton from '@/components/SubmitButton';
import { saveCount } from '@/app/actions/desk-admin';

export const metadata = { title: 'Count the shelf' };
const CATS = [['MEDIA', 'Paper and sticker sheets'], ['BLANK', 'Pouches'], ['LASER', 'Laser sheets'], ['FILM', 'Lamination film'], ['TONER', 'Toner'], ['CONSUMABLE', 'Fittings and small parts'], ['PACKING', 'Packing']];

export default async function Count() {
  await requireStaff('stock');
  const rows = await stockNeeds();
  return (
    <>
      <PageHead back={{ href: '/desk/stock', label: 'Stock' }} title="Count the shelf" sub="Type what is really there. Leave anything you did not count empty. Part sheets and part rolls can be decimals, like 2.5." />
      <ActionForm action={saveCount}>
        <div className="grid items-start gap-5 lg:grid-cols-2">
          {CATS.map(([k, title]) => { const list = rows.filter((m) => m.category === k); return list.length ? <section key={k} className="card overflow-hidden"><h2 className="px-5 pb-2 pt-4 text-lg">{title}</h2><ul className="divide-y divide-line">{list.map((m) => <li key={m.id}><label className="flex items-center justify-between gap-4 px-5 py-2.5 text-sm"><span className="min-w-0"><span className="block truncate font-medium">{m.name}</span><span className="num text-xs text-ink-faint">The app says {m.onHand.toLocaleString('en-IN', { maximumFractionDigits: 2 })} {units(m.onHand, m.uom)}</span></span><span className="flex shrink-0 items-center gap-2"><input name={`n_${m.id}`} type="number" step="0.01" min="0" inputMode="decimal" className="input num w-28 py-2 text-right" aria-label={`Counted ${m.name}`} /><span className="w-14 text-xs text-ink-faint">{m.uom}</span></span></label></li>)}</ul></section> : null; })}
        </div>
        <div className="sticky bottom-16 z-10 mt-5 lg:bottom-4"><SubmitButton className="btn-primary btn-lg w-full shadow-lift sm:w-auto" pendingText="Saving the count…">Save the count</SubmitButton></div>
      </ActionForm>
    </>
  );
}

import Link from 'next/link';
import SubmitButton from '@/components/SubmitButton';
import CartQty from '@/components/site/CartQty';
import LinePicture from '@/components/site/LinePicture';
import { getCart, readCartToken } from '@/lib/cart';
import { removeCartLine } from '@/app/actions/shop';
import { computeTax } from '@/lib/gst';
import { inr, inr2 } from '@/lib/format';
import { getShipping } from '@/lib/settings';
import { photosAdded } from '@/lib/frames';
import type { ProductConfig, Spec } from '@/lib/pricing';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'Your cart', robots: { index: false } };

export default async function Cart() {
  const [lines, ship] = await Promise.all([getCart(readCartToken()), getShipping()]);
  if (!lines.length) return <div className="wrap max-w-xl py-24 text-center"><h1 className="text-[2rem]">Your cart is empty</h1><p className="mt-2 text-ink-soft">Start with a photo frame, or price labels and boxes for your business.</p><div className="mt-7 flex flex-wrap justify-center gap-3"><Link href="/shop/photo-frames" className="btn-primary btn-lg">Photo frames</Link><Link href="/shop" className="btn-secondary btn-lg">All products</Link></div></div>;
  const ok = lines.flatMap((l) => (l.priced.ok ? [{ amount: l.priced.total, gstRate: l.product.gstRate }] : [])), sub = ok.reduce((a, l) => a + l.amount, 0), tax = computeTax(ok, 0, 0, '33'), bad = ok.length !== lines.length, left = ship.freeAbove - sub;
  return (
    <div className="wrap py-8 lg:py-12">
      <h1 className="text-[2rem]">Your cart</h1>
      <div className="mt-6 grid items-start gap-8 lg:grid-cols-[1fr_360px]">
        <ul className="divide-y divide-line border-y border-line">
          {lines.map((l) => {
            const spec = l.spec as unknown as Spec, cfg = l.product.config as unknown as ProductConfig, r = l.priced, n = r.ok ? r.frame?.n || 0 : 0, own = n > 0 && photosAdded(spec, n) === n;
            return (
              <li key={l.id} className="flex gap-4 py-5">
                <LinePicture product={l.product} spec={spec} id={l.id} files={l.files} className="h-24 w-24 sm:h-32 sm:w-32" />
                <div className="min-w-0 flex-1">
                  <div className="flex items-start justify-between gap-3"><h2 className="text-[17px]"><Link href={`/p/${l.product.slug}?line=${l.id}`} className="hover:text-sky-700">{l.product.name}</Link></h2><p className="num shrink-0 text-lg font-bold">{r.ok ? inr(r.total * (1 + l.product.gstRate / 100)) : ''}</p></div>
                  {r.ok ? <p className="mt-1 text-sm text-ink-soft">{r.summary}</p> : <p className="mt-1 text-sm font-semibold text-rose-700">{r.error}. Change it to continue.</p>}
                  {!own && (l.files.length ? <p className="mt-1 truncate text-sm text-ink-soft">Files: {l.files.map((f) => f.name).join(', ')}</p> : !(cfg.text && (spec.text1 || spec.text2)) && <p className="mt-1 text-sm text-ink-soft">No design yet. You can send it after ordering.</p>)}
                  {l.notes && <p className="mt-1 text-sm text-ink-soft">Note: {l.notes}</p>}
                  <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-2"><CartQty key={spec.qty} id={l.id} qty={spec.qty} tiers={cfg.qtyTiers} min={cfg.minQty} /><Link href={`/p/${l.product.slug}?line=${l.id}`} className="text-sm font-semibold text-sky-700 hover:underline">Change</Link><form action={removeCartLine}><input type="hidden" name="id" value={l.id} /><SubmitButton className="text-sm text-ink-soft hover:text-rose-700 hover:underline" pendingText="Removing…">Remove</SubmitButton></form></div>
                </div>
              </li>
            );
          })}
        </ul>
        <aside className="card-pad lg:sticky lg:top-24">
          <dl className="num space-y-2 text-sm"><div className="flex justify-between"><dt>Items</dt><dd>{inr2(sub)}</dd></div>{tax.byRate.map((r) => <div key={r.rate} className="flex justify-between text-ink-soft"><dt>GST {r.rate}%</dt><dd>{inr2(r.tax)}</dd></div>)}<div className="flex items-baseline justify-between border-t border-line pt-3 text-base font-bold"><dt>Total</dt><dd className="text-2xl">{inr(tax.total)}</dd></div></dl>
          <p className="mt-3 text-sm text-ink-soft">{left <= 0 ? 'Courier is free on this order.' : `Collect it free, or add courier at checkout. Courier is free if you add ${inr(left)} more.`}</p>
          {bad ? <p className="mt-5 rounded-xl bg-amber-50 p-3 text-sm text-amber-800">One item needs a change before you can order.</p> : <Link href="/checkout" className="btn-primary btn-lg mt-5 w-full">Go to checkout</Link>}
          <Link href="/shop" className="btn-ghost mt-2 w-full">Add something else</Link>
        </aside>
      </div>
    </div>
  );
}

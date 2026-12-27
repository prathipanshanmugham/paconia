import Link from 'next/link';
import { redirect } from 'next/navigation';
import { getSession } from '@/lib/auth';
import { db } from '@/lib/db';
import { getCart, readCartToken } from '@/lib/cart';
import { getBusiness, getShipping, shippingFor } from '@/lib/settings';
import { payOptions } from '@/lib/pay';
import { computeTax } from '@/lib/gst';
import { photosAdded } from '@/lib/frames';
import type { Spec } from '@/lib/pricing';
import CheckoutForm from '@/components/site/CheckoutForm';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'Checkout', robots: { index: false } };

export default async function Checkout() {
  const [s, lines, ship, b] = await Promise.all([getSession(), getCart(readCartToken()), getShipping(), getBusiness()]);
  if (!lines.length || lines.some((l) => !l.priced.ok)) redirect('/cart');
  const c = s ? await db.customer.findUnique({ where: { userId: s.userId } }) : null;
  const items = lines.flatMap((l) => (l.priced.ok ? [{ name: l.product.name, qty: l.priced.qty, total: l.priced.total, gstRate: l.product.gstRate, own: !!l.priced.frame && photosAdded(l.spec as unknown as Spec, l.priced.frame.n) === l.priced.frame.n }] : []));
  const sub = items.reduce((a, i) => a + i.total, 0), selfProof = items.every((i) => i.own), taxOf = (shipping: number) => computeTax(items.map((i) => ({ amount: i.total, gstRate: i.gstRate })), shipping, 0, '33').total;
  const [pickup, courier] = await Promise.all((['PICKUP', 'COURIER'] as const).map((f) => payOptions({ fulfilment: f, total: taxOf(shippingFor(ship, sub, '33', f)), selfProof, customer: c })));
  const strip = (o: typeof pickup) => o.map(({ code, label, hint }) => ({ code, label, hint }));
  return (
    <div className="wrap py-8 lg:py-12">
      <h1 className="text-[2rem]">Checkout</h1>
      {!s && <p className="mt-1.5 text-ink-soft">No account needed. <Link href="/signin?next=/checkout" className="font-semibold text-sky-700 hover:underline">Sign in</Link> if you have one.</p>}
      <CheckoutForm items={items} shipping={ship} studio={{ address: `${b.address}, ${b.city} ${b.pincode}`, hours: b.hours }} pay={{ PICKUP: strip(pickup), COURIER: strip(courier) }} selfProof={selfProof}
        initial={{ name: c?.name || (s && s.role === 'CUSTOMER' ? s.name : ''), phone: c?.phone || '', email: c?.email || '', company: c?.company || '', gstin: c?.gstin || '', line1: c?.line1 || '', line2: c?.line2 || '', city: c?.city || '', pincode: c?.pincode || '', stateCode: c?.stateCode || '33' }} />
    </div>
  );
}

import { db } from './db';
import { attempt } from './orders';
import { quoteToOrder } from './quotes';

/** A customer accepts a quote from its private link. */
export async function attemptQuote(fd: FormData): Promise<{ token: string } | { error: string }> {
  const q = await db.quote.findUnique({ where: { token: String(fd.get('token') || '-') }, include: { customer: true, order: true } });
  if (!q || q.status === 'DRAFT') return { error: 'Quote not found' };
  if (q.order) return { token: q.order.token };
  const v = (k: string) => String(fd.get(k) || '').trim().slice(0, 200);
  const by = v('by');
  if (by.length < 2) return { error: 'Enter your name' };
  const address = q.fulfilment === 'COURIER' ? (v('line1') ? { line1: v('line1'), line2: v('line2'), city: v('city'), pincode: v('pincode') } : null) : null;
  const r = await attempt(() => quoteToOrder(q.id, { address, by }, null));
  return r.ok ? { token: r.value.token } : { error: r.error.replace('Add it on their customer page, or change the quote to pickup.', 'Enter the address above.') };
}

import { num, isoDate } from './format';
import { price, type Estimate, type MaterialInfo, type PricingSettings, type Spec } from './pricing';
import type { BuilderLine, BuilderStart, ProductLite } from '@/components/desk/Builder';
import type { Order, OrderItem, Quote, QuoteLine } from '@/generated/prisma/client';

/** Turns saved lines back into the builder's form, so changing an order or quote starts from exactly what was saved. */
function lineOf(l: OrderItem | QuoteLine, keepId: boolean, own: boolean): BuilderLine {
  const itemId = keepId ? l.id : undefined;
  if (l.productId && l.spec) return { kind: 'product', itemId, productId: l.productId, spec: l.spec as unknown as Spec, override: own ? String(num(l.unitPrice)) : '', note: l.note || '' };
  const est = 'estimate' in l ? (l.estimate as Estimate | null) : null;
  return { kind: 'custom', itemId, name: l.name, summary: l.summary === l.name ? '' : l.summary, hsn: l.hsn, gstRate: l.gstRate, qty: l.qty, rate: num(l.unitPrice), cost: l.qty ? Math.round((num(l.lineCost) / l.qty) * 100) / 100 : 0, made: est ? (est.route?.length || 0) > 1 : !l.hsn.startsWith('99'), note: l.note || '' };
}
/** Keeps a rate as "my own rate" only when it differs from today's list price, so changing the quantity re-prices normal lines. */
export function fromOrder(o: Order & { items: OrderItem[] }, again: boolean, d: { products: ProductLite[]; mats: Record<string, MaterialInfo>; ps: PricingSettings }): BuilderStart {
  const own = (i: OrderItem) => {
    const p = d.products.find((x) => x.id === i.productId);
    if (again || !p || !i.spec) return false;
    const r = price(p.model, p.config, i.spec as unknown as Spec, d.mats, d.ps);
    return !r.ok || r.unit !== num(i.unitPrice);
  };
  return {
    customerId: o.customerId, lockCustomer: !again, lines: o.items.map((i) => lineOf(i, !again, own(i))), notes: again ? '' : o.notes || '', discount: again ? 0 : num(o.discount), fulfilment: o.fulfilment, ...(again && o.terms === 'CREDIT' ? {} : { terms: o.terms }),
    shipping: again ? null : num(o.shipping), ship: o.fulfilment === 'COURIER' ? { line1: o.shipLine1 || '', line2: o.shipLine2 || '', city: o.shipCity || '', pincode: o.shipPincode || '', stateCode: o.shipStateCode || '33' } : undefined,
    artworkOk: again || !!o.artworkOkAt, promise: !again && o.dueFixed && o.dueDate ? isoDate(o.dueDate) : '',
  };
}
export const fromQuote = (q: Quote & { lines: QuoteLine[] }): BuilderStart => ({
  customerId: q.customerId, lines: q.lines.map((l) => lineOf(l, false, l.special)), notes: q.notes || '', discount: num(q.discount), fulfilment: q.fulfilment, terms: q.terms, shipping: num(q.shipping), validDays: 15,
});

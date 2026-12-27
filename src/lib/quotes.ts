/** Quotes: saving, automatic expiry, renewal at today's rates, and turning an accepted quote into an order. */
import { db } from './db';
import { materialsFor } from './catalog';
import { getPricing, getShipping, shippingFor } from './settings';
import { estimateOf, price, type ProductConfig, type Spec } from './pricing';
import { SELLER_STATE_CODE, stateFromPin, stateName } from './gst';
import { addDays, dateFmt, endOfDay, inr2, num, round2 } from './format';
import { logActivity } from './activity';
import { newToken, nextQuoteNo } from './numbering';
import { RuleError, createOrder, creditProblem, creditState, orderTotals, type NewItem } from './orders';
import type { Session } from './auth';
import type { Fulfilment, PaymentTerms, Prisma } from '@/generated/prisma/client';

const stop = (m: string): never => { throw new RuleError(m); };
export const QUOTE_LABEL = { DRAFT: 'Draft', SENT: 'Sent', ACCEPTED: 'Accepted', DECLINED: 'Declined', EXPIRED: 'Expired' } as const;
export const QUOTE_TONE = { DRAFT: 'muted', SENT: 'info', ACCEPTED: 'good', DECLINED: 'bad', EXPIRED: 'warn' } as const;

/** Marks every draft or sent quote past its last day as expired. Cheap; called whenever quotes are read. */
export async function expireQuotes() {
  const now = new Date();
  return (await db.quote.updateMany({ where: { status: { in: ['DRAFT', 'SENT'] }, validUntil: { lt: now }, orderId: null }, data: { status: 'EXPIRED', expiredAt: now } })).count;
}

export type QuoteInput = { customerId: string; items: NewItem[]; discount: number; fulfilment: Fulfilment; terms: PaymentTerms; /** null = the standard courier charge. */ shipping: number | null; validDays: number; notes?: string | null; enquiryId?: string | null };
const lineData = (i: NewItem, sort: number) => ({
  productId: i.productId || null, name: i.name, summary: i.summary, note: i.note || null, spec: (i.spec ?? undefined) as Prisma.InputJsonValue | undefined, qty: i.qty, unitPrice: i.unitPrice, special: !!i.special, lineTotal: i.lineTotal, lineCost: i.lineCost || 0, hsn: i.hsn, gstRate: i.gstRate, sort,
});

/** Saves a new quote, or replaces the contents of one that is not an order yet. */
export async function saveQuote(q: QuoteInput, s: Session | null, id?: string) {
  if (!q.items.length) stop('Add at least one item');
  if (q.terms === 'PAY_ON_PICKUP' && q.fulfilment === 'COURIER') stop('Pay at pickup only works when the customer collects from the studio');
  const c = await db.customer.findUniqueOrThrow({ where: { id: q.customerId } });
  const state = c.stateCode || SELLER_STATE_CODE, sub = round2(q.items.reduce((a, i) => a + i.lineTotal, 0));
  const ship = q.fulfilment === 'COURIER' ? q.shipping ?? shippingFor(await getShipping(), sub, state, 'COURIER') : 0;
  const totals = orderTotals(q.items, ship, q.discount, state);
  if (q.terms === 'CREDIT') { const bad = creditProblem(await creditState(c), 0, c.company || c.name, s?.role); if (bad) stop(bad); }
  const data = { customerId: c.id, validUntil: endOfDay(addDays(new Date(), q.validDays)), notes: q.notes || null, fulfilment: q.fulfilment, terms: q.terms, ...totals };
  if (id) {
    const old = await db.quote.findUniqueOrThrow({ where: { id } });
    if (old.orderId) stop('This quote is already an order');
    const up = await db.$transaction(async (tx) => {
      await tx.quoteLine.deleteMany({ where: { quoteId: id } });
      return tx.quote.update({ where: { id }, data: { ...data, status: old.status === 'SENT' ? 'SENT' : 'DRAFT', expiredAt: null, lines: { create: q.items.map(lineData) } } });
    });
    await logActivity(s, 'quote', id, 'changed', `New total ${inr2(totals.total)}`);
    return up;
  }
  const row = await db.quote.create({ data: { ...data, number: await nextQuoteNo(), token: newToken(), enquiryId: q.enquiryId || null, createdById: s?.userId, lines: { create: q.items.map(lineData) } } });
  if (q.enquiryId) await db.enquiry.update({ where: { id: q.enquiryId }, data: { status: 'QUOTED', customerId: c.id } }).catch(() => null);
  await logActivity(s, 'quote', row.id, 'created', `${row.number}, ${inr2(totals.total)}`);
  return row;
}

/** Extends a quote and prices its lines again at today's rates. Rates set by hand are kept; costs are always refreshed. */
export async function renewQuote(id: string, days: number, s: Session | null) {
  const q = await db.quote.findUniqueOrThrow({ where: { id }, include: { lines: { include: { product: true }, orderBy: { sort: 'asc' } }, customer: true } });
  if (q.orderId) stop('This quote is already an order');
  const ps = await getPricing();
  let changed = 0;
  const items: { lineTotal: number; gstRate: number; lineCost: number }[] = [];
  for (const l of q.lines) {
    let unit = num(l.unitPrice), total = num(l.lineTotal), cost = num(l.lineCost);
    if (l.product && l.spec) {
      const cfg = l.product.config as unknown as ProductConfig;
      const r = price(l.product.model, cfg, l.spec as unknown as Spec, await materialsFor(cfg), ps);
      if (r.ok) { cost = r.cost; if (!l.special) { unit = r.unit; total = r.total; } }
    }
    if (total !== num(l.lineTotal)) changed++;
    await db.quoteLine.update({ where: { id: l.id }, data: { unitPrice: unit, lineTotal: total, lineCost: cost } });
    items.push({ lineTotal: total, gstRate: l.gstRate, lineCost: cost });
  }
  const totals = orderTotals(items, num(q.shipping), num(q.discount), q.customer.stateCode || SELLER_STATE_CODE);
  await db.quote.update({ where: { id }, data: { ...totals, status: 'DRAFT', validUntil: endOfDay(addDays(new Date(), days)), renewedAt: new Date(), expiredAt: null } });
  await logActivity(s, 'quote', id, 'renewed', `${days} days${changed ? `, ${changed} price${changed > 1 ? 's' : ''} updated` : ''}`);
  return { changed };
}

export type AcceptIn = { artworkOk?: boolean; address?: { line1: string; line2?: string; city: string; pincode: string } | null; by?: string };
/** Turns a quote into an order at exactly the quoted prices, delivery and payment rule. */
export async function quoteToOrder(id: string, a: AcceptIn, s: Session | null) {
  await expireQuotes();
  const q = await db.quote.findUniqueOrThrow({ where: { id }, include: { lines: { orderBy: { sort: 'asc' }, include: { product: true } }, customer: true } });
  if (q.orderId) stop('This quote is already an order');
  if (q.status === 'EXPIRED') stop(`This quote expired on ${dateFmt(q.validUntil)}. Renew it so the prices are current.`);
  if (q.status === 'DECLINED') stop('This quote was declined. Renew it to use it again.');
  let c = q.customer;
  if (q.fulfilment === 'COURIER') {
    if (a.address) {
      if (!a.address.line1.trim() || !a.address.city.trim() || !/^\d{6}$/.test(a.address.pincode)) stop('Enter the full delivery address with a 6-digit pincode');
      const code = stateFromPin(a.address.pincode);
      if (!c.line1) c = await db.customer.update({ where: { id: c.id }, data: { line1: a.address.line1, line2: a.address.line2 || null, city: a.address.city, pincode: a.address.pincode, ...(c.gstin ? {} : { stateCode: code, state: stateName(code) }) } });
    } else if (!(c.line1 && c.pincode)) stop('This customer has no delivery address yet. Add it on their customer page, or change the quote to pickup.');
  }
  const ps = await getPricing();
  const items: NewItem[] = [];
  for (const l of q.lines) {
    let estimate: NewItem['estimate'] = { route: ['PREPRESS', 'PRINT', 'CUT', 'PACK'] };
    if (l.product && l.spec) {
      const cfg = l.product.config as unknown as ProductConfig;
      const r = price(l.product.model, cfg, l.spec as unknown as Spec, await materialsFor(cfg), ps);
      if (r.ok) estimate = estimateOf(r, cfg);
    } else if (l.hsn.startsWith('99')) estimate = { route: ['PREPRESS'] };
    items.push({ productId: l.productId, name: l.name, summary: l.summary, note: l.note, spec: l.spec, qty: l.qty, unitPrice: num(l.unitPrice), lineTotal: num(l.lineTotal), lineCost: num(l.lineCost), hsn: l.hsn, gstRate: l.gstRate, leadDays: l.product?.leadDays || 3, estimate });
  }
  const ad = a.address || { line1: c.line1 || '', line2: c.line2 || '', city: c.city || '', pincode: c.pincode || '' };
  const code = a.address ? stateFromPin(a.address.pincode) : c.stateCode || SELLER_STATE_CODE;
  const order = await createOrder({
    customerId: c.id, channel: c.creditDays > 0 || c.gstin || c.company ? 'B2B' : 'COUNTER', items, fulfilment: q.fulfilment, terms: q.terms,
    ship: q.fulfilment === 'COURIER' ? { name: c.company || c.name, phone: c.phone, line1: ad.line1, line2: ad.line2, city: ad.city, pincode: ad.pincode, stateCode: code, state: stateName(code) } : null,
    shipping: num(q.shipping), discount: num(q.discount), notes: q.notes, artworkOk: a.artworkOk, quoteId: q.id,
  }, s);
  await db.quote.update({ where: { id: q.id }, data: { acceptedBy: a.by || s?.name || 'Customer' } });
  await logActivity(s, 'quote', q.id, 'accepted', `${a.by ? `By ${a.by}, ` : ''}order ${order.number}`);
  return order;
}

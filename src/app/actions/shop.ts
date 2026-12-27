'use server';
import { revalidatePath } from 'next/cache';
import { headers } from 'next/headers';
import { redirect } from 'next/navigation';
import { z } from 'zod';
import { db } from '@/lib/db';
import { getSession } from '@/lib/auth';
import { cartToken, getCart, readCartToken } from '@/lib/cart';
import { materialsFor } from '@/lib/catalog';
import { getPricing, getShipping, shippingFor } from '@/lib/settings';
import { estimateOf, price, type ProductConfig, type Spec } from '@/lib/pricing';
import { photosAdded } from '@/lib/frames';
import { SpecIn } from '@/lib/lines';
import { RuleError, approveArtwork, askForChanges, attempt, balanceOf, claimPayment, createOrder, neededToStart, orderTotals, recordPayment, type NewItem } from '@/lib/orders';
import { attemptQuote } from '@/lib/quoteAccept';
import { payOptions } from '@/lib/pay';
import { checkGstin, stateFromPin, stateName } from '@/lib/gst';
import { PHONE_RE, customerByPhone } from '@/lib/customers';
import { nextCustomerCode } from '@/lib/numbering';
import { paymentsDemo, razorpay, razorpayReady, verifyPaymentSignature } from '@/lib/razorpay';
import { phone10 } from '@/lib/format';
import type { FormResult } from '@/components/FormMessage';
import type { Prisma } from '@/generated/prisma/client';

/* ---------- cart ---------- */

/** Adds a line, or replaces one the customer is editing. */
export async function saveCartLine(productId: string, specIn: unknown, artworkIds: string[], notes: string, lineId?: string): Promise<{ error?: string; ok?: boolean }> {
  const p = await db.product.findUnique({ where: { id: productId } });
  if (!p || !p.active) return { error: 'This product is no longer available' };
  const parsed = SpecIn.safeParse(specIn);
  if (!parsed.success) return { error: parsed.error.issues[0].message };
  const spec = parsed.data as Spec, cfg = p.config as unknown as ProductConfig;
  const r = price(p.model, cfg, spec, await materialsFor(cfg), await getPricing());
  if (!r.ok) return { error: r.error };
  const token = cartToken(), s = await getSession();
  const photoIds = (spec.photos || []).filter(Boolean).map((x) => x!.id), wanted = [...new Set([...artworkIds, ...photoIds])];
  const owned = wanted.length ? (await db.fileAsset.findMany({ where: { id: { in: wanted }, OR: [{ cartToken: token }, ...(s ? [{ uploadedById: s.userId }] : [])] }, select: { id: true } })).map((f) => f.id) : [];
  if (photoIds.some((id) => !owned.includes(id))) return { error: 'One of the photos could not be found. Please add it again.' };
  if (r.frame && photosAdded(spec, r.frame.n) < r.frame.n) return { error: r.frame.n === 1 ? 'Add your photo first' : `Add all ${r.frame.n} photos first` };
  const data = { spec: spec as unknown as Prisma.InputJsonValue, artworkIds: owned, notes: notes?.trim().slice(0, 800) || null };
  if (lineId) {
    const n = await db.cartLine.updateMany({ where: { id: lineId, cartToken: token, productId }, data });
    if (!n.count) return { error: 'That item is no longer in your cart' };
  } else {
    if ((await db.cartLine.count({ where: { cartToken: token } })) >= 30) return { error: 'Your cart is full. Please place this order first.' };
    await db.cartLine.create({ data: { cartToken: token, productId, ...data } });
  }
  revalidatePath('/', 'layout');
  return { ok: true };
}

export async function removeCartLine(fd: FormData) {
  const token = readCartToken();
  if (!token) return;
  await db.cartLine.deleteMany({ where: { id: String(fd.get('id')), cartToken: token } });
  revalidatePath('/', 'layout');
}

export async function setCartQty(id: string, qty: number): Promise<{ error?: string }> {
  const token = readCartToken();
  const l = token ? await db.cartLine.findFirst({ where: { id, cartToken: token }, include: { product: true } }) : null;
  if (!l) return { error: 'That item is no longer in your cart' };
  const cfg = l.product.config as unknown as ProductConfig, spec = { ...(l.spec as unknown as Spec), qty: Math.floor(qty) };
  const r = price(l.product.model, cfg, spec, await materialsFor(cfg), await getPricing());
  if (!r.ok) return { error: r.error };
  await db.cartLine.update({ where: { id }, data: { spec: spec as unknown as Prisma.InputJsonValue } });
  revalidatePath('/', 'layout');
  return {};
}

/* ---------- checkout ---------- */

const Checkout = z.object({
  name: z.string().trim().min(2, 'Enter your name').max(80),
  phone: z.string().trim().regex(PHONE_RE, 'Enter a valid mobile number').refine((p) => phone10(p).length === 10, 'Enter a 10-digit mobile number'),
  email: z.union([z.literal(''), z.string().trim().email('Enter a valid email')]).optional(),
  company: z.string().trim().max(120).optional(), gstin: z.string().trim().toUpperCase().optional(),
  fulfilment: z.enum(['COURIER', 'PICKUP']), line1: z.string().trim().max(200).optional(), line2: z.string().trim().max(200).optional(), city: z.string().trim().max(80).optional(), pincode: z.string().trim().optional(), stateCode: z.string().trim().optional(),
  pay: z.string(), notes: z.string().trim().max(800).optional(), website: z.string().max(0).optional(),
});
export type CheckoutState = { error?: string } | null;

const RECENT = new Map<string, number[]>();
/** A few orders an hour from one connection is normal; hundreds are not. */
function tooMany(key: string, limit: number) {
  const now = Date.now(), list = (RECENT.get(key) || []).filter((t) => now - t < 3600000);
  list.push(now); RECENT.set(key, list);
  if (RECENT.size > 5000) RECENT.clear();
  return list.length > limit;
}
const ip = () => headers().get('x-forwarded-for')?.split(',')[0].trim() || 'local';

export async function placeOrder(_prev: CheckoutState, fd: FormData): Promise<CheckoutState> {
  const parsed = Checkout.safeParse(Object.fromEntries(fd));
  if (!parsed.success) return { error: parsed.error.issues[0].message };
  const f = parsed.data, courier = f.fulfilment === 'COURIER';
  if (courier) {
    if (!f.line1 || !f.city) return { error: 'Enter the delivery address and city' };
    if (!/^\d{6}$/.test(f.pincode || '')) return { error: 'Enter a 6-digit pincode' };
  }
  if (f.gstin) { const g = checkGstin(f.gstin); if (!g.ok) return { error: g.error }; }
  if (tooMany(`order:${ip()}`, 12)) return { error: 'Too many orders from this connection. Please call or WhatsApp us and we will help.' };
  const s = await getSession(), token = readCartToken(), lines = await getCart(token);
  if (!lines.length) return { error: 'Your cart is empty' };
  for (const l of lines) if (!l.priced.ok) return { error: `${l.product.name}: ${l.priced.error}. Open it in your cart to fix it.` };

  const items: NewItem[] = lines.map((l) => {
    const r = l.priced as Extract<typeof l.priced, { ok: true }>, cfg = l.product.config as unknown as ProductConfig, n = r.frame?.n || 0;
    return { productId: l.productId, name: l.product.name, summary: r.summary, note: l.notes, spec: l.spec, qty: r.qty, unitPrice: r.unit, lineTotal: r.total, lineCost: r.cost, hsn: l.product.hsn, gstRate: l.product.gstRate, leadDays: l.product.leadDays, artworkIds: l.artworkIds, estimate: estimateOf(r, cfg), selfProof: n > 0 && photosAdded(l.spec as unknown as Spec, n) === n };
  });
  const stateCode = courier ? f.stateCode || stateFromPin(f.pincode) : f.gstin ? f.gstin.slice(0, 2) : '33';
  const shipping = shippingFor(await getShipping(), items.reduce((a, i) => a + i.lineTotal, 0), stateCode, f.fulfilment), total = orderTotals(items, shipping, 0, stateCode).total;

  // the customer record: their own when signed in, else the one with this mobile, else a new one. Existing details are never overwritten from here.
  const user = s ? await db.user.findUnique({ where: { id: s.userId }, include: { customer: true } }) : null;
  let customer = user?.customer || (user ? null : await customerByPhone(f.phone));
  const option = (await payOptions({ fulfilment: f.fulfilment, total, selfProof: items.every((i) => i.selfProof), customer: user?.customer || null })).find((o) => o.code === f.pay);
  if (!option) return { error: 'Choose how you want to pay' };
  const address = courier ? { line1: f.line1!, line2: f.line2 || null, city: f.city!, pincode: f.pincode!, stateCode, state: stateName(stateCode) } : null;
  if (!customer) {
    customer = await db.customer.create({ data: { code: await nextCustomerCode(), userId: user?.role === 'CUSTOMER' ? user.id : null, name: f.name, phone: f.phone, email: f.email || user?.email || null, company: f.company || null, gstin: f.gstin || null, type: f.company || f.gstin ? 'BUSINESS' : 'INDIVIDUAL', stateCode, state: stateName(stateCode), ...(address || {}) } });
  } else {
    const c = customer;
    await db.customer.update({ where: { id: c.id }, data: { ...(c.line1 || !address ? {} : address), ...(c.email || !f.email ? {} : { email: f.email }), ...(user && !c.company && f.company ? { company: f.company, type: 'BUSINESS' as const } : {}), ...(user && !c.gstin && f.gstin ? { gstin: f.gstin, type: 'BUSINESS' as const } : {}) } });
  }
  const made = await attempt(() => createOrder({
    customerId: customer!.id, channel: 'ONLINE', items, fulfilment: f.fulfilment, terms: option.terms, stateCode, contact: { name: f.name, phone: f.phone },
    ship: address ? { name: f.company ? `${f.name}, ${f.company}` : f.name, phone: f.phone, ...address } : null,
    bill: { name: f.company || f.name, gstin: f.gstin || null, address: address ? [address.line1, address.line2, address.city, address.state, address.pincode].filter(Boolean).join(', ') : 'Collected at the studio' },
    shipping, notes: f.notes || null,
  }, s));
  if (!made.ok) return { error: made.error };
  await db.cartLine.deleteMany({ where: { cartToken: token! } });
  revalidatePath('/', 'layout');
  redirect(`/o/${made.value.token}?new=1`);
}

/* ---------- the customer's order page (/o/<token>) ---------- */

const byToken = (token: unknown) => db.order.findUnique({ where: { token: String(token || '-') }, include: { customer: true } });
/** What the customer should pay now: enough to start, or else the balance. */
const dueNow = (o: Parameters<typeof neededToStart>[0]) => neededToStart(o) || balanceOf(o);

/** A Razorpay order for exactly the amount due now. A fresh one each time, so an edited order is never charged the old amount. */
export async function startOnlinePayment(token: string): Promise<{ paid?: boolean; error?: string; orderId?: string; amount?: number }> {
  const o = await byToken(token);
  if (!o) return { error: 'Order not found' };
  const due = dueNow(o);
  if (o.status === 'CANCELLED') return { error: 'This order was cancelled' };
  if (due <= 0) return { paid: true };
  if (!razorpayReady()) return { error: 'Online payment is not switched on' };
  try {
    const rz = await razorpay().orders.create({ amount: Math.round(due * 100), currency: 'INR', receipt: o.number, notes: { order: o.number } });
    await db.order.update({ where: { id: o.id }, data: { rzpOrderId: rz.id } });
    return { orderId: rz.id, amount: Math.round(due * 100) };
  } catch (e) { console.error('[razorpay]', e); return { error: 'The payment page could not be opened. Please try again in a minute.' }; }
}

export async function confirmOnlinePayment(token: string, p: { razorpay_order_id: string; razorpay_payment_id: string; razorpay_signature: string }): Promise<{ ok?: boolean; error?: string }> {
  const o = await byToken(token);
  const bad = { error: 'We could not confirm the payment yet. If money left your account it will be matched by itself within a few minutes.' };
  if (!o || !verifyPaymentSignature(p.razorpay_order_id, p.razorpay_payment_id, p.razorpay_signature)) return bad;
  try {
    const [rz, pay] = await Promise.all([razorpay().orders.fetch(p.razorpay_order_id), razorpay().payments.fetch(p.razorpay_payment_id)]);
    if (rz.receipt !== o.number || pay.order_id !== p.razorpay_order_id) return bad;
    if (pay.status === 'captured') await recordPayment(o.id, { amount: Number(pay.amount) / 100, method: 'RAZORPAY', reference: `Razorpay ${pay.method || ''}`.trim(), rzpPaymentId: p.razorpay_payment_id }, null);
  } catch (e) { console.error('[razorpay]', e); return bad; }
  revalidatePath(`/o/${token}`); revalidatePath('/desk', 'layout');
  return { ok: true };
}

/** Testing only (PAYMENTS_DEMO=1): pays without Razorpay. */
export async function simulatePayment(fd: FormData) {
  if (!paymentsDemo()) throw new Error('Demo payments are switched off');
  const o = await byToken(fd.get('token'));
  if (!o) redirect('/');
  const due = dueNow(o);
  if (due > 0) await recordPayment(o.id, { amount: due, method: 'RAZORPAY', reference: 'Test payment', rzpPaymentId: `demo_${o.number}_${Date.now()}` }, null);
  revalidatePath('/desk', 'layout');
  redirect(`/o/${o.token}?paid=1`);
}

/** Runs a customer's answer, then reloads their page with a thank-you note at the top, where they will see it. */
async function onOrder(fd: FormData, fn: (o: NonNullable<Awaited<ReturnType<typeof byToken>>>) => Promise<string>): Promise<FormResult> {
  const o = await byToken(fd.get('token'));
  if (!o) return { error: 'Order not found' };
  const r = await attempt(() => fn(o));
  if (!r.ok) return { error: r.error };
  revalidatePath(`/o/${o.token}`); revalidatePath('/desk', 'layout');
  redirect(`/o/${o.token}?done=${r.value}`);
}
export async function sayPaid(_p: FormResult, fd: FormData): Promise<FormResult> {
  return onOrder(fd, async (o) => { await claimPayment(o.id, String(fd.get('ref') || '')); return 'told'; });
}
export async function answerProof(_p: FormResult, fd: FormData): Promise<FormResult> {
  return onOrder(fd, async (o) => {
    const s = await getSession(), comment = String(fd.get('comment') || '').trim().slice(0, 1000);
    if (fd.get('decision') === 'approve') {
      if (o.status !== 'PROOF_SENT') throw new RuleError('This proof was already answered');
      await approveArtwork(o.id, s, comment ? `Approved on the order page: ${comment}` : 'Approved on the order page');
      return 'approved';
    }
    await askForChanges(o.id, comment, s);
    return 'changes';
  });
}

/** Puts the same items back in the cart, with their files. */
export async function orderAgain(fd: FormData) {
  const o = await db.order.findUnique({ where: { token: String(fd.get('token') || '-') }, include: { items: { orderBy: { sort: 'asc' }, include: { product: true, artwork: true } } } });
  if (!o) redirect('/');
  const token = cartToken();
  for (const i of o.items) {
    if (!i.product?.active || !i.spec) continue;
    const ids = new Map<string, string>();
    for (const a of i.artwork.filter((x) => x.kind === 'ARTWORK')) ids.set(a.id, (await db.fileAsset.create({ data: { name: a.name, mime: a.mime, size: a.size, path: a.path, kind: 'ARTWORK', cartToken: token } })).id);
    const spec = i.spec as unknown as Spec, photos = spec.photos?.map((p) => (p && ids.has(p.id) ? { ...p, id: ids.get(p.id)! } : null));
    await db.cartLine.create({ data: { cartToken: token, productId: i.product.id, spec: { ...spec, ...(photos ? { photos } : {}) } as unknown as Prisma.InputJsonValue, artworkIds: [...ids.values()], notes: i.note } });
  }
  revalidatePath('/', 'layout');
  redirect('/cart');
}

/* ---------- the customer's quote page (/q/<token>) ---------- */

export async function acceptQuote(_p: FormResult, fd: FormData): Promise<FormResult> {
  const r = await attemptQuote(fd);
  if ('error' in r) return { error: r.error };
  revalidatePath('/desk', 'layout');
  redirect(`/o/${r.token}?new=1`);
}

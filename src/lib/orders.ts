/**
 * Everything that changes an order. The website, the Desk and the AI tools call these functions and nothing else, and
 * the rules live in flow.ts. Each change runs in one transaction with the order row locked, so a payment arriving
 * while someone clicks a button can never leave the order half-changed.
 */
import { db } from './db';
import type { Role, Session } from './auth';
import { logActivity } from './activity';
import { computeTax, stateName, SELLER_STATE_CODE } from './gst';
import { addDays, addWorkingDays, inr2, num, round2 } from './format';
import { newToken, nextCreditNoteNo, nextInvoiceNo, nextJobNo, nextOrderNo, nextReceiptNo, nextRefundNo, type Tx } from './numbering';
import { getInvoicePrefs } from './settings';
import { monthRange } from './period';
import type { CutType, Estimate } from './pricing';
import { METHOD_LABEL, STAGE_LABEL, advanceFor, balanceOf, beforeProduction, neededToHandOver, neededToStart, nextStage, refundDueOf, routeOf } from './flow';
import type { Channel, Fulfilment, JobStage, MachineRole, PayMethod, PaymentTerms, Prisma } from '@/generated/prisma/client';

export * from './flow';

/** A rule was not met. The message is written for the person who clicked. */
export class RuleError extends Error {}
const stop = (m: string): never => { throw new RuleError(m); };
/** Runs an operation and turns a broken rule into a message for the form. Real faults still surface. */
export async function attempt<T>(fn: () => Promise<T>): Promise<{ ok: true; value: T } | { ok: false; error: string }> {
  try { return { ok: true, value: await fn() }; } catch (e) { if (e instanceof RuleError) return { ok: false, error: e.message }; throw e; }
}

export type NewItem = {
  /** Set when editing: keeps this item's files and job. */
  itemId?: string;
  productId?: string | null; name: string; summary: string; note?: string | null; spec?: unknown; qty: number; unitPrice: number; lineTotal: number; lineCost?: number;
  hsn: string; gstRate: number; estimate?: (Estimate & { leadDays?: number }) | null; artworkIds?: string[]; leadDays?: number; special?: boolean;
  /** The customer already saw and confirmed the exact result (photo frames), so no separate proof is needed. */
  selfProof?: boolean;
};
export type ShipTo = { name: string; phone: string; line1: string; line2?: string | null; city: string; state: string; stateCode: string; pincode: string };
export type BillTo = { name?: string | null; gstin?: string | null; address?: string | null };
export type OrderInput = {
  customerId: string; channel: Channel; items: NewItem[]; fulfilment: Fulfilment; terms: PaymentTerms;
  ship?: ShipTo | null; bill?: BillTo | null; shipping: number; discount?: number; notes?: string | null;
  /** The artwork is already approved (at the counter, or on the quote). */
  artworkOk?: boolean; rush?: boolean; quoteId?: string | null;
  /** Buyer's GST state when it is not the delivery state or the customer record's (guest pickup orders). */
  stateCode?: string; contact?: { name: string; phone: string };
  /** A date promised to the customer. Without one, the date is worked out when printing starts. */
  promise?: Date | null; advance?: number;
};

const TX = { timeout: 25000, maxWait: 15000 };
const lock = (tx: Tx, id: string) => tx.$queryRaw`SELECT id FROM "Order" WHERE id = ${id} FOR UPDATE`;
const inOrder = <T>(id: string, fn: (tx: Prisma.TransactionClient) => Promise<T>) => db.$transaction(async (tx) => { await lock(tx, id); return fn(tx); }, TX);
const who = (s: Session | null, fallback = 'Customer') => s?.name || fallback;
const isBoss = (r?: Role | null) => r === 'OWNER' || r === 'MANAGER';
const json = (v: unknown) => (v ?? undefined) as Prisma.InputJsonValue | undefined;
const leadOf = (i: { estimate?: unknown; leadDays?: number }) => i.leadDays ?? (i.estimate as { leadDays?: number } | null)?.leadDays ?? 3;

/* ---------- totals ---------- */

export function orderTotals(items: Pick<NewItem, 'lineTotal' | 'gstRate' | 'lineCost'>[], shipping: number, discount: number, stateCode: string) {
  const subtotal = round2(items.reduce((a, i) => a + i.lineTotal, 0)), disc = round2(Math.min(Math.max(0, discount), subtotal));
  const t = computeTax(items.map((i) => ({ amount: i.lineTotal, gstRate: i.gstRate })), round2(Math.max(0, shipping)), disc, stateCode);
  return { subtotal, discount: disc, shipping: round2(Math.max(0, shipping)), taxable: t.taxable, cgst: t.cgst, sgst: t.sgst, igst: t.igst, roundOff: t.roundOff, total: t.total, cost: round2(items.reduce((a, i) => a + (i.lineCost || 0), 0)) };
}
const itemData = (i: NewItem, sort: number) => ({
  productId: i.productId || null, name: i.name, summary: i.summary, note: i.note || null, spec: json(i.spec), qty: i.qty, unitPrice: i.unitPrice, lineTotal: i.lineTotal, lineCost: i.lineCost || 0,
  hsn: i.hsn, gstRate: i.gstRate, estimate: json({ ...(i.estimate || {}), leadDays: leadOf(i) }), sort,
});
const shipData = (ship: ShipTo | null | undefined, stateCode: string) => ({
  shipName: ship?.name ?? null, shipPhone: ship?.phone ?? null, shipLine1: ship?.line1 ?? null, shipLine2: ship?.line2 || null, shipCity: ship?.city ?? null,
  shipState: ship?.state || stateName(stateCode), shipStateCode: stateCode, shipPincode: ship?.pincode ?? null,
});

/** Money rules that depend on the order as a whole. */
function checkTerms(i: Pick<OrderInput, 'terms' | 'fulfilment'>) {
  if (i.terms === 'PAY_ON_PICKUP' && i.fulfilment === 'COURIER') stop('Pay at pickup only works when the customer collects from the studio. Choose another payment rule for courier orders.');
}

/* ---------- credit ---------- */

/** What a customer owes on account, and how much credit is left. */
export async function creditState(c: { id: string; creditDays: number; creditLimit: unknown }) {
  const open = await db.order.findMany({ where: { customerId: c.id, terms: 'CREDIT', status: { not: 'CANCELLED' }, paymentStatus: { in: ['UNPAID', 'PARTIAL'] } }, select: { total: true, amountPaid: true, credited: true, status: true } });
  const owed = round2(open.reduce((a, o) => a + balanceOf(o), 0)), limit = num(c.creditLimit);
  return { allowed: c.creditDays > 0, days: c.creditDays, owed, limit, left: limit > 0 ? Math.max(0, round2(limit - owed)) : null };
}
/** Why this order cannot go on account, or null when it can. The amount includes GST. */
export function creditProblem(st: Awaited<ReturnType<typeof creditState>>, amount: number, name: string, role?: Role | null): string | null {
  if (!st.allowed) return `${name} has no credit set up. Set credit days on their customer page first, or choose another payment rule.`;
  if (st.left !== null && amount > st.left + 0.5 && !isBoss(role)) return `This takes ${name} over their credit limit of ${inr2(st.limit)} (${inr2(st.owed)} is already owed). The owner or a manager can place it.`;
  return null;
}

/* ---------- create and edit ---------- */

export async function createOrder(input: OrderInput, s: Session | null) {
  if (!input.items.length) stop('Add at least one item');
  checkTerms(input);
  const customer = await db.customer.findUniqueOrThrow({ where: { id: input.customerId } });
  const stateCode = input.ship?.stateCode || input.stateCode || customer.stateCode || SELLER_STATE_CODE;
  const totals = orderTotals(input.items, input.shipping, input.discount || 0, stateCode);
  if (input.terms === 'CREDIT') { const bad = creditProblem(await creditState(customer), totals.total, customer.company || customer.name, s?.role); if (bad) stop(bad); }
  const artworkOk = !!input.artworkOk || input.items.every((i) => i.selfProof);
  const order = await db.$transaction(async (tx) => {
    if (input.quoteId) {
      await tx.$queryRaw`SELECT id FROM "Quote" WHERE id = ${input.quoteId} FOR UPDATE`;
      const q = await tx.quote.findUniqueOrThrow({ where: { id: input.quoteId } });
      if (q.orderId) stop('This quote is already an order');
    }
    const o = await tx.order.create({
      data: {
        number: await nextOrderNo(tx), token: newToken(), channel: input.channel, customerId: customer.id, fulfilment: input.fulfilment, terms: input.terms, ...shipData(input.ship, stateCode),
        ...(input.contact && !input.ship ? { shipName: input.contact.name, shipPhone: input.contact.phone } : {}),
        billName: input.bill?.name || null, billGstin: input.bill?.gstin || null, billAddress: input.bill?.address || null, ...totals,
        advanceDue: input.terms === 'ADVANCE' ? Math.min(totals.total, input.advance || advanceFor(totals.total)) : 0,
        artworkOkAt: artworkOk ? new Date() : null, dueDate: input.promise || null, dueFixed: !!input.promise, notes: input.notes || null, createdById: s?.userId,
      },
    });
    for (const [k, i] of input.items.entries()) {
      const it = await tx.orderItem.create({ data: { orderId: o.id, ...itemData(i, k) } });
      if (i.artworkIds?.length) await tx.fileAsset.updateMany({ where: { id: { in: i.artworkIds } }, data: { orderId: o.id, orderItemId: it.id, cartToken: null } });
      await tx.job.create({ data: { number: await nextJobNo(tx), orderItemId: it.id, stage: 'PREPRESS', rush: !!input.rush, dueDate: input.promise || null, sheets: i.estimate?.sheets ?? null, ups: i.estimate?.ups ?? null, events: { create: { stage: 'PREPRESS', note: 'Job opened', userName: who(s, 'Website') } } } });
    }
    if (input.quoteId) await tx.quote.update({ where: { id: input.quoteId }, data: { orderId: o.id, status: 'ACCEPTED', acceptedAt: new Date() } });
    return o;
  }, TX);
  await logActivity(s, 'order', order.id, 'created', `${order.number}, ${input.items.length} item${input.items.length > 1 ? 's' : ''}, ${inr2(totals.total)}`);
  await progress(order.id, s);
  return db.order.findUniqueOrThrow({ where: { id: order.id }, include: { items: { orderBy: { sort: 'asc' } } } });
}

/** Changes items, delivery or payment rule before printing starts. Changed items need their artwork approved again. */
export async function updateOrder(orderId: string, input: Omit<OrderInput, 'customerId' | 'channel' | 'quoteId'>, s: Session) {
  if (!input.items.length) stop('An order needs at least one item. To drop the whole order, cancel it.');
  checkTerms(input);
  const before = await db.order.findUniqueOrThrow({ where: { id: orderId }, include: { customer: true } });
  const stateCode = input.ship?.stateCode || before.customer.stateCode || SELLER_STATE_CODE;
  const totals = orderTotals(input.items, input.shipping, input.discount || 0, stateCode);
  if (input.terms === 'CREDIT' && before.terms !== 'CREDIT') { const bad = creditProblem(await creditState(before.customer), totals.total, before.customer.company || before.customer.name, s.role); if (bad) stop(bad); }
  const changed = await inOrder(orderId, async (tx) => {
    const o = await tx.order.findUniqueOrThrow({ where: { id: orderId }, include: { items: { include: { job: true } }, invoices: { where: { cancelled: false } } } });
    if (!beforeProduction(o.status)) stop('Printing has started, so the items can no longer be changed. Make a new order for extra pieces.');
    if (o.invoices.length) stop(`Invoice ${o.invoices[0].number} is already made. Cancel the invoice first, then change the order.`);
    const keep = new Set(input.items.map((i) => i.itemId).filter(Boolean) as string[]);
    let changed = o.items.some((i) => !keep.has(i.id));
    for (const it of o.items) if (!keep.has(it.id)) await tx.orderItem.delete({ where: { id: it.id } });
    for (const [k, i] of input.items.entries()) {
      const old = i.itemId ? o.items.find((x) => x.id === i.itemId) : undefined;
      const data = itemData(i, k);
      const job = { sheets: i.estimate?.sheets ?? null, ups: i.estimate?.ups ?? null, rush: !!input.rush, dueDate: input.promise || null };
      if (old) {
        if (old.productId !== data.productId || JSON.stringify(sorted(old.spec)) !== JSON.stringify(sorted(i.spec ?? null)) || old.name !== data.name) changed = true;
        await tx.orderItem.update({ where: { id: old.id }, data });
        if (old.job) await tx.job.update({ where: { id: old.job.id }, data: job });
      } else {
        changed = true;
        const it = await tx.orderItem.create({ data: { orderId, ...data } });
        if (i.artworkIds?.length) await tx.fileAsset.updateMany({ where: { id: { in: i.artworkIds } }, data: { orderId, orderItemId: it.id, cartToken: null } });
        await tx.job.create({ data: { number: await nextJobNo(tx), orderItemId: it.id, stage: 'PREPRESS', ...job, events: { create: { stage: 'PREPRESS', note: 'Added to the order', userName: s.name } } } });
      }
    }
    const artwork = input.artworkOk ? { artworkOkAt: o.artworkOkAt || new Date() } : changed ? { artworkOkAt: null, ...(o.status === 'APPROVED' || o.status === 'PROOF_SENT' ? { status: 'PLACED' as const } : {}) } : {};
    if (changed && !input.artworkOk) await tx.proof.updateMany({ where: { orderId, status: 'SENT' }, data: { status: 'CHANGES', response: 'Order changed before approval', respondedAt: new Date() } });
    await tx.order.update({ where: { id: orderId }, data: {
      fulfilment: input.fulfilment, terms: input.terms, ...shipData(input.ship, stateCode), ...totals, notes: input.notes || null,
      ...(input.bill ? { billName: input.bill.name || null, billGstin: input.bill.gstin || null, billAddress: input.bill.address || null } : {}),
      advanceDue: input.terms === 'ADVANCE' ? Math.min(totals.total, input.advance || advanceFor(totals.total)) : 0, dueDate: input.promise || null, dueFixed: !!input.promise, rzpOrderId: null, ...artwork,
    } });
    await syncMoney(tx, orderId);
    return changed;
  });
  await logActivity(s, 'order', orderId, 'changed', `New total ${inr2(totals.total)}${changed ? ', artwork needs approval again' : ''}`);
  await progress(orderId, s);
}
function sorted(v: unknown): unknown {
  if (Array.isArray(v)) return v.map(sorted);
  if (v && typeof v === 'object') return Object.fromEntries(Object.entries(v as Record<string, unknown>).filter(([, x]) => x !== undefined && x !== null && x !== '').sort(([a], [b]) => a.localeCompare(b)).map(([k, x]) => [k, sorted(x)]));
  return v;
}

/* ---------- moving forward ---------- */

/** Starts production as soon as both rules are met: artwork approved, and the money rule satisfied. Safe to call any time. */
export async function progress(orderId: string, s: Session | null = null) {
  const started = await inOrder(orderId, async (tx) => {
    const o = await tx.order.findUniqueOrThrow({ where: { id: orderId }, include: { items: { include: { job: true } } } });
    if (!beforeProduction(o.status) || !o.artworkOkAt) return false;
    if (neededToStart(o) > 0) { if (o.status !== 'APPROVED') await tx.order.update({ where: { id: orderId }, data: { status: 'APPROVED' } }); return false; }
    const now = new Date();
    const due = o.dueFixed && o.dueDate ? o.dueDate : addWorkingDays(now, Math.max(1, ...o.items.map(leadOf)));
    for (const it of o.items) {
      if (!it.job || it.job.stage !== 'PREPRESS') continue;
      const st = nextStage(routeOf(it.estimate), 'PREPRESS'), done = st === 'DONE';
      await tx.job.update({ where: { id: it.job.id }, data: { stage: st, startedAt: now, finishedAt: done ? now : null, dueDate: due, machineId: done ? null : await machineFor(tx, st, (it.estimate as Estimate | null)?.cut), events: { create: { stage: st, note: done ? 'No production needed' : 'Artwork approved, ready to run', userName: who(s, 'Paconia') } } } });
    }
    await tx.order.update({ where: { id: orderId }, data: { status: 'IN_PRODUCTION', dueDate: due } });
    await readyIfDone(tx, orderId);
    return true;
  });
  if (started) await logActivity(s, 'order', orderId, 'production started');
  return started;
}

/** Which kind of machine does a stage. */
export const roleFor = (stage: JobStage, cut?: CutType): MachineRole | null =>
  stage === 'PRINT' ? 'PRINTER' : stage === 'CUT' ? (cut === 'laser' ? 'LASER' : cut === 'guillotine' ? 'GUILLOTINE' : 'CUTTER') : stage === 'FINISH' ? 'BENCH' : null;
async function machineFor(tx: Tx, stage: JobStage, cut?: CutType) {
  const role = roleFor(stage, cut);
  if (!role) return null;
  return (await tx.machine.findFirst({ where: { role, status: 'ACTIVE' }, orderBy: { code: 'asc' } }))?.id || null;
}

async function readyIfDone(tx: Tx, orderId: string) {
  const o = await tx.order.findUniqueOrThrow({ where: { id: orderId }, include: { items: { include: { job: true } } } });
  if (o.status !== 'IN_PRODUCTION') return false;
  const jobs = o.items.map((i) => i.job).filter(Boolean);
  if (!jobs.length || !jobs.every((j) => j!.stage === 'DONE')) return false;
  await tx.order.update({ where: { id: orderId }, data: { status: 'READY' } });
  return true;
}

/* ---------- artwork ---------- */

export async function addProof(orderId: string, fileId: string, note: string, s: Session) {
  const v = await inOrder(orderId, async (tx) => {
    const o = await tx.order.findUniqueOrThrow({ where: { id: orderId } });
    if (!['PLACED', 'CHANGES_REQUESTED', 'PROOF_SENT'].includes(o.status)) stop('Proofs can only be sent before the artwork is approved');
    const last = await tx.proof.findFirst({ where: { orderId }, orderBy: { version: 'desc' } });
    if (last?.status === 'SENT') await tx.proof.update({ where: { id: last.id }, data: { status: 'CHANGES', response: last.response || 'Replaced by a newer proof', respondedAt: new Date() } });
    const version = (last?.version || 0) + 1;
    await tx.proof.create({ data: { orderId, version, fileId, note, createdById: s.userId } });
    await tx.order.update({ where: { id: orderId }, data: { status: 'PROOF_SENT', artworkOkAt: null } });
    return version;
  });
  await logActivity(s, 'order', orderId, 'proof sent', `Version ${v}${note ? ': ' + note : ''}`);
  return v;
}

/** The customer approved, on their order page or by telling staff. Production starts by itself if the money rule is met. */
export async function approveArtwork(orderId: string, s: Session | null, how: string) {
  await inOrder(orderId, async (tx) => {
    const o = await tx.order.findUniqueOrThrow({ where: { id: orderId } });
    if (!['PLACED', 'PROOF_SENT', 'CHANGES_REQUESTED'].includes(o.status)) stop('This artwork is already approved, or the order has moved on');
    const last = await tx.proof.findFirst({ where: { orderId }, orderBy: { version: 'desc' } });
    if (last && last.status !== 'APPROVED') await tx.proof.update({ where: { id: last.id }, data: { status: 'APPROVED', response: how, respondedAt: new Date() } });
    await tx.order.update({ where: { id: orderId }, data: { artworkOkAt: new Date() } });
  });
  await logActivity(s, 'order', orderId, 'artwork approved', how);
  return progress(orderId, s);
}

export async function askForChanges(orderId: string, comment: string, s: Session | null) {
  if (comment.trim().length < 3) stop('Tell us what to change');
  await inOrder(orderId, async (tx) => {
    const o = await tx.order.findUniqueOrThrow({ where: { id: orderId } });
    if (o.status !== 'PROOF_SENT') stop('There is no proof waiting for an answer');
    const last = await tx.proof.findFirst({ where: { orderId }, orderBy: { version: 'desc' } });
    if (last) await tx.proof.update({ where: { id: last.id }, data: { status: 'CHANGES', response: comment, respondedAt: new Date() } });
    await tx.order.update({ where: { id: orderId }, data: { status: 'CHANGES_REQUESTED' } });
  });
  await logActivity(s, 'order', orderId, 'changes asked', comment);
}

/* ---------- jobs ---------- */

/** Takes a job's materials out of stock. A reprint takes only its share. */
async function takeStock(tx: Tx, job: { id: string; number: string; stage: JobStage; reprintQty: number; orderItem: { qty: number; estimate: unknown } }, s: Session) {
  const est = job.orderItem.estimate as Estimate | null, share = job.reprintQty > 0 ? Math.min(1, job.reprintQty / job.orderItem.qty) : 1;
  const used: string[] = [];
  for (const m of est?.materials || []) {
    const row = await tx.material.findUnique({ where: { code: m.code } });
    if (!row) continue;
    const whole = row.category === 'MEDIA' || row.category === 'BLANK' || row.category === 'CONSUMABLE' || row.category === 'PACKING';
    const q = whole ? Math.ceil(m.qty * share) : Math.round(m.qty * share * 10000) / 10000;
    if (!(q > 0)) continue;
    await tx.material.update({ where: { id: row.id }, data: { onHand: { decrement: q } } });
    await tx.stockMove.create({ data: { materialId: row.id, qty: -q, type: 'ISSUE', ref: job.number, note: job.reprintQty > 0 ? `Reprint of ${job.reprintQty}` : 'Used on job', userId: s.userId } });
    used.push(`${q.toLocaleString('en-IN', { maximumFractionDigits: 2 })} ${row.uom} ${row.name}`);
  }
  await tx.job.update({ where: { id: job.id }, data: { materialsIssued: true, events: { create: { stage: job.stage, note: used.length ? `Taken from stock: ${used.join(', ')}` : 'No stock listed for this job', userName: s.name } } } });
  return used;
}

/** Finishes a job's current stage. Stock is taken out by itself when the first machine stage is finished. */
export async function advanceJob(jobId: string, s: Session) {
  const j0 = await db.job.findUniqueOrThrow({ where: { id: jobId }, include: { orderItem: true } });
  const orderId = j0.orderItem.orderId;
  return inOrder(orderId, async (tx) => {
    const job = await tx.job.findUniqueOrThrow({ where: { id: jobId }, include: { orderItem: { include: { order: true } } } });
    if (job.stage === 'PREPRESS') stop('The artwork must be approved and the payment rule met before this job can run');
    if (job.orderItem.order.status !== 'IN_PRODUCTION') stop(job.orderItem.order.status === 'CANCELLED' ? 'This order is cancelled' : 'This order is not in production');
    if (job.stage === 'DONE') return job;
    if (!job.materialsIssued) await takeStock(tx, job, s);
    const st = nextStage(routeOf(job.orderItem.estimate), job.stage), done = st === 'DONE';
    const up = await tx.job.update({ where: { id: jobId }, data: {
      stage: st, machineId: done || st === 'PACK' ? null : await machineFor(tx, st, (job.orderItem.estimate as Estimate | null)?.cut), finishedAt: done ? new Date() : null, ...(done ? { reprintQty: 0 } : {}),
      events: { create: { stage: st, note: done ? 'Packed' : `${STAGE_LABEL[job.stage]} finished`, userName: s.name } },
    } });
    if (done) await readyIfDone(tx, orderId);
    return up;
  });
}

/** Undoes the last finished stage (a wrong click). Stock already taken stays taken. */
export async function stepBackJob(jobId: string, s: Session) {
  const j0 = await db.job.findUniqueOrThrow({ where: { id: jobId }, include: { orderItem: true } });
  return inOrder(j0.orderItem.orderId, async (tx) => {
    const job = await tx.job.findUniqueOrThrow({ where: { id: jobId }, include: { orderItem: { include: { order: true } } } });
    if (!['IN_PRODUCTION', 'READY'].includes(job.orderItem.order.status)) stop('This order is no longer in production');
    const route = routeOf(job.orderItem.estimate), i = job.stage === 'DONE' ? route.length : route.indexOf(job.stage);
    if (i <= 1) stop('This job is already at its first stage');
    const st = route[i - 1];
    await tx.order.update({ where: { id: job.orderItem.orderId }, data: { status: 'IN_PRODUCTION' } });
    return tx.job.update({ where: { id: jobId }, data: { stage: st, finishedAt: null, machineId: st === 'PACK' ? null : await machineFor(tx, st, (job.orderItem.estimate as Estimate | null)?.cut), events: { create: { stage: st, note: `Sent back to ${STAGE_LABEL[st].toLowerCase()}`, userName: s.name } } } });
  });
}

/** Makes some pieces again after a mistake or damage. Stock for them is taken when they are printed. */
export async function reprintJob(jobId: string, qty: number, reason: string, s: Session) {
  const j0 = await db.job.findUniqueOrThrow({ where: { id: jobId }, include: { orderItem: true } });
  if (!Number.isInteger(qty) || qty < 1 || qty > j0.orderItem.qty) stop(`Enter how many pieces to make again, from 1 to ${j0.orderItem.qty}`);
  if (reason.trim().length < 3) stop('Say what went wrong');
  await inOrder(j0.orderItem.orderId, async (tx) => {
    const job = await tx.job.findUniqueOrThrow({ where: { id: jobId }, include: { orderItem: { include: { order: true } } } });
    if (['CANCELLED'].includes(job.orderItem.order.status) || beforeProduction(job.orderItem.order.status)) stop('Only a job that has already run can be made again');
    const st = nextStage(routeOf(job.orderItem.estimate), 'PREPRESS');
    if (st === 'DONE') stop('This item has no production steps');
    const due = addWorkingDays(new Date(), Math.min(2, leadOf(job.orderItem)));
    await tx.job.update({ where: { id: jobId }, data: { stage: st, reprintQty: qty, reprints: { increment: 1 }, materialsIssued: false, finishedAt: null, rush: true, dueDate: due, machineId: await machineFor(tx, st, (job.orderItem.estimate as Estimate | null)?.cut), events: { create: { stage: st, note: `Making ${qty} again: ${reason}`, userName: s.name } } } });
    await tx.order.update({ where: { id: job.orderItem.orderId }, data: { status: 'IN_PRODUCTION', dueDate: due } });
  });
  await logActivity(s, 'order', j0.orderItem.orderId, 'reprint', `${j0.number}: ${qty} pieces, ${reason}`);
}

/** Marks every job on the order packed, for work finished away from the board. */
export async function finishAllJobs(orderId: string, s: Session) {
  await inOrder(orderId, async (tx) => {
    const o = await tx.order.findUniqueOrThrow({ where: { id: orderId }, include: { items: { include: { job: true } } } });
    if (o.status !== 'IN_PRODUCTION') stop('This order is not in production');
    for (const it of o.items) {
      if (!it.job || it.job.stage === 'DONE') continue;
      if (!it.job.materialsIssued) await takeStock(tx, { ...it.job, orderItem: it }, s);
      await tx.job.update({ where: { id: it.job.id }, data: { stage: 'DONE', reprintQty: 0, finishedAt: new Date(), machineId: null, events: { create: { stage: 'DONE', note: 'Marked finished from the order', userName: s.name } } } });
    }
    await readyIfDone(tx, orderId);
  });
  await logActivity(s, 'order', orderId, 'all jobs finished');
}

export async function setPromise(orderId: string, date: Date | null, s: Session) {
  const o = await db.order.findUniqueOrThrow({ where: { id: orderId } });
  if (['COMPLETED', 'CANCELLED', 'DISPATCHED'].includes(o.status)) stop('This order is already closed');
  if (!date && o.status === 'IN_PRODUCTION') stop('Pick a date');
  await db.$transaction([
    db.order.update({ where: { id: orderId }, data: { dueDate: date, dueFixed: !!date } }),
    db.job.updateMany({ where: { orderItem: { orderId }, stage: { not: 'DONE' } }, data: { dueDate: date } }),
  ]);
  await logActivity(s, 'order', orderId, 'promise date', date ? date.toLocaleDateString('en-IN', { timeZone: 'Asia/Kolkata', day: 'numeric', month: 'short' }) : 'removed');
}

/* ---------- money ---------- */

/** Re-adds the payments on an order and sets its payment status. */
async function syncMoney(tx: Tx, orderId: string) {
  const o = await tx.order.findUniqueOrThrow({ where: { id: orderId }, include: { payments: true, creditNotes: true } });
  const paid = round2(o.payments.reduce((a, p) => a + num(p.amount), 0)), credited = round2(o.creditNotes.reduce((a, c) => a + num(c.total), 0));
  const due = round2(num(o.total) - credited), refunded = o.payments.some((p) => p.refund);
  const status = paid <= 0.5 ? (refunded ? 'REFUNDED' : due <= 0.5 && o.status !== 'CANCELLED' && num(o.total) > 0 && credited > 0 ? 'REFUNDED' : 'UNPAID') : paid + 0.5 >= due ? 'PAID' : 'PARTIAL';
  await tx.order.update({ where: { id: orderId }, data: { amountPaid: paid, credited, paymentStatus: status } });
}

export type PaymentIn = { amount: number; method: PayMethod; reference?: string | null; note?: string | null; rzpPaymentId?: string | null };
/** Records money received. Online payments are always accepted; typed-in ones cannot exceed the balance. */
export async function recordPayment(orderId: string, p: PaymentIn, s: Session | null) {
  const amount = round2(p.amount);
  if (!(amount > 0)) stop('Enter an amount above zero');
  const made = await inOrder(orderId, async (tx) => {
    if (p.rzpPaymentId) { const dup = await tx.payment.findUnique({ where: { rzpPaymentId: p.rzpPaymentId } }); if (dup) return null; }
    const o = await tx.order.findUniqueOrThrow({ where: { id: orderId } });
    if (!p.rzpPaymentId) {
      if (o.status === 'CANCELLED') stop('This order is cancelled');
      const bal = balanceOf(o);
      if (bal <= 0) stop('This order is already fully paid');
      if (amount > bal + 0.5) stop(`That is more than the balance of ${inr2(bal)}`);
    }
    const row = await tx.payment.create({ data: { number: await nextReceiptNo(tx), orderId, customerId: o.customerId, amount, method: p.method, reference: p.reference || null, note: p.note || null, rzpPaymentId: p.rzpPaymentId || null, createdById: s?.userId } });
    if (o.claim) await tx.$executeRaw`UPDATE "Order" SET "claim" = NULL WHERE id = ${orderId}`;
    await syncMoney(tx, orderId);
    return row;
  });
  if (!made) return db.payment.findUniqueOrThrow({ where: { rzpPaymentId: p.rzpPaymentId! } });
  await logActivity(s, 'order', orderId, 'payment received', `${inr2(amount)} by ${METHOD_LABEL[p.method] || p.method}${p.reference ? `, ref ${p.reference}` : ''}`);
  await progress(orderId, s);
  return made;
}

/** Money sent back to the customer. Only what is due back can be refunded. */
export async function recordRefund(orderId: string, p: Omit<PaymentIn, 'rzpPaymentId'>, s: Session) {
  const amount = round2(p.amount);
  if (!(amount > 0)) stop('Enter the amount returned');
  await inOrder(orderId, async (tx) => {
    const o = await tx.order.findUniqueOrThrow({ where: { id: orderId } });
    const back = refundDueOf(o);
    if (back <= 0) stop('Nothing is due back to this customer. Cancel the order or make a credit note first.');
    if (amount > back + 0.5) stop(`Only ${inr2(back)} is due back`);
    await tx.payment.create({ data: { number: await nextRefundNo(tx), orderId, customerId: o.customerId, amount: -amount, refund: true, method: p.method, reference: p.reference || null, note: p.note || null, createdById: s.userId } });
    await syncMoney(tx, orderId);
  });
  await logActivity(s, 'order', orderId, 'refunded', `${inr2(amount)} by ${METHOD_LABEL[p.method] || p.method}${p.reference ? `, ref ${p.reference}` : ''}`);
}

/** The customer says they paid by UPI or bank transfer. Staff check the bank and confirm. */
export async function claimPayment(orderId: string, ref: string) {
  const clean = ref.replace(/\s+/g, '').toUpperCase().slice(0, 40);
  if (!/^[A-Z0-9]{6,40}$/.test(clean)) stop('Enter the UPI or bank reference number from your payment app');
  await inOrder(orderId, async (tx) => {
    const o = await tx.order.findUniqueOrThrow({ where: { id: orderId } });
    const amount = neededToStart(o) || balanceOf(o);
    if (o.status === 'CANCELLED' || amount <= 0) stop('Nothing is due on this order');
    await tx.order.update({ where: { id: orderId }, data: { claim: { ref: clean, amount, at: new Date().toISOString() } } });
  });
  await logActivity(null, 'order', orderId, 'customer says paid', `Reference ${clean}`);
}
export async function dropClaim(orderId: string, s: Session) {
  await db.$executeRaw`UPDATE "Order" SET "claim" = NULL WHERE id = ${orderId}`;
  await logActivity(s, 'order', orderId, 'payment not found', 'The reference did not match any payment');
}

/* ---------- invoice and credit note ---------- */

export type InvoiceLine = { name: string; summary: string; hsn: string; qty: number; rate: number; amount: number; discount?: number; taxable?: number; gstRate: number };

/** Makes the tax invoice (one per order). Gives back the existing one if already made. */
export async function makeInvoice(orderId: string, s: Session | null, dueDays?: number, outer?: Tx) {
  const run = async (tx: Tx) => {
    const existing = await tx.invoice.findFirst({ where: { orderId, cancelled: false } });
    if (existing) return existing;
    const o = await tx.order.findUniqueOrThrow({ where: { id: orderId }, include: { items: { orderBy: { sort: 'asc' } }, customer: true } });
    if (o.status === 'CANCELLED') stop('A cancelled order cannot be invoiced');
    const prefs = await getInvoicePrefs(), c = o.customer, sub = num(o.subtotal), disc = num(o.discount);
    let given = 0;
    const lines: InvoiceLine[] = o.items.map((i, k) => {
      const amount = num(i.lineTotal), d = k === o.items.length - 1 ? round2(disc - given) : round2(sub > 0 ? (amount / sub) * disc : 0);
      given = round2(given + d);
      return { name: i.name, summary: i.summary, hsn: i.hsn, qty: i.qty, rate: num(i.unitPrice), amount, discount: d, taxable: round2(amount - d), gstRate: i.gstRate };
    });
    if (num(o.shipping) > 0) {
      const main = lines.reduce((a, l) => (l.amount > a.amount ? l : a), lines[0]);
      lines.push({ name: 'Packing and delivery', summary: 'Courier to the delivery address', hsn: main.hsn, qty: 1, rate: num(o.shipping), amount: num(o.shipping), discount: 0, taxable: num(o.shipping), gstRate: main.gstRate });
    }
    const code = o.shipStateCode || c.stateCode || SELLER_STATE_CODE;
    const own = [c.line1, c.line2, c.city, c.state || stateName(c.stateCode), c.pincode].filter(Boolean).join(', '), ship = [o.shipLine1, o.shipLine2, o.shipCity, o.shipState, o.shipPincode].filter(Boolean).join(', ');
    const issuedAt = new Date(), days = dueDays ?? (o.terms === 'CREDIT' ? c.creditDays || prefs.creditDays : 0);
    return tx.invoice.create({ data: {
      number: await nextInvoiceNo(prefs.prefix, tx), orderId, customerId: c.id, issuedAt, dueDate: addDays(issuedAt, days), placeOfSupply: `${stateName(code)} (${code})`, interstate: code !== SELLER_STATE_CODE,
      billName: o.billName || c.company || c.name, billGstin: o.billGstin || c.gstin, billAddress: o.billAddress || (c.line1 ? own : ship) || own || 'Collected at the studio', lines: lines as unknown as Prisma.InputJsonValue,
      taxable: o.taxable, cgst: o.cgst, sgst: o.sgst, igst: o.igst, roundOff: o.roundOff, total: o.total, createdById: s?.userId,
    } });
  };
  const inv = outer ? await run(outer) : await inOrder(orderId, run);
  if (!outer) await logActivity(s, 'order', orderId, 'invoice made', inv.number);
  return inv;
}

/** Cancels an invoice made this month, before the goods left. Older or delivered ones need a credit note. */
export async function cancelInvoice(orderId: string, reason: string, s: Session) {
  await inOrder(orderId, async (tx) => {
    const o = await tx.order.findUniqueOrThrow({ where: { id: orderId }, include: { invoices: { where: { cancelled: false } } } });
    const inv = o.invoices[0];
    if (!inv) return stop('There is no invoice to cancel');
    if (o.handedAt) stop('The goods have left, so this invoice needs a credit note instead');
    if (inv.issuedAt < monthRange().start) stop('This invoice belongs to an earlier month, so it needs a credit note instead');
    await tx.invoice.update({ where: { id: inv.id }, data: { cancelled: true, cancelReason: reason || 'Cancelled before delivery' } });
  });
  await logActivity(s, 'order', orderId, 'invoice cancelled', reason);
}

/** GST credit note for returns, shortages and price corrections after an invoice. `amount` includes GST. */
export async function makeCreditNote(orderId: string, amount: number, reason: string, s: Session | null, outer?: Tx) {
  const run = async (tx: Tx) => {
    const o = await tx.order.findUniqueOrThrow({ where: { id: orderId }, include: { invoices: { where: { cancelled: false } }, creditNotes: true } });
    const inv = o.invoices[0];
    if (!inv) return stop('Make the invoice first. A credit note always refers to an invoice.');
    const done = o.creditNotes.reduce((a, c) => a + num(c.total), 0), left = round2(num(inv.total) - done), amt = Math.round(amount);
    if (!(amt > 0)) stop('Enter the amount to credit, including GST');
    if (amt > left + 0.5) stop(`Only ${inr2(left)} of this invoice is left to credit`);
    const f = Math.min(1, amt / num(inv.total)), part = (v: unknown) => round2(num(v) * f);
    const taxable = part(inv.taxable), cgst = part(inv.cgst), sgst = part(inv.sgst), igst = part(inv.igst);
    const lines = (inv.lines as unknown as InvoiceLine[]).map((l) => ({ name: l.name, hsn: l.hsn, gstRate: l.gstRate, taxable: round2((l.taxable ?? l.amount) * f) }));
    const cn = await tx.creditNote.create({ data: { number: await nextCreditNoteNo((await getInvoicePrefs()).prefix, tx), invoiceId: inv.id, orderId, reason, lines, taxable, cgst, sgst, igst, roundOff: round2(amt - (taxable + cgst + sgst + igst)), total: amt, createdById: s?.userId } });
    await syncMoney(tx, orderId);
    return cn;
  };
  if (reason.trim().length < 3) stop('Choose a reason for the credit note');
  const cn = outer ? await run(outer) : await inOrder(orderId, run);
  await logActivity(s, 'order', orderId, 'credit note', `${cn.number}, ${inr2(cn.total)}, ${reason}`);
  return cn;
}

/* ---------- hand over, deliver, cancel ---------- */

export type HandOver = { courier?: string; awb?: string; /** Owner or manager only: let the goods go now and collect the balance within this many days. */ laterDays?: number };
export async function handOver(orderId: string, h: HandOver, s: Session) {
  const r = await inOrder(orderId, async (tx) => {
    const o = await tx.order.findUniqueOrThrow({ where: { id: orderId } });
    if (o.status !== 'READY') stop('Only orders that are ready can be handed over');
    const courier = h.courier?.trim() || null, awb = h.awb?.trim() || null;
    if (o.fulfilment === 'COURIER' && (!courier || !awb)) stop('Enter the courier and the tracking number');
    const due = neededToHandOver(o);
    let dueDays: number | undefined;
    if (due > 0) {
      if (!h.laterDays) stop(`${inr2(due)} is still due. Record the payment first.`);
      if (!isBoss(s.role)) stop(`${inr2(due)} is still due. Only the owner or a manager can let goods go before payment.`);
      dueDays = Math.min(90, Math.max(1, Math.floor(h.laterDays!)));
      await tx.order.update({ where: { id: orderId }, data: { terms: 'CREDIT' } });
    }
    const inv = await makeInvoice(orderId, s, dueDays, tx);
    if (dueDays !== undefined) await tx.invoice.update({ where: { id: inv.id }, data: { dueDate: addDays(new Date(), dueDays) } });
    const status = o.fulfilment === 'COURIER' ? 'DISPATCHED' as const : 'COMPLETED' as const;
    await tx.order.update({ where: { id: orderId }, data: { status, handedAt: o.handedAt || new Date(), ...(courier ? { courier, awb } : {}) } });
    return { status, invoice: inv.number, courier, awb, dueDays };
  });
  await logActivity(s, 'order', orderId, r.status === 'DISPATCHED' ? 'sent by courier' : 'handed over', `${r.courier ? `${r.courier} ${r.awb}, ` : ''}invoice ${r.invoice}${r.dueDays ? `, balance due in ${r.dueDays} days` : ''}`);
  return r;
}

export async function markDelivered(orderId: string, s: Session) {
  await inOrder(orderId, async (tx) => {
    const o = await tx.order.findUniqueOrThrow({ where: { id: orderId } });
    if (o.status !== 'DISPATCHED') stop('Only orders sent by courier can be marked delivered');
    await tx.order.update({ where: { id: orderId }, data: { status: 'COMPLETED' } });
  });
  await logActivity(s, 'order', orderId, 'delivered');
}

export const CAN_CANCEL: Role[] = ['OWNER', 'MANAGER', 'ACCOUNTS'];
/** Cancels an order that has not left. Money already paid then shows as a refund to make. */
export async function cancelOrder(orderId: string, reason: string, s: Session | null, returnStock = false) {
  if (s && !CAN_CANCEL.includes(s.role)) stop('Only the owner, a manager or accounts can cancel orders');
  const why = reason.trim() || 'No reason given';
  const back = await inOrder(orderId, async (tx) => {
    const o = await tx.order.findUniqueOrThrow({ where: { id: orderId }, include: { invoices: { where: { cancelled: false } }, items: { include: { job: true } } } });
    if (o.status === 'CANCELLED') stop('This order is already cancelled');
    if (o.handedAt || ['DISPATCHED', 'COMPLETED'].includes(o.status)) stop('The goods have left. Make a credit note for the return instead.');
    const inv = o.invoices[0];
    if (inv) {
      if (inv.issuedAt >= monthRange().start) await tx.invoice.update({ where: { id: inv.id }, data: { cancelled: true, cancelReason: why } });
      else await makeCreditNote(orderId, num(inv.total), `Order cancelled: ${why}`, s, tx);
    }
    if (returnStock) for (const it of o.items) {
      if (!it.job?.materialsIssued) continue;
      const moves = await tx.stockMove.findMany({ where: { ref: it.job.number, type: 'ISSUE' } });
      for (const m of moves) {
        await tx.material.update({ where: { id: m.materialId }, data: { onHand: { increment: -num(m.qty) } } });
        await tx.stockMove.create({ data: { materialId: m.materialId, qty: -num(m.qty), type: 'RETURN', ref: it.job.number, note: 'Order cancelled, unused stock returned', userId: s?.userId } });
      }
    }
    await tx.proof.updateMany({ where: { orderId, status: 'SENT' }, data: { status: 'CHANGES', response: 'Order cancelled', respondedAt: new Date() } });
    await tx.order.update({ where: { id: orderId }, data: { status: 'CANCELLED', cancelReason: why } });
    await tx.$executeRaw`UPDATE "Order" SET "claim" = NULL WHERE id = ${orderId}`;
    await syncMoney(tx, orderId);
    return num(o.amountPaid);
  });
  await logActivity(s, 'order', orderId, 'cancelled', `${why}${back > 0 ? `. ${inr2(back)} to refund` : ''}`);
  return { refundDue: back };
}

/** Days a website order waits for its first payment before it closes by itself. */
export const UNPAID_DAYS = 7;
export async function closeUnpaid() {
  const old = await db.order.findMany({ where: { channel: 'ONLINE', status: 'PLACED', terms: 'PREPAID', paymentStatus: 'UNPAID', placedAt: { lt: addDays(new Date(), -UNPAID_DAYS) } }, select: { id: true, claim: true }, take: 50 });
  for (const o of old) if (!o.claim) await cancelOrder(o.id, `Not paid within ${UNPAID_DAYS} days`, null).catch(() => null);
  return old.length;
}

export async function saveNote(orderId: string, text: string) {
  await db.order.update({ where: { id: orderId }, data: { internalNotes: text.slice(0, 4000) || null } });
}

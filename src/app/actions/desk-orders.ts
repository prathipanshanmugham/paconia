'use server';
import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { z } from 'zod';
import { db } from '@/lib/db';
import { requireStaff, type Area, type Session } from '@/lib/auth';
import { LineIn, buildItems } from '@/lib/lines';
import {
  RuleError, addProof, advanceJob, approveArtwork, askForChanges, attempt, cancelInvoice, cancelOrder, createOrder, dropClaim, finishAllJobs, handOver, makeCreditNote, makeInvoice, markDelivered, neededToStart, balanceOf,
  recordPayment, recordRefund, reprintJob, saveNote, setPromise, stepBackJob, updateOrder, type NewItem, type OrderInput,
} from '@/lib/orders';
import { stateFromPin, stateName } from '@/lib/gst';
import { resolveCustomer } from '@/lib/customers';
import { checkUpload, storeFile } from '@/lib/files';
import { logActivity } from '@/lib/activity';
import { fromDateInput, inr2, num, round2 } from '@/lib/format';
import type { FormResult } from '@/components/FormMessage';
import type { Order, PayMethod } from '@/generated/prisma/client';

const str = (fd: FormData, k: string) => String(fd.get(k) ?? '').trim();
const METHODS = ['CASH', 'UPI', 'CARD', 'BANK', 'CHEQUE', 'RAZORPAY'];
const refresh = (o?: { number: string; token: string }) => { revalidatePath('/desk', 'layout'); if (o) revalidatePath(`/o/${o.token}`); };

/* ---------- new order, change order ---------- */

const Payload = z.object({
  customer: z.unknown().optional(), lines: z.array(z.unknown()).min(1, 'Add at least one item'), discount: z.number().min(0), notes: z.string().max(2000).optional(),
  fulfilment: z.enum(['PICKUP', 'COURIER']), terms: z.enum(['PREPAID', 'PAY_ON_PICKUP', 'CREDIT', 'ADVANCE']), shipping: z.number().min(0), artworkOk: z.boolean(), rush: z.boolean(), promise: z.string().optional(),
  ship: z.object({ line1: z.string(), line2: z.string().optional(), city: z.string(), pincode: z.string(), stateCode: z.string() }).nullable(),
  paidNow: z.number().min(0).default(0), payMethod: z.string().default('UPI'), payRef: z.string().max(80).optional(),
});

async function read(fd: FormData): Promise<{ error: string } | { f: z.infer<typeof Payload>; items: NewItem[] }> {
  let raw: unknown;
  try { raw = JSON.parse(String(fd.get('payload'))); } catch { return { error: 'Could not read the form. Reload the page and try again.' }; }
  const p = Payload.safeParse(raw);
  if (!p.success) return { error: p.error.issues[0].message };
  const lines = z.array(LineIn).safeParse(p.data.lines);
  if (!lines.success) return { error: lines.error.issues[0].message };
  const built = await buildItems(lines.data);
  if ('error' in built) return built;
  const f = p.data, sub = built.items.reduce((a, i) => a + i.lineTotal, 0);
  if (f.discount > sub) return { error: 'The discount is more than the items cost' };
  if (f.fulfilment === 'COURIER' && (!f.ship?.line1.trim() || !f.ship.city.trim() || !/^\d{6}$/.test(f.ship.pincode))) return { error: 'Enter the delivery address, city and a 6-digit pincode' };
  if (f.promise && !fromDateInput(f.promise)) return { error: 'Pick a valid date' };
  return { f, items: built.items };
}
const shipOf = (f: z.infer<typeof Payload>, c: { company: string | null; name: string; phone: string }): OrderInput['ship'] =>
  f.fulfilment === 'COURIER' && f.ship ? { name: c.company || c.name, phone: c.phone, line1: f.ship.line1.trim(), line2: f.ship.line2?.trim() || null, city: f.ship.city.trim(), pincode: f.ship.pincode, stateCode: f.ship.stateCode || stateFromPin(f.ship.pincode), state: stateName(f.ship.stateCode || stateFromPin(f.ship.pincode)) } : null;

export async function createDeskOrder(_p: FormResult, fd: FormData): Promise<FormResult> {
  const s = await requireStaff('orders');
  const r = await read(fd);
  if ('error' in r) return r;
  const { f, items } = r;
  const cust = await resolveCustomer(f.customer);
  if ('error' in cust) return cust;
  const c = await db.customer.findUniqueOrThrow({ where: { id: cust.id } });
  if (f.paidNow > 0 && !METHODS.includes(f.payMethod)) return { error: 'Choose how the money was paid' };
  if (f.fulfilment === 'COURIER' && f.ship && !c.line1) await db.customer.update({ where: { id: c.id }, data: { line1: f.ship.line1, line2: f.ship.line2 || null, city: f.ship.city, pincode: f.ship.pincode, ...(c.gstin ? {} : { stateCode: f.ship.stateCode, state: stateName(f.ship.stateCode) }) } });
  const made = await attempt(() => createOrder({
    customerId: c.id, channel: c.creditDays > 0 || c.gstin || c.company ? 'B2B' : 'COUNTER', items, fulfilment: f.fulfilment, terms: f.terms, ship: shipOf(f, c), shipping: f.fulfilment === 'COURIER' ? round2(f.shipping) : 0,
    discount: round2(f.discount), notes: f.notes || null, artworkOk: f.artworkOk, rush: f.rush, promise: f.promise ? fromDateInput(f.promise) : null,
  }, s));
  if (!made.ok) return { error: made.error };
  const o = made.value;
  if (f.paidNow > 0) await attempt(() => recordPayment(o.id, { amount: Math.min(f.paidNow, num(o.total)), method: f.payMethod as PayMethod, reference: f.payRef || null, note: 'Paid when ordering' }, s));
  refresh();
  redirect(`/desk/orders/${o.number}?new=1`);
}

export async function changeDeskOrder(_p: FormResult, fd: FormData): Promise<FormResult> {
  const s = await requireStaff('orders');
  const o = await db.order.findUnique({ where: { id: str(fd, 'orderId') }, include: { customer: true } });
  if (!o) return { error: 'Order not found' };
  const r = await read(fd);
  if ('error' in r) return r;
  const { f, items } = r;
  const done = await attempt(() => updateOrder(o.id, {
    items, fulfilment: f.fulfilment, terms: f.terms, ship: shipOf(f, o.customer), shipping: f.fulfilment === 'COURIER' ? round2(f.shipping) : 0, discount: round2(f.discount), notes: f.notes || null,
    artworkOk: f.artworkOk, rush: f.rush, promise: f.promise ? fromDateInput(f.promise) : null,
  }, s));
  if (!done.ok) return { error: done.error };
  refresh(o);
  redirect(`/desk/orders/${o.number}?changed=1`);
}

/* ---------- the next step, one action each ---------- */

/** Finds the order, runs one rule-checked operation, and reports the result in place. */
async function act(fd: FormData, area: Area, fn: (o: Order, s: Session) => Promise<string | void>): Promise<FormResult> {
  const s = await requireStaff(area);
  const o = await db.order.findUnique({ where: { number: str(fd, 'number') } });
  if (!o) return { error: 'Order not found' };
  const r = await attempt(() => fn(o, s));
  if (!r.ok) return { error: r.error };
  refresh(o);
  return { ok: true, message: r.value || 'Saved', t: Date.now() };
}

export async function sendProof(_p: FormResult, fd: FormData): Promise<FormResult> {
  const file = fd.get('file');
  if (!(file instanceof File) || !file.size) return { error: 'Attach the proof (a PDF or a picture)' };
  const bad = checkUpload(file);
  if (bad) return { error: bad };
  return act(fd, 'orders', async (o, s) => {
    const stored = await storeFile(file, { kind: 'PROOF', uploadedById: s.userId, orderId: o.id });
    const v = await addProof(o.id, stored.id, str(fd, 'note').slice(0, 1000), s);
    return `Proof ${v} is on the customer’s order page. Send them the link on WhatsApp.`;
  });
}
export async function approveAction(_p: FormResult, fd: FormData): Promise<FormResult> {
  return act(fd, 'orders', async (o, s) => {
    const how = { phone: 'Approved on the phone', whatsapp: 'Approved on WhatsApp', counter: 'Approved in person', print: 'Customer sent a print-ready file' }[str(fd, 'how')] || 'Approved';
    const started = await approveArtwork(o.id, s, `${how}, recorded by ${s.name}`);
    return started ? 'Approved. The job is on the production board.' : 'Approved. Printing starts by itself when the payment comes in.';
  });
}
export async function changesAction(_p: FormResult, fd: FormData): Promise<FormResult> {
  return act(fd, 'orders', async (o, s) => { await askForChanges(o.id, str(fd, 'comment').slice(0, 1000), s); return 'Noted. Send a corrected proof when it is ready.'; });
}
export async function paymentAction(_p: FormResult, fd: FormData): Promise<FormResult> {
  const method = str(fd, 'method');
  if (!METHODS.includes(method)) return { error: 'Choose how it was paid' };
  return act(fd, 'orders', async (o, s) => { const amount = round2(Number(fd.get('amount'))); await recordPayment(o.id, { amount, method: method as PayMethod, reference: str(fd, 'reference') || null }, s); return `${inr2(amount)} received`; });
}
export async function claimAction(_p: FormResult, fd: FormData): Promise<FormResult> {
  return act(fd, 'orders', async (o, s) => {
    const c = o.claim as { ref: string; amount: number } | null;
    if (!c) return 'Already checked';
    if (str(fd, 'found') !== 'yes') { await dropClaim(o.id, s); return 'Marked as not found. The customer can enter the reference again.'; }
    const amount = round2(Number(fd.get('amount')) || c.amount || neededToStart(o) || balanceOf(o));
    await recordPayment(o.id, { amount, method: str(fd, 'method') === 'BANK' ? 'BANK' : 'UPI', reference: c.ref }, s);
    return `${inr2(amount)} received`;
  });
}
export async function refundAction(_p: FormResult, fd: FormData): Promise<FormResult> {
  const method = str(fd, 'method');
  if (!METHODS.includes(method)) return { error: 'Choose how it was returned' };
  return act(fd, 'orders', async (o, s) => {
    if (!['OWNER', 'MANAGER', 'ACCOUNTS'].includes(s.role)) throw new RuleError('Only the owner, a manager or accounts can record refunds');
    const amount = round2(Number(fd.get('amount'))); await recordRefund(o.id, { amount, method: method as PayMethod, reference: str(fd, 'reference') || null }, s); return `${inr2(amount)} refund recorded`;
  });
}
export async function finishJobsAction(_p: FormResult, fd: FormData): Promise<FormResult> {
  return act(fd, 'production', async (o, s) => { await finishAllJobs(o.id, s); return 'All jobs are finished. The order is ready.'; });
}
export async function handOverAction(_p: FormResult, fd: FormData): Promise<FormResult> {
  return act(fd, 'orders', async (o, s) => {
    const r = await handOver(o.id, { courier: str(fd, 'courier') === 'Other' ? str(fd, 'courierOther') : str(fd, 'courier'), awb: str(fd, 'awb'), laterDays: Number(fd.get('laterDays')) || undefined }, s);
    return r.status === 'DISPATCHED' ? `Sent. Invoice ${r.invoice} is made.` : `Handed over. Invoice ${r.invoice} is made.`;
  });
}
export async function deliveredAction(_p: FormResult, fd: FormData): Promise<FormResult> { return act(fd, 'orders', async (o, s) => { await markDelivered(o.id, s); return 'Marked as delivered'; }); }
export async function cancelAction(_p: FormResult, fd: FormData): Promise<FormResult> {
  return act(fd, 'orders', async (o, s) => { const r = await cancelOrder(o.id, str(fd, 'reason'), s, fd.get('returnStock') === 'yes'); return r.refundDue > 0 ? `Cancelled. ${inr2(r.refundDue)} is now due back to the customer.` : 'Cancelled'; });
}
export async function creditNoteAction(_p: FormResult, fd: FormData): Promise<FormResult> {
  return act(fd, 'accounts', async (o, s) => { const n = await makeCreditNote(o.id, round2(Number(fd.get('amount'))), str(fd, 'reason'), s); return `Credit note ${n.number} is made`; });
}
export async function cancelInvoiceAction(_p: FormResult, fd: FormData): Promise<FormResult> { return act(fd, 'accounts', async (o, s) => { await cancelInvoice(o.id, str(fd, 'reason') || 'Order changed', s); return 'Invoice cancelled'; }); }
export async function noteAction(_p: FormResult, fd: FormData): Promise<FormResult> { return act(fd, 'orders', async (o) => { await saveNote(o.id, str(fd, 'internalNotes')); return 'Note saved'; }); }
export async function promiseAction(_p: FormResult, fd: FormData): Promise<FormResult> { return act(fd, 'orders', async (o, s) => { const d = str(fd, 'date'); await setPromise(o.id, d ? fromDateInput(d) : null, s); return d ? 'Date saved' : 'Date removed. It is worked out when printing starts.'; }); }

export async function makeInvoiceAction(fd: FormData) {
  const s = await requireStaff('orders');
  const o = await db.order.findUniqueOrThrow({ where: { number: str(fd, 'number') } });
  const r = await attempt(() => makeInvoice(o.id, s));
  refresh(o);
  redirect(r.ok ? `/print/invoice/${r.value.id}` : `/desk/orders/${o.number}?err=${encodeURIComponent(r.error)}`);
}

/* ---------- jobs ---------- */

async function onJob(fd: FormData, fn: (id: string, s: Session) => Promise<string>): Promise<FormResult> {
  const s = await requireStaff('production');
  const r = await attempt(() => fn(str(fd, 'jobId'), s));
  if (!r.ok) return { error: r.error };
  refresh();
  return { ok: true, message: r.value, t: Date.now() };
}
export async function moveJob(_p: FormResult, fd: FormData): Promise<FormResult> { return onJob(fd, async (id, s) => { await advanceJob(id, s); return 'Moved on'; }); }
export async function backJob(_p: FormResult, fd: FormData): Promise<FormResult> { return onJob(fd, async (id, s) => { await stepBackJob(id, s); return 'Sent back one step'; }); }
export async function redoJob(_p: FormResult, fd: FormData): Promise<FormResult> { return onJob(fd, async (id, s) => { await reprintJob(id, Math.floor(Number(fd.get('qty'))), str(fd, 'reason'), s); return 'Back on the board, marked urgent'; }); }
export async function setJobMachine(_p: FormResult, fd: FormData): Promise<FormResult> {
  return onJob(fd, async (id, s) => {
    const j = await db.job.update({ where: { id }, data: { machineId: str(fd, 'machineId') || null }, include: { machine: true } });
    await db.jobEvent.create({ data: { jobId: id, stage: j.stage, note: `Machine: ${j.machine?.name || 'none'}`, userName: s.name } });
    return 'Machine saved';
  });
}
export async function toggleRush(_p: FormResult, fd: FormData): Promise<FormResult> {
  return onJob(fd, async (id) => { const j = await db.job.findUniqueOrThrow({ where: { id } }); await db.job.update({ where: { id }, data: { rush: !j.rush } }); return j.rush ? 'No longer urgent' : 'Marked urgent'; });
}
export async function logShare(number: string, what: string) {
  const s = await requireStaff('orders');
  const o = await db.order.findUnique({ where: { number } });
  if (o) await logActivity(s, 'order', o.id, 'message opened', what);
}

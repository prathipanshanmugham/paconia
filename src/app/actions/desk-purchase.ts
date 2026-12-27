'use server';
import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { z } from 'zod';
import { db } from '@/lib/db';
import { requireStaff, type Session } from '@/lib/auth';
import { nextPoNo } from '@/lib/numbering';
import { logActivity } from '@/lib/activity';
import { GST_RATES } from '@/lib/gst';
import { addDays, fromDateInput, inr2, num, round2 } from '@/lib/format';
import type { FormResult } from '@/components/FormMessage';
import type { PayMethod } from '@/generated/prisma/client';

const METHODS = ['CASH', 'UPI', 'CARD', 'BANK', 'CHEQUE'];
const str = (fd: FormData, k: string) => String(fd.get(k) ?? '').trim();
const PoIn = z.object({
  vendorId: z.string().min(1, 'Choose a vendor'), expectedDays: z.number().int().min(0).max(90), notes: z.string().max(1000).optional(),
  lines: z.array(z.object({ materialId: z.string().min(1), qty: z.number().positive('Quantities must be above zero'), rate: z.number().min(0), gstRate: z.number().refine((n) => GST_RATES.includes(n), 'GST must be 0%, 5% or 18%') })).min(1, 'Add at least one material'),
  /** draft = only a note; order = sent to the vendor; received = the goods are already here. */
  mode: z.enum(['draft', 'order', 'received']), billNo: z.string().max(60).optional(), paidBy: z.string().optional(), paidRef: z.string().max(80).optional(),
});
const sums = (ls: { qty: unknown; rate: unknown; gstRate: number }[]) => {
  const subtotal = round2(ls.reduce((a, l) => a + num(l.qty) * num(l.rate), 0)), gst = round2(ls.reduce((a, l) => a + (num(l.qty) * num(l.rate) * l.gstRate) / 100, 0));
  return { subtotal, gst, total: round2(subtotal + gst) };
};

/** Puts goods into stock. A free sample (rate 0) never wipes out the known cost. */
async function takeIn(poId: string, got: { lineId: string; qty: number }[], ref: string, s: Session) {
  const po = await db.purchaseOrder.findUniqueOrThrow({ where: { id: poId }, include: { lines: true } });
  await db.$transaction(async (tx) => {
    for (const g of got) {
      const l = po.lines.find((x) => x.id === g.lineId)!;
      await tx.purchaseLine.update({ where: { id: l.id }, data: { receivedQty: { increment: g.qty } } });
      await tx.material.update({ where: { id: l.materialId }, data: { onHand: { increment: g.qty }, ...(num(l.rate) > 0 ? { cost: l.rate } : {}) } });
      await tx.stockMove.create({ data: { materialId: l.materialId, qty: g.qty, type: 'PURCHASE', ref: po.number, note: ref ? `Vendor bill ${ref}` : 'Received', userId: s.userId } });
    }
    const fresh = await tx.purchaseLine.findMany({ where: { poId } });
    if (fresh.every((l) => num(l.receivedQty) + 0.001 >= num(l.qty))) await tx.purchaseOrder.update({ where: { id: poId }, data: { status: 'RECEIVED', receivedAt: new Date() } });
  });
}

export async function createPO(_p: FormResult, fd: FormData): Promise<FormResult> {
  const s = await requireStaff('stock');
  let raw: unknown;
  try { raw = JSON.parse(String(fd.get('payload'))); } catch { return { error: 'Could not read the form' }; }
  const r = PoIn.safeParse(raw);
  if (!r.success) return { error: r.error.issues[0].message };
  const f = r.data;
  if (f.paidBy && !METHODS.includes(f.paidBy)) return { error: 'Choose how it was paid' };
  const po = await db.purchaseOrder.create({
    data: {
      number: await nextPoNo(), vendorId: f.vendorId, status: f.mode === 'draft' ? 'DRAFT' : 'ORDERED', orderedAt: f.mode === 'draft' ? null : new Date(), expectedAt: addDays(new Date(), f.mode === 'received' ? 0 : f.expectedDays), notes: f.notes || null, billNo: f.billNo || null,
      ...(f.paidBy ? { paidAt: new Date(), paidBy: f.paidBy as PayMethod, paidRef: f.paidRef || null } : {}), ...sums(f.lines), lines: { create: f.lines.map((l) => ({ materialId: l.materialId, qty: l.qty, rate: l.rate, gstRate: l.gstRate })) },
    }, include: { lines: true },
  });
  if (f.mode === 'received') await takeIn(po.id, po.lines.map((l) => ({ lineId: l.id, qty: num(l.qty) })), f.billNo || '', s);
  await logActivity(s, 'po', po.id, 'created', `${po.number}, ${inr2(po.total)}`);
  revalidatePath('/desk', 'layout');
  redirect(`/desk/stock/po/${po.number}`);
}

async function onPo(fd: FormData, fn: (po: { id: string; number: string; status: string }, s: Session) => Promise<{ error: string } | string>): Promise<FormResult> {
  const s = await requireStaff('stock');
  const po = await db.purchaseOrder.findUnique({ where: { number: str(fd, 'number') } });
  if (!po) return { error: 'Purchase not found' };
  const r = await fn(po, s);
  if (typeof r !== 'string') return r;
  revalidatePath('/desk', 'layout');
  return { ok: true, message: r, t: Date.now() };
}

export async function orderPo(_p: FormResult, fd: FormData): Promise<FormResult> {
  return onPo(fd, async (po, s) => { if (po.status !== 'DRAFT') return { error: 'This is already ordered' }; await db.purchaseOrder.update({ where: { id: po.id }, data: { status: 'ORDERED', orderedAt: new Date() } }); await logActivity(s, 'po', po.id, 'ordered'); return 'Marked as ordered'; });
}

/** Adds what arrived to stock, and closes the purchase when everything is in. */
export async function receivePO(_p: FormResult, fd: FormData): Promise<FormResult> {
  return onPo(fd, async (po, s) => {
    if (po.status !== 'ORDERED') return { error: 'Mark it as ordered first' };
    const lines = await db.purchaseLine.findMany({ where: { poId: po.id }, include: { material: true } });
    const got: { lineId: string; qty: number }[] = [];
    for (const l of lines) {
      const q = round2(Number(fd.get(`qty_${l.id}`) || 0));
      if (!(q >= 0)) return { error: 'Quantities cannot be negative' };
      if (q > num(l.qty) - num(l.receivedQty) + 0.001) return { error: `${l.material.name}: that is more than the quantity still due` };
      if (q > 0) got.push({ lineId: l.id, qty: q });
    }
    if (!got.length) return { error: 'Enter the quantity received for at least one item' };
    const bill = str(fd, 'billNo');
    if (bill) await db.purchaseOrder.update({ where: { id: po.id }, data: { billNo: bill } });
    await takeIn(po.id, got, bill, s);
    await logActivity(s, 'po', po.id, 'received', bill || undefined);
    return 'Added to stock';
  });
}

/** Closes a purchase when the rest will not come. Its totals then cover only what arrived. */
export async function closePo(_p: FormResult, fd: FormData): Promise<FormResult> {
  return onPo(fd, async (po, s) => {
    if (!['DRAFT', 'ORDERED'].includes(po.status)) return { error: 'This purchase is already closed' };
    const lines = await db.purchaseLine.findMany({ where: { poId: po.id } });
    const any = lines.some((l) => num(l.receivedQty) > 0);
    if (!any) await db.purchaseOrder.update({ where: { id: po.id }, data: { status: 'CANCELLED', closeNote: str(fd, 'note') || null } });
    else await db.purchaseOrder.update({ where: { id: po.id }, data: { status: 'RECEIVED', receivedAt: new Date(), closeNote: str(fd, 'note') || 'Closed before everything arrived', ...sums(lines.map((l) => ({ qty: l.receivedQty, rate: l.rate, gstRate: l.gstRate }))) } });
    await logActivity(s, 'po', po.id, any ? 'closed short' : 'cancelled', str(fd, 'note') || undefined);
    return any ? 'Closed. The totals now cover only what arrived.' : 'Cancelled';
  });
}

export async function payPo(_p: FormResult, fd: FormData): Promise<FormResult> {
  return onPo(fd, async (po, s) => {
    if (po.status === 'CANCELLED') return { error: 'This purchase is cancelled' };
    const method = str(fd, 'method');
    if (!METHODS.includes(method)) return { error: 'Choose how it was paid' };
    await db.purchaseOrder.update({ where: { id: po.id }, data: { paidAt: fromDateInput(str(fd, 'date')) || new Date(), paidBy: method as PayMethod, paidRef: str(fd, 'reference') || null, ...(str(fd, 'billNo') ? { billNo: str(fd, 'billNo') } : {}) } });
    await logActivity(s, 'po', po.id, 'paid', `${method}${str(fd, 'reference') ? ', ' + str(fd, 'reference') : ''}`);
    return 'Payment saved';
  });
}

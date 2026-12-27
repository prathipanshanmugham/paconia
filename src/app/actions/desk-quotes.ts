'use server';
import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { z } from 'zod';
import { db } from '@/lib/db';
import { requireStaff } from '@/lib/auth';
import { LineIn, buildItems } from '@/lib/lines';
import { attempt } from '@/lib/orders';
import { quoteToOrder, renewQuote, saveQuote } from '@/lib/quotes';
import { resolveCustomer } from '@/lib/customers';
import { logActivity } from '@/lib/activity';
import type { FormResult } from '@/components/FormMessage';

const Payload = z.object({
  customer: z.unknown().optional(), lines: z.array(z.unknown()).min(1, 'Add at least one item'), discount: z.number().min(0), notes: z.string().max(2000).optional(), validDays: z.number().int().min(1).max(90),
  fulfilment: z.enum(['PICKUP', 'COURIER']), terms: z.enum(['PREPAID', 'PAY_ON_PICKUP', 'CREDIT', 'ADVANCE']), shipping: z.number().min(0), enquiryId: z.string().optional(),
});

/** Saves a new quote, or the changes to an existing one (quoteId set). */
export async function saveDeskQuote(_p: FormResult, fd: FormData): Promise<FormResult> {
  const s = await requireStaff('quotes');
  let raw: unknown;
  try { raw = JSON.parse(String(fd.get('payload'))); } catch { return { error: 'Could not read the form. Reload the page and try again.' }; }
  const p = Payload.safeParse(raw);
  if (!p.success) return { error: p.error.issues[0].message };
  const lines = z.array(LineIn).safeParse(p.data.lines);
  if (!lines.success) return { error: lines.error.issues[0].message };
  const cust = await resolveCustomer(p.data.customer);
  if ('error' in cust) return cust;
  const built = await buildItems(lines.data);
  if ('error' in built) return built;
  const f = p.data;
  if (f.discount > built.items.reduce((a, i) => a + i.lineTotal, 0)) return { error: 'The discount is more than the items cost' };
  const id = String(fd.get('quoteId') || '') || undefined;
  const r = await attempt(() => saveQuote({ customerId: cust.id, items: built.items, discount: f.discount, fulfilment: f.fulfilment, terms: f.terms, shipping: f.fulfilment === 'COURIER' ? f.shipping : 0, validDays: f.validDays, notes: f.notes || null, enquiryId: f.enquiryId || null }, s, id));
  if (!r.ok) return { error: r.error };
  revalidatePath('/desk', 'layout');
  redirect(`/desk/quotes/${r.value.number}?${id ? 'changed' : 'new'}=1`);
}

export async function setQuoteStatus(_p: FormResult, fd: FormData): Promise<FormResult> {
  const s = await requireStaff('quotes');
  const q = await db.quote.findUnique({ where: { number: String(fd.get('number')) } });
  const status = String(fd.get('status')) as 'SENT' | 'DECLINED';
  if (!q || !['SENT', 'DECLINED'].includes(status)) return { error: 'Quote not found' };
  if (q.orderId) return { error: 'This quote is already an order' };
  if (q.status === 'EXPIRED') return { error: 'This quote has expired. Renew it first.' };
  await db.quote.update({ where: { id: q.id }, data: { status, ...(status === 'SENT' ? { sentAt: new Date() } : {}) } });
  await logActivity(s, 'quote', q.id, status === 'SENT' ? 'sent' : 'declined');
  revalidatePath('/desk', 'layout');
  return { ok: true, message: status === 'SENT' ? 'Marked as sent' : 'Marked as declined', t: Date.now() };
}

export async function convertQuote(_p: FormResult, fd: FormData): Promise<FormResult> {
  const s = await requireStaff('orders');
  const q = await db.quote.findUnique({ where: { number: String(fd.get('number')) } });
  if (!q) return { error: 'Quote not found' };
  const r = await attempt(() => quoteToOrder(q.id, { artworkOk: fd.get('artwork') === 'ok' }, s));
  if (!r.ok) return { error: r.error };
  revalidatePath('/desk', 'layout');
  redirect(`/desk/orders/${r.value.number}?new=1`);
}

export async function renewQuoteAction(_p: FormResult, fd: FormData): Promise<FormResult> {
  const s = await requireStaff('quotes');
  const q = await db.quote.findUnique({ where: { number: String(fd.get('number')) } });
  if (!q) return { error: 'Quote not found' };
  const days = Math.max(1, Math.min(90, Math.floor(Number(fd.get('days')) || 15)));
  const r = await attempt(() => renewQuote(q.id, days, s));
  if (!r.ok) return { error: r.error };
  revalidatePath('/desk', 'layout');
  return { ok: true, message: r.value.changed ? `Renewed for ${days} days. ${r.value.changed} price${r.value.changed > 1 ? 's' : ''} changed to today’s rates.` : `Renewed for ${days} days at the same prices.`, t: Date.now() };
}

export async function setEnquiryStatus(_p: FormResult, fd: FormData): Promise<FormResult> {
  await requireStaff('quotes');
  const status = String(fd.get('status')) as 'NEW' | 'CONTACTED' | 'QUOTED' | 'CLOSED';
  if (!['NEW', 'CONTACTED', 'QUOTED', 'CLOSED'].includes(status)) return { error: 'Choose a status' };
  await db.enquiry.update({ where: { id: String(fd.get('id')) }, data: { status } });
  revalidatePath('/desk', 'layout');
  return { ok: true, message: 'Saved', t: Date.now() };
}

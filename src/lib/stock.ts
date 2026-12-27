/** Stock position: what is on the shelf, what open jobs still need, and what is already on order. */
import { db } from './db';
import { num } from './format';
import { beforeProduction, neededToStart } from './flow';
import type { Estimate } from './pricing';

export type StockRow = { id: string; code: string; name: string; category: string; uom: string; onHand: number; needed: number; onOrder: number; free: number; reorderLevel: number; reorderQty: number; cost: number; price: number; colour: string | null; low: boolean; short: boolean; buy: number; vendorId: string | null; active: boolean };
const r2 = (n: number) => Math.round(n * 100) / 100;

export async function stockNeeds(all = false): Promise<StockRow[]> {
  const [mats, jobs, due] = await Promise.all([
    db.material.findMany({ where: all ? {} : { active: true }, orderBy: [{ category: 'asc' }, { name: 'asc' }] }),
    db.job.findMany({ where: { materialsIssued: false, stage: { not: 'DONE' }, orderItem: { order: { status: { in: ['PLACED', 'PROOF_SENT', 'CHANGES_REQUESTED', 'APPROVED', 'IN_PRODUCTION'] } } } }, select: { reprintQty: true, orderItem: { select: { qty: true, estimate: true, order: { select: { status: true, terms: true, total: true, amountPaid: true, credited: true, advanceDue: true } } } } } }),
    db.purchaseLine.findMany({ where: { po: { status: 'ORDERED' } }, select: { materialId: true, qty: true, receivedQty: true } }),
  ]);
  const need = new Map<string, number>(), coming = new Map<string, number>();
  for (const j of jobs) {
    // website orders nobody has paid for yet do not reserve stock
    if (beforeProduction(j.orderItem.order.status) && neededToStart(j.orderItem.order) > 0) continue;
    const share = j.reprintQty > 0 ? Math.min(1, j.reprintQty / j.orderItem.qty) : 1;
    for (const m of (j.orderItem.estimate as Estimate | null)?.materials || []) need.set(m.code, (need.get(m.code) || 0) + m.qty * share);
  }
  for (const l of due) coming.set(l.materialId, (coming.get(l.materialId) || 0) + Math.max(0, num(l.qty) - num(l.receivedQty)));
  return mats.map((m) => {
    const onHand = r2(num(m.onHand)), needed = r2(need.get(m.code) || 0), onOrder = r2(coming.get(m.id) || 0), reorderLevel = num(m.reorderLevel), free = r2(onHand - needed);
    const low = m.active && free + onOrder <= reorderLevel, short = needed > onHand;
    return { id: m.id, code: m.code, name: m.name, category: m.category, uom: m.uom, onHand, needed, onOrder, free, reorderLevel, reorderQty: num(m.reorderQty), cost: num(m.cost), price: num(m.price), colour: m.colour, low, short, buy: low ? Math.max(num(m.reorderQty), Math.ceil(needed - onHand - onOrder + reorderLevel)) : 0, vendorId: m.vendorId, active: m.active };
  });
}

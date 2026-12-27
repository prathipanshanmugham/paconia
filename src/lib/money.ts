/** Money figures for the owner. Profit counts goods that were invoiced, what those jobs cost to make, and the month's overheads. Buying stock is not a cost here: it becomes one when a job uses it. */
import { db } from './db';
import { num, round2 } from './format';
import { balanceOf } from './flow';

export async function monthMoney(start: Date, end: Date) {
  const inside = { gte: start, lt: end };
  const [invoices, notes, expenses, payments, bills] = await Promise.all([
    db.invoice.findMany({ where: { issuedAt: inside, cancelled: false }, include: { order: { include: { items: true } } } }), db.creditNote.findMany({ where: { issuedAt: inside } }),
    db.expense.findMany({ where: { date: inside } }), db.payment.findMany({ where: { receivedAt: inside } }), db.purchaseOrder.findMany({ where: { paidAt: inside, status: { not: 'CANCELLED' } } }),
  ]);
  const billed = invoices.reduce((a, i) => a + num(i.taxable), 0), credited = notes.reduce((a, c) => a + num(c.taxable), 0), sales = round2(billed - credited), jobCost = round2(invoices.reduce((a, i) => a + num(i.order.cost), 0)), overheads = round2(expenses.reduce((a, e) => a + num(e.amount) - num(e.gst), 0));
  const products = new Map<string, { name: string; sales: number; cost: number; orders: number }>();
  for (const i of invoices) { const sub = num(i.order.subtotal) || 1, f = (sub - num(i.order.discount)) / sub; for (const l of i.order.items) { const p = products.get(l.name) || { name: l.name, sales: 0, cost: 0, orders: 0 }; p.sales += num(l.lineTotal) * f; p.cost += num(l.lineCost); p.orders++; products.set(l.name, p); } }
  const byMethod = new Map<string, number>(); for (const p of payments) byMethod.set(p.method, round2((byMethod.get(p.method) || 0) + num(p.amount)));
  const cashIn = round2(payments.reduce((a, p) => a + num(p.amount), 0)), spent = round2(expenses.reduce((a, e) => a + num(e.amount), 0)), toVendors = round2(bills.reduce((a, b) => a + num(b.total), 0));
  return { invoices: invoices.length, sales, credited: round2(credited), jobCost, gross: round2(sales - jobCost), overheads, profit: round2(sales - jobCost - overheads), noCost: invoices.filter((i) => num(i.order.cost) <= 0).length, products: [...products.values()].map((p) => ({ ...p, sales: round2(p.sales), cost: round2(p.cost) })).sort((a, b) => b.sales - a.sales), cashIn, byMethod: [...byMethod].sort((a, b) => b[1] - a[1]), spent, toVendors, cashLeft: round2(cashIn - spent - toVendors) };
}

/** Everyone who owes money now: goods already with the customer (by invoice due date) and orders ready to leave with a balance. */
export async function toCollect() {
  const rows = await db.order.findMany({ where: { status: { in: ['READY', 'DISPATCHED', 'COMPLETED'] }, paymentStatus: { in: ['UNPAID', 'PARTIAL'] } }, include: { customer: true, invoices: { where: { cancelled: false } }, items: { include: { job: true } } } });
  return rows.map((o) => ({ o, balance: balanceOf(o), due: o.invoices[0]?.dueDate || null })).filter((r) => r.balance > 0.5).sort((a, b) => (a.due?.getTime() ?? Infinity) - (b.due?.getTime() ?? Infinity));
}
/** Vendor bills for goods that arrived and are not paid yet. */
export const toPay = () => db.purchaseOrder.findMany({ where: { paidAt: null, OR: [{ status: 'RECEIVED' }, { status: 'ORDERED', lines: { some: { receivedQty: { gt: 0 } } } }] }, include: { vendor: true }, orderBy: { orderedAt: 'asc' } });

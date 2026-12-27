import { db } from './db';
import { num, round2 } from './format';
import type { InvoiceLine } from './orders';

type Row = { rate: number; taxable: number; tax: number };
/** GST for a period, for GSTR-1 and GSTR-3B: invoices less credit notes, by rate and by HSN, and the tax paid on purchases and expenses. */
export async function gstSummary(start: Date, end: Date) {
  const inside = { gte: start, lt: end };
  const [invoices, cancelled, notes, expenses, pos] = await Promise.all([
    db.invoice.findMany({ where: { issuedAt: inside, cancelled: false }, orderBy: { number: 'asc' } }), db.invoice.findMany({ where: { issuedAt: inside, cancelled: true }, select: { number: true } }),
    db.creditNote.findMany({ where: { issuedAt: inside }, include: { invoice: true }, orderBy: { number: 'asc' } }), db.expense.aggregate({ where: { date: inside }, _sum: { amount: true, gst: true } }),
    db.purchaseOrder.findMany({ where: { receivedAt: inside, status: 'RECEIVED' }, include: { vendor: true } }),
  ]);
  const byRate = new Map<number, Row>(), hsn = new Map<string, Row & { hsn: string; qty: number }>();
  const add = (code: string, rate: number, qty: number, taxable: number) => {
    const tax = (taxable * rate) / 100, r = byRate.get(rate) || { rate, taxable: 0, tax: 0 }, k = `${code}|${rate}`, h = hsn.get(k) || { hsn: code, rate, qty: 0, taxable: 0, tax: 0 };
    r.taxable += taxable; r.tax += tax; byRate.set(rate, r); h.qty += qty; h.taxable += taxable; h.tax += tax; hsn.set(k, h);
  };
  let b2b = 0, b2c = 0;
  for (const inv of invoices) {
    const lines = inv.lines as unknown as InvoiceLine[], gross = lines.reduce((a, l) => a + l.amount, 0) || 1, f = num(inv.taxable) / gross;
    if (inv.billGstin) b2b += num(inv.taxable); else b2c += num(inv.taxable);
    for (const l of lines) add(l.hsn, l.gstRate, l.name === 'Packing and delivery' ? 0 : l.qty, l.taxable ?? l.amount * f);
  }
  for (const c of notes) {
    if (c.invoice.billGstin) b2b -= num(c.taxable); else b2c -= num(c.taxable);
    for (const l of c.lines as unknown as { hsn: string; gstRate: number; taxable: number }[]) add(l.hsn, l.gstRate, 0, -l.taxable);
  }
  const net = (k: 'taxable' | 'cgst' | 'sgst' | 'igst' | 'total') => round2(invoices.reduce((a, i) => a + num(i[k]), 0) - notes.reduce((a, c) => a + num(c[k]), 0));
  const outputTax = round2(net('cgst') + net('sgst') + net('igst')), poGst = round2(pos.reduce((a, p) => a + num(p.gst), 0)), exGst = num(expenses._sum.gst);
  const tidy = <T extends Row>(l: T[]) => l.map((r) => ({ ...r, taxable: round2(r.taxable), tax: round2(r.tax) }));
  return {
    invoices, notes, cancelled: cancelled.map((c) => c.number), taxable: net('taxable'), cgst: net('cgst'), sgst: net('sgst'), igst: net('igst'), total: net('total'), b2b: round2(b2b), b2c: round2(b2c),
    byRate: tidy([...byRate.values()]).sort((a, b) => a.rate - b.rate), hsn: tidy([...hsn.values()]).sort((a, b) => a.hsn.localeCompare(b.hsn)), pos,
    outputTax, purchaseTax: poGst, expenseTax: exGst, inputTax: round2(poGst + exGst), purchases: round2(pos.reduce((a, p) => a + num(p.total), 0)), expenses: num(expenses._sum.amount),
  };
}

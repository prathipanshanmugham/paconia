/** What the Desk needs to know right now. Cached per request, so the menu counts and the page always agree. */
import { cache } from 'react';
import { db } from './db';
import { expireQuotes } from './quotes';
import { closeUnpaid } from './orders';
import { isLate, nextStep, type NextStep } from './flow';
import { stockNeeds } from './stock';
import { addDays } from './format';

const include = { customer: true, items: { include: { job: true, artwork: { select: { id: true } } }, orderBy: { sort: 'asc' as const } }, invoices: { where: { cancelled: false }, select: { id: true, number: true, dueDate: true } } };
export type DeskOrder = Awaited<ReturnType<typeof load>>[number] & { step: NextStep; late: boolean };
const load = () => db.order.findMany({ where: { OR: [{ status: { notIn: ['COMPLETED', 'CANCELLED'] } }, { status: 'COMPLETED', paymentStatus: { in: ['UNPAID', 'PARTIAL'] } }, { status: { in: ['COMPLETED', 'CANCELLED'] }, amountPaid: { gt: 0 }, OR: [{ status: 'CANCELLED' }, { credited: { gt: 0 } }] }] }, include, orderBy: { placedAt: 'asc' } });

/** Every order that is still waiting for something, oldest first. */
export const openOrders = cache(async (): Promise<DeskOrder[]> => {
  await closeUnpaid();
  return (await load()).map((o) => ({ ...o, step: nextStep(o), late: isLate(o) })).filter((o) => !['done', 'cancelled'].includes(o.step.key));
});

export const deskCounts = cache(async () => {
  await expireQuotes();
  const [open, enquiries, jobs, stock] = await Promise.all([
    openOrders(), db.enquiry.count({ where: { status: 'NEW' } }),
    db.job.count({ where: { stage: { notIn: ['PREPRESS', 'DONE'] }, orderItem: { order: { status: 'IN_PRODUCTION' } } } }), stockNeeds(),
  ]);
  return { orders: open.filter((o) => o.step.who === 'us' && o.step.key !== 'produce').length, late: open.filter((o) => o.late).length, enquiries, jobs, low: stock.filter((m) => m.low).length };
});

export const endingQuotes = () => db.quote.findMany({ where: { status: 'SENT', orderId: null, validUntil: { lt: addDays(new Date(), 4) } }, include: { customer: true }, orderBy: { validUntil: 'asc' } });
export const newEnquiries = () => db.enquiry.findMany({ where: { status: 'NEW' }, orderBy: { createdAt: 'asc' } });
export const custName = (c: { name: string; company: string | null }) => c.company || c.name;
/** "Hang tags × 500" or "Hang tags × 500 and 1 more" */
export const itemsLine = (items: { name: string; qty: number }[]) => (items.length ? `${items[0].name} × ${items[0].qty.toLocaleString('en-IN')}${items.length > 1 ? ` and ${items.length - 1} more` : ''}` : '');

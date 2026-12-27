/**
 * The order rule book. Pure functions, no database access. The website, the Desk and the AI tools all ask these
 * functions what an order needs next, so nobody can skip a step in one place that another place enforces.
 *
 * Two things must be true before anything is printed:
 *   1. the artwork is approved, and
 *   2. the money rule for the order is met (see MONEY_RULE).
 * One thing must be true before goods leave: nothing is owed, unless the customer buys on account.
 */
import { num, round2 } from './format';
import type { Channel, Fulfilment, JobStage, OrderStatus, PaymentStatus, PaymentTerms } from '@/generated/prisma/client';
import type { Estimate, Stage } from './pricing';

/* ---------- labels ---------- */

export type Tone = 'info' | 'warn' | 'bad' | 'good' | 'muted';
export const ORDER_STATUS_LABEL: Record<OrderStatus, string> = {
  PLACED: 'New', PROOF_SENT: 'Proof with customer', CHANGES_REQUESTED: 'Changes asked', APPROVED: 'Approved, not paid',
  IN_PRODUCTION: 'In production', READY: 'Ready', DISPATCHED: 'On the way', COMPLETED: 'Completed', CANCELLED: 'Cancelled',
};
export const STAGE_LABEL: Record<JobStage, string> = { PREPRESS: 'Artwork', PRINT: 'Print', CUT: 'Cut', FINISH: 'Finish', PACK: 'Pack', DONE: 'Done' };
export const CHANNEL_LABEL: Record<Channel, string> = { ONLINE: 'Website', B2B: 'Business', COUNTER: 'Walk-in' };
export const TERMS_LABEL: Record<PaymentTerms, string> = {
  PREPAID: 'Full payment before printing', ADVANCE: 'Half now, balance before delivery', PAY_ON_PICKUP: 'Pay at pickup', CREDIT: 'On account (credit)',
};
export const TERMS_SHORT: Record<PaymentTerms, string> = { PREPAID: 'Paid first', ADVANCE: 'Half in advance', PAY_ON_PICKUP: 'Pay at pickup', CREDIT: 'On account' };
export const FULFIL_LABEL: Record<Fulfilment, string> = { PICKUP: 'Pickup from the studio', COURIER: 'Courier' };
export const PAID_LABEL: Record<PaymentStatus, string> = { UNPAID: 'Not paid', PARTIAL: 'Part paid', PAID: 'Paid', REFUNDED: 'Refunded' };
export const METHOD_LABEL: Record<string, string> = { RAZORPAY: 'Online', UPI: 'UPI', CASH: 'Cash', CARD: 'Card', BANK: 'Bank transfer', CHEQUE: 'Cheque' };

/** Share of the total asked for before printing on "half now" orders. */
export const ADVANCE_SHARE = 0.5;
export const advanceFor = (total: number) => Math.ceil((total * ADVANCE_SHARE) / 10) * 10;
/** Paise-level differences never hold an order up. */
const SMALL = 0.5;

/* ---------- money ---------- */

export type MoneyFacts = { status: OrderStatus; terms: PaymentTerms; total: unknown; amountPaid: unknown; credited?: unknown; advanceDue?: unknown };
/** What the customer has to pay in all, after credit notes. */
export const payable = (o: Pick<MoneyFacts, 'total' | 'credited'>) => round2(num(o.total) - num(o.credited));
/** Still owed to us. Nothing is owed on a cancelled order. */
export const balanceOf = (o: Omit<MoneyFacts, 'terms'>) => (o.status === 'CANCELLED' ? 0 : Math.max(0, round2(payable(o) - num(o.amountPaid))));
/** Paid to us but no longer due: a cancelled order, or an overpayment after a credit note or an edit. */
export const refundDueOf = (o: Omit<MoneyFacts, 'terms'>) => { const x = o.status === 'CANCELLED' ? num(o.amountPaid) : num(o.amountPaid) - payable(o); return x > SMALL ? round2(x) : 0; };
/** How much must still come in before printing may start. */
export function neededToStart(o: MoneyFacts) {
  if (o.terms === 'CREDIT' || o.terms === 'PAY_ON_PICKUP') return 0;
  const need = o.terms === 'ADVANCE' ? Math.min(num(o.advanceDue) || advanceFor(payable(o)), payable(o)) : payable(o);
  const left = round2(need - num(o.amountPaid));
  return left > SMALL ? left : 0;
}
/** How much must still come in before the goods may leave. */
export const neededToHandOver = (o: MoneyFacts) => { const b = o.terms === 'CREDIT' ? 0 : balanceOf(o); return b > SMALL ? b : 0; };

export const isOpen = (s: OrderStatus) => !['COMPLETED', 'CANCELLED', 'DISPATCHED'].includes(s);
export const beforeProduction = (s: OrderStatus) => ['PLACED', 'PROOF_SENT', 'CHANGES_REQUESTED', 'APPROVED'].includes(s);

/* ---------- production route ---------- */

export function routeOf(estimate: unknown): JobStage[] {
  const r = (estimate as Estimate | null)?.route as Stage[] | undefined;
  return r && r.length ? (r as JobStage[]) : ['PREPRESS', 'PRINT', 'CUT', 'PACK'];
}
export function nextStage(route: JobStage[], current: JobStage): JobStage {
  const i = route.indexOf(current);
  return i < 0 || i >= route.length - 1 ? 'DONE' : route[i + 1];
}

/* ---------- what happens next ---------- */

export type Claim = { ref: string; amount: number; at: string } | null;
export type FlowOrder = MoneyFacts & {
  paymentStatus?: string; fulfilment: Fulfilment; artworkOkAt?: Date | string | null; claim?: unknown; dueDate?: Date | string | null;
  items?: { job?: { stage: JobStage } | null; artwork?: unknown[]; estimate?: unknown }[];
};
export type StepKey = 'pay' | 'check-payment' | 'proof' | 'approval' | 'revise' | 'produce' | 'collect' | 'handover' | 'dispatch' | 'deliver' | 'collect-later' | 'refund' | 'done' | 'cancelled';
export type NextStep = {
  key: StepKey;
  /** Who has to act: the studio, the customer, or nobody. */
  who: 'us' | 'customer' | 'nobody';
  /** What staff read. */
  title: string; detail: string;
  /** What the customer reads on their order page. */
  customer: { title: string; detail: string };
  tone: Tone;
  amount?: number;
};

const rs = (n: number) => '₹' + n.toLocaleString('en-IN', { maximumFractionDigits: 2 });
const claimOf = (c: unknown): Claim => (c && typeof c === 'object' && 'ref' in (c as object) ? (c as Claim) : null);

/** The one thing an order is waiting for. */
export function nextStep(o: FlowOrder): NextStep {
  const start = neededToStart(o), leave = neededToHandOver(o), bal = balanceOf(o), back = refundDueOf(o), claim = claimOf(o.claim);
  if (o.status === 'CANCELLED') {
    return back
      ? { key: 'refund', who: 'us', title: `Refund ${rs(back)}`, detail: 'The order was cancelled after the customer paid.', customer: { title: 'Cancelled, refund on its way', detail: `We will return ${rs(back)} to you.` }, tone: 'bad', amount: back }
      : { key: 'cancelled', who: 'nobody', title: 'Cancelled', detail: 'Nothing more to do.', customer: { title: 'Cancelled', detail: o.paymentStatus === 'REFUNDED' ? 'This order was cancelled and your money was returned.' : 'This order was cancelled.' }, tone: 'muted' };
  }
  if (claim && bal > SMALL) {
    return { key: 'check-payment', who: 'us', title: `Check a payment of ${rs(claim.amount)}`, detail: `The customer says they paid. Reference ${claim.ref}.`, customer: { title: 'We are checking your payment', detail: `Reference ${claim.ref}. This usually takes a few working hours.` }, tone: 'warn', amount: claim.amount };
  }
  if (beforeProduction(o.status)) {
    if (o.status === 'APPROVED' || (o.artworkOkAt && start)) {
      return { key: 'pay', who: 'customer', title: `Waiting for ${rs(start || bal)}`, detail: 'The artwork is approved. Printing starts by itself when this payment comes in.', customer: { title: `Pay ${rs(start || bal)} so we can start`, detail: 'Everything else is ready. We start making it as soon as the payment arrives.' }, tone: 'warn', amount: start || bal };
    }
    if (o.status === 'CHANGES_REQUESTED') return { key: 'revise', who: 'us', title: 'Send a corrected proof', detail: 'The customer asked for changes.', customer: { title: 'We are making your changes', detail: 'You will get a new proof to check.' }, tone: 'bad' };
    if (o.status === 'PROOF_SENT') return { key: 'approval', who: 'customer', title: 'Waiting for the customer to approve the proof', detail: 'Send a reminder, or record their answer if they told you by phone.', customer: { title: 'Please check your proof', detail: 'Approve it, or tell us what to change. Nothing is printed until you approve.' }, tone: 'info' };
    if (start && num(o.amountPaid) <= SMALL) {
      return { key: 'pay', who: 'customer', title: `Waiting for ${rs(start)}`, detail: o.terms === 'ADVANCE' ? 'Advance before we start.' : 'This order is paid before we start.', customer: { title: `Pay ${rs(start)} to confirm your order`, detail: 'We start on your artwork as soon as the payment arrives.' }, tone: 'warn', amount: start };
    }
    return { key: 'proof', who: 'us', title: 'Send a proof', detail: 'Check the customer’s file and send a proof for approval.', customer: { title: 'We are preparing your proof', detail: 'You will get it here to check before we print.' }, tone: 'warn' };
  }
  if (o.status === 'IN_PRODUCTION') {
    const stages = (o.items || []).map((i) => i.job?.stage).filter((s): s is JobStage => !!s && s !== 'DONE');
    const now = [...new Set(stages)].map((s) => STAGE_LABEL[s].toLowerCase()).join(', ');
    return { key: 'produce', who: 'us', title: 'In production', detail: now ? `Now at: ${now}.` : 'Jobs are running.', customer: { title: 'We are making your order', detail: 'We will tell you when it is ready.' }, tone: 'info' };
  }
  if (o.status === 'READY') {
    if (leave) return { key: 'collect', who: o.fulfilment === 'PICKUP' ? 'us' : 'customer', title: `Collect ${rs(leave)}, then hand over`, detail: 'The goods are ready. The balance is due before they leave.', customer: { title: o.fulfilment === 'PICKUP' ? 'Ready to collect' : `Pay ${rs(leave)} so we can send it`, detail: o.fulfilment === 'PICKUP' ? `Please bring ${rs(leave)}, or pay here before you come.` : 'Your order is packed. We send it as soon as the balance arrives.' }, tone: 'good', amount: leave };
    return o.fulfilment === 'PICKUP'
      ? { key: 'handover', who: 'us', title: 'Hand over to the customer', detail: 'Packed and ready for pickup.', customer: { title: 'Ready to collect', detail: 'Come by during studio hours.' }, tone: 'good' }
      : { key: 'dispatch', who: 'us', title: 'Send by courier', detail: 'Packed and ready to go.', customer: { title: 'Packed and ready to send', detail: 'You will get the tracking number here.' }, tone: 'good' };
  }
  if (back) return { key: 'refund', who: 'us', title: `Refund ${rs(back)}`, detail: 'The customer has paid more than they owe.', customer: { title: 'Refund on its way', detail: `We will return ${rs(back)} to you.` }, tone: 'bad', amount: back };
  if (o.status === 'DISPATCHED') return { key: 'deliver', who: 'us', title: 'Mark as delivered', detail: 'Check the tracking and close the order when it arrives.', customer: { title: 'On its way to you', detail: 'Track it with the number below.' }, tone: 'info' };
  if (bal > SMALL) return { key: 'collect-later', who: 'customer', title: `${rs(bal)} to collect`, detail: 'Delivered on account.', customer: { title: 'Delivered', detail: `${rs(bal)} is due on your invoice.` }, tone: 'warn', amount: bal };
  return { key: 'done', who: 'nobody', title: 'Completed', detail: 'Paid and delivered.', customer: { title: 'Completed', detail: 'Thank you for your order.' }, tone: 'muted' };
}

/** Short status for lists: what is really going on, not just the stored status. */
export function statusText(o: FlowOrder): { text: string; tone: Tone } {
  const n = nextStep(o);
  const text: Record<StepKey, string> = {
    pay: 'Waiting for payment', 'check-payment': 'Payment to check', proof: 'Proof to send', approval: 'Proof with customer', revise: 'Changes asked', produce: 'In production',
    collect: 'Ready, balance due', handover: 'Ready for pickup', dispatch: 'Ready to send', deliver: 'On the way', 'collect-later': 'Delivered, balance due', refund: 'Refund due', done: 'Completed', cancelled: 'Cancelled',
  };
  return { text: text[n.key], tone: n.tone };
}

/** The five steps shown as a progress line to staff and customers. */
export const STEPS = ['Ordered', 'Artwork', 'Making', 'Ready', 'Delivered'] as const;
export function stepIndex(o: FlowOrder): number {
  if (o.status === 'COMPLETED') return 5;
  if (o.status === 'DISPATCHED') return 4;
  if (o.status === 'READY') return 3;
  if (o.status === 'IN_PRODUCTION') return 2;
  // artwork settled, only the payment is missing: two steps done, the next one not started
  return o.status === 'APPROVED' || o.artworkOkAt ? 1.5 : 1;
}

/** Late means: we started, and the promised day has passed. Orders waiting for the customer are never late. */
export function isLate(o: { status: OrderStatus; dueDate?: Date | string | null }, now = new Date()) {
  if (!o.dueDate || !['IN_PRODUCTION'].includes(o.status)) return false;
  const due = new Date(o.dueDate), ist = 5.5 * 3600000;
  const day = (d: Date) => Math.floor((d.getTime() + ist) / 86400000);
  return day(due) < day(now);
}

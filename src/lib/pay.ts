/** Ways to pay that really work right now, for a website order. Nothing is offered that would lead to a dead end. */
import { getBusiness, getShop } from './settings';
import { paymentsDemo, razorpayReady } from './razorpay';
import { creditProblem, creditState } from './orders';
import { advanceFor } from './flow';
import type { Fulfilment, PaymentTerms } from '@/generated/prisma/client';

export type PayCode = 'ONLINE' | 'UPI' | 'HALF' | 'PICKUP' | 'CREDIT' | 'LATER';
export type PayOption = { code: PayCode; label: string; hint: string; terms: PaymentTerms };

/** What the studio has switched on. */
export async function payChannels() {
  const b = await getBusiness();
  return { online: razorpayReady() || paymentsDemo(), upi: !!b.upiId, bank: !!(b.bankAccount && b.bankIfsc) };
}

export async function payOptions(o: { fulfilment: Fulfilment; total: number; /** The order starts by itself with no proof for staff to check first. */ selfProof: boolean; customer: { id: string; name: string; company: string | null; creditDays: number; creditLimit: unknown } | null }): Promise<PayOption[]> {
  const ch = await payChannels(), shop = await getShop(), out: PayOption[] = [];
  const transfer = ch.upi || ch.bank;
  if (ch.online) out.push({ code: 'ONLINE', label: 'Pay online now', hint: 'UPI, card or net banking', terms: 'PREPAID' });
  if (transfer) out.push({ code: 'UPI', label: ch.upi ? 'Pay by UPI or bank transfer' : 'Pay by bank transfer', hint: 'You get the payment details on the next page', terms: 'PREPAID' });
  if (!ch.online && !transfer) out.push({ code: 'LATER', label: 'Pay by UPI before we print', hint: 'We send you the payment details on WhatsApp', terms: 'PREPAID' });
  if (o.fulfilment === 'PICKUP') {
    if (!o.selfProof && o.total <= shop.pickupLimit) out.push({ code: 'PICKUP', label: 'Pay when you collect', hint: 'Cash, UPI or card at the studio', terms: 'PAY_ON_PICKUP' });
    else if (o.total > 600) out.push({ code: 'HALF', label: 'Pay half now, the rest when you collect', hint: `About ₹${advanceFor(o.total).toLocaleString('en-IN')} now`, terms: 'ADVANCE' });
  }
  if (o.customer && !creditProblem(await creditState(o.customer), o.total, o.customer.company || o.customer.name)) out.push({ code: 'CREDIT', label: `On your account, ${o.customer.creditDays} days`, hint: 'We send a GST invoice with the goods', terms: 'CREDIT' });
  return out;
}

/** Customer links and ready-to-send WhatsApp messages. */
import { inr2, num, phone10 } from './format';
import { nextStep, type FlowOrder } from './flow';

export const siteUrl = () => (process.env.NEXT_PUBLIC_SITE_URL || 'https://paconia.com').replace(/\/+$/, '');
export const orderLink = (o: { token: string }) => `${siteUrl()}/o/${o.token}`;
export const quoteLink = (q: { token: string }) => `${siteUrl()}/q/${q.token}`;
export const waLink = (phone: string | null | undefined, text: string) => `https://wa.me/${phone10(phone).length === 10 ? '91' + phone10(phone) : ''}?text=${encodeURIComponent(text)}`;
const first = (name: string) => name.trim().split(/\s+/)[0] || 'there';

type Msg = FlowOrder & { number: string; token: string; courier?: string | null; awb?: string | null };
/** The message that fits what the order is waiting for. */
export function orderMessage(o: Msg, name: string, studio = 'Paconia') {
  const n = nextStep(o), link = orderLink(o), hi = `Hello ${first(name)}, `;
  const pickup = o.fulfilment === 'PICKUP';
  switch (n.key) {
    case 'pay': return `${hi}please pay ${inr2(n.amount)} for your ${studio} order ${o.number} so we can start. You can pay and see the details here: ${link}`;
    case 'approval': return `${hi}the proof for your order ${o.number} is ready. Please check it, then approve it or tell us what to change: ${link}`;
    case 'collect': return pickup ? `${hi}your order ${o.number} is ready to collect. The balance is ${inr2(n.amount)}. Details: ${link}` : `${hi}your order ${o.number} is packed. We will send it as soon as the balance of ${inr2(n.amount)} arrives: ${link}`;
    case 'handover': return `${hi}your order ${o.number} is ready to collect from our studio. Details: ${link}`;
    case 'deliver': return `${hi}your order ${o.number} is on its way by ${o.courier || 'courier'}, tracking number ${o.awb || ''}. Details: ${link}`;
    case 'collect-later': return `${hi}${inr2(n.amount)} is due on your order ${o.number}. You can see the invoice and pay here: ${link}`;
    case 'produce': return `${hi}your order ${o.number} is being made now. Follow it here: ${link}`;
    default: return `${hi}here is your ${studio} order ${o.number}. You can follow it, send files and see invoices here: ${link}`;
  }
}
export const quoteMessage = (q: { number: string; token: string; total: unknown; validUntil: Date }, name: string, studio = 'Paconia') =>
  `Hello ${first(name)}, here is your ${studio} quote ${q.number} for ${inr2(num(q.total))}, valid till ${q.validUntil.toLocaleDateString('en-IN', { day: 'numeric', month: 'long', timeZone: 'Asia/Kolkata' })}. You can view and accept it here: ${quoteLink(q)}`;

/** UPI payment link. Opens GPay, PhonePe or any UPI app with the amount filled in. */
export const upiLink = (upiId: string, name: string, amount: number, note: string) => `upi://pay?pa=${encodeURIComponent(upiId)}&pn=${encodeURIComponent(name)}&am=${amount.toFixed(2)}&cu=INR&tn=${encodeURIComponent(note)}`;

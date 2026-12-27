'use client';
import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { confirmOnlinePayment, startOnlinePayment } from '@/app/actions/shop';

type Paid = { razorpay_order_id: string; razorpay_payment_id: string; razorpay_signature: string };
declare global { interface Window { Razorpay?: new (o: Record<string, unknown>) => { open(): void; on(e: string, cb: (r: unknown) => void): void } } }
const script = () => new Promise<boolean>((ok) => { if (window.Razorpay) return ok(true); const s = document.createElement('script'); s.src = 'https://checkout.razorpay.com/v1/checkout.js'; s.onload = () => ok(true); s.onerror = () => ok(false); document.body.appendChild(s); });

export default function RazorpayButton({ token, number, keyId, name, email, phone, label }: { token: string; number: string; keyId: string; name: string; email: string; phone: string; label: string }) {
  const router = useRouter(), [busy, setBusy] = useState(false), [error, setError] = useState<string | null>(null);
  async function pay() {
    setBusy(true); setError(null);
    try {
      if (!(await script())) throw new Error('The payment page did not load. Check your connection and try again.');
      const o = await startOnlinePayment(token);
      if (o.paid) { router.refresh(); return; }
      if (o.error || !o.orderId) throw new Error(o.error || 'Please try again.');
      const rz = new window.Razorpay!({
        key: keyId, order_id: o.orderId, amount: o.amount, currency: 'INR', name: 'Paconia', description: `Order ${number}`, prefill: { name, email, contact: phone }, theme: { color: '#17799F' },
        handler: async (r: Paid) => { const res = await confirmOnlinePayment(token, r); if (res.error) setError(res.error); else router.push(`/o/${token}?paid=1`); router.refresh(); setBusy(false); },
        modal: { ondismiss: () => setBusy(false) },
      });
      rz.on('payment.failed', () => { setError('The payment did not go through. No money was taken, or it will come back by itself. You can try again.'); setBusy(false); });
      rz.open();
    } catch (e) { setError((e as Error).message); setBusy(false); }
  }
  return <div><button type="button" onClick={pay} disabled={busy} className="btn-primary btn-lg w-full">{busy ? 'Opening…' : label}</button>{error && <p role="alert" className="mt-2 text-sm text-rose-700">{error}</p>}</div>;
}

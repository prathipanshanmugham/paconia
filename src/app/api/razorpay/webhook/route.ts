import { NextRequest, NextResponse } from 'next/server';
import { db } from '@/lib/db';
import { razorpay, verifyWebhookSignature } from '@/lib/razorpay';
import { recordPayment } from '@/lib/orders';

export const runtime = 'nodejs';

/** Razorpay webhook (payment.captured / order.paid). Set the URL to https://<domain>/api/razorpay/webhook in the Razorpay dashboard. */
export async function POST(req: NextRequest) {
  const body = await req.text();
  if (!verifyWebhookSignature(body, req.headers.get('x-razorpay-signature') || '')) return NextResponse.json({ error: 'bad signature' }, { status: 400 });
  const evt = JSON.parse(body);
  const pay = evt?.payload?.payment?.entity;
  if (!pay?.order_id || !['payment.captured', 'order.paid'].includes(evt.event)) return NextResponse.json({ ok: true });
  let order = await db.order.findUnique({ where: { rzpOrderId: pay.order_id } });
  if (!order) {
    // an earlier payment page for the same order: the Razorpay order carries our order number as its receipt
    try { const rz = await razorpay().orders.fetch(pay.order_id); if (rz.receipt) order = await db.order.findUnique({ where: { number: String(rz.receipt) } }); }
    catch (e) { console.error('[razorpay webhook]', e); return NextResponse.json({ error: 'try again' }, { status: 503 }); }
  }
  if (!order) return NextResponse.json({ ok: true });
  await recordPayment(order.id, { amount: Number(pay.amount) / 100, method: 'RAZORPAY', reference: pay.method ? `Razorpay ${pay.method}` : 'Razorpay', rzpPaymentId: pay.id }, null);
  return NextResponse.json({ ok: true });
}

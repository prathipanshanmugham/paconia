import { renderSVG } from 'uqr';
import ActionForm from '@/components/FormMessage';
import SubmitButton from '@/components/SubmitButton';
import CopyLink from '@/components/CopyLink';
import RazorpayButton from './RazorpayButton';
import { sayPaid, simulatePayment } from '@/app/actions/shop';
import { upiLink, waLink } from '@/lib/links';
import { inr2 } from '@/lib/format';
import { paymentsDemo, razorpayKeyId, razorpayReady } from '@/lib/razorpay';
import type { Business } from '@/lib/settings';

/** Everything a customer needs to pay one order: online, by UPI code, or by bank transfer. */
export default function PayPanel({ o, amount, biz, contact }: { o: { token: string; number: string }; amount: number; biz: Business; contact: { name: string; email: string; phone: string } }) {
  const online = razorpayReady(), demo = !online && paymentsDemo(), upi = biz.upiId ? upiLink(biz.upiId, biz.tradeName || biz.legalName, amount, o.number) : '', bank = biz.bankAccount && biz.bankIfsc;
  return (
    <div className="space-y-5">
      {online && <RazorpayButton token={o.token} number={o.number} keyId={razorpayKeyId()} {...contact} label={`Pay ${inr2(amount)} online`} />}
      {demo && <form action={simulatePayment}><input type="hidden" name="token" value={o.token} /><SubmitButton className="btn-primary btn-lg w-full" pendingText="One moment…">Pay {inr2(amount)} (test)</SubmitButton><p className="mt-1.5 text-xs text-amber-800">Test mode. No real money moves.</p></form>}
      {upi && (
        <div className={online || demo ? 'border-t border-line pt-5' : ''}>
          <h3 className="text-base">Pay by UPI</h3>
          <div className="mt-3 flex items-center gap-4"><div role="img" aria-label={`UPI code to pay ${inr2(amount)}`} className="h-36 w-36 shrink-0 rounded-xl border border-line bg-white p-1.5" dangerouslySetInnerHTML={{ __html: renderSVG(upi, { border: 1 }) }} /><div className="min-w-0 text-sm"><p>Scan with GPay, PhonePe or any UPI app. The amount is filled in.</p><p className="mt-2 break-all font-semibold">{biz.upiId}</p><div className="mt-1.5"><CopyLink url={biz.upiId} label="Copy UPI ID" /></div></div></div>
          <a href={upi} className="btn-primary btn-lg mt-3 w-full sm:hidden">Open my UPI app</a>
        </div>)}
      {bank && <details className="rounded-xl bg-paper px-4 py-3 text-sm"><summary className="cursor-pointer font-semibold">Pay by bank transfer</summary><dl className="num mt-2.5 grid grid-cols-[auto_1fr] gap-x-4 gap-y-1"><dt className="text-ink-soft">Name</dt><dd>{biz.legalName}</dd><dt className="text-ink-soft">Bank</dt><dd>{[biz.bankName, biz.bankBranch].filter(Boolean).join(', ')}</dd><dt className="text-ink-soft">Account</dt><dd className="font-semibold">{biz.bankAccount}</dd><dt className="text-ink-soft">IFSC</dt><dd className="font-semibold">{biz.bankIfsc}</dd><dt className="text-ink-soft">Amount</dt><dd className="font-semibold">{inr2(amount)}</dd></dl></details>}
      {(upi || bank) && <ActionForm action={sayPaid} className="border-t border-line pt-5"><input type="hidden" name="token" value={o.token} /><label className="block text-sm"><span className="label">Paid? Enter the reference number</span><span className="flex gap-2"><input name="ref" required minLength={4} maxLength={60} className="input num" placeholder="12-digit UPI reference" /><SubmitButton className="btn-secondary" pendingText="Sending…">I have paid</SubmitButton></span><span className="hint block">You find it in your UPI app under the payment. We match it and start your order.</span></label></ActionForm>}
      {!online && !demo && !upi && !bank && <div><p className="text-sm text-ink-soft">Message us and we send the payment details straight away.</p><a href={waLink(biz.whatsapp || biz.phone, `Hello, please send me the payment details for order ${o.number} (${inr2(amount)}).`)} target="_blank" rel="noreferrer" className="btn-primary btn-lg mt-3 w-full">Get payment details on WhatsApp</a></div>}
    </div>
  );
}

'use client';
import { useFormState } from 'react-dom';
import ActionForm from '@/components/FormMessage';
import SubmitButton from '@/components/SubmitButton';
import Steps from '@/components/Steps';
import { sendEnquiry, trackOrder } from '@/app/actions/public';

const T = ({ name, label, className = '', ...rest }: { name: string; label: string; className?: string } & React.InputHTMLAttributes<HTMLInputElement>) => <label className={`block text-sm ${className}`}><span className="label">{label}</span><input name={name} className="input" {...rest} /></label>;

export function EnquiryForm({ products, initial, chosen }: { products: string[]; initial: { name: string; phone: string; email: string; company: string }; chosen: string }) {
  return (
    <ActionForm action={sendEnquiry} className="grid gap-4 sm:grid-cols-2" resetOnOk>
      <label className="block text-sm"><span className="label">What do you need?</span><select name="product" required className="input" defaultValue={chosen}><option value="" disabled>Choose a product</option>{products.map((p) => <option key={p}>{p}</option>)}<option>Several products</option><option>Something else</option></select></label>
      <T name="qty" label="How many?" required placeholder="5,000, or 2,000 every month" />
      <label className="block text-sm sm:col-span-2"><span className="label">Details</span><textarea name="details" required minLength={10} maxLength={2000} className="input min-h-[120px]" placeholder="Size, material, number of designs, and when you need it" /></label>
      <T name="name" label="Name" defaultValue={initial.name} required autoComplete="name" /><T name="phone" label="Mobile or WhatsApp" type="tel" inputMode="tel" defaultValue={initial.phone} required autoComplete="tel" /><T name="company" label="Business (optional)" defaultValue={initial.company} autoComplete="organization" /><T name="email" label="Email (optional)" type="email" defaultValue={initial.email} autoComplete="email" />
      <input name="website" tabIndex={-1} autoComplete="off" className="hidden" aria-hidden /><div className="sm:col-span-2"><SubmitButton className="btn-primary btn-lg" pendingText="Sending…">Send</SubmitButton></div>
    </ActionForm>
  );
}

export function TrackForm() {
  const [state, run] = useFormState(trackOrder, null), o = state?.order;
  return (
    <>
      <form action={run} className="grid gap-4 sm:grid-cols-[1fr_1fr_auto] sm:items-end"><T name="number" label="Order number" required placeholder="PAC-1001" autoCapitalize="characters" /><T name="phone" label="Mobile number" type="tel" inputMode="tel" required autoComplete="tel" placeholder="98765 43210" /><SubmitButton className="btn-primary py-3" pendingText="Looking…">Find it</SubmitButton></form>
      {state?.error && <p role="alert" className="mt-4 rounded-xl bg-rose-50 px-4 py-3 text-sm text-rose-700">{state.error}</p>}
      {o && <div className="mt-8 border-t border-line pt-7" role="status"><p className="num text-ink-soft">Order {o.number}, placed {o.placed}</p><h2 className="mt-1 text-2xl">{o.title}</h2><p className="mb-7 mt-1 text-ink-soft">{o.detail}{o.ready ? ` It should be ready by ${o.ready}.` : ''}</p><Steps at={o.step} />{o.awb && <p className="num mt-7 rounded-xl bg-sky-50 px-4 py-3">Sent by <b>{o.courier || 'courier'}</b>, tracking number <b>{o.awb}</b></p>}<p className="mt-6 text-sm text-ink-soft">To approve a proof, pay or see your bill, open the link we sent you for this order. Lost it? WhatsApp us and we will send it again.</p></div>}
    </>
  );
}

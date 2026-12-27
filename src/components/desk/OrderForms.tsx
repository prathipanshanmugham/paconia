import type { ReactNode } from 'react';
import ActionForm, { type FormResult } from '@/components/FormMessage';
import SubmitButton from '@/components/SubmitButton';

type Action = (p: FormResult, fd: FormData) => Promise<FormResult>;
const METHODS = [['UPI', 'UPI'], ['CASH', 'Cash'], ['CARD', 'Card'], ['BANK', 'Bank transfer'], ['CHEQUE', 'Cheque']];
export const COURIERS = ['ST Courier', 'Professional Couriers', 'DTDC', 'Delhivery', 'Blue Dart', 'India Post', 'Shiprocket', 'Other'];

export const MoneyForm = ({ action, number, amount, button, methods = METHODS, refHint = 'UPI or bank reference' }: { action: Action; number: string; amount: number; button: string; methods?: string[][]; refHint?: string }) => (
  <ActionForm action={action} className="grid items-end gap-3 sm:grid-cols-[1fr_1fr_1.3fr_auto]">
    <input type="hidden" name="number" value={number} />
    <label className="block text-sm"><span className="label">Amount ₹</span><input name="amount" type="number" step="0.01" min="0.01" defaultValue={amount} required className="input num" /></label>
    <label className="block text-sm"><span className="label">Paid by</span><select name="method" className="input">{methods.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select></label>
    <label className="block text-sm"><span className="label">Reference <span className="font-normal text-ink-faint">(optional)</span></span><input name="reference" className="input" placeholder={refHint} maxLength={80} /></label>
    <SubmitButton className="btn-primary" pendingText="Saving…">{button}</SubmitButton>
  </ActionForm>
);

/** Something less common, folded away until it is needed. */
export const Fold = ({ title, children, open = false, id }: { title: ReactNode; children: ReactNode; open?: boolean; id?: string }) => (
  <details id={id} open={open} className="fold group rounded-xl border border-line bg-white"><summary className="flex cursor-pointer list-none items-center justify-between gap-3 px-4 py-3 text-sm font-semibold"><span>{title}</span><svg viewBox="0 0 20 20" className="h-4 w-4 shrink-0 text-ink-faint transition-transform group-open:rotate-180" fill="none" stroke="currentColor" strokeWidth={1.8} aria-hidden><path d="M5.5 8l4.5 4.5L14.5 8" strokeLinecap="round" strokeLinejoin="round" /></svg></summary><div className="border-t border-line p-4">{children}</div></details>
);

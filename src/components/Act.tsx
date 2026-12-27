'use client';
import { useFormState } from 'react-dom';
import type { ReactNode } from 'react';
import SubmitButton from './SubmitButton';
import type { FormResult } from './FormMessage';

/** One button that does one thing, and says right there if it could not. */
export default function Act({ action, fields, children, className = 'btn-primary', pendingText = 'One moment…', confirm, wrap = '' }: { action: (p: FormResult, fd: FormData) => Promise<FormResult>; fields: Record<string, string>; children: ReactNode; className?: string; pendingText?: string; confirm?: string; wrap?: string }) {
  const [state, run] = useFormState(action, null);
  return (
    <form action={run} className={wrap}>
      {Object.entries(fields).map(([k, v]) => <input key={k} type="hidden" name={k} value={v} />)}
      <SubmitButton className={className} pendingText={pendingText} confirm={confirm}>{children}</SubmitButton>
      {state?.error && <p role="alert" className="mt-1.5 text-xs text-rose-700">{state.error}</p>}
    </form>
  );
}

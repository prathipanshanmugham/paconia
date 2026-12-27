'use client';
import { useState } from 'react';
import { useFormState } from 'react-dom';
import SubmitButton from '@/components/SubmitButton';
import { answerProof } from '@/app/actions/shop';

/** Approve the proof, or say what to change. */
export default function ProofAnswer({ token, making }: { token: string; making: string }) {
  const [state, run] = useFormState(answerProof, null), [change, setChange] = useState(false);
  return (
    <form action={run} className="space-y-3"><input type="hidden" name="token" value={token} /><input type="hidden" name="decision" value={change ? 'changes' : 'approve'} />
      {change ? <><label className="block text-sm"><span className="label">What should we change?</span><textarea name="comment" required autoFocus className="input min-h-[96px]" maxLength={1000} placeholder="Make the phone number bigger. The colour should be darker." /></label><div className="flex flex-wrap gap-2.5"><SubmitButton pendingText="Sending…">Send changes</SubmitButton><button type="button" className="btn-ghost" onClick={() => setChange(false)}>Back</button></div></>
        : <><p className="text-sm text-ink-soft">Check the spelling, numbers, colours and size. {making} exactly what you approve.</p><div className="flex flex-wrap gap-2.5"><SubmitButton className="btn-primary btn-lg" pendingText="One moment…">Approve, it is correct</SubmitButton><button type="button" className="btn-secondary btn-lg" onClick={() => setChange(true)}>Ask for changes</button></div></>}
      {state?.error && <p role="alert" className="text-sm text-rose-700">{state.error}</p>}
    </form>
  );
}

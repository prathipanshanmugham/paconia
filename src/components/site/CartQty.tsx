'use client';
import { useState, useTransition } from 'react';
import { setCartQty } from '@/app/actions/shop';

/** Quantity of a cart line: the usual steps as a dropdown, or any number. */
export default function CartQty({ id, qty, tiers, min }: { id: string; qty: number; tiers: number[]; min: number }) {
  const [own, setOwn] = useState(false), [v, setV] = useState(String(qty)), [err, setErr] = useState(''), [busy, start] = useTransition();
  const list = [...new Set([...tiers, qty])].sort((a, b) => a - b);
  const save = (n: number) => start(async () => { const r = await setCartQty(id, n); setErr(r.error || ''); if (!r.error) setOwn(false); });
  return (
    <div className="text-sm">
      {own ? <form className="flex items-center gap-2" onSubmit={(e) => { e.preventDefault(); save(Number(v)); }}><input type="number" inputMode="numeric" min={min} className="input num w-24 py-1.5" aria-label="Quantity" value={v} onChange={(e) => setV(e.target.value)} autoFocus /><button className="btn-secondary btn-sm" disabled={busy}>Update</button></form>
        : <select className="input num w-36 py-1.5" aria-label="Quantity" disabled={busy} value={qty} onChange={(e) => (e.target.value === 'own' ? setOwn(true) : save(Number(e.target.value)))}>{list.map((n) => <option key={n} value={n}>{n.toLocaleString('en-IN')} {n === 1 ? 'piece' : 'pieces'}</option>)}<option value="own">Another quantity</option></select>}
      {err && <p role="alert" className="mt-1 text-xs text-rose-700">{err}</p>}
    </div>
  );
}

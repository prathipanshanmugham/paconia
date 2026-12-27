'use client';
import { useState } from 'react';
import { useFormState } from 'react-dom';
import SubmitButton from '@/components/SubmitButton';
import { Sel } from '@/components/SpecFields';
import { createPO } from '@/app/actions/desk-purchase';
import { GST_RATES } from '@/lib/gst';

type Mat = { id: string; code: string; name: string; uom: string; cost: number; vendorId: string | null; qty: number; low: boolean };
type L = { key: number; materialId: string; qty: number; rate: number; gstRate: number };
const rs = (n: number) => '₹' + n.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

export default function PoBuilder({ vendors, mats, buy }: { vendors: { id: string; name: string }[]; mats: Mat[]; buy?: string }) {
  const [state, run] = useFormState(createPO, null), want = mats.find((m) => m.code === buy);
  const lineOf = (m: Mat, key: number): L => ({ key, materialId: m.id, qty: m.qty, rate: m.cost, gstRate: 18 });
  const [vendorId, setVendorId] = useState((want?.vendorId && vendors.some((v) => v.id === want.vendorId) ? want.vendorId : '') || vendors[0]?.id || '');
  const [lines, setLines] = useState<L[]>(want ? [lineOf(want, 1)] : []), [seq, setSeq] = useState(2);
  const [mode, setMode] = useState<'order' | 'received' | 'draft'>('order'), [days, setDays] = useState('5'), [bill, setBill] = useState(''), [paidBy, setPaidBy] = useState(''), [paidRef, setPaidRef] = useState(''), [notes, setNotes] = useState('');
  const add = (m: Mat) => { setLines((ls) => [...ls, lineOf(m, seq)]); setSeq(seq + 1); };
  const up = (k: number, p: Partial<L>) => setLines((ls) => ls.map((l) => (l.key === k ? { ...l, ...p } : l)));
  const low = mats.filter((m) => m.low && (!m.vendorId || m.vendorId === vendorId) && !lines.some((l) => l.materialId === m.id));
  const sub = lines.reduce((a, l) => a + l.qty * l.rate, 0), gst = lines.reduce((a, l) => a + (l.qty * l.rate * l.gstRate) / 100, 0);
  return (
    <form action={run} className="grid items-start gap-6 xl:grid-cols-[1fr_340px]">
      <input type="hidden" name="payload" value={JSON.stringify({ vendorId, expectedDays: Number(days), notes, mode, billNo: bill || undefined, paidBy: paidBy || undefined, paidRef: paidRef || undefined, lines: lines.map(({ materialId, qty, rate, gstRate }) => ({ materialId, qty, rate, gstRate })) })} />
      <div className="space-y-5">
        <section className="card-pad grid gap-4 sm:grid-cols-2">
          <Sel label="Buy from" value={vendorId} onChange={setVendorId}>{vendors.map((v) => <option key={v.id} value={v.id}>{v.name}</option>)}</Sel>
          <Sel label="What is this" value={mode} onChange={(v) => setMode(v as 'order')}><option value="order">An order, goods still to come</option><option value="received">Goods are already here</option><option value="draft">Only a note, not ordered yet</option></Sel>
        </section>
        <section className="card-pad">
          <h2 className="mb-3 text-lg">Items</h2>
          <div className="space-y-3">{lines.map((l) => { const m = mats.find((x) => x.id === l.materialId)!; return (
            <div key={l.key} className="grid grid-cols-2 items-end gap-3 rounded-xl border border-line p-3 sm:grid-cols-[2fr_1fr_1fr_90px_auto]">
              <Sel className="col-span-2 sm:col-span-1" label="Material" value={l.materialId} onChange={(v) => { const nm = mats.find((x) => x.id === v)!; up(l.key, { materialId: nm.id, rate: nm.cost, qty: nm.qty }); }}>{mats.map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}</Sel>
              <label className="block text-sm"><span className="label">Quantity, {m.uom}</span><input type="number" min={0} step="0.01" className="input num" value={l.qty || ''} onChange={(e) => up(l.key, { qty: Number(e.target.value) })} /></label>
              <label className="block text-sm"><span className="label">Rate ₹</span><input type="number" min={0} step="0.01" className="input num" value={l.rate || ''} placeholder="0" onChange={(e) => up(l.key, { rate: Number(e.target.value) })} /></label>
              <Sel label="GST" value={l.gstRate} onChange={(v) => up(l.key, { gstRate: Number(v) })}>{GST_RATES.map((g) => <option key={g} value={g}>{g}%</option>)}</Sel>
              <div className="flex items-center justify-between gap-3 pb-2.5 sm:flex-col sm:items-end sm:gap-0 sm:pb-1"><span className="num text-sm font-semibold">{rs(l.qty * l.rate)}</span><button type="button" className="text-xs text-rose-700 hover:underline" onClick={() => setLines(lines.filter((x) => x.key !== l.key))}>Remove</button></div>
            </div>); })}</div>
          {!lines.length && <p className="rounded-xl bg-paper px-4 py-5 text-sm text-ink-soft">Add what you are buying.</p>}
          <div className="mt-3 flex flex-wrap items-center gap-2"><button type="button" className="btn-secondary btn-sm" onClick={() => add(mats[0])}>Add an item</button>{low.length > 0 && <span className="text-sm text-ink-soft">Running low:</span>}{low.slice(0, 6).map((m) => <button key={m.id} type="button" className="chip py-1 text-xs" onClick={() => add(m)}>+ {m.name}</button>)}</div>
        </section>
        <section className="card-pad grid gap-4 sm:grid-cols-2">
          {mode === 'order' && <Sel label="Expected in" value={days} onChange={setDays}>{[1, 2, 3, 5, 7, 10, 15, 30].map((d) => <option key={d} value={d}>{d} day{d > 1 ? 's' : ''}</option>)}</Sel>}
          {mode !== 'draft' && <><label className="block text-sm"><span className="label">Vendor’s bill number <span className="font-normal text-ink-faint">(optional)</span></span><input className="input" value={bill} onChange={(e) => setBill(e.target.value)} /></label>
            <Sel label="Payment to the vendor" value={paidBy} onChange={setPaidBy}><option value="">Not paid yet</option>{[['UPI', 'Paid by UPI'], ['BANK', 'Paid by bank transfer'], ['CASH', 'Paid in cash'], ['CARD', 'Paid by card'], ['CHEQUE', 'Paid by cheque']].map(([v, l]) => <option key={v} value={v}>{l}</option>)}</Sel>
            {paidBy && paidBy !== 'CASH' && <label className="block text-sm"><span className="label">Payment reference <span className="font-normal text-ink-faint">(optional)</span></span><input className="input" value={paidRef} onChange={(e) => setPaidRef(e.target.value)} /></label>}</>}
          <label className="block text-sm sm:col-span-2"><span className="label">Note <span className="font-normal text-ink-faint">(optional)</span></span><textarea className="input min-h-[56px]" value={notes} onChange={(e) => setNotes(e.target.value)} /></label>
        </section>
      </div>
      <aside className="card-pad xl:sticky xl:top-20"><h2 className="text-lg">Total</h2><div className="num mt-3 space-y-1.5 text-sm"><div className="flex justify-between"><span>Items</span><span>{rs(sub)}</span></div><div className="flex justify-between text-ink-soft"><span>GST</span><span>{rs(gst)}</span></div><div className="flex justify-between border-t border-line pt-2 text-xl font-bold"><span>Total</span><span>{rs(sub + gst)}</span></div></div>
        {state?.error && <p role="alert" className="mt-3 rounded-lg bg-rose-50 px-3 py-2 text-sm text-rose-700">{state.error}</p>}
        <SubmitButton className="btn-primary btn-lg mt-4 w-full" pendingText="Saving…">{mode === 'received' ? 'Save and add to stock' : mode === 'order' ? 'Save the order' : 'Save the note'}</SubmitButton></aside>
    </form>
  );
}

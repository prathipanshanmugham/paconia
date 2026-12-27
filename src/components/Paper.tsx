import Link from 'next/link';
import type { ReactNode } from 'react';
import { renderSVG } from 'uqr';
import { amountInWords, dateFmt, inr2, num, round2 } from '@/lib/format';
import type { Business } from '@/lib/settings';
import type { InvoiceLine } from '@/lib/orders';
import PrintButton from './PrintButton';

/** Printed documents: invoice, quote, credit note and receipt share one A4 layout. */

export const Qr = ({ value, className = 'h-28 w-28', label }: { value: string; className?: string; label: string }) => <div role="img" aria-label={label} className={className} dangerouslySetInnerHTML={{ __html: renderSVG(value, { border: 1 }) }} />;

export const Desk = ({ back, children, button = 'Print or save as PDF' }: { back: { href: string; label: string }; children: ReactNode; button?: string }) => (
  <div className="min-h-screen bg-mist px-3 py-6 print:bg-white print:p-0"><div className="no-print mx-auto mb-4 flex max-w-[210mm] items-center justify-between gap-3"><Link href={back.href} className="btn-ghost btn-sm">{back.label}</Link><PrintButton label={button} /></div>{children}</div>
);

export function Sheet({ title, facts, biz, children, stamp }: { title: string; facts: [string, ReactNode][]; biz: Business; children: ReactNode; stamp?: string }) {
  return (
    <article className="print-sheet relative mx-auto max-w-[210mm] overflow-hidden bg-white p-6 text-[13px] leading-snug shadow-card sm:p-10 print:p-0">
      {stamp && <div aria-hidden className="pointer-events-none absolute inset-0 grid place-items-center text-7xl font-bold text-rose-600/20"><span className="-rotate-12">{stamp}</span></div>}
      <header className="flex flex-wrap items-start justify-between gap-6 border-b-2 border-ink pb-5">
        <div>{/* eslint-disable-next-line @next/next/no-img-element */}<img src="/brand/logo.png" srcSet="/brand/logo.png 1x, /brand/logo@2x.png 2x" alt="Paconia" width={256} height={180} className="mb-3 h-14 w-auto" /><p className="font-bold">{biz.legalName}</p><p className="max-w-[300px] text-ink-soft">{biz.address}, {biz.city} {biz.pincode}, {biz.state}</p><p className="num text-ink-soft">{biz.phone}, {biz.email}</p>{biz.gstin && <p className="num mt-1 font-semibold">GSTIN {biz.gstin}</p>}</div>
        <div className="text-right"><h1 className="text-2xl">{title}</h1><table className="ml-auto mt-2"><tbody>{facts.map(([k, v]) => <tr key={k}><td className="pr-4 text-left text-ink-soft">{k}</td><td className="num font-semibold">{v}</td></tr>)}</tbody></table></div>
      </header>
      {children}
    </article>
  );
}
export const Block = ({ title, children }: { title: string; children: ReactNode }) => <div><p className="text-xs font-semibold text-ink-faint">{title}</p><div className="mt-0.5">{children}</div></div>;

export type DocLine = { name: string; summary?: string; hsn: string; qty: number; rate: number; amount: number; gstRate: number };
export function Lines({ lines }: { lines: DocLine[] }) {
  return (
    <table className="mt-5 w-full border-collapse"><thead><tr className="border-b border-ink text-left text-xs text-ink-soft"><th className="w-6 py-2 font-semibold">#</th><th className="py-2 font-semibold">Item</th><th className="hidden py-2 pl-3 font-semibold sm:table-cell print:table-cell">HSN</th><th className="py-2 pl-3 text-right font-semibold">Quantity</th><th className="py-2 pl-3 text-right font-semibold">Rate</th><th className="py-2 pl-3 text-right font-semibold">GST</th><th className="py-2 pl-3 text-right font-semibold">Amount</th></tr></thead>
      <tbody>{lines.map((l, i) => <tr key={i} className="border-b border-line align-top"><td className="num py-2.5">{i + 1}</td><td className="py-2.5"><p className="font-semibold">{l.name}</p>{l.summary && l.summary !== l.name && <p className="text-xs text-ink-soft">{l.summary}</p>}</td><td className="num hidden py-2.5 pl-3 sm:table-cell print:table-cell">{l.hsn}</td><td className="num py-2.5 pl-3 text-right">{l.qty.toLocaleString('en-IN')}</td><td className="num py-2.5 pl-3 text-right">{inr2(l.rate)}</td><td className="num py-2.5 pl-3 text-right">{l.gstRate}%</td><td className="num py-2.5 pl-3 text-right">{inr2(l.amount)}</td></tr>)}</tbody></table>
  );
}
type Tot = { subtotal: number; discount: number; taxable: unknown; cgst: unknown; sgst: unknown; igst: unknown; roundOff: unknown; total: unknown; interstate: boolean };
export function Totals({ t, paid, credited, due = 'Balance to pay' }: { t: Tot; paid?: number; credited?: number; due?: string }) {
  const R = ({ k, v, b }: { k: string; v: ReactNode; b?: boolean }) => <tr className={b ? 'border-t-2 border-ink text-base font-bold' : ''}><td className={`py-0.5 pr-6 ${b ? 'pt-1.5' : 'text-ink-soft'}`}>{k}</td><td className={`num text-right ${b ? 'pt-1.5' : ''}`}>{v}</td></tr>;
  const bal = round2(num(t.total) - (credited || 0) - (paid || 0));
  return (
    <table className="ml-auto self-start"><tbody><R k="Items" v={inr2(t.subtotal)} />{t.discount > 0 && <R k="Discount" v={inr2(-t.discount)} />}<R k="Value before GST" v={inr2(t.taxable)} />{t.interstate ? <R k="IGST" v={inr2(t.igst)} /> : <><R k="CGST" v={inr2(t.cgst)} /><R k="SGST" v={inr2(t.sgst)} /></>}{num(t.roundOff) !== 0 && <R k="Round off" v={inr2(t.roundOff)} />}<R k="Total" v={inr2(t.total)} b />
      {!!credited && <R k="Credit notes" v={inr2(-credited)} />}{paid !== undefined && paid > 0 && <R k="Received" v={inr2(paid)} />}{paid !== undefined && (bal > 0.5 ? <tr className="font-bold"><td className="pr-6">{due}</td><td className="num text-right">{inr2(bal)}</td></tr> : <tr className="font-semibold text-leaf-700"><td colSpan={2} className="text-right">Paid in full</td></tr>)}</tbody></table>
  );
}
/** GST by HSN, as the rules ask for on a tax invoice. */
export function TaxTable({ lines, interstate }: { lines: { hsn: string; gstRate: number; taxable: number }[]; interstate: boolean }) {
  const m = new Map<string, { hsn: string; rate: number; v: number }>();
  for (const l of lines) { const k = `${l.hsn}|${l.gstRate}`, g = m.get(k) || { hsn: l.hsn, rate: l.gstRate, v: 0 }; g.v += l.taxable; m.set(k, g); }
  return <table className="w-full text-xs"><thead><tr className="border-b border-line text-left text-ink-faint"><th className="py-1 font-semibold">HSN</th><th className="py-1 text-right font-semibold">Value</th>{interstate ? <th className="py-1 text-right font-semibold">IGST</th> : <><th className="py-1 text-right font-semibold">CGST</th><th className="py-1 text-right font-semibold">SGST</th></>}</tr></thead><tbody>{[...m.values()].map((g) => { const half = round2((g.v * g.rate) / 200); return <tr key={g.hsn + g.rate} className="num border-b border-line/60"><td className="py-1">{g.hsn}</td><td className="py-1 text-right">{inr2(g.v)}</td>{interstate ? <td className="py-1 text-right">{inr2((g.v * g.rate) / 100)} at {g.rate}%</td> : <><td className="py-1 text-right">{inr2(half)} at {g.rate / 2}%</td><td className="py-1 text-right">{inr2(half)} at {g.rate / 2}%</td></>}</tr>; })}</tbody></table>;
}
export const Words = ({ n }: { n: number }) => <p className="mt-3 text-xs">{amountInWords(n)}</p>;
export const Foot = ({ biz, terms, sign = true, children }: { biz: Business; terms?: string; sign?: boolean; children?: ReactNode }) => (
  <footer className="mt-8 grid grid-cols-[1fr_auto] items-end gap-6 border-t border-line pt-4 text-xs text-ink-soft"><div>{children}{terms && <p className="mt-2 max-w-md">{terms}</p>}</div>{sign && <div className="text-center"><p>For {biz.legalName}</p><p className="mt-12 border-t border-line pt-1">Authorised signatory</p></div>}</footer>
);
export const PayTo = ({ biz }: { biz: Business }) => (biz.bankAccount || biz.upiId ? <div className="text-ink"><p className="font-semibold">Pay to</p>{biz.upiId && <p>UPI {biz.upiId}</p>}{biz.bankAccount && <p>{biz.bankName}, account {biz.bankAccount}, IFSC {biz.bankIfsc}</p>}</div> : null);
export const invoiceLines = (raw: unknown, taxable: number) => { const ls = raw as InvoiceLine[], gross = ls.reduce((a, l) => a + l.amount, 0) || 1; return ls.map((l) => ({ ...l, taxable: l.taxable ?? (l.amount * taxable) / gross })); };
export { dateFmt };

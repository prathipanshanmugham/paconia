import { db } from '@/lib/db';
import { getSession } from '@/lib/auth';
import { getBusiness } from '@/lib/settings';
import { EnquiryForm } from '@/components/site/PublicForms';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'Bulk orders', description: 'Ask Paconia for a price on large runs, special boxes, corporate gifts or a monthly supply.' };
export default async function Quote({ searchParams }: { searchParams: { for?: string } }) {
  const s = await getSession(), [c, rows, b] = await Promise.all([s ? db.customer.findUnique({ where: { userId: s.userId } }) : null, db.product.findMany({ where: { active: true }, orderBy: { sort: 'asc' }, select: { name: true, slug: true } }), getBusiness()]);
  return (
    <div className="wrap grid gap-10 py-8 lg:grid-cols-[1fr_1.35fr] lg:gap-16 lg:py-14">
      <div><h1 className="text-[2.1rem] sm:text-[2.6rem]">Bulk and special orders</h1><p className="mt-3 text-ink-soft">For large runs, special sizes, corporate gifts or a regular monthly supply. We send you a price within one working day, on a link you can accept online.</p>
        <ul className="mt-7 space-y-3.5 text-[15px]">{['We can print a sample before a big run.', 'Regular business customers can pay after delivery.', 'A GST invoice with your GSTIN on every order.'].map((t) => <li key={t} className="flex gap-3"><svg viewBox="0 0 20 20" className="mt-0.5 h-5 w-5 shrink-0 text-leaf-600" fill="none" stroke="currentColor" strokeWidth={2.2} strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d="M4.5 10.5l3.6 3.6 7.4-8" /></svg>{t}</li>)}</ul>
        <p className="mt-9 text-ink-soft">Rather talk? Call <a href={`tel:${b.phone.replace(/\s/g, '')}`} className="font-semibold text-sky-700 hover:underline">{b.phone}</a> or <a href={`https://wa.me/${b.whatsapp}`} className="font-semibold text-sky-700 hover:underline">WhatsApp us</a>.</p></div>
      <div className="card-pad"><EnquiryForm products={rows.map((p) => p.name)} chosen={rows.find((r) => r.slug === searchParams.for)?.name || ''} initial={{ name: c?.name || '', phone: c?.phone || '', email: c?.email || '', company: c?.company || '' }} /></div>
    </div>
  );
}

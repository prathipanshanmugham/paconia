import Link from 'next/link';
import { db } from '@/lib/db';
import { requireStaff } from '@/lib/auth';
import { custName, itemsLine } from '@/lib/desk';
import { QUOTE_LABEL, QUOTE_TONE, expireQuotes } from '@/lib/quotes';
import { ago, dateShort, daysUntil, inr } from '@/lib/format';
import { waLink } from '@/lib/links';
import { Badge, Empty, PageHead, Tabs } from '@/components/ui';
import FilterSelect from '@/components/desk/FilterSelect';
import ActionForm from '@/components/FormMessage';
import { setEnquiryStatus } from '@/app/actions/desk-quotes';
import type { Prisma, QuoteStatus } from '@/generated/prisma/client';

export const metadata = { title: 'Quotes' };
const SHOW = [['open', 'Open quotes'], ['DRAFT', 'Drafts, not sent'], ['SENT', 'Sent, waiting'], ['ACCEPTED', 'Accepted'], ['EXPIRED', 'Expired'], ['DECLINED', 'Declined'], ['all', 'All quotes']] as const;

export default async function Quotes({ searchParams }: { searchParams: { tab?: string; show?: string; q?: string } }) {
  await requireStaff('quotes'); await expireQuotes();
  const tab = searchParams.tab === 'enquiries' ? 'enquiries' : 'quotes', show = SHOW.some(([k]) => k === searchParams.show) ? searchParams.show! : searchParams.q ? 'all' : 'open', q = searchParams.q?.trim() || '';
  const where: Prisma.QuoteWhereInput = { ...(show === 'open' ? { status: { in: ['DRAFT', 'SENT'] } } : show === 'all' ? {} : { status: show as QuoteStatus }), ...(q ? { OR: [{ number: { contains: q, mode: 'insensitive' } }, { customer: { name: { contains: q, mode: 'insensitive' } } }, { customer: { company: { contains: q, mode: 'insensitive' } } }] } : {}) };
  const [rows, fresh, enquiries] = await Promise.all([tab === 'quotes' ? db.quote.findMany({ where, include: { customer: true, lines: { orderBy: { sort: 'asc' } } }, orderBy: { createdAt: 'desc' }, take: 100 }) : [], db.enquiry.count({ where: { status: 'NEW' } }), tab === 'enquiries' ? db.enquiry.findMany({ orderBy: [{ createdAt: 'desc' }], take: 100 }) : []]);
  return (
    <>
      <PageHead title="Quotes" actions={<Link href="/desk/quotes/new" className="btn-primary">New quote</Link>} />
      <Tabs current={tab === 'quotes' ? '/desk/quotes' : '/desk/quotes?tab=enquiries'} items={[{ href: '/desk/quotes', label: 'Quotes' }, { href: '/desk/quotes?tab=enquiries', label: 'Website enquiries', count: fresh || undefined }]} />
      {tab === 'quotes' ? <>
        <form className="mb-4 flex flex-wrap gap-3"><FilterSelect name="show" value={show} options={SHOW.map(([v, l]) => [v, l])} label="Show" className="w-full sm:w-60" /><input name="q" defaultValue={q} className="input flex-1 sm:max-w-sm" placeholder="Quote number or customer" aria-label="Search quotes" /><button className="btn-secondary">Search</button></form>
        <div className="card overflow-hidden">{!rows.length ? <Empty title="No quotes here" action={<Link href="/desk/quotes/new" className="btn-primary">Make a quote</Link>} /> : <ul className="divide-y divide-line">{rows.map((x) => { const d = daysUntil(x.validUntil), open = ['DRAFT', 'SENT'].includes(x.status); return (
          <li key={x.id}><Link href={`/desk/quotes/${x.number}`} className="row4 sm:grid-cols-[1.2fr_1.4fr_200px_110px]"><span className="min-w-0"><span className="block truncate font-semibold">{custName(x.customer)}</span><span className="num text-sm text-ink-faint">{x.number}, {dateShort(x.createdAt)}</span></span><span className="min-w-0 truncate text-sm text-ink-soft">{itemsLine(x.lines)}</span><span className="flex flex-wrap items-center gap-2 sm:justify-end"><Badge tone={QUOTE_TONE[x.status]}>{QUOTE_LABEL[x.status]}</Badge>{open && <span className={`text-xs ${d <= 3 ? 'font-semibold text-amber-800' : 'text-ink-faint'}`}>{d <= 0 ? 'ends today' : `${d} day${d > 1 ? 's' : ''} left`}</span>}</span><span className="num text-right font-semibold">{inr(x.total)}</span></Link></li>); })}</ul>}</div>
      </> : (
        <div className="space-y-4">{!enquiries.length ? <div className="card"><Empty title="No enquiries yet">Requests from the website’s “Ask for a quote” page appear here.</Empty></div> : enquiries.map((e) => (
          <article key={e.id} id={e.id} className="card scroll-mt-24 p-5"><div className="flex flex-wrap items-start justify-between gap-3"><div className="min-w-0"><h2 className="text-lg">{e.company || e.name}{e.status === 'NEW' && <span className="ml-2 align-middle"><Badge tone="info">New</Badge></span>}</h2><p className="text-sm text-ink-soft">{e.company ? `${e.name}, ` : ''}<a href={`tel:${e.phone}`} className="num font-semibold text-sky-700">{e.phone}</a>{e.email ? `, ${e.email}` : ''}, {ago(e.createdAt)}</p></div>
            <ActionForm action={setEnquiryStatus} className="w-44"><input type="hidden" name="id" value={e.id} /><FilterSelect name="status" value={e.status} options={[['NEW', 'New'], ['CONTACTED', 'Contacted'], ['QUOTED', 'Quoted'], ['CLOSED', 'Closed']]} label="Status" /></ActionForm></div>
            <p className="mt-3 font-medium">{e.product}, {e.qty}</p><p className="mt-1 whitespace-pre-line text-sm text-ink-soft">{e.details}</p><div className="mt-4 flex flex-wrap gap-2"><Link href={`/desk/quotes/new?enquiry=${e.id}`} className="btn-primary btn-sm">Make a quote</Link><a href={waLink(e.phone, `Hello ${e.name.split(' ')[0]}, this is Paconia. Thank you for asking about ${e.product.toLowerCase()}. `)} target="_blank" rel="noreferrer" className="btn-secondary btn-sm">WhatsApp</a></div></article>))}</div>
      )}
    </>
  );
}

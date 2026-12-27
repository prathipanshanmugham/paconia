import { notFound, redirect } from 'next/navigation';
import { db } from '@/lib/db';
import { requireStaff } from '@/lib/auth';
import { builderData } from '@/lib/deskData';
import { fromQuote } from '@/lib/builderStart';
import { saveDeskQuote } from '@/app/actions/desk-quotes';
import { PageHead } from '@/components/ui';
import Builder from '@/components/desk/Builder';

export const metadata = { title: 'Change quote' };
export default async function EditQuote({ params }: { params: { number: string } }) {
  const s = await requireStaff('quotes');
  const q = await db.quote.findUnique({ where: { number: params.number }, include: { lines: { orderBy: { sort: 'asc' } } } });
  if (!q) notFound();
  if (q.orderId) redirect(`/desk/quotes/${q.number}`);
  return <><PageHead back={{ href: `/desk/quotes/${q.number}`, label: q.number }} title={`Change ${q.number}`} sub="Product prices are worked out again at today’s rates, except the rates you set by hand." /><Builder {...await builderData(s.role)} mode="quote" action={saveDeskQuote} start={fromQuote(q)} hidden={{ quoteId: q.id }} submit="Save changes" /></>;
}

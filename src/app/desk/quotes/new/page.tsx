import { db } from '@/lib/db';
import { requireStaff } from '@/lib/auth';
import { builderData } from '@/lib/deskData';
import { customerByPhone } from '@/lib/customers';
import { fromQuote } from '@/lib/builderStart';
import { startSpec } from '@/lib/pricing';
import { saveDeskQuote } from '@/app/actions/desk-quotes';
import { Notice, PageHead } from '@/components/ui';
import Builder, { type BuilderStart } from '@/components/desk/Builder';

export const metadata = { title: 'New quote' };
export default async function NewQuote({ searchParams }: { searchParams: { customer?: string; enquiry?: string; copy?: string } }) {
  const s = await requireStaff('quotes');
  const [data, e, old] = await Promise.all([builderData(s.role), searchParams.enquiry ? db.enquiry.findUnique({ where: { id: searchParams.enquiry } }) : null, searchParams.copy ? db.quote.findUnique({ where: { number: searchParams.copy }, include: { lines: { orderBy: { sort: 'asc' } } } }) : null]);
  let start: BuilderStart = old ? fromQuote(old) : { customerId: searchParams.customer };
  if (e) {
    const known = e.customerId || (await customerByPhone(e.phone))?.id; start = { enquiryId: e.id, ...(known ? { customerId: known } : { newCustomer: { name: e.name, phone: e.phone, company: e.company || '', email: e.email || '' } }) };
    // start from what they asked for
    const p = data.products.find((x) => x.name === e.product), n = Number((e.qty.replace(/,/g, '').match(/\d+/) || [])[0]);
    if (p) { const spec = startSpec(p.config, data.mats); start.lines = [{ kind: 'product', productId: p.id, spec: { ...spec, qty: n >= p.config.minQty && n <= 200000 ? n : spec.qty }, override: '', note: '' }]; }
  }
  return (
    <>
      <PageHead back={{ href: '/desk/quotes', label: 'Quotes' }} title="New quote" />
      {e && <div className="mb-5"><Notice><b>{e.company || e.name}</b> asked for {e.product.toLowerCase()}, {e.qty}. {e.details}</Notice></div>}
      <Builder {...data} mode="quote" action={saveDeskQuote} start={start} submit="Save quote" />
    </>
  );
}

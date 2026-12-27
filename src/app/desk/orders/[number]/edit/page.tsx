import { notFound, redirect } from 'next/navigation';
import { db } from '@/lib/db';
import { requireStaff } from '@/lib/auth';
import { beforeProduction } from '@/lib/flow';
import { builderData } from '@/lib/deskData';
import { fromOrder } from '@/lib/builderStart';
import { changeDeskOrder } from '@/app/actions/desk-orders';
import { Notice, PageHead } from '@/components/ui';
import Builder from '@/components/desk/Builder';

export const metadata = { title: 'Change order' };
export default async function EditOrder({ params }: { params: { number: string } }) {
  const s = await requireStaff('orders');
  const o = await db.order.findUnique({ where: { number: params.number }, include: { items: { orderBy: { sort: 'asc' }, include: { job: true } }, invoices: { where: { cancelled: false } } } });
  if (!o) notFound();
  if (!beforeProduction(o.status) || o.invoices.length) redirect(`/desk/orders/${o.number}`);
  const data = await builderData(s.role);
  return (
    <>
      <PageHead back={{ href: `/desk/orders/${o.number}`, label: o.number }} title={`Change ${o.number}`} />
      {o.artworkOkAt && <div className="mb-5"><Notice tone="warn">The artwork was already approved. If you change a product, size or material, set Artwork to “Send a proof first” so the customer checks it again.</Notice></div>}
      <Builder {...data} mode="order" action={changeDeskOrder} start={{ ...fromOrder(o, false, data), rush: o.items.some((i) => i.job?.rush) }} hidden={{ orderId: o.id }} submit="Save changes" />
    </>
  );
}

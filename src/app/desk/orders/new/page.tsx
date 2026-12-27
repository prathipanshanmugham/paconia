import { db } from '@/lib/db';
import { requireStaff } from '@/lib/auth';
import { builderData } from '@/lib/deskData';
import { fromOrder } from '@/lib/builderStart';
import { createDeskOrder } from '@/app/actions/desk-orders';
import { PageHead } from '@/components/ui';
import Builder, { type BuilderStart } from '@/components/desk/Builder';

export const metadata = { title: 'New order' };
export default async function NewOrder({ searchParams }: { searchParams: { customer?: string; again?: string } }) {
  const s = await requireStaff('orders');
  const [data, old] = await Promise.all([builderData(s.role), searchParams.again ? db.order.findUnique({ where: { number: searchParams.again }, include: { items: { orderBy: { sort: 'asc' } } } }) : null]);
  const start: BuilderStart = old ? fromOrder(old, true, data) : { customerId: searchParams.customer };
  return <><PageHead back={{ href: '/desk/orders', label: 'Orders' }} title="New order" sub={old ? `The same as ${old.number}, at today’s prices.` : undefined} /><Builder {...data} mode="order" action={createDeskOrder} start={start} submit="Save order" /></>;
}

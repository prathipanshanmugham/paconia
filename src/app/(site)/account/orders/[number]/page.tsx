import { redirect } from 'next/navigation';
import { db } from '@/lib/db';
import { getSession } from '@/lib/auth';

/** Old address. Sends the owner to the order's own page. */
export const dynamic = 'force-dynamic';
export default async function Moved({ params }: { params: { number: string } }) {
  const s = await getSession(), o = s ? await db.order.findUnique({ where: { number: params.number }, include: { customer: true } }) : null;
  redirect(o && o.customer.userId === s!.userId ? `/o/${o.token}` : s ? '/account' : '/track');
}

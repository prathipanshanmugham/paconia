import Link from 'next/link';
import { db } from '@/lib/db';
import { requireStaff } from '@/lib/auth';
import { stockNeeds } from '@/lib/stock';
import { Empty, PageHead } from '@/components/ui';
import PoBuilder from '@/components/desk/PoBuilder';

export const metadata = { title: 'New purchase' };
export default async function NewPO({ searchParams }: { searchParams: { buy?: string } }) {
  await requireStaff('stock');
  const [vendors, mats] = await Promise.all([db.vendor.findMany({ orderBy: { name: 'asc' }, select: { id: true, name: true } }), stockNeeds()]);
  return (
    <>
      <PageHead title="New purchase" back={{ href: '/desk/stock?tab=purchases', label: 'Purchases' }} />
      {vendors.length ? <PoBuilder vendors={vendors} buy={searchParams.buy} mats={mats.map((m) => ({ id: m.id, code: m.code, name: m.name, uom: m.uom, cost: m.cost, vendorId: m.vendorId, qty: m.buy || m.reorderQty || 1, low: m.low }))} /> : <div className="card"><Empty title="Add a vendor first" action={<Link href="/desk/stock?tab=vendors" className="btn-primary">Add a vendor</Link>}>A purchase is always from someone.</Empty></div>}
    </>
  );
}

import { can, requireStaff } from '@/lib/auth';
import { builderData } from '@/lib/deskData';
import { PageHead, Tabs } from '@/components/ui';
import Calculators from '@/components/desk/Calculators';

export const metadata = { title: 'Calculators' };
export default async function Tools() {
  const s = await requireStaff('tools'), d = await builderData(s.role);
  return <><PageHead title="Calculators" sub="Quick sums for the counter. Quotes and orders already work all of this out by themselves." />{can(s.role, 'catalogue') && <Tabs current="/desk/tools" items={[{ href: '/desk/products', label: 'Products' }, { href: '/desk/products/rates', label: 'Rates and costs' }, { href: '/desk/tools', label: 'Calculators' }]} />}<Calculators products={d.products} mats={d.mats} ps={d.ps} /></>;
}

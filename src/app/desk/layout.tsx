import type { ReactNode } from 'react';
import { can, requireStaff, ROLE_LABEL, type Area, type Role } from '@/lib/auth';
import { deskCounts } from '@/lib/desk';
import { signOut } from '@/app/actions/auth';
import { Logo } from '@/components/ui';
import Shell, { type NavItem } from '@/components/desk/Shell';

export const dynamic = 'force-dynamic';
export const metadata = { title: { default: 'Desk', template: '%s | Paconia Desk' }, robots: { index: false } };

export default async function DeskLayout({ children }: { children: ReactNode }) {
  const s = await requireStaff('today'), role = s.role as Role, n = await deskCounts();
  const nav: (NavItem & { area: Area })[] = [
    { href: '/desk', label: 'Today', icon: 'today', exact: true, area: 'today' },
    { href: '/desk/orders', label: 'Orders', icon: 'orders', count: n.orders, area: 'orders' },
    { href: '/desk/quotes', label: 'Quotes', icon: 'quotes', count: n.enquiries, area: 'quotes' },
    { href: '/desk/production', label: 'Production', icon: 'production', count: n.jobs, area: 'production' },
    { href: '/desk/customers', label: 'Customers', icon: 'customers', area: 'customers' },
    { href: '/desk/stock', label: 'Stock', icon: 'stock', count: n.low, area: 'stock' },
    { href: '/desk/money', label: 'Money', icon: 'accounts', area: 'accounts' },
    { href: '/desk/products', label: 'Products', icon: 'catalogue', area: 'catalogue' },
    { href: '/desk/settings', label: 'Settings', icon: 'settings', area: 'settings' },
  ];
  const create: { href: string; label: string; area: Area }[] = [
    { href: '/desk/orders/new', label: 'Order', area: 'orders' }, { href: '/desk/quotes/new', label: 'Quote', area: 'quotes' }, { href: '/desk/customers/new', label: 'Customer', area: 'customers' },
    { href: '/desk/stock/po/new', label: 'Purchase', area: 'stock' }, { href: '/desk/money?tab=expenses', label: 'Expense', area: 'accounts' },
  ];
  return (
    <Shell nav={nav.filter((i) => can(role, i.area)).map(({ area: _a, ...i }) => i)} create={create.filter((i) => can(role, i.area)).map(({ href, label }) => ({ href, label }))} user={{ name: s.name, role: ROLE_LABEL[role] }}
      logo={<Logo variant="mark" className="h-8" />} signOut={<form action={signOut}><button className="text-xs font-semibold text-ink-soft hover:text-ink">Sign out</button></form>}>
      {children}
    </Shell>
  );
}

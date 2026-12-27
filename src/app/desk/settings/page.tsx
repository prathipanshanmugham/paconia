import { db } from '@/lib/db';
import { can, requireStaff, ROLE_LABEL } from '@/lib/auth';
import { getBusiness, getInvoicePrefs, getShipping, getShop } from '@/lib/settings';
import { payChannels } from '@/lib/pay';
import { paymentsDemo } from '@/lib/razorpay';
import { siteUrl } from '@/lib/links';
import { dateShort, dateTime, isoDate, plural } from '@/lib/format';
import { Badge, Notice, PageHead, Tabs } from '@/components/ui';
import ActionForm from '@/components/FormMessage';
import SubmitButton from '@/components/SubmitButton';
import ApiKeyForm from '@/components/desk/ApiKeyForm';
import { Fold } from '@/components/desk/OrderForms';
import { saveBusiness, saveMachine, saveSelling, saveUser } from '@/app/actions/desk-admin';
import { revokeApiKey } from '@/app/actions/desk-ai';
import type { Machine } from '@/generated/prisma/client';

export const metadata = { title: 'Settings' };
const ROLES = ['OWNER', 'MANAGER', 'DESIGNER', 'OPERATOR', 'ACCOUNTS'] as const;
const ROLE_HINT: Record<(typeof ROLES)[number], string> = {
  OWNER: 'Everything', MANAGER: 'Everything except team logins and AI access', DESIGNER: 'Orders, proofs, quotes, customers and production', OPERATOR: 'Production, orders and stock. Does not see costs or margins', ACCOUNTS: 'Orders, payments, invoices, money and stock',
};
const F = ({ k, l, v, span, hint, ...rest }: { k: string; l: string; v: string; span?: boolean; hint?: string } & React.InputHTMLAttributes<HTMLInputElement>) => <label className={`block text-sm ${span ? 'sm:col-span-2' : ''}`}><span className="label">{l}</span><input name={k} defaultValue={v} className="input" {...rest} />{hint && <span className="hint block">{hint}</span>}</label>;

export default async function Settings({ searchParams }: { searchParams: { tab?: string } }) {
  const s = await requireStaff('settings'), owner = can(s.role, 'users'), want = searchParams.tab || '';
  const tab = ['selling', 'machines'].includes(want) || (owner && ['team', 'ai'].includes(want)) ? want : 'business';
  const items = [['business', 'Business'], ['selling', 'Delivery and prices'], ['machines', 'Machines'], ...(owner ? [['team', 'Team'], ['ai', 'AI access']] : [])].map(([k, label]) => ({ href: k === 'business' ? '/desk/settings' : `/desk/settings?tab=${k}`, label }));
  return <><PageHead title="Settings" /><Tabs current={tab === 'business' ? '/desk/settings' : `/desk/settings?tab=${tab}`} items={items} />{tab === 'business' ? <Business /> : tab === 'selling' ? <Selling /> : tab === 'machines' ? <Machines /> : tab === 'team' ? <Team me={s.userId} /> : <AiAccess me={s.userId} />}</>;
}

async function Business() {
  const [b, ch] = await Promise.all([getBusiness(), payChannels()]), ready = ch.online || ch.upi || ch.bank;
  return (
    <ActionForm action={saveBusiness} className="max-w-4xl space-y-6">
      {!ready && <Notice tone="warn">Customers cannot pay on the website yet. Add your UPI ID below: they will then see a code to scan, and you confirm each payment in the Desk.</Notice>}
      <section className="card-pad grid gap-4 sm:grid-cols-2"><h2 className="text-lg sm:col-span-2">Getting paid</h2>
        <F k="upiId" l="UPI ID" v={b.upiId} span placeholder="paconia@okhdfcbank" hint="Shown to customers with a code to scan, and printed on invoices." autoCapitalize="none" />
        <F k="bankName" l="Bank" v={b.bankName} /><F k="bankBranch" l="Branch" v={b.bankBranch} /><F k="bankAccount" l="Account number" v={b.bankAccount} inputMode="numeric" /><F k="bankIfsc" l="IFSC" v={b.bankIfsc} className="input uppercase" maxLength={11} />
        <div className="rounded-xl bg-paper p-4 text-sm sm:col-span-2"><p className="flex flex-wrap items-center gap-2 font-semibold">Card and online payments {paymentsDemo() ? <Badge tone="warn">Test mode</Badge> : ch.online ? <Badge tone="good">Razorpay is on</Badge> : <Badge>Not set up</Badge>}</p><p className="mt-1 text-ink-soft">Optional. Razorpay takes cards and confirms payments by itself. Its keys are added on the server; the steps are under “Payments” in DEPLOY.md. UPI works without it.</p></div></section>
      <section className="card-pad grid gap-4 sm:grid-cols-2"><h2 className="text-lg sm:col-span-2">Your business</h2>
        <F k="legalName" l="Legal name" v={b.legalName} required /><F k="tradeName" l="Brand name" v={b.tradeName} /><F k="gstin" l="GSTIN" v={b.gstin} className="input uppercase" maxLength={15} /><F k="phone" l="Phone" v={b.phone} required /><F k="whatsapp" l="WhatsApp number" v={b.whatsapp} /><F k="email" l="Email" v={b.email} type="email" />
        <F k="address" l="Address" v={b.address} span /><F k="city" l="City" v={b.city} /><F k="pincode" l="Pincode" v={b.pincode} inputMode="numeric" maxLength={6} /><F k="hours" l="Opening hours" v={b.hours} span /><p className="text-xs text-ink-faint sm:col-span-2">GST is worked out for a seller in Tamil Nadu.</p></section>
      <SubmitButton>Save</SubmitButton>
    </ActionForm>
  );
}

async function Selling() {
  const [ship, inv, shop] = await Promise.all([getShipping(), getInvoicePrefs(), getShop()]);
  return (
    <ActionForm action={saveSelling} className="max-w-4xl space-y-6">
      <section className="card-pad grid gap-4 sm:grid-cols-3"><h2 className="text-lg sm:col-span-3">Courier charges</h2><F k="ship.tamilNadu" l="Tamil Nadu ₹" v={String(ship.tamilNadu)} type="number" min={0} /><F k="ship.otherStates" l="Other states ₹" v={String(ship.otherStates)} type="number" min={0} /><F k="ship.freeAbove" l="Free above ₹" v={String(ship.freeAbove)} type="number" min={0} hint="Before GST" /></section>
      <section className="card-pad grid gap-4 sm:grid-cols-2"><h2 className="text-lg sm:col-span-2">On the website</h2>
        <label className="block text-sm"><span className="label">Show prices</span><select name="priceWithGst" defaultValue={shop.priceWithGst ? 'yes' : 'no'} className="input"><option value="yes">With GST, what people really pay</option><option value="no">Without GST</option></select></label>
        <F k="pickupLimit" l="Pay at pickup allowed up to ₹" v={String(shop.pickupLimit)} type="number" min={0} hint="Above this, website customers pay half first. Photo frames are always paid first." /></section>
      <section className="card-pad grid gap-4 sm:grid-cols-2"><h2 className="text-lg sm:col-span-2">Invoices</h2><F k="inv.prefix" l="Number starts with" v={inv.prefix} className="input uppercase" maxLength={6} hint={`Gives numbers like ${inv.prefix}/26-27/0001`} /><F k="inv.creditDays" l="Usual credit days" v={String(inv.creditDays)} type="number" min={0} /><label className="block text-sm sm:col-span-2"><span className="label">Terms printed at the bottom</span><textarea name="inv.terms" defaultValue={inv.terms} className="input min-h-[76px]" /></label></section>
      <SubmitButton>Save</SubmitButton>
    </ActionForm>
  );
}

const MROLES = [['PRINTER', 'Prints sheets'], ['LAMINATOR', 'Laminates'], ['CUTTER', 'Cuts labels, stickers and boxes'], ['GUILLOTINE', 'Straight cuts'], ['LASER', 'Laser cuts and engraves'], ['BENCH', 'Hand finishing and assembly'], ['OTHER', 'Something else']];
const MachineForm = ({ m }: { m?: Machine }) => (
  <ActionForm action={saveMachine} className="grid gap-3 sm:grid-cols-2" resetOnOk={!m}><input type="hidden" name="id" value={m?.id || ''} /><F k="name" l="Name" v={m?.name || ''} required placeholder="Smart Cut UC400" />
    <label className="block text-sm"><span className="label">What it does</span><select name="role" defaultValue={m?.role || 'PRINTER'} className="input">{MROLES.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select></label>
    <label className="block text-sm"><span className="label">Now</span><select name="status" defaultValue={m?.status || 'ACTIVE'} className="input"><option value="ACTIVE">Working</option><option value="MAINTENANCE">Under repair</option><option value="RETIRED">Not used any more</option></select></label><F k="kind" l="Type" v={m?.kind || ''} placeholder="Auto-feed cutter" />
    <F k="lastServiceAt" l="Last service" v={m?.lastServiceAt ? isoDate(m.lastServiceAt) : ''} type="date" /><F k="nextServiceAt" l="Next service" v={m?.nextServiceAt ? isoDate(m.nextServiceAt) : ''} type="date" /><F k="specs" l="What it can take" v={m?.specs || ''} span /><F k="notes" l="Notes" v={m?.notes || ''} span placeholder="Service engineer, last problem" /><div><SubmitButton className={m ? 'btn-secondary' : 'btn-primary'}>{m ? 'Save' : 'Add machine'}</SubmitButton></div></ActionForm>
);
async function Machines() {
  const machines = await db.machine.findMany({ orderBy: [{ stage: 'asc' }, { name: 'asc' }], include: { _count: { select: { jobs: { where: { stage: { notIn: ['DONE', 'PREPRESS'] }, orderItem: { order: { status: 'IN_PRODUCTION' } } } } } } } });
  return <div className="grid items-start gap-6 lg:grid-cols-[1fr_400px]"><div className="space-y-3"><p className="text-sm text-ink-soft">Jobs go by themselves to the working machine that does that step. If one breaks down, set it to “Under repair” and its jobs move to another of the same kind.</p>{machines.map((m) => { const over = m.nextServiceAt && m.nextServiceAt < new Date(); return <Fold key={m.id} title={<span className="flex flex-wrap items-center gap-x-3 gap-y-1">{m.name}<Badge tone={m.status === 'ACTIVE' ? 'good' : m.status === 'MAINTENANCE' ? 'warn' : 'muted'}>{m.status === 'ACTIVE' ? 'Working' : m.status === 'MAINTENANCE' ? 'Under repair' : 'Not used'}</Badge><span className="font-normal text-ink-soft">{m._count.jobs ? plural(m._count.jobs, 'job') + ' on it' : ''}{m.nextServiceAt ? <span className={over ? 'text-rose-700' : ''}>{m._count.jobs ? ', ' : ''}service {over ? 'was due' : 'due'} {dateShort(m.nextServiceAt)}</span> : ''}</span></span>}><MachineForm m={m} /></Fold>; })}</div><section className="card-pad"><h2 className="mb-4 text-lg">Add a machine</h2><MachineForm /></section></div>;
}

async function Team({ me }: { me: string }) {
  const users = await db.user.findMany({ where: { role: { not: 'CUSTOMER' } }, orderBy: [{ active: 'desc' }, { createdAt: 'asc' }] });
  const Role = ({ v }: { v: string }) => <label className="block text-sm"><span className="label">Can use</span><select name="role" defaultValue={v} className="input">{ROLES.map((r) => <option key={r} value={r}>{ROLE_LABEL[r]}: {ROLE_HINT[r]}</option>)}</select></label>;
  return (
    <div className="grid items-start gap-6 lg:grid-cols-[1fr_400px]">
      <div className="space-y-3">{users.map((u) => <Fold key={u.id} title={<span className="flex flex-wrap items-center gap-x-3 gap-y-1">{u.name}{u.id === me && <span className="font-normal text-ink-faint">you</span>}<Badge tone={u.active ? 'info' : 'muted'}>{u.active ? ROLE_LABEL[u.role] : 'Cannot sign in'}</Badge><span className="font-normal text-ink-soft">{u.email}</span></span>}>
        <ActionForm action={saveUser} className="grid gap-3 sm:grid-cols-2"><input type="hidden" name="id" value={u.id} /><F k="name" l="Name" v={u.name} /><F k="phone" l="Phone" v={u.phone || ''} /><div className="sm:col-span-2"><Role v={u.role} /></div><F k="password" l="New password" v="" type="password" autoComplete="new-password" placeholder="Leave empty to keep" /><label className="block text-sm"><span className="label">Sign-in</span><select name="active" defaultValue={u.active ? 'on' : ''} className="input"><option value="on">Allowed</option><option value="">Blocked</option></select></label><div><SubmitButton className="btn-secondary">Save</SubmitButton></div></ActionForm></Fold>)}</div>
      <section className="card-pad"><h2 className="mb-4 text-lg">Add a team member</h2><ActionForm action={saveUser} className="space-y-3" resetOnOk><F k="name" l="Name" v="" required /><F k="email" l="Email, used to sign in" v="" type="email" required /><F k="phone" l="Phone" v="" /><Role v="OPERATOR" /><F k="password" l="First password" v="" type="password" autoComplete="new-password" minLength={8} required hint="At least 8 characters. They can change it later." /><SubmitButton className="btn-primary w-full">Add</SubmitButton></ActionForm></section>
    </div>
  );
}

async function AiAccess({ me }: { me: string }) {
  const [keys, users] = await Promise.all([db.apiKey.findMany({ orderBy: [{ revokedAt: { sort: 'asc', nulls: 'first' } }, { createdAt: 'desc' }], include: { user: true } }), db.user.findMany({ where: { role: { not: 'CUSTOMER' }, active: true }, orderBy: { name: 'asc' } })]), base = siteUrl();
  return (
    <div className="grid items-start gap-6 lg:grid-cols-[1fr_400px]">
      <div className="space-y-6">
        <section className="card overflow-hidden"><h2 className="px-5 pb-2 pt-4 text-lg">Connections</h2>{!keys.length ? <p className="px-5 pb-6 text-sm text-ink-soft">None yet. Create one to let Claude work in Paconia.</p> : <ul className="divide-y divide-line">{keys.map((k) => <li key={k.id} className={`flex flex-wrap items-center justify-between gap-3 px-5 py-3.5 text-sm ${k.revokedAt ? 'opacity-50' : ''}`}><span className="min-w-0"><b>{k.name}</b><span className="block text-ink-soft">Works as {k.user.name}. {k.lastUsedAt ? `Last used ${dateTime(k.lastUsedAt)}, ${k.uses} calls` : 'Never used'}</span></span><span className="flex items-center gap-3"><Badge tone={k.access === 'WRITE' ? 'warn' : 'info'}>{k.access === 'WRITE' ? 'Can change things' : 'Can only look'}</Badge>{k.revokedAt ? 'Stopped' : <form action={revokeApiKey}><input type="hidden" name="id" value={k.id} /><SubmitButton className="btn-danger btn-sm" confirm={`Stop “${k.name}”? Anything using it stops working at once.`} pendingText="…">Stop</SubmitButton></form>}</span></li>)}</ul>}</section>
        <section className="card-pad text-sm"><h2 className="text-lg">Connect Claude</h2><ol className="mt-3 list-decimal space-y-2 pl-5"><li>Create a connection on this page. Choose who it works as, and whether it may change things.</li><li>In Claude, open Settings, then Connectors, and add a custom connector. Paste the address shown after you create it.</li><li>Ask things like “what needs a proof today?”, “quote 2,000 kraft labels for Kongu Foods at 40% margin” or “who owes us money?”.</li></ol>
          <p className="mt-4 text-ink-soft">Claude follows the same rules as your team: it cannot print an unapproved order or hand over goods that are not paid. Every change it makes shows in the history with the connection’s name.</p><p className="mt-3 text-ink-soft">For scripts, the same tools are at <code className="break-all text-xs">{base}/api/v1/tools</code> with the header <code className="break-all text-xs">Authorization: Bearer pac_…</code></p></section>
      </div>
      <section className="card-pad"><h2 className="mb-4 text-lg">New connection</h2><ApiKeyForm users={users.map((u) => ({ id: u.id, name: u.name, role: ROLE_LABEL[u.role] }))} base={base} me={me} /></section>
    </div>
  );
}

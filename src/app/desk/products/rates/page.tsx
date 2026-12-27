import { requireStaff } from '@/lib/auth';
import { getPricing } from '@/lib/settings';
import { PageHead, Tabs } from '@/components/ui';
import ActionForm from '@/components/FormMessage';
import SubmitButton from '@/components/SubmitButton';
import { savePricing } from '@/app/actions/desk-admin';

export const metadata = { title: 'Rates and costs' };

export default async function Rates() {
  const s = await requireStaff('catalogue');
  const ps = await getPricing();
  const edit = ['OWNER', 'MANAGER'].includes(s.role);
  type G = { title: string; hint: string; fields: [string, string, number][] };
  const groups: G[] = [
    { title: 'Every printed job', hint: 'Added to each item that is printed on sheets', fields: [['setupFee', 'Set-up and proof ₹', ps.setupFee], ['minLine', 'Smallest order value ₹', ps.minLine], ['setupSheets', 'Test sheets', ps.setupSheets], ['wastePct', 'Spoilage %', ps.wastePct]] },
    { title: 'Printing, ₹ per sheet side', hint: 'SRA3 sheet', fields: [['clicks.cmyk', 'Full colour', ps.clicks.cmyk], ['clicks.white', 'White under it', ps.clicks.white]] },
    { title: 'Lamination, ₹ per sheet side', hint: 'Film and work', fields: [['lam.gloss', 'Gloss', ps.lam.gloss], ['lam.matte', 'Matte', ps.lam.matte], ['lam.soft', 'Soft-touch', ps.lam.soft]] },
    { title: 'Cutting, ₹ per sheet', hint: 'Auto-feed cutter and guillotine', fields: [['cut.kiss', 'Kiss-cut labels', ps.cut.kiss], ['cut.through', 'Cut to shape', ps.cut.through], ['cut.guillotine', 'Guillotine', ps.cut.guillotine], ['cut.crease', 'Creasing boxes', ps.cut.crease]] },
    { title: 'Photo frames', hint: 'On top of the board, laser time and photo print', fields: [['frame.setup', 'Design set-up ₹ per order', ps.frame.setup], ['frame.assembly', 'Assembly ₹ each', ps.frame.assembly], ['frame.perPhoto', 'Each extra photo ₹', ps.frame.perPhoto]] },
    { title: 'Pouches', hint: 'On top of the pouch and the printed label', fields: [['pouch.apply', 'Applying a label ₹', ps.pouch.apply], ['pouch.wastePct', 'Spoilage %', ps.pouch.wastePct]] },
    { title: 'Laser', hint: 'Machine time', fields: [['laser.perMinute', '₹ per minute', ps.laser.perMinute], ['laser.setup', 'Set-up ₹ per item', ps.laser.setup]] },
  ];
  const costGroups: G[] = [
    { title: 'Margin colours', hint: 'Green at your target or above, red under your minimum', fields: [['targetMargin', 'Target %', ps.targetMargin], ['minMargin', 'Minimum %', ps.minMargin]] },
    { title: 'Printing, ₹ per sheet side', hint: 'Toner, drum and service', fields: [['costs.clickCmyk', 'Full colour', ps.costs.clickCmyk], ['costs.clickWhite', 'White', ps.costs.clickWhite]] },
    { title: 'Lamination film, ₹ per sheet side', hint: 'Film only', fields: [['costs.lam.gloss', 'Gloss', ps.costs.lam.gloss], ['costs.lam.matte', 'Matte', ps.costs.lam.matte], ['costs.lam.soft', 'Soft-touch', ps.costs.lam.soft]] },
    { title: 'Cutting, ₹ per sheet', hint: 'Blades, mats and time', fields: [['costs.cut.kiss', 'Kiss-cut', ps.costs.cut.kiss], ['costs.cut.through', 'To shape', ps.costs.cut.through], ['costs.cut.guillotine', 'Guillotine', ps.costs.cut.guillotine], ['costs.cut.crease', 'Creasing', ps.costs.cut.crease]] },
    { title: 'Hand work and laser', hint: 'What the labour and power cost you', fields: [['costs.setup', 'Set-up per item ₹', ps.costs.setup], ['costs.laserPerMinute', 'Laser per minute ₹', ps.costs.laserPerMinute], ['costs.pouchApply', 'Applying a label ₹', ps.costs.pouchApply], ['costs.frameAssembly', 'Assembling a frame ₹', ps.costs.frameAssembly], ['costs.framePerPhoto', 'Each extra photo ₹', ps.costs.framePerPhoto]] },
  ];
  const machine: G[] = [
    { title: 'Print sheet, mm', hint: 'Change only if you print on another sheet size', fields: [['sheet.w', 'Width', ps.sheet.w], ['sheet.h', 'Height', ps.sheet.h], ['sheet.margin', 'Edge that cannot print', ps.sheet.margin], ['sheet.regMargin', 'Space for cutter marks', ps.sheet.regMargin]] },
    { title: 'Laser speeds', hint: 'From your own machine tests', fields: [['laser.cutSpeed.ACR', 'Acrylic mm per min', ps.laser.cutSpeed.ACR], ['laser.cutSpeed.MDF', 'MDF mm per min', ps.laser.cutSpeed.MDF], ['laser.cutSpeed.PLY', 'Plywood mm per min', ps.laser.cutSpeed.PLY], ['laser.cutSpeed.LTH', 'Leather mm per min', ps.laser.cutSpeed.LTH], ['laser.engraveCm2PerMin', 'Engraving cm² per min', ps.laser.engraveCm2PerMin], ['laser.engraveFill', 'Share of a sign engraved', ps.laser.engraveFill]] },
    { title: 'Lamination film', hint: 'So stock knows how much film a job uses', fields: [['film.rollM', 'Metres on a roll', ps.film.rollM], ['film.sheetM', 'Metres per sheet', ps.film.sheetM]] },
  ];
  const Group = ({ g }: { g: G }) => <fieldset className="card-pad" disabled={!edit}><legend className="sr-only">{g.title}</legend><h3 className="text-base">{g.title}</h3><p className="mb-3 text-xs text-ink-faint">{g.hint}</p><div className="grid grid-cols-2 gap-3">{g.fields.map(([k, l, v]) => <label key={k} className="block text-sm"><span className="label">{l}</span><input name={k} type="number" step="any" min="0" defaultValue={v} className="input num" /></label>)}</div></fieldset>;
  return (
    <>
      <PageHead title="Rates and costs" sub="Every price on the website, in orders and in quotes comes from here, plus each material’s own price in Stock." />
      <Tabs current="/desk/products/rates" items={[{ href: '/desk/products', label: 'Products' }, { href: '/desk/products/rates', label: 'Rates and costs' }, { href: '/desk/tools', label: 'Calculators' }]} />
      <ActionForm action={savePricing} className="space-y-8">
        <section><h2 className="text-xl">What customers pay</h2><div className="mt-4 grid items-start gap-5 lg:grid-cols-2">{groups.map((g) => <Group key={g.title} g={g} />)}</div></section>
        <section><h2 className="text-xl">What it costs you</h2><p className="mt-1 text-sm text-ink-soft">Used for the margins on quotes and orders. Customers never see these.</p><div className="mt-4 grid items-start gap-5 lg:grid-cols-2">{costGroups.map((g) => <Group key={g.title} g={g} />)}</div></section>
        <section><h2 className="text-xl">Machine settings</h2><div className="mt-4 grid items-start gap-5 lg:grid-cols-2">{machine.map((g) => <Group key={g.title} g={g} />)}</div></section>
        {edit ? <div className="sticky bottom-16 z-10 lg:bottom-4"><SubmitButton className="btn-primary btn-lg shadow-lift">Save rates</SubmitButton></div> : <p className="text-sm text-ink-soft">Only the owner or a manager can change rates.</p>}
      </ActionForm>
    </>
  );
}

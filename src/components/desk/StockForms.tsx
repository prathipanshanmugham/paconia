import ActionForm from '@/components/FormMessage';
import SubmitButton from '@/components/SubmitButton';
import { adjustStock, saveMaterial, saveVendor } from '@/app/actions/desk-admin';

type M = { id?: string; code?: string; name?: string; category?: string; uom?: string; cost?: unknown; price?: unknown; reorderLevel?: unknown; reorderQty?: unknown; sheetW?: number | null; sheetH?: number | null; colour?: string | null; vendorId?: string | null; needsWhite?: boolean; active?: boolean; notes?: string | null };
const CATS = [['MEDIA', 'Paper and sticker sheets'], ['BLANK', 'Pouches'], ['LASER', 'Laser sheets'], ['FILM', 'Lamination film'], ['TONER', 'Toner'], ['CONSUMABLE', 'Fittings and small parts'], ['PACKING', 'Packing']];

export function MaterialForm({ m = {}, vendors }: { m?: M; vendors: { id: string; name: string }[] }) {
  return (
    <ActionForm action={saveMaterial} className="grid gap-3 sm:grid-cols-2">
      <input type="hidden" name="id" value={m.id || ''} />
      <label className="text-sm sm:col-span-2"><span className="label">Name</span><input name="name" defaultValue={m.name} required className="input" /></label>
      <label className="text-sm"><span className="label">Code</span><input name="code" defaultValue={m.code} required readOnly={!!m.id} className="input mono uppercase" /></label>
      <label className="text-sm"><span className="label">Type</span><select name="category" defaultValue={m.category || 'MEDIA'} className="input">{CATS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select></label>
      <label className="text-sm"><span className="label">Unit</span><input name="uom" defaultValue={m.uom || 'sheet'} required className="input" placeholder="sheet, pcs, roll" /></label>
      <label className="text-sm"><span className="label">Vendor</span><select name="vendorId" defaultValue={m.vendorId || ''} className="input"><option value="">None</option>{vendors.map((v) => <option key={v.id} value={v.id}>{v.name}</option>)}</select></label>
      <label className="text-sm"><span className="label">What it costs you ₹</span><input name="cost" type="number" step="0.01" min="0" defaultValue={String(m.cost ?? 0)} className="input" /></label>
      <label className="text-sm"><span className="label">Price used in quotes ₹</span><input name="price" type="number" step="0.01" min="0" defaultValue={String(m.price ?? 0)} className="input" /></label>
      <label className="text-sm"><span className="label">Buy again when below</span><input name="reorderLevel" type="number" step="0.01" min="0" defaultValue={String(m.reorderLevel ?? 0)} className="input" /></label>
      <label className="text-sm"><span className="label">How much to buy</span><input name="reorderQty" type="number" step="0.01" min="0" defaultValue={String(m.reorderQty ?? 0)} className="input" /></label>
      <label className="text-sm"><span className="label">Sheet width mm</span><input name="sheetW" type="number" min="0" defaultValue={m.sheetW ?? ''} className="input" /></label>
      <label className="text-sm"><span className="label">Sheet height mm</span><input name="sheetH" type="number" min="0" defaultValue={m.sheetH ?? ''} className="input" /></label>
      <label className="text-sm"><span className="label">Colour on screen</span><input name="colour" type="color" defaultValue={m.colour || '#ffffff'} className="input h-[46px] cursor-pointer p-1.5" /></label>
      <label className="text-sm"><span className="label">White ink under colour</span><select name="needsWhite" defaultValue={m.needsWhite ? 'on' : ''} className="input"><option value="">Not needed</option><option value="on">Needed (clear, kraft or dark stock)</option></select></label>
      {m.id && <label className="text-sm"><span className="label">In use</span><select name="active" defaultValue={m.active !== false ? 'on' : ''} className="input"><option value="on">Yes</option><option value="">No longer used</option></select></label>}
      <label className="text-sm sm:col-span-2"><span className="label">Notes</span><input name="notes" defaultValue={m.notes || ''} className="input" /></label>
      <div className="sm:col-span-2"><SubmitButton>{m.id ? 'Save material' : 'Add material'}</SubmitButton></div>
    </ActionForm>
  );
}

export function AdjustForm({ id, uom }: { id: string; uom: string }) {
  return (
    <ActionForm action={adjustStock} className="space-y-3" resetOnOk>
      <input type="hidden" name="id" value={id} />
      <label className="block text-sm"><span className="label">What happened</span><select name="mode" className="input"><option value="count">I counted it: set to this</option><option value="out">Used or damaged: take out</option><option value="in">Received: add</option><option value="return">Came back from a job: add</option></select></label>
      <label className="block text-sm"><span className="label">Quantity ({uom})</span><input name="qty" type="number" step="0.01" min="0" required className="input" /></label>
      <label className="block text-sm"><span className="label">Note</span><input name="note" className="input" /></label>
      <SubmitButton className="btn-secondary w-full">Save</SubmitButton>
    </ActionForm>
  );
}

type V = { id?: string; name?: string; contact?: string | null; phone?: string | null; email?: string | null; gstin?: string | null; city?: string | null; address?: string | null; notes?: string | null };
export function VendorForm({ v = {} }: { v?: V }) {
  return (
    <ActionForm action={saveVendor} className="grid gap-3 sm:grid-cols-2" resetOnOk={!v.id}>
      <input type="hidden" name="id" value={v.id || ''} />
      <label className="text-sm sm:col-span-2"><span className="label">Vendor name</span><input name="name" defaultValue={v.name} required className="input" /></label>
      <label className="text-sm"><span className="label">Contact person</span><input name="contact" defaultValue={v.contact || ''} className="input" /></label>
      <label className="text-sm"><span className="label">Phone</span><input name="phone" defaultValue={v.phone || ''} className="input" /></label>
      <label className="text-sm"><span className="label">Email</span><input name="email" defaultValue={v.email || ''} className="input" /></label>
      <label className="text-sm"><span className="label">GSTIN</span><input name="gstin" defaultValue={v.gstin || ''} className="input uppercase" maxLength={15} /></label>
      <label className="text-sm"><span className="label">City</span><input name="city" defaultValue={v.city || ''} className="input" /></label>
      <label className="text-sm"><span className="label">Address</span><input name="address" defaultValue={v.address || ''} className="input" /></label>
      <label className="text-sm sm:col-span-2"><span className="label">What they supply</span><input name="notes" defaultValue={v.notes || ''} className="input" /></label>
      <div className="sm:col-span-2"><SubmitButton className="btn-secondary">{v.id ? 'Save vendor' : 'Add vendor'}</SubmitButton></div>
    </ActionForm>
  );
}

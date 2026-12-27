'use server';
import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { z } from 'zod';
import { db } from '@/lib/db';
import { hashPassword, requireStaff, type Role } from '@/lib/auth';
import { checkGstin, stateFromPin, stateName } from '@/lib/gst';
import { nextCustomerCode } from '@/lib/numbering';
import { logActivity } from '@/lib/activity';
import { saveSetting, getBusiness, getPricing, DEFAULT_BUSINESS, DEFAULT_INVOICE } from '@/lib/settings';
import { price, startSpec, type ProductConfig } from '@/lib/pricing';
import { FRAME_DESIGNS, FRAME_FONTS, FRAME_MOUNTS, FRAME_WINDOWS } from '@/lib/frames';
import { GST_RATES } from '@/lib/gst';
import { materialsFor } from '@/lib/catalog';
import { num, round2, slugify } from '@/lib/format';
import type { FormResult } from '@/components/FormMessage';
import type { MachineRole, PayMethod, Prisma, ProductFamily } from '@/generated/prisma/client';

const str = (fd: FormData, k: string) => String(fd.get(k) ?? '').trim();
const numf = (fd: FormData, k: string) => Number(fd.get(k) || 0);

/* ---------- customers ---------- */
const Cust = z.object({
  name: z.string().trim().min(2, 'Enter a name'), phone: z.string().trim().regex(/^[+\d][\d\s-]{8,15}$/, 'Enter a valid mobile'),
  company: z.string().trim().max(120).optional(), email: z.union([z.literal(''), z.string().trim().email('Enter a valid email')]).optional(),
  gstin: z.string().trim().toUpperCase().optional(), line1: z.string().trim().max(200).optional(), line2: z.string().trim().max(200).optional(),
  city: z.string().trim().max(80).optional(), pincode: z.union([z.literal(''), z.string().regex(/^\d{6}$/, 'Pincode must be 6 digits')]).optional(),
  stateCode: z.string().optional(), notes: z.string().max(2000).optional(),
  creditDays: z.coerce.number().int().min(0).max(120).optional(), creditLimit: z.coerce.number().min(0).optional(),
});

export async function saveCustomer(_p: FormResult, fd: FormData): Promise<FormResult> {
  const s = await requireStaff('customers');
  const r = Cust.safeParse(Object.fromEntries(fd));
  if (!r.success) return { error: r.error.issues[0].message };
  const f = r.data;
  if (f.gstin) { const g = checkGstin(f.gstin); if (!g.ok) return { error: g.error }; }
  const stateCode = f.gstin ? f.gstin.slice(0, 2) : f.stateCode || (f.pincode ? stateFromPin(f.pincode) : '33');
  const money = ['OWNER', 'MANAGER', 'ACCOUNTS'].includes(s.role);
  const data = {
    name: f.name, phone: f.phone, company: f.company || null, email: f.email || null, gstin: f.gstin || null, type: f.company || f.gstin ? 'BUSINESS' as const : 'INDIVIDUAL' as const,
    line1: f.line1 || null, line2: f.line2 || null, city: f.city || null, pincode: f.pincode || null, stateCode, state: stateName(stateCode), notes: f.notes || null,
    ...(money ? { creditDays: f.creditDays ?? 0, creditLimit: f.creditLimit ?? 0 } : {}),
  };
  const id = str(fd, 'id');
  if (id) {
    const c = await db.customer.update({ where: { id }, data });
    await logActivity(s, 'customer', c.id, 'updated');
    revalidatePath(`/desk/customers/${c.code}`);
    return { ok: true, message: 'Saved', t: Date.now() };
  }
  const c = await db.customer.create({ data: { ...data, code: await nextCustomerCode() } });
  await logActivity(s, 'customer', c.id, 'created');
  redirect(`/desk/customers/${c.code}`);
}

/* ---------- accounts ---------- */
export async function addExpense(_p: FormResult, fd: FormData): Promise<FormResult> {
  const s = await requireStaff('accounts');
  const amount = round2(numf(fd, 'amount')), gst = round2(numf(fd, 'gst'));
  const description = str(fd, 'description'), category = str(fd, 'category');
  if (!description || !category) return { error: 'Enter a category and description' };
  if (!(amount > 0)) return { error: 'Enter the amount' };
  if (gst < 0 || gst > amount) return { error: 'GST must be part of the amount' };
  const method = str(fd, 'method') as PayMethod;
  if (!['CASH', 'UPI', 'CARD', 'BANK', 'CHEQUE'].includes(method)) return { error: 'Choose how it was paid' };
  const date = str(fd, 'date') ? new Date(str(fd, 'date') + 'T12:00:00+05:30') : new Date();
  await db.expense.create({ data: { date, category, description, amount, gst, method, reference: str(fd, 'reference') || null, createdById: s.userId } });
  revalidatePath('/desk/money');
  return { ok: true, message: 'Expense added', t: Date.now() };
}

export async function deleteExpense(fd: FormData) {
  const s = await requireStaff('accounts');
  if (!['OWNER', 'MANAGER'].includes(s.role)) return;
  await db.expense.delete({ where: { id: str(fd, 'id') } });
  revalidatePath('/desk/money');
}

/* ---------- stock ---------- */
export async function adjustStock(_p: FormResult, fd: FormData): Promise<FormResult> {
  const s = await requireStaff('stock');
  const m = await db.material.findUnique({ where: { id: str(fd, 'id') } });
  if (!m) return { error: 'Material not found' };
  const mode = str(fd, 'mode');
  const qty = round2(numf(fd, 'qty'));
  if (!(qty > 0) && mode !== 'count') return { error: 'Enter a quantity above zero' };
  const note = str(fd, 'note') || null;
  let delta = qty, type: 'PURCHASE' | 'ADJUST' | 'RETURN' | 'ISSUE' = 'ADJUST';
  if (mode === 'in') type = 'PURCHASE';
  else if (mode === 'out') { delta = -qty; type = 'ISSUE'; }
  else if (mode === 'return') type = 'RETURN';
  else if (mode === 'count') { delta = round2(qty - Number(m.onHand)); if (delta === 0) return { ok: true, message: 'Count matches, nothing changed', t: Date.now() }; }
  else return { error: 'Choose what happened' };
  await db.$transaction([
    db.material.update({ where: { id: m.id }, data: { onHand: { increment: delta } } }),
    db.stockMove.create({ data: { materialId: m.id, qty: delta, type, note: mode === 'count' ? `Stock count: ${qty}${note ? ' · ' + note : ''}` : note, ref: str(fd, 'ref') || null, userId: s.userId } }),
  ]);
  revalidatePath('/desk/stock', 'layout');
  return { ok: true, message: `${delta > 0 ? '+' : ''}${delta} ${m.uom} recorded`, t: Date.now() };
}

/** Saves a whole shelf count at once: only the items whose number changed are recorded. */
export async function saveCount(_p: FormResult, fd: FormData): Promise<FormResult> {
  const s = await requireStaff('stock');
  const rows = [...fd.entries()].filter(([k, v]) => k.startsWith('n_') && String(v).trim() !== '').map(([k, v]) => ({ id: k.slice(2), n: Number(v) }));
  if (rows.some((r) => !(r.n >= 0) || !Number.isFinite(r.n))) return { error: 'Counts must be zero or more' };
  if (!rows.length) return { error: 'Type the counted quantity for at least one item' };
  const mats = await db.material.findMany({ where: { id: { in: rows.map((r) => r.id) } } });
  let changed = 0;
  for (const r of rows) {
    const m = mats.find((x) => x.id === r.id);
    if (!m) continue;
    const delta = Math.round((r.n - num(m.onHand)) * 10000) / 10000;
    if (Math.abs(delta) < 0.005) continue;
    await db.$transaction([
      db.material.update({ where: { id: m.id }, data: { onHand: { increment: delta } } }),
      db.stockMove.create({ data: { materialId: m.id, qty: delta, type: 'ADJUST', note: `Shelf count: ${r.n} ${m.uom}`, userId: s.userId } }),
    ]);
    changed++;
  }
  await logActivity(s, 'stock', 'count', 'shelf count', `${rows.length} counted, ${changed} changed`);
  revalidatePath('/desk', 'layout');
  return { ok: true, message: changed ? `${changed} item${changed > 1 ? 's' : ''} corrected` : 'Everything matched, nothing changed', t: Date.now() };
}

export async function saveMaterial(_p: FormResult, fd: FormData): Promise<FormResult> {
  const s = await requireStaff('stock');
  const id = str(fd, 'id');
  const r = z.object({
    name: z.string().min(2, 'Enter a name'), code: z.string().regex(/^[A-Z0-9-]{2,30}$/, 'Code: capitals, digits and dashes'), category: z.enum(['MEDIA', 'BLANK', 'LASER', 'TONER', 'FILM', 'CONSUMABLE', 'PACKING']),
    uom: z.string().min(1, 'Enter a unit'), cost: z.coerce.number().min(0), price: z.coerce.number().min(0), reorderLevel: z.coerce.number().min(0), reorderQty: z.coerce.number().min(0),
    sheetW: z.coerce.number().int().min(0).optional(), sheetH: z.coerce.number().int().min(0).optional(), colour: z.string().regex(/^(#[0-9A-Fa-f]{6})?$/, 'Colour like #FFFFFF').optional(),
    vendorId: z.string().optional(), needsWhite: z.string().optional(), active: z.string().optional(), notes: z.string().optional(),
  }).safeParse({ ...Object.fromEntries(fd), code: str(fd, 'code').toUpperCase() });
  if (!r.success) return { error: r.error.issues[0].message };
  const f = r.data;
  const data = { name: f.name, category: f.category, uom: f.uom, cost: f.cost, price: f.price, reorderLevel: f.reorderLevel, reorderQty: f.reorderQty, sheetW: f.sheetW || null, sheetH: f.sheetH || null, colour: f.colour || null, vendorId: f.vendorId || null, needsWhite: f.needsWhite === 'on', active: id ? f.active === 'on' : true, notes: f.notes || null };
  if (id) await db.material.update({ where: { id }, data });
  else {
    if (await db.material.findUnique({ where: { code: f.code } })) return { error: 'That code is already used' };
    await db.material.create({ data: { ...data, code: f.code } });
  }
  await logActivity(s, 'material', f.code, id ? 'updated' : 'created');
  revalidatePath('/desk/stock', 'layout');
  if (!id) redirect(`/desk/stock/${f.code}`);
  return { ok: true, message: 'Saved', t: Date.now() };
}

export async function saveVendor(_p: FormResult, fd: FormData): Promise<FormResult> {
  await requireStaff('stock');
  const name = str(fd, 'name');
  if (name.length < 2) return { error: 'Enter the vendor name' };
  const gstin = str(fd, 'gstin').toUpperCase();
  if (gstin) { const g = checkGstin(gstin); if (!g.ok) return { error: g.error }; }
  const data = { name, contact: str(fd, 'contact') || null, phone: str(fd, 'phone') || null, email: str(fd, 'email') || null, gstin: gstin || null, city: str(fd, 'city') || null, address: str(fd, 'address') || null, notes: str(fd, 'notes') || null };
  const id = str(fd, 'id');
  if (id) await db.vendor.update({ where: { id }, data }); else await db.vendor.create({ data });
  revalidatePath('/desk/stock', 'layout');
  return { ok: true, message: id ? 'Vendor saved' : 'Vendor added', t: Date.now() };
}

/* ---------- products ---------- */

const n0 = z.coerce.number().min(0);
const ConfigIn = z.object({
  sizes: z.array(z.object({
    label: z.string().trim().min(1, 'Name every size').max(60), w: z.number().min(5, 'Sizes must be at least 5 mm').max(1300), h: z.number().min(5, 'Sizes must be at least 5 mm').max(1300), d: z.number().min(1).max(500).optional(), code: z.string().max(12).optional(),
    round: z.boolean().optional(), hex: z.boolean().optional(), lw: z.number().optional(), lh: z.number().optional(), n: z.number().int().min(1).max(12).optional(), cols: z.number().int().min(1).max(6).optional(),
  })).min(1, 'Add at least one size').max(40),
  custom: z.object({ minW: n0, maxW: n0, minH: n0, maxH: n0, minD: n0.optional(), maxD: n0.optional() }).nullable().optional(),
  materials: z.array(z.string()).min(1, 'Tick at least one material'), finishes: z.array(z.string()).min(1, 'Tick at least one finish'), sides: z.boolean().optional(),
  cut: z.enum(['kiss', 'through', 'guillotine', 'laser', 'none']), form: z.enum(['flat', 'box', 'sleeve']), bleed: n0.max(10), gap: n0.max(20),
  qtyTiers: z.array(z.number().int().positive()).min(1, 'Add at least one quantity'), minQty: z.number().int().positive('The smallest order must be at least 1'), labelStock: z.string().optional(), text: z.boolean().optional(), font: z.string().refine((f) => f in FRAME_FONTS).optional(),
  extras: z.array(z.object({ code: z.string().max(30), label: z.string().trim().min(2, 'Name every add-on').max(60), price: n0, per: z.enum(['piece', 'job', 'cm2']), material: z.string().optional(), use: z.enum(['piece', 'area']).optional(), cost: n0.optional(), minutes: n0.optional() })).max(12).optional(),
  frame: z.object({
    build: z.enum(['window', 'float']), gap: n0.optional(), borders: z.array(z.object({ code: z.string(), label: z.string().trim().min(1), mm: z.number().min(8, 'Borders must be at least 8 mm').max(120) })).min(1, 'Add at least one border width'),
    designs: z.array(z.string().refine((d) => d in FRAME_DESIGNS)).min(1, 'Tick at least one pattern'), windows: z.array(z.string().refine((d) => d in FRAME_WINDOWS)).min(1, 'Tick at least one photo shape'), mounts: z.array(z.string().refine((d) => d in FRAME_MOUNTS)).min(1, 'Tick a stand or wall mount'),
  }).optional(),
});

export async function saveProduct(_p: FormResult, fd: FormData): Promise<FormResult> {
  const s = await requireStaff('catalogue');
  const p = await db.product.findUnique({ where: { id: str(fd, 'id') } });
  if (!p) return { error: 'Product not found' };
  let raw: unknown;
  try { raw = JSON.parse(str(fd, 'config')); } catch { return { error: 'Could not read the options. Reload the page and try again.' }; }
  const r = ConfigIn.safeParse(raw);
  if (!r.success) return { error: r.error.issues[0].message };
  const cfg = r.data as ProductConfig;
  cfg.qtyTiers = [...new Set(cfg.qtyTiers)].filter((q) => q >= cfg.minQty).sort((a, b) => a - b);
  if (!cfg.qtyTiers.length) cfg.qtyTiers = [cfg.minQty];
  if (new Set((cfg.extras || []).map((e) => e.code)).size !== (cfg.extras || []).length) return { error: 'Two add-ons have the same name' };
  if (p.model === 'FRAME' && !cfg.frame) return { error: 'Photo frames need borders, patterns and mounts' };
  // every size and material must give a price, so a customer never hits a dead end
  const mats = await materialsFor(cfg), ps = await getPricing(), base = startSpec(cfg, mats);
  for (let i = 0; i < cfg.sizes.length; i++) for (const m of cfg.materials) {
    const t = price(p.model, cfg, { ...base, size: i, material: m, qty: cfg.minQty, ...(cfg.frame ? { border: cfg.frame.borders[0].code } : {}) }, mats, ps);
    if (!t.ok) return { error: `${cfg.sizes[i].label}, ${mats[m]?.name || m}: ${t.error}` };
  }
  const gstRate = numf(fd, 'gstRate');
  if (!GST_RATES.includes(gstRate)) return { error: 'GST must be 0%, 5% or 18%' };
  if (!/^\d{4,8}$/.test(str(fd, 'hsn'))) return { error: 'HSN must be 4 to 8 digits' };
  if (str(fd, 'name').length < 2) return { error: 'Enter the product name' };
  await db.product.update({ where: { id: p.id }, data: {
    name: str(fd, 'name'), tagline: str(fd, 'tagline'), description: str(fd, 'description'), hsn: str(fd, 'hsn'), gstRate, family: (str(fd, 'family') || p.family) as ProductFamily,
    leadDays: Math.max(1, Math.min(30, Math.floor(numf(fd, 'leadDays')) || p.leadDays)), active: str(fd, 'active') === 'yes', featured: str(fd, 'featured') === 'yes', config: cfg as unknown as Prisma.InputJsonValue,
  } });
  await logActivity(s, 'product', p.id, 'updated', p.name);
  revalidatePath('/', 'layout');
  return { ok: true, message: 'Saved. The website shows the change now.', t: Date.now() };
}

/** New products start as a hidden copy of a similar one, so every option already works. */
export async function copyProduct(_p: FormResult, fd: FormData): Promise<FormResult> {
  const s = await requireStaff('catalogue');
  const from = await db.product.findUnique({ where: { id: str(fd, 'from') } });
  const name = str(fd, 'name');
  if (!from) return { error: 'Choose a product to start from' };
  if (name.length < 3) return { error: 'Enter a name for the new product' };
  let slug = slugify(name);
  if (!slug) return { error: 'Use some English letters or numbers in the name, for the web address' };
  for (let i = 2; await db.product.findUnique({ where: { slug } }); i++) slug = `${slugify(name)}-${i}`;
  const p = await db.product.create({ data: { slug, name, family: from.family, tagline: from.tagline, description: from.description, model: from.model, shape: from.shape, hsn: from.hsn, gstRate: from.gstRate, leadDays: from.leadDays, active: false, featured: false, sort: from.sort, config: from.config as Prisma.InputJsonValue } });
  await logActivity(s, 'product', p.id, 'created', `${name}, copied from ${from.name}`);
  revalidatePath('/', 'layout');
  redirect(`/desk/products/${p.slug}?new=1`);
}

export async function savePricing(_p: FormResult, fd: FormData): Promise<FormResult> {
  const s = await requireStaff('catalogue');
  if (!['OWNER', 'MANAGER'].includes(s.role)) return { error: 'Only the owner or a manager can change rates' };
  const g = (k: string) => { const v = Number(fd.get(k)); if (!(v >= 0) || !isFinite(v)) throw new Error(`Check “${k}”`); return v; };
  try {
    const ps = {
      sheet: { w: g('sheet.w'), h: g('sheet.h'), margin: g('sheet.margin'), regMargin: g('sheet.regMargin') },
      clicks: { cmyk: g('clicks.cmyk'), white: g('clicks.white') },
      lam: { gloss: g('lam.gloss'), matte: g('lam.matte'), soft: g('lam.soft') },
      cut: { kiss: g('cut.kiss'), through: g('cut.through'), guillotine: g('cut.guillotine'), crease: g('cut.crease') },
      laser: { perMinute: g('laser.perMinute'), engraveCm2PerMin: g('laser.engraveCm2PerMin'), engraveFill: g('laser.engraveFill'), setup: g('laser.setup'), cutSpeed: { ACR: g('laser.cutSpeed.ACR'), MDF: g('laser.cutSpeed.MDF'), PLY: g('laser.cutSpeed.PLY'), LTH: g('laser.cutSpeed.LTH') } },
      pouch: { apply: g('pouch.apply'), wastePct: g('pouch.wastePct') },
      frame: { setup: g('frame.setup'), assembly: g('frame.assembly'), perPhoto: g('frame.perPhoto') },
      film: { rollM: g('film.rollM'), sheetM: g('film.sheetM') },
      setupFee: g('setupFee'), setupSheets: g('setupSheets'), wastePct: g('wastePct'), minLine: g('minLine'),
      costs: {
        clickCmyk: g('costs.clickCmyk'), clickWhite: g('costs.clickWhite'),
        lam: { gloss: g('costs.lam.gloss'), matte: g('costs.lam.matte'), soft: g('costs.lam.soft') },
        cut: { kiss: g('costs.cut.kiss'), through: g('costs.cut.through'), guillotine: g('costs.cut.guillotine'), crease: g('costs.cut.crease') },
        laserPerMinute: g('costs.laserPerMinute'), pouchApply: g('costs.pouchApply'), frameAssembly: g('costs.frameAssembly'), framePerPhoto: g('costs.framePerPhoto'), setup: g('costs.setup'),
      },
      targetMargin: g('targetMargin'), minMargin: g('minMargin'),
    };
    if (ps.targetMargin > 90 || ps.minMargin > ps.targetMargin) throw new Error('Minimum margin must be below the target margin, and both under 90%');
    if (ps.sheet.w < 100 || ps.sheet.h < 100) throw new Error('Sheet size looks wrong');
    if (ps.laser.engraveCm2PerMin <= 0 || Object.values(ps.laser.cutSpeed).some((v) => v <= 0)) throw new Error('Laser speeds must be above zero');
    if (ps.film.rollM <= 0) throw new Error('Film roll length must be above zero');
    await saveSetting('pricing', ps);
  } catch (e) { return { error: (e as Error).message }; }
  await logActivity(s, 'settings', 'pricing', 'rates updated');
  revalidatePath('/', 'layout');
  return { ok: true, message: 'Rates saved. Website prices update now.', t: Date.now() };
}

/* ---------- settings ---------- */
export async function saveBusiness(_p: FormResult, fd: FormData): Promise<FormResult> {
  const s = await requireStaff('settings');
  const now = await getBusiness();
  const v = { ...now, ...Object.fromEntries(Object.keys(DEFAULT_BUSINESS).filter((k) => fd.has(k)).map((k) => [k, str(fd, k)])) };
  // GST is worked out for a Tamil Nadu seller, so the state is fixed
  v.state = 'Tamil Nadu'; v.stateCode = '33';
  if (v.gstin) { v.gstin = v.gstin.toUpperCase(); const g = checkGstin(v.gstin); if (!g.ok) return { error: g.error }; if (g.stateCode !== '33') return { error: 'This GSTIN is not a Tamil Nadu one' }; }
  if (!v.legalName || !v.phone) return { error: 'Business name and phone are required' };
  if (v.upiId && !/^[\w.-]{2,}@[a-zA-Z]{2,}$/.test(v.upiId)) return { error: 'The UPI ID should look like name@bank' };
  if (v.bankIfsc && !/^[A-Z]{4}0[A-Z0-9]{6}$/i.test(v.bankIfsc)) return { error: 'The IFSC should be 11 characters, like SBIN0001234' };
  v.bankIfsc = v.bankIfsc.toUpperCase(); v.whatsapp = v.whatsapp.replace(/\D/g, '');
  if (v.whatsapp.length === 10) v.whatsapp = '91' + v.whatsapp;
  await saveSetting('business', v);
  await logActivity(s, 'settings', 'business', 'updated');
  revalidatePath('/', 'layout');
  return { ok: true, message: 'Saved', t: Date.now() };
}

export async function saveSelling(_p: FormResult, fd: FormData): Promise<FormResult> {
  const s = await requireStaff('settings');
  const ship = { tamilNadu: numf(fd, 'ship.tamilNadu'), otherStates: numf(fd, 'ship.otherStates'), freeAbove: numf(fd, 'ship.freeAbove'), pickup: true };
  if ([ship.tamilNadu, ship.otherStates, ship.freeAbove].some((n) => !(n >= 0))) return { error: 'Check the delivery amounts' };
  await saveSetting('shipping', ship);
  await saveSetting('shop', { priceWithGst: str(fd, 'priceWithGst') !== 'no', pickupLimit: Math.max(0, numf(fd, 'pickupLimit')) });
  const prefix = str(fd, 'inv.prefix').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 6) || DEFAULT_INVOICE.prefix;
  await saveSetting('invoice', { prefix, creditDays: Math.max(0, Math.floor(numf(fd, 'inv.creditDays'))) || DEFAULT_INVOICE.creditDays, terms: str(fd, 'inv.terms') || DEFAULT_INVOICE.terms });
  await logActivity(s, 'settings', 'selling', 'updated');
  revalidatePath('/', 'layout');
  return { ok: true, message: 'Saved', t: Date.now() };
}

export async function saveUser(_p: FormResult, fd: FormData): Promise<FormResult> {
  const s = await requireStaff('users');
  const id = str(fd, 'id');
  const role = str(fd, 'role') as Role;
  if (!['OWNER', 'MANAGER', 'DESIGNER', 'OPERATOR', 'ACCOUNTS'].includes(role)) return { error: 'Choose a role' };
  const password = str(fd, 'password');
  if (password && password.length < 8) return { error: 'Password must be at least 8 characters' };
  if (id) {
    if (id === s.userId && (role !== 'OWNER' || fd.get('active') !== 'on')) return { error: 'You cannot remove your own owner access' };
    await db.user.update({ where: { id }, data: { role, active: fd.get('active') === 'on', name: str(fd, 'name') || undefined, phone: str(fd, 'phone') || null, ...(password ? { passwordHash: await hashPassword(password) } : {}) } });
    await logActivity(s, 'user', id, 'updated', role);
    revalidatePath('/desk/settings');
    return { ok: true, message: 'User saved', t: Date.now() };
  }
  const email = str(fd, 'email').toLowerCase();
  if (!/^\S+@\S+\.\S+$/.test(email)) return { error: 'Enter a valid email' };
  if (!password) return { error: 'Set a starting password' };
  if (await db.user.findUnique({ where: { email } })) return { error: 'A user with this email exists' };
  const u = await db.user.create({ data: { email, name: str(fd, 'name') || email, phone: str(fd, 'phone') || null, role, passwordHash: await hashPassword(password) } });
  await logActivity(s, 'user', u.id, 'created', role);
  revalidatePath('/desk/settings');
  return { ok: true, message: `${u.name} can now sign in`, t: Date.now() };
}

const ROLE_STAGE: Record<MachineRole, 'PRINT' | 'CUT' | 'FINISH'> = { PRINTER: 'PRINT', LAMINATOR: 'PRINT', CUTTER: 'CUT', GUILLOTINE: 'CUT', LASER: 'CUT', BENCH: 'FINISH', OTHER: 'FINISH' };
/** Adds or changes a machine. Jobs go to the working machine with the right role, so names can change freely. */
export async function saveMachine(_p: FormResult, fd: FormData): Promise<FormResult> {
  const s = await requireStaff('settings');
  const status = str(fd, 'status') as 'ACTIVE' | 'MAINTENANCE' | 'RETIRED', role = str(fd, 'role') as MachineRole, name = str(fd, 'name');
  if (!['ACTIVE', 'MAINTENANCE', 'RETIRED'].includes(status)) return { error: 'Choose a status' };
  if (!(role in ROLE_STAGE)) return { error: 'Choose what the machine does' };
  if (name.length < 2) return { error: 'Enter the machine name' };
  const d = (k: string) => (str(fd, k) ? new Date(str(fd, k) + 'T12:00:00+05:30') : null);
  const data = { name, role, stage: ROLE_STAGE[role], kind: str(fd, 'kind') || name, status, lastServiceAt: d('lastServiceAt'), nextServiceAt: d('nextServiceAt'), notes: str(fd, 'notes') || null, specs: str(fd, 'specs') || null };
  const id = str(fd, 'id');
  let m;
  if (id) m = await db.machine.update({ where: { id }, data });
  else {
    let code = slugify(name).toUpperCase().slice(0, 20) || 'MACHINE';
    for (let i = 2; await db.machine.findUnique({ where: { code } }); i++) code = `${slugify(name).toUpperCase().slice(0, 17)}-${i}`;
    m = await db.machine.create({ data: { ...data, code } });
  }
  // open jobs follow the machines: move them off one that stopped, and onto the one that works
  const next = await db.machine.findFirst({ where: { role: m.role, status: 'ACTIVE' }, orderBy: { code: 'asc' } });
  if (m.status !== 'ACTIVE') await db.job.updateMany({ where: { machineId: m.id, stage: { not: 'DONE' } }, data: { machineId: next?.id || null } });
  await logActivity(s, 'machine', m.id, id ? 'updated' : 'added', `${m.name}, ${status.toLowerCase()}`);
  revalidatePath('/desk', 'layout');
  return { ok: true, message: id ? 'Saved' : 'Machine added', t: Date.now() };
}

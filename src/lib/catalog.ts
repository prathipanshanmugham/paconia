import { db } from './db';
import { num } from './format';
import { FRAME_STOCK, type PricingSettings, type MaterialInfo, type ProductConfig } from './pricing';

/** door: which of the two website entrances a family belongs to. */
export const FAMILIES = [
  { key: 'LABELS', slug: 'labels', name: 'Labels and stickers', door: 'brand', blurb: 'Product labels, stickers cut to shape and sticker sheets, on paper, waterproof, clear, kraft and metallic stock.' },
  { key: 'PACKAGING', slug: 'packaging', name: 'Boxes and packaging', door: 'brand', blurb: 'Product boxes, sleeves, hang tags and thank-you cards, from 25 pieces.' },
  { key: 'POUCHES', slug: 'pouches', name: 'Pouches', door: 'brand', blurb: 'Zip-lock stand-up pouches with your printed label already applied.' },
  { key: 'FRAMES', slug: 'photo-frames', name: 'Photo frames', door: 'gift', blurb: 'Your photo in a wooden or acrylic frame, with names and dates in English or Tamil.' },
  { key: 'LASER', slug: 'laser', name: 'Engraved and laser-cut', door: 'gift', blurb: 'Name boards, cake toppers, leather keychains and wooden coasters.' },
  { key: 'CARDS', slug: 'cards', name: 'Cards and invitations', door: 'gift', blurb: 'Wedding and event invitations, and business cards, with white ink on dark card.' },
] as const;
export type FamilyKey = (typeof FAMILIES)[number]['key'];
export const familyBySlug = (slug: string) => FAMILIES.find((f) => f.slug === slug);
export const familyByKey = (key: string) => FAMILIES.find((f) => f.key === key);

export function toMaterialInfo(m: { code: string; name: string; price: unknown; cost?: unknown; uom: string; sheetW: number | null; sheetH: number | null; needsWhite: boolean; colour: string | null }): MaterialInfo {
  return { code: m.code, name: m.name, price: num(m.price), cost: m.cost === undefined ? undefined : num(m.cost), uom: m.uom, sheetW: m.sheetW, sheetH: m.sheetH, needsWhite: m.needsWhite, colour: m.colour };
}

/** Codes of every stock item a product can use: its materials, pouch blanks, label paper, frame parts and add-ons. */
export function stockCodes(cfg: ProductConfig) {
  const codes = new Set<string>(cfg.materials);
  for (const m of cfg.materials) for (const s of cfg.sizes) if (s.code) codes.add(`${m}-${s.code}`);
  if (cfg.labelStock) codes.add(cfg.labelStock); else if (cfg.sizes.some((s) => s.code)) codes.add('PP-WHT');
  if (cfg.frame) FRAME_STOCK.forEach((c) => codes.add(c));
  for (const e of cfg.extras || []) if (e.material) codes.add(e.material);
  return [...codes];
}
export async function materialsFor(cfg: ProductConfig) {
  const rows = await db.material.findMany({ where: { code: { in: stockCodes(cfg) }, active: true } });
  const map: Record<string, MaterialInfo> = {};
  for (const r of rows) map[r.code] = toMaterialInfo(r);
  return map;
}

export async function allMaterialInfo() {
  const rows = await db.material.findMany({ where: { active: true } });
  const map: Record<string, MaterialInfo> = {};
  for (const r of rows) map[r.code] = toMaterialInfo(r);
  return map;
}

/** Display names for base material codes (pouch base codes have no row of their own). */
export function materialLabel(code: string, mats: Record<string, MaterialInfo>) {
  if (mats[code]) return mats[code].name;
  const any = Object.values(mats).find((m) => m.code.startsWith(code + '-'));
  return any ? any.name.replace(/\s*\(.*\)\s*$/, '') : code;
}

/** Strip studio costs before sending materials or rates to a customer's browser. */
export function publicMats(mats: Record<string, MaterialInfo>): Record<string, MaterialInfo> {
  return Object.fromEntries(Object.entries(mats).map(([k, m]) => [k, { ...m, cost: undefined }]));
}
export function publicPricing(ps: PricingSettings): PricingSettings {
  return { ...ps, costs: { clickCmyk: 0, clickWhite: 0, lam: { gloss: 0, matte: 0, soft: 0 }, cut: { kiss: 0, through: 0, guillotine: 0, crease: 0 }, laserPerMinute: 0, pouchApply: 0, frameAssembly: 0, framePerPhoto: 0, setup: 0 }, targetMargin: 0, minMargin: 0 };
}

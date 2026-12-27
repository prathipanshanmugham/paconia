/**
 * Paconia pricing engine. Pure functions, no database access. The website, the Desk order and quote builder, the AI
 * tools and the calculators all use it, so every price in the app comes from one place.
 *
 * What it models (Phase 1 unit):
 *  - Digital press: SRA3 (320 × 450 mm) CMYK + white toner. White goes under the colour on clear, kraft, metallic and dark media.
 *  - Auto-feed cutter with camera marks: kiss-cut labels, through-cut stickers and tags, cut-and-crease boxes.
 *  - Guillotine: straight cuts for cards.  - Thermal laminator: gloss, matte, soft-touch.
 *  - CO2 laser: cuts and engraves acrylic, MDF, plywood and vegetable-tanned leather.
 *  - Pouches: a bought blank with a printed label applied by hand (the press never prints on the pouch).
 *  - Photo frames: laser-cut board or acrylic, a printed and laminated photo, a clear cover, and assembly.
 *
 * Two rules every price follows: the line total is always rate × quantity, and the rate is a neat figure
 * (to the paisa below ₹10, to 50 paise below ₹100, to the rupee above).
 */
import { FRAME_DESIGNS, FRAME_MOUNTS, FRAME_WINDOWS, MAX_PRINT, MAX_TEXT, PHOTO_BLEED, cleanText, frameFits, frameLayout, refit, validateFrame, windowPerimeter, type FrameConfig, type FrameLayout, type FrameSpec } from './frames';

export type Model = 'SHEET' | 'POUCH' | 'LASER' | 'FRAME';
/** lw/lh = label size on a pouch. n/cols = photos in a collage frame. hex = six-sided. */
export type Size = { label: string; w: number; h: number; d?: number; code?: string; round?: boolean; hex?: boolean; lw?: number; lh?: number; n?: number; cols?: number };
/** per: priced by the piece, once per job, or by the piece's area. use: how much of the material one piece takes. */
export type Extra = { code: string; label: string; price: number; per: 'piece' | 'job' | 'cm2'; material?: string; use?: 'piece' | 'area'; cost?: number; minutes?: number };
export type CutType = 'kiss' | 'through' | 'guillotine' | 'laser' | 'none';
export type Form = 'flat' | 'box' | 'sleeve';

export type ProductConfig = {
  sizes: Size[];
  custom?: { minW: number; maxW: number; minH: number; maxH: number; minD?: number; maxD?: number } | null;
  materials: string[];
  finishes: string[];
  sides?: boolean;
  cut: CutType;
  form: Form;
  bleed: number;
  gap: number;
  qtyTiers: number[];
  minQty: number;
  extras?: Extra[];
  /** Label stock used on pouches. */
  labelStock?: string;
  /** Photo frame options (FRAME products only). */
  frame?: FrameConfig;
  /** The customer types the words (name boards, toppers, keychains). font = lettering shown first. */
  text?: boolean; font?: string;
};

export type Spec = {
  size: number | 'custom';
  w?: number; h?: number; d?: number;
  material: string;
  finish: string;
  sides?: 1 | 2;
  extras?: string[];
  qty: number;
} & FrameSpec;

export type MaterialInfo = {
  code: string; name: string; price: number; cost?: number; uom: string;
  sheetW?: number | null; sheetH?: number | null; needsWhite: boolean; colour?: string | null;
};

export type PricingSettings = {
  sheet: { w: number; h: number; margin: number; regMargin: number };
  clicks: { cmyk: number; white: number };
  lam: { gloss: number; matte: number; soft: number };
  cut: { kiss: number; through: number; guillotine: number; crease: number };
  laser: { perMinute: number; engraveCm2PerMin: number; engraveFill: number; setup: number; cutSpeed: Record<string, number> };
  pouch: { apply: number; wastePct: number };
  frame: { setup: number; assembly: number; perPhoto: number };
  /** Lamination film: roll length, and how much one SRA3 sheet uses. */
  film: { rollM: number; sheetM: number };
  setupFee: number;
  setupSheets: number;
  wastePct: number;
  minLine: number;
  /** What each step really costs the studio (toner, drum, film, blades, power, labour). Margin = selling price − cost. */
  costs: {
    clickCmyk: number; clickWhite: number;
    lam: { gloss: number; matte: number; soft: number };
    cut: { kiss: number; through: number; guillotine: number; crease: number };
    laserPerMinute: number; pouchApply: number; frameAssembly: number; framePerPhoto: number; setup: number;
  };
  /** Margin the quote builder aims for, and the level below which it warns. Percent of the selling price. */
  targetMargin: number;
  minMargin: number;
};

export const DEFAULT_PRICING: PricingSettings = {
  sheet: { w: 320, h: 450, margin: 5, regMargin: 12 },
  clicks: { cmyk: 12, white: 10 },
  lam: { gloss: 6, matte: 6, soft: 14 },
  cut: { kiss: 6, through: 8, guillotine: 2, crease: 4 },
  laser: { perMinute: 18, engraveCm2PerMin: 6, engraveFill: 0.12, setup: 150, cutSpeed: { ACR: 900, MDF: 1200, PLY: 1000, LTH: 1500 } },
  pouch: { apply: 2, wastePct: 3 },
  frame: { setup: 100, assembly: 60, perPhoto: 15 },
  film: { rollM: 200, sheetM: 0.47 },
  setupFee: 150,
  setupSheets: 2,
  wastePct: 4,
  minLine: 300,
  costs: {
    clickCmyk: 6.5, clickWhite: 6,
    lam: { gloss: 3, matte: 3, soft: 8 },
    cut: { kiss: 2, through: 3, guillotine: 0.5, crease: 1.5 },
    laserPerMinute: 7, pouchApply: 0.8, frameAssembly: 22, framePerPhoto: 5, setup: 60,
  },
  targetMargin: 35,
  minMargin: 20,
};

export const FINISH_LABEL: Record<string, string> = {
  none: 'No lamination', gloss: 'Gloss lamination', matte: 'Matte lamination', soft: 'Soft-touch lamination',
  cut: 'Cut only', engrave: 'Engraved and cut',
};
export const FILM_CODE: Record<string, string> = { gloss: 'LAM-GLS', matte: 'LAM-MAT', soft: 'LAM-SFT' };

export type PriceLine = { label: string; amount: number };
export type Stage = 'PREPRESS' | 'PRINT' | 'CUT' | 'FINISH' | 'PACK';
export type PriceOk = {
  ok: true;
  qty: number; unit: number; total: number;
  dims: { w: number; h: number; d?: number };
  piece: { w: number; h: number };
  /** Sheet the piece is laid out on, for the layout drawing. */
  sheet?: { w: number; h: number };
  ups?: number; sheets?: number; minutes?: number;
  white: boolean;
  breakdown: PriceLine[];
  /** Studio cost of the job (materials at cost + process costs). Never shown to customers. */
  cost: number;
  costLines: PriceLine[];
  /** Stock this job uses, in each material's own unit (part sheets and part rolls included). */
  materials: { code: string; qty: number }[];
  summary: string;
  route: Stage[];
  frame?: FrameLayout;
};
export type PriceErr = { ok: false; error: string };
export type PriceResult = PriceOk | PriceErr;

const r2 = (n: number) => Math.round((n + Number.EPSILON) * 100) / 100;
const r4 = (n: number) => Math.round(n * 10000) / 10000;
const sum = (l: PriceLine[]) => r2(l.reduce((a, x) => a + x.amount, 0));
const costOf = (m: MaterialInfo) => (m.cost !== undefined && m.cost !== null ? m.cost : m.price * 0.7);
const rs = (n: number) => n.toFixed(2);

/** Neat rate per piece: ₹1 steps from ₹100, 50 paise from ₹10, one paisa below that. */
export function roundUnit(u: number, up = false) {
  const step = u >= 100 ? 1 : u >= 10 ? 0.5 : 0.01;
  return Math.max(0.01, r2((up ? Math.ceil(u / step - 1e-6) : Math.round(u / step)) * step));
}

export function resolveDims(cfg: ProductConfig, spec: Spec): { w: number; h: number; d?: number } | null {
  if (spec.size === 'custom') {
    if (!cfg.custom) return null;
    const w = Number(spec.w), h = Number(spec.h), d = spec.d !== undefined ? Number(spec.d) : undefined;
    if (!(w > 0 && h > 0)) return null;
    return { w, h, d: cfg.form === 'flat' ? undefined : d };
  }
  const s = cfg.sizes[spec.size];
  return s ? { w: s.w, h: s.h, d: s.d } : null;
}

/** Flat blank size before bleed. Box = tuck-end carton (L = w, W = d, H = h). Sleeve wraps a pack of w × d with band height h. */
export function blankSize(form: Form, dims: { w: number; h: number; d?: number }) {
  if (form === 'box') {
    const L = dims.w, W = dims.d || 50, H = dims.h;
    return { w: 2 * (L + W) + 15, h: H + 2 * W + 30 };
  }
  if (form === 'sleeve') {
    const L = dims.w, D = dims.d || 20;
    return { w: 2 * (L + D) + 12, h: dims.h };
  }
  return { w: dims.w, h: dims.h };
}

export function fitUps(pw: number, ph: number, areaW: number, areaH: number, gap: number) {
  const grid = (w: number, h: number) => {
    const nx = Math.max(0, Math.floor((areaW + gap + 0.001) / (w + gap))), ny = Math.max(0, Math.floor((areaH + gap + 0.001) / (h + gap)));
    return { n: nx * ny, nx, ny, w, h };
  };
  const a = grid(pw, ph), b = grid(ph, pw);
  return b.n > a.n ? { ...b, rotated: true } : { ...a, rotated: false };
}

/** Add-ons: selling price, cost, stock used and extra laser time. */
function extras(cfg: ProductConfig, spec: Spec, qty: number, area: number, mats: Record<string, MaterialInfo>) {
  const sell: PriceLine[] = [], cost: PriceLine[] = [], use: { code: string; qty: number }[] = [];
  let minutes = 0;
  const labels: string[] = [];
  for (const code of spec.extras || []) {
    const e = cfg.extras?.find((x) => x.code === code);
    if (!e) continue;
    labels.push(e.label);
    const times = e.per === 'job' ? 1 : qty;
    const m = e.material ? mats[e.material] : undefined;
    const share = e.use === 'area' ? ((area + 4) / (((m?.sheetW || 600) * (m?.sheetH || 400)) / 100)) * 1.1 : 1;
    sell.push({ label: e.label, amount: r2((e.per === 'cm2' ? e.price * area : e.price) * times) });
    const unitCost = (m ? costOf(m) * share : 0) + (e.cost ?? (m ? 0 : e.price * (e.per === 'cm2' ? area : 1) * 0.5));
    cost.push({ label: e.label, amount: r2(unitCost * times) });
    if (e.material) use.push({ code: e.material, qty: r4(share * times) });
    if (e.minutes) minutes += e.minutes * times;
  }
  return { sell, cost, use, minutes, labels };
}

export function validateSpec(cfg: ProductConfig, spec: Spec): string | null {
  if (!Number.isInteger(spec.qty) || spec.qty < 1) return 'Enter a quantity of at least 1';
  if (spec.qty < cfg.minQty) return `The smallest order is ${cfg.minQty} pieces`;
  if (spec.qty > 200000) return 'For more than 2,00,000 pieces, please ask for a quote';
  if (!cfg.materials.includes(spec.material)) return 'Choose a material';
  if (!cfg.finishes.includes(spec.finish)) return 'Choose a finish';
  if ((spec.extras || []).some((x) => !cfg.extras?.some((e) => e.code === x))) return 'One of the add-ons is no longer offered. Choose again.';
  if (spec.size === 'custom') {
    const c = cfg.custom;
    if (!c) return 'Custom size is not available for this item';
    const { w = 0, h = 0, d } = spec;
    if (!(w >= c.minW && w <= c.maxW)) return `Width must be between ${c.minW} and ${c.maxW} mm`;
    if (!(h >= c.minH && h <= c.maxH)) return `Height must be between ${c.minH} and ${c.maxH} mm`;
    if (cfg.form !== 'flat' && c.minD !== undefined && !(d !== undefined && d >= c.minD && d <= (c.maxD || 9999))) return `Depth must be between ${c.minD} and ${c.maxD} mm`;
  } else if (!cfg.sizes[spec.size]) return 'Choose a size';
  if (cfg.text && Math.max((spec.text1 || '').length, (spec.text2 || '').length) > MAX_TEXT) return `Keep each line of text under ${MAX_TEXT} letters`;
  if (cfg.frame && spec.size !== 'custom') return validateFrame(cfg.frame, cfg.sizes[spec.size], spec);
  return null;
}

/** Turns charge lines into a neat rate and a total that is exactly rate × quantity. */
function settle(lines: PriceLine[], qty: number, minLine: number) {
  const raw = r2(lines.reduce((a, l) => a + l.amount, 0));
  const low = raw < minLine;
  if (low) lines.push({ label: 'Up to the minimum order value', amount: r2(minLine - raw) });
  let unit = roundUnit(Math.max(raw, minLine) / qty, low);
  if (r2(unit * qty) < minLine) unit = roundUnit(minLine / qty, true);
  const total = r2(unit * qty), diff = r2(total - Math.max(raw, minLine));
  if (Math.abs(diff) >= 0.01) lines.push({ label: 'Rounded to a neat rate', amount: diff });
  return { unit, total };
}
const joinParts = (p: (string | null | undefined | false)[]) => p.filter(Boolean).join(', ');
/** The typed words as they appear in summaries: “Line one / Line two”. */
export const wordsOf = (spec: Pick<Spec, 'text1' | 'text2'>) => { const t = [cleanText(spec.text1), cleanText(spec.text2)].filter(Boolean); return t.length ? `“${t.join(' / ')}”` : ''; };
/** Adds up the same material used in more than one place. */
function merge(list: { code: string; qty: number }[]) {
  const m = new Map<string, number>();
  for (const x of list) if (x.qty > 0) m.set(x.code, (m.get(x.code) || 0) + x.qty);
  return [...m].map(([code, qty]) => ({ code, qty: r4(qty) }));
}

/** One printed sheet: selling price, cost, film used. */
function sheetRates(mat: MaterialInfo, finish: string, cut: CutType, crease: boolean, sides: 1 | 2, ps: PricingSettings) {
  const f = finish as 'gloss' | 'matte' | 'soft', c = cut as 'kiss' | 'through' | 'guillotine';
  const white = mat.needsWhite, pc = ps.costs;
  return {
    white,
    print: (ps.clicks.cmyk + (white ? ps.clicks.white : 0)) * sides, printCost: (pc.clickCmyk + (white ? pc.clickWhite : 0)) * sides,
    lam: (ps.lam[f] || 0) * sides, lamCost: (pc.lam[f] || 0) * sides,
    cut: ps.cut[c] || 0, cutCost: pc.cut[c] || 0,
    crease: crease ? ps.cut.crease : 0, creaseCost: crease ? pc.cut.crease : 0,
    film: FILM_CODE[finish] ? { code: FILM_CODE[finish], perSheet: (ps.film.sheetM / ps.film.rollM) * sides } : null,
  };
}

export function price(
  model: Model,
  cfg: ProductConfig,
  spec: Spec,
  mats: Record<string, MaterialInfo>,
  ps: PricingSettings = DEFAULT_PRICING,
): PriceResult {
  const invalid = validateSpec(cfg, spec);
  if (invalid) return { ok: false, error: invalid };
  const dims = resolveDims(cfg, spec);
  if (!dims) return { ok: false, error: 'Choose a size' };
  if (model === 'FRAME') return priceFrame(cfg, spec, mats, ps);
  const qty = spec.qty, pc = ps.costs;
  const size = spec.size === 'custom' ? null : cfg.sizes[spec.size];
  const dimText = `${dims.w} × ${dims.h}${dims.d ? ' × ' + dims.d : ''} mm`;
  const sizeText = size ? size.label : `Custom size ${dimText}`;
  const ex = extras(cfg, spec, qty, (dims.w * dims.h) / 100, mats);

  if (model === 'POUCH') {
    const code = size?.code ? `${spec.material}-${size.code}` : spec.material;
    const blank = mats[code] || mats[spec.material];
    if (!blank) return { ok: false, error: 'This pouch is not available right now' };
    const stockCode = cfg.labelStock || 'PP-WHT', label = mats[stockCode];
    if (!label) return { ok: false, error: 'The label paper for this pouch is not available right now' };
    const lw = size?.lw || Math.round(dims.w * 0.7), lh = size?.lh || Math.round(dims.h * 0.5);
    const sides = cfg.sides && spec.sides === 2 ? 2 : 1;
    const labels = qty * sides;
    const pw = lw + 2, ph = lh + 2;
    const aw = ps.sheet.w - 2 * ps.sheet.margin, ah = ps.sheet.h - 2 * ps.sheet.margin - ps.sheet.regMargin;
    const fit = fitUps(pw, ph, aw, ah, 3);
    if (fit.n < 1) return { ok: false, error: 'The label for this pouch is too large for one sheet' };
    const net = Math.ceil(labels / fit.n), sheets = net + Math.ceil((net * ps.wastePct) / 100) + ps.setupSheets;
    const k = sheetRates(label, spec.finish, 'kiss', false, 1, ps);
    const used = qty + Math.ceil((qty * ps.pouch.wastePct) / 100) + 1;
    const lines: PriceLine[] = [
      { label: 'Set-up, file check and proof', amount: ps.setupFee },
      { label: `${blank.name}: ${used} × ${rs(blank.price)}`, amount: r2(blank.price * used) },
      { label: `Printed labels ${lw} × ${lh} mm: ${sheets} sheets × ${rs(label.price + k.print + k.lam + k.cut)}`, amount: r2((label.price + k.print + k.lam + k.cut) * sheets) },
      { label: `Applying ${labels} labels by hand × ${rs(ps.pouch.apply)}`, amount: r2(ps.pouch.apply * labels) },
      ...ex.sell,
    ];
    const { unit, total } = settle(lines, qty, ps.minLine);
    const costLines: PriceLine[] = [
      { label: 'Set-up labour', amount: pc.setup },
      { label: `Pouches: ${used} × ${rs(costOf(blank))}`, amount: r2(costOf(blank) * used) },
      { label: `Label sheets: ${sheets} × ${rs(costOf(label) + k.printCost + k.lamCost + k.cutCost)}`, amount: r2((costOf(label) + k.printCost + k.lamCost + k.cutCost) * sheets) },
      { label: `Applying labels: ${labels} × ${rs(pc.pouchApply)}`, amount: r2(pc.pouchApply * labels) },
      ...ex.cost,
    ];
    return {
      ok: true, qty, unit, total, dims, piece: { w: pw, h: ph }, sheet: { w: ps.sheet.w, h: ps.sheet.h }, ups: fit.n, sheets, white: k.white, breakdown: lines, cost: sum(costLines), costLines,
      materials: merge([{ code: blank.code, qty: used }, { code: stockCode, qty: sheets }, ...(k.film ? [{ code: k.film.code, qty: k.film.perSheet * sheets }] : []), ...ex.use]),
      route: ['PREPRESS', 'PRINT', 'CUT', 'FINISH', 'PACK'],
      summary: joinParts([sizeText, blank.name.replace(/\s*\(.*\)\s*$/, ''), `${lw} × ${lh} mm label${sides === 2 ? ' front and back' : ' on the front'}`, spec.finish !== 'none' && FINISH_LABEL[spec.finish].toLowerCase(), ...ex.labels]),
    };
  }

  const mat = mats[spec.material];
  if (!mat) return { ok: false, error: 'This material is not available right now' };

  if (model === 'LASER') {
    const sw = mat.sheetW || 600, sh = mat.sheetH || 400;
    const pw = dims.w + 4, ph = dims.h + 4;
    const fit = fitUps(pw, ph, sw - 10, sh - 10, 2);
    if (fit.n < 1) return { ok: false, error: `Too large for one ${sw} × ${sh} mm sheet. The largest is about ${sw - 14} × ${sh - 14} mm.` };
    const sheets = Math.ceil(qty / fit.n);
    const use = r4(Math.min(sheets, ((qty * pw * ph) / (sw * sh)) * 1.15));
    const speed = ps.laser.cutSpeed[spec.material.split('-')[0]] || 1000;
    const perimeter = size?.round ? Math.PI * dims.w : size?.hex ? 3 * dims.w : 2 * (dims.w + dims.h);
    let minutes = (perimeter * 1.25) / speed;
    if (spec.finish === 'engrave') minutes += (((dims.w * dims.h) / 100) * ps.laser.engraveFill) / ps.laser.engraveCm2PerMin;
    const allMin = minutes * qty + ex.minutes;
    const lines: PriceLine[] = [
      { label: 'Laser set-up and file preparation', amount: ps.laser.setup },
      { label: `${mat.name}: ${use.toFixed(2)} ${mat.uom === 'sheet' ? 'sheets' : mat.uom} × ${rs(mat.price)}`, amount: r2(mat.price * use) },
      { label: `Laser time: ${allMin.toFixed(1)} min × ${rs(ps.laser.perMinute)}`, amount: r2(allMin * ps.laser.perMinute) },
      ...ex.sell,
    ];
    const { unit, total } = settle(lines, qty, ps.minLine);
    const costLines: PriceLine[] = [
      { label: 'Set-up labour', amount: pc.setup },
      { label: `${mat.name}: ${use.toFixed(2)} × ${rs(costOf(mat))}`, amount: r2(costOf(mat) * use) },
      { label: `Laser running: ${allMin.toFixed(1)} min × ${rs(pc.laserPerMinute)}`, amount: r2(allMin * pc.laserPerMinute) },
      ...ex.cost,
    ];
    return {
      ok: true, qty, unit, total, dims, piece: { w: pw, h: ph }, sheet: { w: sw, h: sh }, ups: fit.n, sheets, minutes: r2(allMin), white: false,
      breakdown: lines, cost: sum(costLines), costLines, materials: merge([{ code: mat.code, qty: use }, ...ex.use]),
      route: spec.extras?.length ? ['PREPRESS', 'CUT', 'FINISH', 'PACK'] : ['PREPRESS', 'CUT', 'PACK'],
      summary: joinParts([sizeText, mat.name, (FINISH_LABEL[spec.finish] || spec.finish).toLowerCase(), cfg.text && wordsOf(spec), ...ex.labels]),
    };
  }

  // SHEET: printed on SRA3, then kiss-cut, through-cut or trimmed
  const blank = blankSize(cfg.form, dims);
  const pw = blank.w + 2 * cfg.bleed, ph = blank.h + 2 * cfg.bleed;
  const reg = cfg.cut === 'kiss' || cfg.cut === 'through' ? ps.sheet.regMargin : 0;
  const areaW = ps.sheet.w - 2 * ps.sheet.margin, areaH = ps.sheet.h - 2 * ps.sheet.margin - reg;
  const fit = fitUps(pw, ph, areaW, areaH, cfg.gap);
  if (fit.n < 1) {
    return { ok: false, error: `Too large for one sheet: opened flat this is ${Math.round(blank.w)} × ${Math.round(blank.h)} mm, and the most that fits is about ${areaW - 2 * cfg.bleed} × ${areaH - 2 * cfg.bleed} mm.` };
  }
  const sides = cfg.sides && spec.sides === 2 ? 2 : 1;
  const net = Math.ceil(qty / fit.n), sheets = net + Math.ceil((net * ps.wastePct) / 100) + ps.setupSheets;
  const k = sheetRates(mat, spec.finish, cfg.cut, cfg.form === 'box', sides, ps);
  const lines: PriceLine[] = [
    { label: 'Set-up, file check and proof', amount: ps.setupFee },
    { label: `${mat.name}: ${sheets} sheets × ${rs(mat.price)}`, amount: r2(mat.price * sheets) },
    { label: `Printing${k.white ? ' with white' : ''}${sides === 2 ? ', both sides' : ''}: ${sheets} × ${rs(k.print)}`, amount: r2(k.print * sheets) },
  ];
  if (k.lam) lines.push({ label: `${FINISH_LABEL[spec.finish]}: ${sheets} × ${rs(k.lam)}`, amount: r2(k.lam * sheets) });
  if (k.cut) lines.push({ label: `${cfg.cut === 'kiss' ? 'Kiss-cutting' : cfg.cut === 'through' ? 'Cutting to shape' : 'Trimming'}: ${sheets} × ${rs(k.cut)}`, amount: r2(k.cut * sheets) });
  if (k.crease) lines.push({ label: `Creasing: ${sheets} × ${rs(k.crease)}`, amount: r2(k.crease * sheets) });
  lines.push(...ex.sell);
  const { unit, total } = settle(lines, qty, ps.minLine);
  const costLines: PriceLine[] = [
    { label: 'Set-up labour', amount: pc.setup },
    { label: `${mat.name}: ${sheets} × ${rs(costOf(mat))}`, amount: r2(costOf(mat) * sheets) },
    { label: `Toner and drum: ${sheets} × ${rs(k.printCost)}`, amount: r2(k.printCost * sheets) },
  ];
  if (k.lamCost) costLines.push({ label: `Lamination film: ${sheets} × ${rs(k.lamCost)}`, amount: r2(k.lamCost * sheets) });
  if (k.cutCost + k.creaseCost) costLines.push({ label: `Cutting${k.creaseCost ? ' and creasing' : ''}: ${sheets} × ${rs(k.cutCost + k.creaseCost)}`, amount: r2((k.cutCost + k.creaseCost) * sheets) });
  costLines.push(...ex.cost);
  if (ex.minutes) costLines.push({ label: `Laser running: ${ex.minutes.toFixed(1)} min × ${rs(pc.laserPerMinute)}`, amount: r2(ex.minutes * pc.laserPerMinute) });
  const needsFinish = cfg.form !== 'flat' || (spec.extras?.length || 0) > 0;
  return {
    ok: true, qty, unit, total, dims, piece: { w: pw, h: ph }, sheet: { w: ps.sheet.w, h: ps.sheet.h }, ups: fit.n, sheets, minutes: ex.minutes ? r2(ex.minutes) : undefined, white: k.white,
    breakdown: lines, cost: sum(costLines), costLines,
    materials: merge([{ code: mat.code, qty: sheets }, ...(k.film ? [{ code: k.film.code, qty: k.film.perSheet * sheets }] : []), ...ex.use]),
    route: ['PREPRESS', 'PRINT', ...(cfg.cut !== 'none' ? (['CUT'] as Stage[]) : []), ...(needsFinish ? (['FINISH'] as Stage[]) : []), 'PACK'],
    summary: joinParts([sizeText, mat.name, k.white && 'white ink under the colour', sides === 2 && 'printed both sides', spec.finish !== 'none' && FINISH_LABEL[spec.finish]?.toLowerCase(), ...ex.labels]),
  };
}

/** Every stock item a photo frame can use besides the chosen front material. */
export const FRAME_STOCK = ['MDF-3', 'ACR-2-CLR', 'ACR-3-CLR', 'CRD-300', 'FRM-STAND', 'FRM-HOOK', 'STANDOFF', 'FRM-FIX', 'MAILER-F', 'LAM-GLS', 'LAM-MAT'];

function priceFrame(cfg: ProductConfig, spec: Spec, mats: Record<string, MaterialInfo>, ps: PricingSettings): PriceResult {
  if (!cfg.frame || spec.size === 'custom') return { ok: false, error: 'Choose a photo size' };
  const fc = cfg.frame, size = cfg.sizes[spec.size], qty = spec.qty, pc = ps.costs;
  const front = mats[spec.material];
  if (!front) return { ok: false, error: 'This material is not available right now' };
  const fallback = (code: string, price: number, cost: number, w?: number, h?: number): MaterialInfo => mats[code] || { code, name: code, price, cost, uom: 'pcs', needsWhite: false, sheetW: w, sheetH: h };
  const mdf = fallback('MDF-3', 110, 60, 600, 400), cover = fallback('ACR-2-CLR', 360, 220, 600, 400), clear = fallback('ACR-3-CLR', 480, 320, 600, 400), card = fallback('CRD-300', 8, 5.5);
  const mount = spec.mount || fc.mounts[0], hw = fallback(FRAME_MOUNTS[mount]?.material || 'FRM-STAND', 15, 8), fix = fallback('FRM-FIX', 8, 4), box = fallback('MAILER-F', 30, 20);
  const lay = frameLayout(fc, size, spec);
  const { outer, photo, n } = lay;
  const share = (m: MaterialInfo, w: number, h: number) => (((w + 4) * (h + 4)) / ((m.sheetW || 600) * (m.sheetH || 400))) * 1.12;
  const speed = (m: MaterialInfo) => ps.laser.cutSpeed[m.code.split('-')[0]] || 1000;
  const ring = 2 * (outer.w + outer.h);

  // boards for one frame
  const boards: { m: MaterialInfo; qty: number }[] = [];
  let cut = 0;
  if (fc.build === 'float') {
    boards.push({ m: clear, qty: share(clear, outer.w, outer.h) }, { m: front, qty: share(front, outer.w, outer.h) });
    cut += ring / speed(clear) + ring / speed(front);
  } else {
    const x0 = Math.min(...lay.windows.map((w) => w.x)), y0 = Math.min(...lay.windows.map((w) => w.y));
    const cw = Math.max(...lay.windows.map((w) => w.x + w.w)) - x0 + 10, ch = Math.max(...lay.windows.map((w) => w.y + w.h)) - y0 + 10;
    boards.push({ m: front, qty: share(front, outer.w, outer.h) }, { m: mdf, qty: share(mdf, outer.w, outer.h) }, { m: cover, qty: share(cover, cw, ch) });
    cut += (ring + lay.windows.reduce((a, w) => a + windowPerimeter(spec.window, w.w, w.h), 0)) / speed(front) + ring / speed(mdf) + (2 * (cw + ch)) / speed(cover);
  }
  // the pattern and the lettering are engraved on the visible border
  const design = FRAME_DESIGNS[spec.design || 'plain'] || FRAME_DESIGNS.plain;
  const borderCm2 = Math.max(0, (outer.w * outer.h - n * photo.w * photo.h) / 100);
  const engraved = borderCm2 * design.fill * 2 + (lay.text ? lay.text.lines.join('').length * 0.45 : 0);
  const minutes = cut * 1.2 + engraved / ps.laser.engraveCm2PerMin;
  const allMin = minutes * qty;

  // photos, ganged on SRA3 card
  const fit = fitUps(photo.w + 2 * PHOTO_BLEED, photo.h + 2 * PHOTO_BLEED, MAX_PRINT.short, MAX_PRINT.long, 2);
  if (fit.n < 1) return { ok: false, error: 'This photo size is too large to print in one piece' };
  const sheets = Math.ceil((n * qty) / fit.n) + 1;
  const k = sheetRates(card, spec.finish, 'none', false, 1, ps);
  const ex = extras(cfg, spec, qty, (outer.w * outer.h) / 100, mats);

  const boardSell = boards.reduce((a, b) => a + b.m.price * b.qty, 0) * qty, boardCost = boards.reduce((a, b) => a + costOf(b.m) * b.qty, 0) * qty;
  const small = hw.price + fix.price + box.price, smallCost = costOf(hw) + costOf(fix) + costOf(box);
  const make = ps.frame.assembly + ps.frame.perPhoto * (n - 1), makeCost = pc.frameAssembly + pc.framePerPhoto * (n - 1);
  const lines: PriceLine[] = [
    { label: 'Design set-up', amount: ps.frame.setup },
    { label: `Boards and acrylic for ${qty} frame${qty > 1 ? 's' : ''}, ${outer.w} × ${outer.h} mm`, amount: r2(boardSell) },
    { label: `Laser time: ${allMin.toFixed(1)} min × ${rs(ps.laser.perMinute)}`, amount: r2(allMin * ps.laser.perMinute) },
    { label: `Photo prints: ${sheets} sheets × ${rs(card.price + k.print + k.lam)}`, amount: r2((card.price + k.print + k.lam) * sheets) },
    { label: `Assembly: ${qty} × ${rs(make)}`, amount: r2(make * qty) },
    { label: `Fittings and safe packing: ${qty} × ${rs(small)}`, amount: r2(small * qty) },
    ...ex.sell,
  ];
  const { unit, total } = settle(lines, qty, ps.minLine);
  const costLines: PriceLine[] = [
    { label: 'Set-up labour', amount: pc.setup },
    { label: 'Boards and acrylic', amount: r2(boardCost) },
    { label: `Laser running: ${allMin.toFixed(1)} min × ${rs(pc.laserPerMinute)}`, amount: r2(allMin * pc.laserPerMinute) },
    { label: `Photo prints: ${sheets} × ${rs(costOf(card) + k.printCost + k.lamCost)}`, amount: r2((costOf(card) + k.printCost + k.lamCost) * sheets) },
    { label: `Assembly labour: ${qty} × ${rs(makeCost)}`, amount: r2(makeCost * qty) },
    { label: `Fittings and packing: ${qty} × ${rs(smallCost)}`, amount: r2(smallCost * qty) },
    ...ex.cost,
  ];
  const border = fc.borders.find((b) => b.code === spec.border) || fc.borders[0];
  const land = spec.orient === 'landscape';
  return {
    ok: true, qty, unit, total, dims: { w: photo.w, h: photo.h }, piece: { w: outer.w + 4, h: outer.h + 4 }, sheet: { w: front.sheetW || 600, h: front.sheetH || 400 }, sheets, minutes: r2(allMin), white: false,
    breakdown: lines, cost: sum(costLines), costLines, frame: lay,
    materials: merge([...boards.map((b) => ({ code: b.m.code, qty: b.qty * qty })), { code: card.code, qty: sheets }, ...(k.film ? [{ code: k.film.code, qty: k.film.perSheet * sheets }] : []), { code: hw.code, qty }, { code: fix.code, qty }, { code: box.code, qty }, ...ex.use]),
    route: ['PREPRESS', 'PRINT', 'CUT', 'FINISH', 'PACK'],
    summary: joinParts([
      `${size.label}${land ? ' landscape' : ''}`, front.name, `${border.label.toLowerCase()} border`, spec.design && spec.design !== 'plain' && design.label.toLowerCase(),
      (n === 1 || spec.window !== 'rect') && spec.window && spec.window !== 'rect' && `${FRAME_WINDOWS[spec.window].label.toLowerCase()} photo`,
      FRAME_MOUNTS[mount].label.toLowerCase(), lay.text && `“${lay.text.lines.join(' / ')}”`, ...ex.labels,
    ]),
  };
}

/** Price at each standard quantity, for the "price drops as you order more" table. */
export function tierPrices(model: Model, cfg: ProductConfig, spec: Spec, mats: Record<string, MaterialInfo>, ps?: PricingSettings) {
  return cfg.qtyTiers.map((q) => {
    const r = price(model, cfg, { ...spec, qty: q }, mats, ps);
    return { qty: q, unit: r.ok ? r.unit : null, total: r.ok ? r.total : null };
  });
}

/** A sensible first choice for a product: second size, first material that is in the list, first finish, second quantity step. */
export function startSpec(cfg: ProductConfig, mats: Record<string, MaterialInfo> = {}): Spec {
  const mat = cfg.materials.find((c) => mats[c] || Object.keys(mats).some((k) => k.startsWith(c + '-'))) || cfg.materials[0];
  const base: Spec = { size: Math.min(1, cfg.sizes.length - 1), material: mat, finish: cfg.finishes[0], sides: 1, extras: [], qty: cfg.minQty === 1 ? 1 : cfg.qtyTiers[Math.min(1, cfg.qtyTiers.length - 1)] };
  if (cfg.text) Object.assign(base, { text1: '', text2: '', font: cfg.font || 'classic' });
  if (cfg.frame) Object.assign(base, { orient: 'portrait', border: cfg.frame.borders[Math.min(1, cfg.frame.borders.length - 1)].code, design: cfg.frame.designs[0], window: cfg.frame.windows[0], mount: cfg.frame.mounts[0], font: 'classic', text1: '', text2: '', photos: [] });
  return base;
}

/** After a change of size or shape: keeps photos in place, and swaps in a border that fits. */
export function fitSpec(cfg: ProductConfig, spec: Spec): Spec {
  if (!cfg.frame || spec.size === 'custom') return spec;
  const size = cfg.sizes[spec.size] || cfg.sizes[0], n = size.n || 1, out = { ...spec };
  if (!frameFits(frameLayout(cfg.frame, size, out))) { const b = [...cfg.frame.borders].reverse().find((x) => frameFits(frameLayout(cfg.frame!, size, { ...out, border: x.code }))); if (b) out.border = b.code; }
  const ph = frameLayout(cfg.frame, size, out).photo;
  if (out.photos) out.photos = Array.from({ length: n }, (_, i) => { const p = out.photos![i]; return p ? refit(p, ph.w / ph.h) : null; });
  return out;
}

/** What production needs to remember about a priced line. Saved on the order item. */
export type Estimate = { route?: Stage[]; sheets?: number; ups?: number; materials?: { code: string; qty: number }[]; minutes?: number; cut?: CutType; sheet?: { w: number; h: number }; piece?: { w: number; h: number }; white?: boolean };
export const estimateOf = (r: PriceOk, cfg: ProductConfig): Estimate => ({ route: r.route, sheets: r.sheets, ups: r.ups, materials: r.materials, minutes: r.minutes, cut: cfg.cut, sheet: r.sheet, piece: r.piece, white: r.white });

/** Margin on a selling total against a cost, as rupees and percent of the selling price. */
export function margin(total: number, cost: number) {
  const m = r2(total - cost);
  return { amount: m, pct: total > 0 ? Math.round((m / total) * 1000) / 10 : 0 };
}

/** Rate per piece that gives `pct` margin on `cost` for `qty` pieces. */
export function priceForMargin(cost: number, qty: number, pct: number) {
  const p = Math.min(Math.max(pct, 0), 95);
  return qty > 0 ? Math.max(0.01, Math.ceil((cost / (1 - p / 100) / qty) * 100 - 1e-6) / 100) : 0;
}

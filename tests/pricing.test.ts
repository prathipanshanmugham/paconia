import test from 'node:test';
import assert from 'node:assert/strict';
import { MATERIALS, PRODUCTS } from '../prisma/catalogue';
import { price, priceForMargin, roundUnit, startSpec, type MaterialInfo, type Spec } from '../src/lib/pricing';
import { computeTax } from '../src/lib/gst';
import { cropFor, frameLayout, sharpness, validateFrame } from '../src/lib/frames';
import { addWorkingDays, daysUntil, endOfDay } from '../src/lib/format';

const mats: Record<string, MaterialInfo> = {};
for (const m of MATERIALS) mats[m.code] = { code: m.code, name: m.name, price: m.price, cost: m.cost, uom: m.uom, sheetW: m.sheetW, sheetH: m.sheetH, needsWhite: !!m.needsWhite, colour: m.colour };
const paise = (n: number) => Math.round(n * 100);

/** Every size × material × finish × first/last quantity of every product. */
function* allSpecs() {
  for (const p of PRODUCTS) for (let size = 0; size < p.config.sizes.length; size++) for (const material of p.config.materials) for (const finish of p.config.finishes)
    for (const qty of [p.config.minQty, p.config.qtyTiers[p.config.qtyTiers.length - 1], p.config.minQty + 7]) yield { p, spec: { ...startSpec(p.config, mats), size, material, finish, qty, sides: p.config.sides ? 2 : 1, extras: (p.config.extras || []).map((e) => e.code) } as Spec };
}

test('every standard choice has a price, and rate × quantity is exactly the total', () => {
  let n = 0;
  for (const { p, spec } of allSpecs()) {
    const r = price(p.model, p.config, spec, mats);
    assert.ok(r.ok, `${p.slug} ${JSON.stringify(spec)}: ${!r.ok && r.error}`);
    if (!r.ok) continue;
    assert.equal(paise(r.unit) * r.qty, paise(r.total), `${p.slug}: ${r.unit} × ${r.qty} ≠ ${r.total}`);
    assert.equal(paise(r.breakdown.reduce((a, l) => a + l.amount, 0)), paise(r.total), `${p.slug}: lines do not add up to the total`);
    assert.equal(paise(r.costLines.reduce((a, l) => a + l.amount, 0)), paise(r.cost));
    assert.ok(r.total >= 300, `${p.slug}: below the minimum order value`);
    assert.ok(r.cost > 0 && r.cost < r.total, `${p.slug}: cost ${r.cost} against ${r.total}`);
    assert.ok(r.materials.every((m) => m.qty > 0 && mats[m.code]), `${p.slug}: unknown stock item in ${JSON.stringify(r.materials)}`);
    assert.ok(!/undefined|NaN/.test(r.summary + JSON.stringify(r.breakdown)), r.summary);
    n++;
  }
  assert.ok(n > 500, `only ${n} combinations`);
});

test('more pieces never cost more each', () => {
  for (const p of PRODUCTS) {
    let last = Infinity;
    for (const qty of p.config.qtyTiers) { const r = price(p.model, p.config, { ...startSpec(p.config, mats), qty }, mats); assert.ok(r.ok); if (r.ok) { assert.ok(r.unit <= last + 0.001, `${p.slug} at ${qty}: ${r.unit} > ${last}`); last = r.unit; } }
  }
});

test('neat rates', () => {
  assert.equal(roundUnit(1.416), 1.42); assert.equal(roundUnit(12.3), 12.5); assert.equal(roundUnit(459.4), 459); assert.equal(roundUnit(12.1, true), 12.5);
  assert.equal(priceForMargin(100, 1, 50), 200);
});

test('laser work uses part of a sheet, film and labels leave stock too', () => {
  const sign = PRODUCTS.find((p) => p.slug === 'acrylic-signs')!, r = price('LASER', sign.config, { ...startSpec(sign.config), size: 0, qty: 1 }, mats);
  assert.ok(r.ok && r.materials[0].qty < 0.1, 'one small name plate must not use a whole sheet');
  const lab = PRODUCTS.find((p) => p.slug === 'product-labels')!, l = price('SHEET', lab.config, { ...startSpec(lab.config), finish: 'matte' }, mats);
  assert.ok(l.ok && l.materials.some((m) => m.code === 'LAM-MAT'));
  const pouch = PRODUCTS.find((p) => p.model === 'POUCH')!, q = price('POUCH', pouch.config, { ...startSpec(pouch.config, mats), qty: 100 }, mats);
  assert.ok(q.ok && q.materials.some((m) => m.code === 'PP-WHT') && q.route.includes('FINISH'), 'pouches get a printed label applied by hand');
});

test('photo frames fit the laser bed, and bad choices are refused in plain words', () => {
  for (const p of PRODUCTS.filter((x) => x.model === 'FRAME')) {
    const f = p.config.frame!;
    for (const s of p.config.sizes) for (const orient of ['portrait', 'landscape'] as const) for (const b of f.borders) for (const t of [[], ['Name'], ['Name', 'Date']]) {
      const spec = { orient, border: b.code, text1: t[0], text2: t[1] }, l = frameLayout(f, s, spec), bad = validateFrame(f, s, spec);
      assert.equal(l.windows.length, s.n || 1);
      for (const w of l.windows) assert.ok(w.x >= 0 && w.y >= 0 && w.x + w.w <= l.outer.w && w.y + w.h <= l.outer.h);
      if (l.text) assert.ok(l.text.y >= Math.max(...l.windows.map((w) => w.y + w.h)) - 0.01 && l.text.y + l.text.h <= l.outer.h, 'text must sit below the photos');
      assert.equal(!!bad, Math.max(l.outer.w, l.outer.h) > 590 || Math.min(l.outer.w, l.outer.h) > 390);
    }
    assert.ok(p.config.sizes.every((s) => !validateFrame(f, s, { orient: 'portrait', border: f.borders[0].code, text1: 'A', text2: 'B' })), `${p.slug}: every size must work with the slimmest border and two lines of text`);
  }
  const w = PRODUCTS.find((x) => x.slug === 'wooden-photo-frames')!;
  const long = price('FRAME', w.config, { ...startSpec(w.config), text1: 'x'.repeat(50) }, mats);
  assert.ok(!long.ok && /under 36/.test(long.error));
});

test('photo crop keeps the frame shape, and small photos are flagged', () => {
  const c = cropFor(4000, 3000, 102 / 152);
  assert.ok(Math.abs((c.w * 4000) / (c.h * 3000) - 102 / 152) < 1e-9 && c.x >= 0 && c.y >= 0 && c.x + c.w <= 1 && c.y + c.h <= 1);
  assert.equal(sharpness({ id: 'a', ...c, pw: 4000, ph: 3000 }, { w: 102, h: 152 })!.level, 'sharp');
  assert.equal(sharpness({ id: 'a', ...cropFor(480, 640, 0.75), pw: 480, ph: 640 }, { w: 300, h: 400 })!.level, 'soft');
});

test('GST: half and half inside Tamil Nadu, IGST outside, whole-rupee totals', () => {
  const a = computeTax([{ amount: 710, gstRate: 18 }, { amount: 101.5, gstRate: 5 }], 90, 11.5, '33');
  assert.equal(a.igst, 0); assert.equal(paise(a.cgst), paise(a.sgst)); assert.equal(a.total, Math.round(a.total));
  assert.equal(paise(a.taxable + a.cgst + a.sgst + a.roundOff), paise(a.total)); assert.equal(a.taxable, 890);
  const b = computeTax([{ amount: 710, gstRate: 18 }], 0, 0, '29');
  assert.equal(b.cgst + b.sgst, 0); assert.equal(b.igst, 127.8); assert.equal(b.total, 838);
});

test('working days skip Sundays in India time, and a quote lasts to the end of its last day', () => {
  const sat = new Date('2026-12-26T20:00:00Z'); // already Sunday 1:30 am in India
  assert.equal(addWorkingDays(sat, 1).toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' }), '2026-12-28');
  assert.equal(addWorkingDays(new Date('2026-12-26T06:00:00Z'), 1).toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' }), '2026-12-28');
  assert.equal(endOfDay(new Date('2026-12-27T20:00:00Z')).toISOString(), '2026-12-28T18:29:59.000Z');
  assert.equal(daysUntil(new Date()), 0);
});

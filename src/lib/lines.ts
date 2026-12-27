import { z } from 'zod';
import { db } from './db';
import { materialsFor } from './catalog';
import { getPricing } from './settings';
import { estimateOf, price, type ProductConfig, type Spec } from './pricing';
import { round2 } from './format';
import { GST_RATES } from './gst';
import { photosAdded } from './frames';
import type { NewItem } from './orders';

const Crop = z.object({ id: z.string().min(1), x: z.number(), y: z.number(), w: z.number(), h: z.number(), pw: z.number().min(0), ph: z.number().min(0) });
/** What was chosen for a product: the same shape on the website, in the Desk and for AI tools. */
export const SpecIn = z.object({
  size: z.union([z.number().int().min(0), z.literal('custom')]), w: z.number().optional(), h: z.number().optional(), d: z.number().optional(),
  material: z.string(), finish: z.string(), sides: z.union([z.literal(1), z.literal(2)]).optional(), extras: z.array(z.string()).max(12).optional(), qty: z.number().int().positive('Quantity must be above zero'),
  orient: z.enum(['portrait', 'landscape']).optional(), border: z.string().max(20).optional(), design: z.string().max(20).optional(), window: z.string().max(20).optional(), mount: z.string().max(20).optional(), font: z.string().max(20).optional(),
  text1: z.string().max(60).optional(), text2: z.string().max(60).optional(), photos: z.array(Crop.nullable()).max(12).optional(),
});

/** One line from the order and quote builder. Product lines are priced again here; the browser's figure is never trusted. */
export const LineIn = z.discriminatedUnion('kind', [
  z.object({ kind: z.literal('product'), itemId: z.string().optional(), productId: z.string().min(1), spec: SpecIn, unitOverride: z.number().positive().nullable().optional(), note: z.string().max(800).optional(), artworkIds: z.array(z.string()).max(20).optional() }),
  z.object({
    kind: z.literal('custom'), itemId: z.string().optional(), name: z.string().trim().min(2, 'Name each custom item').max(120), summary: z.string().trim().max(300).default(''),
    hsn: z.string().trim().regex(/^\d{4,8}$/, 'HSN must be 4 to 8 digits'), gstRate: z.number().refine((n) => GST_RATES.includes(n), 'GST must be 0%, 5% or 18%'),
    qty: z.number().int().positive('Quantity must be above zero'), rate: z.number().positive('Rate must be above zero'), cost: z.number().min(0).default(0), leadDays: z.number().int().min(0).max(60).default(2),
    /** true = made here (goes on the production board); false = a service or bought item. */
    made: z.boolean().default(true), note: z.string().max(800).optional(),
  }),
]);
export type LineIn = z.infer<typeof LineIn>;

export async function buildItems(lines: LineIn[]): Promise<{ items: NewItem[] } | { error: string }> {
  if (!lines.length) return { error: 'Add at least one item' };
  const ps = await getPricing();
  const items: NewItem[] = [];
  for (const [i, l] of lines.entries()) {
    if (l.kind === 'custom') {
      items.push({
        itemId: l.itemId, name: l.name, summary: l.summary || l.name, note: l.note || null, qty: l.qty, unitPrice: l.rate, lineTotal: round2(l.qty * l.rate), lineCost: round2(l.qty * l.cost), hsn: l.hsn, gstRate: l.gstRate, leadDays: l.leadDays, special: true,
        estimate: { route: l.made ? ['PREPRESS', 'PRINT', 'CUT', 'PACK'] : ['PREPRESS'] },
      });
      continue;
    }
    const p = await db.product.findUnique({ where: { id: l.productId } });
    if (!p) return { error: `Item ${i + 1}: product not found` };
    const cfg = p.config as unknown as ProductConfig, spec = l.spec as Spec;
    const r = price(p.model, cfg, spec, await materialsFor(cfg), ps);
    if (!r.ok) return { error: `Item ${i + 1} (${p.name}): ${r.error}` };
    const unit = l.unitOverride || r.unit;
    const n = r.frame?.n || 0;
    items.push({
      itemId: l.itemId, productId: p.id, name: p.name, summary: r.summary, note: l.note || null, spec, qty: r.qty, unitPrice: unit, lineTotal: round2(unit * r.qty), lineCost: r.cost, hsn: p.hsn, gstRate: p.gstRate, leadDays: p.leadDays, special: !!l.unitOverride,
      estimate: estimateOf(r, cfg), artworkIds: l.artworkIds, selfProof: n > 0 && photosAdded(spec, n) === n,
    });
  }
  return { items };
}

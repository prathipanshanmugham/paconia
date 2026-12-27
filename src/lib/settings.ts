import { db } from './db';
import { DEFAULT_PRICING, type PricingSettings } from './pricing';

export type Business = {
  legalName: string; tradeName: string; gstin: string; address: string; city: string; state: string; stateCode: string; pincode: string;
  phone: string; email: string; whatsapp: string; hours: string;
  bankName: string; bankAccount: string; bankIfsc: string; bankBranch: string; upiId: string;
};
export type Shipping = { tamilNadu: number; otherStates: number; freeAbove: number; pickup: boolean };
export type InvoicePrefs = { prefix: string; creditDays: number; terms: string };
/** Website prices shown with GST (what people pay) or without it; and the largest order a new customer may pay for at pickup. */
export type ShopPrefs = { priceWithGst: boolean; pickupLimit: number };

export const DEFAULT_BUSINESS: Business = {
  legalName: 'Triagon Ventures', tradeName: 'Paconia', gstin: '33CQCPV5278D1ZO',
  address: 'No. 518/3, Plot-2, 1st Floor, Kunnathur–Perundurai Road', city: 'Perundurai, Erode', state: 'Tamil Nadu', stateCode: '33', pincode: '638052',
  phone: '63808 02367', email: 'triagonventures@gmail.com', whatsapp: '916380802367', hours: 'Mon–Sat, 9:30 am – 7:00 pm',
  bankName: '', bankAccount: '', bankIfsc: '', bankBranch: '', upiId: '',
};
export const DEFAULT_SHIPPING: Shipping = { tamilNadu: 90, otherStates: 150, freeAbove: 2500, pickup: true };
export const DEFAULT_INVOICE: InvoicePrefs = {
  prefix: 'PAC', creditDays: 15,
  terms: 'Goods printed to an approved proof cannot be returned. Colour may vary slightly from screen. Payment due by the date shown. Subject to Erode jurisdiction.',
};

export const DEFAULT_SHOP: ShopPrefs = { priceWithGst: true, pickupLimit: 2000 };

async function read<T>(key: string, def: T): Promise<T> {
  const row = await db.setting.findUnique({ where: { key } });
  return { ...def, ...((row?.value as object) || {}) } as T;
}

export const getBusiness = () => read<Business>('business', DEFAULT_BUSINESS);
export const getShipping = () => read<Shipping>('shipping', DEFAULT_SHIPPING);
export const getInvoicePrefs = () => read<InvoicePrefs>('invoice', DEFAULT_INVOICE);
export const getShop = () => read<ShopPrefs>('shop', DEFAULT_SHOP);

/** Fills anything missing in saved settings with the defaults, at every level, so new rates never come out blank. */
function deepFill<T>(def: T, val: unknown): T {
  if (def && typeof def === 'object' && !Array.isArray(def)) {
    const v = (val && typeof val === 'object' ? val : {}) as Record<string, unknown>;
    const out: Record<string, unknown> = { ...v };
    for (const [k, d] of Object.entries(def as Record<string, unknown>)) out[k] = deepFill(d, v[k]);
    return out as T;
  }
  if (typeof def === 'number') return (typeof val === 'number' && Number.isFinite(val) ? val : def) as T;
  return (val === undefined || val === null ? def : val) as T;
}
export async function getPricing(): Promise<PricingSettings> {
  const row = await db.setting.findUnique({ where: { key: 'pricing' } });
  return deepFill(DEFAULT_PRICING, row?.value);
}
export async function saveSetting(key: string, value: object) {
  await db.setting.upsert({ where: { key }, create: { key, value }, update: { value } });
}

export function shippingFor(s: Shipping, subtotal: number, stateCode: string | null | undefined, fulfilment: 'PICKUP' | 'COURIER') {
  if (fulfilment === 'PICKUP' || subtotal <= 0) return 0;
  if (subtotal >= s.freeAbove) return 0;
  return (stateCode || '33') === '33' ? s.tamilNadu : s.otherStates;
}

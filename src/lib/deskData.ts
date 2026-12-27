import { db } from './db';
import { allMaterialInfo, publicMats, publicPricing } from './catalog';
import { seesCost, type Role } from './auth';
import { getPricing, getShipping } from './settings';
import type { ProductConfig } from './pricing';
import type { CustomerLite, ProductLite } from '@/components/desk/Builder';

/** Everything the order and quote builder needs, loaded once per page. */
export async function builderData(role?: Role) {
  const [products, customers, mats, ps, shipping] = await Promise.all([
    db.product.findMany({ where: { active: true }, orderBy: [{ family: 'asc' }, { sort: 'asc' }] }),
    db.customer.findMany({ orderBy: { createdAt: 'desc' }, take: 3000 }),
    allMaterialInfo(), getPricing(), getShipping(),
  ]);
  return {
    products: products.map((p): ProductLite => ({ id: p.id, name: p.name, family: p.family, model: p.model, hsn: p.hsn, gstRate: p.gstRate, leadDays: p.leadDays, config: p.config as unknown as ProductConfig })),
    customers: customers.map((c): CustomerLite => ({ id: c.id, code: c.code, name: c.name, company: c.company, phone: c.phone, gstin: c.gstin, stateCode: c.stateCode, creditDays: c.creditDays, line1: c.line1, line2: c.line2, city: c.city, pincode: c.pincode })),
    mats: seesCost(role) ? mats : publicMats(mats), ps: seesCost(role) ? ps : publicPricing(ps), showCost: seesCost(role), shipping: { tamilNadu: shipping.tamilNadu, otherStates: shipping.otherStates, freeAbove: shipping.freeAbove },
  };
}

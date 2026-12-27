import 'dotenv/config';
import test, { after, before } from 'node:test';
import assert from 'node:assert/strict';
import { db } from '../src/lib/db';
import { advanceJob, approveArtwork, askForChanges, addProof, balanceOf, cancelInvoice, cancelOrder, claimPayment, createOrder, creditProblem, creditState, handOver, isLate, makeCreditNote, makeInvoice, markDelivered, neededToStart, nextStep, recordPayment, recordRefund, refundDueOf, reprintJob, stepBackJob, updateOrder, RuleError, type NewItem, type OrderInput } from '../src/lib/orders';
import { buildItems, type LineIn } from '../src/lib/lines';
import { expireQuotes, quoteToOrder, renewQuote, saveQuote } from '../src/lib/quotes';
import { nextCustomerCode } from '../src/lib/numbering';
import type { Session } from '../src/lib/auth';

let boss: Session, op: Session, cust: string, credit: string;
const N = (v: unknown) => Number(v);
const get = (id: string) => db.order.findUniqueOrThrow({ where: { id }, include: { items: { orderBy: { sort: 'asc' }, include: { job: true, artwork: true } }, invoices: true, payments: true, proofs: true, creditNotes: true } });
const refuses = async (p: Promise<unknown>, words: RegExp) => assert.rejects(p, (e: Error) => { assert.ok(e instanceof RuleError, `expected a rule message, got ${e.stack}`); assert.match(e.message, words); return true; });
const items = async (...ls: Record<string, unknown>[]): Promise<NewItem[]> => {
  const out: LineIn[] = [];
  for (const { slug, spec, ...rest } of ls as { slug: string; spec: object }[]) out.push({ kind: 'product', productId: (await db.product.findUniqueOrThrow({ where: { slug } })).id, spec, ...rest } as unknown as LineIn);
  const r = await buildItems(out); if ('error' in r) throw new Error(r.error); return r.items;
};
const labels = (qty = 500) => ({ slug: 'product-labels', spec: { size: 1, material: 'PP-WHT', finish: 'gloss', qty } });
const order = async (o: Partial<OrderInput> = {}, s: Session | null = boss) => createOrder({ customerId: cust, channel: 'COUNTER', items: await items(labels()), fulfilment: 'PICKUP', terms: 'PREPAID', shipping: 0, ...o }, s);
const file = async (orderId?: string) => (await db.fileAsset.create({ data: { name: 'x.png', mime: 'image/png', size: 1, path: 'x', kind: 'PROOF', orderId } })).id;
const pay = (id: string, amount: number, s: Session | null = boss) => recordPayment(id, { amount, method: 'UPI', reference: 'T1' }, s);
const runAll = async (id: string) => { for (const i of (await get(id)).items) for (let k = 0; k < 8; k++) { const j = await db.job.findUniqueOrThrow({ where: { id: i.job!.id } }); if (j.stage === 'DONE') break; await advanceJob(j.id, op); } };
const stock = async (code: string) => N((await db.material.findUniqueOrThrow({ where: { code } })).onHand);

before(async () => {
  const u = async (email: string) => { const x = await db.user.findUniqueOrThrow({ where: { email } }); return { userId: x.id, role: x.role, name: x.name, email } as Session; };
  boss = await u('manager@paconia.in'); op = await u('operator@paconia.in');
  cust = (await db.customer.create({ data: { code: await nextCustomerCode(), name: 'Test Person', phone: '90000 00001', stateCode: '33' } })).id;
  credit = (await db.customer.create({ data: { code: await nextCustomerCode(), name: 'Test Credit', company: 'Test Credit Co', phone: '90000 00002', stateCode: '33', line1: '1 Test Road', city: 'Erode', pincode: '638001', creditDays: 15, creditLimit: 2000 } })).id;
});
after(async () => { await db.$disconnect(); });

test('nothing is printed until the artwork is approved AND the money rule is met', async () => {
  const o = await order({ channel: 'ONLINE' }, null);
  assert.equal(nextStep(await get(o.id)).key, 'pay', 'an unpaid website order waits for payment, not for a proof');
  await approveArtwork(o.id, null, 'ok');
  let x = await get(o.id);
  assert.equal(x.status, 'APPROVED'); assert.equal(x.items[0].job!.stage, 'PREPRESS'); assert.equal(x.dueDate, null);
  await refuses(advanceJob(x.items[0].job!.id, op), /approved and the payment/);
  await pay(o.id, 100); assert.equal((await get(o.id)).status, 'APPROVED', 'part payment is not enough');
  await pay(o.id, N(o.total) - 100);
  x = await get(o.id);
  assert.equal(x.status, 'IN_PRODUCTION', 'the last payment starts printing by itself'); assert.equal(x.items[0].job!.stage, 'PRINT'); assert.ok(x.dueDate && x.dueDate > new Date(), 'the ready date is set when printing starts');
});

test('half now: advance starts the job, balance is needed before hand-over', async () => {
  const o = await order({ terms: 'ADVANCE' });
  assert.ok(Math.abs(N(o.advanceDue) - N(o.total) / 2) <= 10);
  await approveArtwork(o.id, boss, 'counter'); await pay(o.id, N(o.advanceDue));
  assert.equal((await get(o.id)).status, 'IN_PRODUCTION');
  await runAll(o.id);
  let x = await get(o.id);
  assert.equal(x.status, 'READY'); assert.equal(nextStep(x).key, 'collect');
  await refuses(handOver(o.id, {}, boss), /still due/); await refuses(handOver(o.id, { laterDays: 7 }, op), /owner or a manager/);
  await pay(o.id, balanceOf(x)); await handOver(o.id, {}, op);
  x = await get(o.id);
  assert.equal(x.status, 'COMPLETED'); assert.equal(x.invoices.length, 1); assert.equal(N(x.invoices[0].total), N(x.total)); assert.equal(nextStep(x).key, 'done');
});

test('owner or manager can let goods go and collect later; it then shows as money to collect', async () => {
  const o = await order({ terms: 'PAY_ON_PICKUP', artworkOk: true });
  await runAll(o.id); await handOver(o.id, { laterDays: 7 }, boss);
  const x = await get(o.id);
  assert.equal(x.terms, 'CREDIT'); assert.equal(nextStep(x).key, 'collect-later'); assert.equal(Math.round((x.invoices[0].dueDate.getTime() - Date.now()) / 86400000), 7);
});

test('courier orders need a tracking number and cannot be pay-at-pickup', async () => {
  await refuses(order({ terms: 'PAY_ON_PICKUP', fulfilment: 'COURIER' }), /collects from the studio/);
  const o = await order({ fulfilment: 'COURIER', artworkOk: true, shipping: 90, ship: { name: 'T', phone: '9000000001', line1: 'a', city: 'b', state: 'Karnataka', stateCode: '29', pincode: '560001' } });
  assert.ok(N(o.igst) > 0 && N(o.cgst) === 0);
  await pay(o.id, N(o.total)); await runAll(o.id);
  await refuses(handOver(o.id, {}, boss), /courier and the tracking/);
  await handOver(o.id, { courier: 'DTDC', awb: 'D1' }, boss); assert.equal((await get(o.id)).status, 'DISPATCHED');
  await markDelivered(o.id, boss); assert.equal((await get(o.id)).status, 'COMPLETED');
});

test('proof: send, ask for changes, send again, approve', async () => {
  const o = await order({ terms: 'PAY_ON_PICKUP' });
  assert.equal(nextStep(await get(o.id)).key, 'proof');
  await refuses(askForChanges(o.id, 'Make it blue', null), /no proof/);
  await addProof(o.id, await file(o.id), '', boss); assert.equal(nextStep(await get(o.id)).key, 'approval');
  await askForChanges(o.id, 'Make it blue', null); assert.equal(nextStep(await get(o.id)).key, 'revise');
  await addProof(o.id, await file(o.id), 'now blue', boss); await approveArtwork(o.id, null, 'Approved on the order page');
  const x = await get(o.id);
  assert.equal(x.status, 'IN_PRODUCTION'); assert.deepEqual(x.proofs.sort((a, b) => a.version - b.version).map((p) => p.status), ['CHANGES', 'APPROVED']);
  await refuses(addProof(o.id, await file(), '', boss), /before the artwork is approved/); await refuses(approveArtwork(o.id, boss, 'again'), /already approved/);
});

test('stock leaves by itself, once, when the first stage is finished; a reprint takes only its share', async () => {
  const [pp0, film0] = [await stock('PP-WHT'), await stock('LAM-GLS')];
  const o = await order({ artworkOk: true, terms: 'PAY_ON_PICKUP' }), j = (await get(o.id)).items[0].job!, sheets = j.sheets!;
  assert.equal(await stock('PP-WHT'), pp0);
  await advanceJob(j.id, op); assert.equal(await stock('PP-WHT'), pp0 - sheets); assert.ok(film0 - (await stock('LAM-GLS')) > 0.001);
  await advanceJob(j.id, op); assert.equal(await stock('PP-WHT'), pp0 - sheets, 'not taken twice');
  await stepBackJob(j.id, op); assert.equal((await get(o.id)).items[0].job!.stage, 'CUT');
  await runAll(o.id); assert.equal((await get(o.id)).status, 'READY');
  await refuses(reprintJob(j.id, 9999, 'smudged', op), /from 1 to 500/);
  await reprintJob(j.id, 50, 'smudged', op);
  let x = await get(o.id); assert.equal(x.status, 'IN_PRODUCTION'); assert.equal(x.items[0].job!.stage, 'PRINT'); assert.equal(x.items[0].job!.reprints, 1);
  await runAll(o.id); x = await get(o.id); assert.equal(x.status, 'READY'); assert.equal(x.items[0].job!.reprintQty, 0);
  const used = pp0 - sheets - (await stock('PP-WHT')); assert.ok(used >= 1 && used <= Math.ceil(sheets / 10) + 1, `reprint used ${used} of ${sheets}`);
});

test('cancel: paid money becomes a refund to make, unused stock can go back, and it closes when refunded', async () => {
  const pp0 = await stock('PP-WHT'), o = await order({ artworkOk: true });
  await pay(o.id, N(o.total)); await advanceJob((await get(o.id)).items[0].job!.id, op); assert.ok((await stock('PP-WHT')) < pp0);
  await refuses(cancelOrder(o.id, 'x', op), /Only the owner/);
  await cancelOrder(o.id, 'Changed mind', boss, true);
  let x = await get(o.id); assert.equal(await stock('PP-WHT'), pp0); assert.equal(nextStep(x).key, 'refund'); assert.equal(refundDueOf(x), N(o.total)); assert.equal(balanceOf(x), 0);
  await refuses(recordRefund(o.id, { amount: N(o.total) + 5, method: 'UPI' }, boss), /due back/); await refuses(pay(o.id, 10), /cancelled/);
  await recordRefund(o.id, { amount: N(o.total), method: 'UPI', reference: 'R1' }, boss);
  x = await get(o.id); assert.equal(x.paymentStatus, 'REFUNDED'); assert.equal(nextStep(x).key, 'cancelled'); assert.equal(N(x.amountPaid), 0);
});

test('after delivery: no cancelling, a credit note instead, with its own number and the right GST split', async () => {
  const o = await order({ artworkOk: true }); await pay(o.id, N(o.total)); await runAll(o.id);
  await refuses(makeCreditNote(o.id, 100, 'Returned', boss), /invoice first/); await handOver(o.id, {}, boss); await refuses(cancelOrder(o.id, 'x', boss), /credit note/);
  const cn = await makeCreditNote(o.id, 118, 'Short or damaged', boss);
  assert.match(cn.number, /-CN\//); assert.ok(Math.abs(N(cn.taxable) - 100) < 1 && Math.abs(N(cn.cgst) - 9) < 0.2); assert.equal(Math.round((N(cn.taxable) + N(cn.cgst) + N(cn.sgst) + N(cn.igst) + N(cn.roundOff)) * 100), 11800);
  let x = await get(o.id); assert.equal(refundDueOf(x), 118); assert.equal(nextStep(x).key, 'refund');
  await refuses(makeCreditNote(o.id, N(o.total), 'Returned', boss), /left to credit/);
  await recordRefund(o.id, { amount: 118, method: 'CASH' }, boss); x = await get(o.id); assert.equal(refundDueOf(x), 0); assert.equal(x.paymentStatus, 'PAID');
});

test('credit only for customers who have it, within the limit, GST included', async () => {
  await refuses(order({ terms: 'CREDIT' }), /no credit set up/);
  const c = await db.customer.findUniqueOrThrow({ where: { id: credit } });
  const o = await order({ customerId: credit, terms: 'CREDIT', artworkOk: true }); assert.equal(o.status, 'IN_PRODUCTION');
  const st = await creditState(c); assert.equal(st.owed, N(o.total));
  assert.match(creditProblem(st, st.left! + 100, 'X', 'OPERATOR')!, /over their credit limit/); assert.equal(creditProblem(st, st.left! + 100, 'X', 'OWNER'), null); assert.equal(creditProblem(st, st.left!, 'X', 'OPERATOR'), null);
  await refuses(createOrder({ customerId: credit, channel: 'ONLINE', items: await items(labels(5000)), fulfilment: 'PICKUP', terms: 'CREDIT', shipping: 0 }, null), /credit limit/);
});

test('changing an order: prices, balance and approval follow; blocked once printing starts or an invoice exists', async () => {
  const o = await order(); await pay(o.id, N(o.total)); await approveArtwork(o.id, boss, 'ok'); assert.equal((await get(o.id)).status, 'IN_PRODUCTION');
  await refuses(updateOrder(o.id, { items: await items(labels(1000)), fulfilment: 'PICKUP', terms: 'PREPAID', shipping: 0 }, boss), /Printing has started/);
  const p = await order(), it = (await get(p.id)).items[0], f = await file(p.id); await db.fileAsset.update({ where: { id: f }, data: { orderItemId: it.id } }); await approveArtwork(p.id, boss, 'ok');
  assert.equal((await get(p.id)).status, 'APPROVED');
  await updateOrder(p.id, { items: await items({ ...labels(1000), itemId: it.id }, { slug: 'hang-tags', spec: { size: 0, material: 'CRD-350', finish: 'matte', qty: 100 } }), fulfilment: 'PICKUP', terms: 'PREPAID', shipping: 0 }, boss);
  const x = await get(p.id);
  assert.equal(x.status, 'PLACED', 'new items need approval again'); assert.equal(x.items.length, 2); assert.equal(x.items[0].id, it.id); assert.equal(x.items[0].artwork.length, 1, 'files stay with their item'); assert.equal(x.items[0].qty, 1000); assert.ok(N(x.total) > N(p.total));
  await makeInvoice(p.id, boss); await refuses(updateOrder(p.id, { items: await items(labels()), fulfilment: 'PICKUP', terms: 'PREPAID', shipping: 0 }, boss), /already made/);
  await cancelInvoice(p.id, 'Wrong items', boss); await updateOrder(p.id, { items: await items(labels()), fulfilment: 'PICKUP', terms: 'PREPAID', shipping: 0 }, boss); assert.equal((await get(p.id)).items.length, 1);
});

test('payments: no overpaying by hand, one record per online payment, and two at once stay correct', async () => {
  const o = await order(); await refuses(pay(o.id, N(o.total) + 5), /more than the balance/); await refuses(pay(o.id, 0), /above zero/);
  const same = { amount: 100, method: 'RAZORPAY' as const, rzpPaymentId: `pay_t_${Date.now()}` };
  await Promise.all([recordPayment(o.id, same, null), recordPayment(o.id, same, null).catch((e) => { if (e.code !== 'P2002') throw e; })]);
  assert.equal((await get(o.id)).payments.length, 1); assert.equal(N((await get(o.id)).amountPaid), 100);
  const left = N(o.total) - 100; const r = await Promise.allSettled([pay(o.id, left), pay(o.id, left)]);
  assert.equal(r.filter((x) => x.status === 'fulfilled').length, 1, 'only one of two equal clicks may count'); assert.equal(N((await get(o.id)).amountPaid), N(o.total));
});

test('customer says they paid: staff get it to check, and confirming moves the order on', async () => {
  const o = await order({ channel: 'ONLINE' }, null); await refuses(claimPayment(o.id, '12'), /reference number/); await claimPayment(o.id, '5362 1880 4471');
  let x = await get(o.id); assert.equal(nextStep(x).key, 'check-payment'); await pay(o.id, neededToStart(x)); x = await get(o.id); assert.equal(x.claim, null); assert.equal(nextStep(x).key, 'proof');
});

test('photo frames with positioned photos need no separate proof', async () => {
  const f = await db.fileAsset.create({ data: { name: 'p.jpg', mime: 'image/jpeg', size: 1, path: 'p' } });
  const line = { slug: 'wooden-photo-frames', spec: { size: 0, material: 'MDF-3', finish: 'matte', qty: 1, orient: 'portrait', border: 'medium', design: 'baby', window: 'heart', mount: 'stand', text1: 'கவின்', photos: [{ id: f.id, x: 0, y: 0, w: 1, h: 1, pw: 1000, ph: 1500 }] }, artworkIds: [f.id] };
  const o = await order({ channel: 'ONLINE', items: await items(line) }, null); assert.equal(nextStep(await get(o.id)).key, 'pay'); await pay(o.id, N(o.total));
  const x = await get(o.id); assert.equal(x.status, 'IN_PRODUCTION'); assert.equal(x.items[0].job!.stage, 'PRINT'); assert.equal(x.items[0].artwork.length, 1);
  await advanceJob(x.items[0].job!.id, op); const j = await db.job.findUniqueOrThrow({ where: { id: x.items[0].job!.id }, include: { machine: true } }); assert.equal(j.stage, 'CUT'); assert.equal(j.machine!.role, 'LASER');
  const none = await order({ items: await items({ ...line, spec: { ...line.spec, photos: [] }, artworkIds: [] }), terms: 'PAY_ON_PICKUP' }); assert.equal(nextStep(await get(none.id)).key, 'proof', 'without a photo it still needs one');
});

test('only orders in production can be late', () => {
  const past = new Date(Date.now() - 3 * 86400000);
  assert.equal(isLate({ status: 'PROOF_SENT', dueDate: past }), false); assert.equal(isLate({ status: 'IN_PRODUCTION', dueDate: past }), true); assert.equal(isLate({ status: 'IN_PRODUCTION', dueDate: new Date() }), false);
});

test('quotes: delivery carries over, special rates survive renewal, expiry blocks, one quote makes one order', async () => {
  const its = await items(labels(), { ...labels(1000), unitOverride: 2.5 });
  const q = await saveQuote({ customerId: credit, items: its, discount: 50, fulfilment: 'COURIER', terms: 'ADVANCE', shipping: null, validDays: 7 }, boss);
  assert.equal(N(q.shipping), N(q.subtotal) >= 2500 ? 0 : 90);
  await db.quote.update({ where: { id: q.id }, data: { validUntil: new Date(Date.now() - 1000), shipping: 90 } }); await expireQuotes();
  await refuses(quoteToOrder(q.id, {}, boss), /expired/); await renewQuote(q.id, 10, boss);
  const r = await db.quote.findUniqueOrThrow({ where: { id: q.id }, include: { lines: { orderBy: { sort: 'asc' } } } });
  assert.equal(r.status, 'DRAFT'); assert.equal(N(r.lines[1].unitPrice), 2.5); assert.equal(N(r.shipping), 90);
  const [a, b] = await Promise.allSettled([quoteToOrder(q.id, { by: 'Customer' }, null), quoteToOrder(q.id, { by: 'Customer' }, null)]); assert.equal([a, b].filter((x) => x.status === 'fulfilled').length, 1);
  const o = await db.order.findFirstOrThrow({ where: { quote: { id: q.id } } }); assert.equal(N(o.total), N(r.total), 'the order costs exactly what the quote said'); assert.equal(o.fulfilment, 'COURIER'); assert.equal(o.terms, 'ADVANCE');
});

import crypto from 'node:crypto';
import { db } from './db';
import { fyLabel } from './gst';
import type { Prisma } from '@/generated/prisma/client';

/** A database client or an open transaction. */
export type Tx = Prisma.TransactionClient | typeof db;

async function bump(key: string, start: number, c: Tx = db) {
  const r = await c.counter.upsert({ where: { key }, create: { key, value: start }, update: { value: { increment: 1 } } });
  return r.value;
}

export const nextOrderNo = async (c?: Tx) => `PAC-${await bump('order', 1001, c)}`;
export const nextJobNo = async (c?: Tx) => `JOB-${await bump('job', 1001, c)}`;
export const nextQuoteNo = async (c?: Tx) => `QT-${await bump('quote', 501, c)}`;
export const nextCustomerCode = async (c?: Tx) => `C-${String(await bump('customer', 1, c)).padStart(4, '0')}`;
export const nextPoNo = async (c?: Tx) => `PO-${await bump('po', 101, c)}`;
export const nextReceiptNo = async (c?: Tx) => `RCPT-${await bump('receipt', 1001, c)}`;
export const nextRefundNo = async (c?: Tx) => `RFND-${await bump('refund', 101, c)}`;
export async function nextInvoiceNo(prefix = 'PAC', c?: Tx) {
  const fy = fyLabel();
  return `${prefix}/${fy}/${String(await bump(`invoice-${fy}`, 1, c)).padStart(4, '0')}`;
}
/** Credit notes have their own series, as GST requires. */
export async function nextCreditNoteNo(prefix = 'PAC', c?: Tx) {
  const fy = fyLabel();
  return `${prefix}-CN/${fy}/${String(await bump(`creditnote-${fy}`, 1, c)).padStart(3, '0')}`;
}

/** Secret part of a customer's order or quote link. */
export const newToken = () => crypto.randomBytes(18).toString('base64url');

import crypto from 'node:crypto';
import Razorpay from 'razorpay';
import { z } from 'zod';
import { config } from '../config';
import type { PaymentProvider } from './provider';

const verifyInputSchema = z.object({
  razorpay_order_id: z.string().min(1),
  razorpay_payment_id: z.string().min(1),
  razorpay_signature: z.string().min(1),
});

export function computeHmacHex(secret: string, payload: string | Buffer): string {
  const data = typeof payload === 'string' ? payload : new Uint8Array(payload);
  return crypto.createHmac('sha256', secret).update(data).digest('hex');
}

export function safeHexEqual(a: string, b: string): boolean {
  const bufA = Buffer.from(a.trim().toLowerCase(), 'utf8');
  const bufB = Buffer.from(b.trim().toLowerCase(), 'utf8');
  if (bufA.length === 0 || bufA.length !== bufB.length) {
    return false;
  }
  return crypto.timingSafeEqual(new Uint8Array(bufA), new Uint8Array(bufB));
}

export function verifyRazorpayPaymentSignature(params: {
  orderId: string;
  paymentId: string;
  signature: string;
  secret: string;
}): boolean {
  const expected = computeHmacHex(params.secret, `${params.orderId}|${params.paymentId}`);
  return safeHexEqual(expected, params.signature);
}

export function verifyRazorpayWebhookSignature(params: {
  rawBody: Buffer | string;
  signature: string;
  secret: string;
}): boolean {
  const expected = computeHmacHex(params.secret, params.rawBody);
  return safeHexEqual(expected, params.signature);
}

export const razorpayProvider: PaymentProvider = {
  name: 'razorpay',

  async createOrder(order) {
    const client = new Razorpay({
      key_id: config.RAZORPAY_KEY_ID,
      key_secret: config.RAZORPAY_KEY_SECRET,
    });

    const created = await client.orders.create({
      amount: order.amountPaise,
      currency: 'INR',
      receipt: order.id,
    });

    return {
      providerOrderId: created.id,
      keyId: config.RAZORPAY_KEY_ID,
    };
  },

  async verifyPayment(order, input) {
    const parsed = verifyInputSchema.safeParse(input);
    if (!parsed.success) {
      return { ok: false, reason: 'Missing Razorpay payment verification fields' };
    }

    const { razorpay_order_id, razorpay_payment_id, razorpay_signature } = parsed.data;
    if (order.providerOrderId && razorpay_order_id !== order.providerOrderId) {
      return { ok: false, reason: 'Razorpay order ID mismatch' };
    }

    const valid = verifyRazorpayPaymentSignature({
      orderId: razorpay_order_id,
      paymentId: razorpay_payment_id,
      signature: razorpay_signature,
      secret: config.RAZORPAY_KEY_SECRET,
    });

    if (!valid) {
      return { ok: false, reason: 'Invalid Razorpay signature' };
    }

    return {
      ok: true,
      providerPaymentId: razorpay_payment_id,
    };
  },
};

import { randomUUID } from 'node:crypto';
import { z } from 'zod';
import type { PaymentProvider } from './provider';

const verifyInputSchema = z.object({
  outcome: z.enum(['success', 'failure']),
});

export const mockProvider: PaymentProvider = {
  name: 'mock',

  async createOrder(order) {
    return {
      providerOrderId: `mock_${order.id}`,
    };
  },

  async verifyPayment(_order, input) {
    const parsed = verifyInputSchema.safeParse(input);
    if (!parsed.success) {
      return { ok: false, reason: 'Invalid mock payment payload' };
    }
    if (parsed.data.outcome === 'failure') {
      return { ok: false, reason: 'Payment declined by mock provider' };
    }
    return {
      ok: true,
      providerPaymentId: `mock_pay_${randomUUID()}`,
    };
  },
};

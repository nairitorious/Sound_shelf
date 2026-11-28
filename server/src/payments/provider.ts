export interface PaymentProvider {
  name: 'mock' | 'razorpay';
  createOrder(order: {
    id: string;
    amountPaise: number;
    currency: string;
  }): Promise<{ providerOrderId: string; keyId?: string }>;
  verifyPayment(
    order: { id: string; providerOrderId: string },
    input: unknown,
  ): Promise<{ ok: true; providerPaymentId: string } | { ok: false; reason: string }>;
}

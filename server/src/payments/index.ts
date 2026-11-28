import { config } from '../config';
import { mockProvider } from './mock';
import type { PaymentProvider } from './provider';

export function getProvider(): PaymentProvider {
  if (config.PAYMENT_PROVIDER === 'mock') {
    return mockProvider;
  }
  throw new Error('Razorpay payment provider is not configured yet');
}

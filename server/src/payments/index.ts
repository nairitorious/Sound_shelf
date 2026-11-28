import { config } from '../config';
import { mockProvider } from './mock';
import type { PaymentProvider } from './provider';
import { razorpayProvider } from './razorpay';

export function getProvider(): PaymentProvider {
  if (config.PAYMENT_PROVIDER === 'razorpay') {
    return razorpayProvider;
  }
  return mockProvider;
}

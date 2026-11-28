import express from 'express';
import request from 'supertest';
import { beforeEach, describe, expect, it } from 'vitest';
import { errorHandler } from '../src/middleware/error';
import {
  computeHmacHex,
  verifyRazorpayPaymentSignature,
} from '../src/payments/razorpay';
import { prisma } from '../src/prisma';
import { createRazorpayWebhookHandler } from '../src/routes/webhooks';
import { createCatalogFixture, createUser, resetDb } from './helpers';

describe('Razorpay signature and webhook handling', () => {
  const secret = 'rzp_test_webhook_secret_12345';

  beforeEach(async () => {
    await resetDb();
  });

  it('computes and verifies deterministic HMAC-SHA256 payment signatures', () => {
    const orderId = 'order_Test123';
    const paymentId = 'pay_Test456';
    const expectedSig = computeHmacHex(secret, `${orderId}|${paymentId}`);

    expect(expectedSig).toMatch(/^[a-f0-9]{64}$/);
    expect(
      verifyRazorpayPaymentSignature({
        orderId,
        paymentId,
        signature: expectedSig,
        secret,
      }),
    ).toBe(true);

    expect(
      verifyRazorpayPaymentSignature({
        orderId,
        paymentId,
        signature: expectedSig.slice(0, -1) + (expectedSig.endsWith('0') ? '1' : '0'),
        secret,
      }),
    ).toBe(false);
  });

  it('rejects bad webhook signature (400) and marks PENDING order PAID idempotently on valid webhook', async () => {
    const { tracks } = await createCatalogFixture();
    const { user } = await createUser({ email: 'rzp-buyer@example.com' });

    const order = await prisma.order.create({
      data: {
        userId: user.id,
        status: 'PENDING',
        totalPaise: tracks[0].pricePaise,
        provider: 'razorpay',
        providerOrderId: 'order_RzpPending1',
        items: {
          create: [
            {
              itemType: 'TRACK',
              itemId: tracks[0].id,
              title: tracks[0].title,
              artistName: 'Neon Harbor',
              pricePaise: tracks[0].pricePaise,
            },
          ],
        },
      },
    });

    const app = express();
    app.post(
      '/api/v1/webhooks/razorpay',
      express.raw({ type: 'application/json' }),
      createRazorpayWebhookHandler(secret),
    );
    app.use(errorHandler);

    const payload = JSON.stringify({
      event: 'order.paid',
      payload: {
        order: { entity: { id: 'order_RzpPending1' } },
        payment: { entity: { id: 'pay_Rzp999', order_id: 'order_RzpPending1' } },
      },
    });

    const badRes = await request(app)
      .post('/api/v1/webhooks/razorpay')
      .set('Content-Type', 'application/json')
      .set('x-razorpay-signature', 'bad-signature')
      .send(payload);
    expect(badRes.status).toBe(400);

    const sig = computeHmacHex(secret, payload);

    const ok1 = await request(app)
      .post('/api/v1/webhooks/razorpay')
      .set('Content-Type', 'application/json')
      .set('x-razorpay-signature', sig)
      .send(payload);
    expect(ok1.status).toBe(200);

    const after1 = await prisma.order.findUniqueOrThrow({ where: { id: order.id } });
    expect(after1.status).toBe('PAID');
    expect(after1.providerPaymentId).toBe('pay_Rzp999');
    expect(after1.paidAt).toBeTruthy();
    expect(await prisma.libraryItem.count({ where: { userId: user.id } })).toBe(1);

    // Second delivery changes nothing
    const ok2 = await request(app)
      .post('/api/v1/webhooks/razorpay')
      .set('Content-Type', 'application/json')
      .set('x-razorpay-signature', sig)
      .send(payload);
    expect(ok2.status).toBe(200);

    const after2 = await prisma.order.findUniqueOrThrow({ where: { id: order.id } });
    expect(after2.paidAt?.toISOString()).toBe(after1.paidAt?.toISOString());
    expect(await prisma.libraryItem.count({ where: { userId: user.id } })).toBe(1);
  });
});

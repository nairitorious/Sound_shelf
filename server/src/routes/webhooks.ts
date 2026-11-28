import type { RequestHandler } from 'express';
import { AppError, asyncHandler } from '../errors';
import { verifyRazorpayWebhookSignature } from '../payments/razorpay';
import { prisma } from '../prisma';
import { markOrderPaid } from '../services/orders';

interface RazorpayWebhookPayload {
  event?: string;
  payload?: {
    order?: { entity?: { id?: string } };
    payment?: { entity?: { id?: string; order_id?: string } };
  };
}

export function createRazorpayWebhookHandler(webhookSecret: string): RequestHandler {
  return asyncHandler(async (req, res) => {
    const signature = req.header('x-razorpay-signature');
    const rawBody = req.body;

    if (!signature || !Buffer.isBuffer(rawBody)) {
      throw new AppError(400, 'VALIDATION_ERROR', 'Missing webhook signature or raw body');
    }

    const valid = verifyRazorpayWebhookSignature({
      rawBody,
      signature,
      secret: webhookSecret,
    });

    if (!valid) {
      throw new AppError(400, 'VALIDATION_ERROR', 'Invalid webhook signature');
    }

    let parsed: RazorpayWebhookPayload;
    try {
      parsed = JSON.parse(rawBody.toString('utf8')) as RazorpayWebhookPayload;
    } catch {
      throw new AppError(400, 'VALIDATION_ERROR', 'Malformed webhook JSON');
    }

    const event = parsed.event;
    if (event === 'order.paid' || event === 'payment.captured') {
      const providerOrderId =
        parsed.payload?.order?.entity?.id ?? parsed.payload?.payment?.entity?.order_id;
      const providerPaymentId =
        parsed.payload?.payment?.entity?.id ?? `rzp_wh_${providerOrderId ?? 'unknown'}`;

      if (providerOrderId) {
        const order = await prisma.order.findUnique({
          where: { providerOrderId },
          select: { id: true },
        });
        if (order) {
          await markOrderPaid(order.id, providerPaymentId);
        }
      }
    }

    res.status(200).json({ received: true });
  });
}

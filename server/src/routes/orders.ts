import { Router } from 'express';
import { z } from 'zod';
import { toOrderDTO } from '../dto';
import { AppError, asyncHandler } from '../errors';
import { requireAuth } from '../middleware/auth';
import { validate } from '../middleware/validate';
import { prisma } from '../prisma';
import { createOrderFromCart, verifyOrderPayment } from '../services/orders';

export const ordersRouter = Router();

const idParamsSchema = z.object({
  id: z.string().uuid('Invalid order id'),
});

const listOrdersQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(50).default(20),
});

const verifyBodySchema = z.record(z.unknown()).default({});

ordersRouter.post(
  '/orders',
  requireAuth,
  validate({ body: z.record(z.unknown()).optional() }),
  asyncHandler(async (req, res) => {
    const result = await createOrderFromCart(req.user!.id);
    res.status(201).json(result);
  }),
);

ordersRouter.post(
  '/orders/:id/verify',
  requireAuth,
  validate({ params: idParamsSchema, body: verifyBodySchema }),
  asyncHandler(async (req, res) => {
    const { id } = req.params as z.infer<typeof idParamsSchema>;
    const order = await verifyOrderPayment(req.user!.id, id, req.body);
    res.json({ order });
  }),
);

ordersRouter.get(
  '/orders',
  requireAuth,
  validate({ query: listOrdersQuerySchema }),
  asyncHandler(async (req, res) => {
    const { page, limit } = req.query as unknown as z.infer<typeof listOrdersQuerySchema>;
    const userId = req.user!.id;

    const [rows, total] = await Promise.all([
      prisma.order.findMany({
        where: { userId },
        orderBy: { createdAt: 'desc' },
        skip: (page - 1) * limit,
        take: limit,
        include: { items: true },
      }),
      prisma.order.count({ where: { userId } }),
    ]);

    res.json({
      items: rows.map(toOrderDTO),
      page,
      limit,
      total,
    });
  }),
);

ordersRouter.get(
  '/orders/:id',
  requireAuth,
  validate({ params: idParamsSchema }),
  asyncHandler(async (req, res) => {
    const { id } = req.params as z.infer<typeof idParamsSchema>;
    const order = await prisma.order.findUnique({
      where: { id },
      include: { items: true },
    });

    if (!order || order.userId !== req.user!.id) {
      throw new AppError(404, 'NOT_FOUND', 'Order not found');
    }

    res.json(toOrderDTO(order));
  }),
);

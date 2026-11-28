import { Router } from 'express';
import { z } from 'zod';
import { AppError, asyncHandler } from '../errors';
import { requireAuth } from '../middleware/auth';
import { validate } from '../middleware/validate';
import { prisma } from '../prisma';
import {
  addItemToUserCart,
  getOrCreateCart,
  getUserCartDTO,
  isItemOwnedByUser,
  resolveCartItems,
} from '../services/cart';

export const cartRouter = Router();

const cartRefSchema = z.object({
  itemType: z.enum(['TRACK', 'ALBUM']),
  itemId: z.string().uuid('Invalid itemId'),
});

const resolveBodySchema = z.object({
  items: z.array(cartRefSchema).max(50, 'Maximum 50 items allowed'),
});

const idParamsSchema = z.object({
  id: z.string().uuid('Invalid id format'),
});

cartRouter.post(
  '/cart/resolve',
  validate({ body: resolveBodySchema }),
  asyncHandler(async (req, res) => {
    const { items } = req.body as z.infer<typeof resolveBodySchema>;
    const { cart } = await resolveCartItems(items);
    res.json(cart);
  }),
);

cartRouter.get(
  '/cart',
  requireAuth,
  asyncHandler(async (req, res) => {
    const cart = await getUserCartDTO(req.user!.id);
    res.json(cart);
  }),
);

cartRouter.post(
  '/cart/items',
  requireAuth,
  validate({ body: cartRefSchema }),
  asyncHandler(async (req, res) => {
    const userId = req.user!.id;
    const { itemType, itemId } = req.body as z.infer<typeof cartRefSchema>;

    const { exists, owned } = await isItemOwnedByUser(userId, itemType, itemId);
    if (!exists) {
      throw new AppError(404, 'NOT_FOUND', `${itemType.toLowerCase()} not found`);
    }
    if (owned) {
      throw new AppError(409, 'ALREADY_OWNED', 'You already own this item');
    }

    const cart = await getOrCreateCart(userId);
    await addItemToUserCart(cart.id, itemType, itemId);
    const updated = await getUserCartDTO(userId);
    res.json(updated);
  }),
);

cartRouter.delete(
  '/cart/items/:id',
  requireAuth,
  validate({ params: idParamsSchema }),
  asyncHandler(async (req, res) => {
    const userId = req.user!.id;
    const { id } = req.params as z.infer<typeof idParamsSchema>;
    const cart = await getOrCreateCart(userId);

    const deleted = await prisma.cartItem.deleteMany({
      where: { id, cartId: cart.id },
    });

    if (deleted.count === 0) {
      throw new AppError(404, 'NOT_FOUND', 'Cart item not found');
    }

    const updated = await getUserCartDTO(userId);
    res.json(updated);
  }),
);

cartRouter.post(
  '/cart/merge',
  requireAuth,
  validate({ body: resolveBodySchema }),
  asyncHandler(async (req, res) => {
    const userId = req.user!.id;
    const { items } = req.body as z.infer<typeof resolveBodySchema>;
    const cart = await getOrCreateCart(userId);

    for (const item of items) {
      const { exists, owned } = await isItemOwnedByUser(userId, item.itemType, item.itemId);
      if (!exists || owned) continue;
      await addItemToUserCart(cart.id, item.itemType, item.itemId);
    }

    const updated = await getUserCartDTO(userId);
    res.json(updated);
  }),
);

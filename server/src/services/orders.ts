import { type OrderDTO, toOrderDTO } from '../dto';
import { AppError } from '../errors';
import { getProvider } from '../payments';
import { prisma } from '../prisma';
import { getOrCreateCart, resolveCartItems } from './cart';

export async function createOrderFromCart(userId: string) {
  const cart = await getOrCreateCart(userId);
  const cartRows = await prisma.cartItem.findMany({
    where: { cartId: cart.id },
    orderBy: { createdAt: 'asc' },
  });

  if (cartRows.length === 0) {
    throw new AppError(400, 'VALIDATION_ERROR', 'Your cart is empty');
  }

  const { cart: resolved, staleIds } = await resolveCartItems(
    cartRows.map((r) => ({ id: r.id, itemType: r.itemType, itemId: r.itemId })),
    userId,
  );

  if (staleIds.length > 0) {
    await prisma.cartItem.deleteMany({
      where: { id: { in: staleIds }, cartId: cart.id },
    });
    throw new AppError(
      409,
      'CART_CHANGED',
      'Your cart changed because some items are already owned or unavailable',
    );
  }

  if (resolved.items.length === 0) {
    throw new AppError(400, 'VALIDATION_ERROR', 'Your cart is empty');
  }

  const provider = getProvider();
  const created = await prisma.order.create({
    data: {
      userId,
      status: 'PENDING',
      totalPaise: resolved.totalPaise,
      currency: 'INR',
      provider: provider.name,
      items: {
        create: resolved.items.map((item) => ({
          itemType: item.itemType,
          itemId: item.itemId,
          title: item.title,
          artistName: item.artistName,
          pricePaise: item.pricePaise,
        })),
      },
    },
    include: { items: true },
  });

  const paymentOrder = await provider.createOrder({
    id: created.id,
    amountPaise: created.totalPaise,
    currency: created.currency,
  });

  const updated = await prisma.order.update({
    where: { id: created.id },
    data: { providerOrderId: paymentOrder.providerOrderId },
    include: { items: true },
  });

  return {
    order: toOrderDTO(updated),
    payment: {
      provider: provider.name,
      providerOrderId: paymentOrder.providerOrderId,
      amountPaise: updated.totalPaise,
      currency: updated.currency,
      ...(paymentOrder.keyId ? { keyId: paymentOrder.keyId } : {}),
    },
  };
}

export async function markOrderPaid(orderId: string, providerPaymentId: string) {
  return prisma.$transaction(async (tx) => {
    const updated = await tx.order.updateMany({
      where: { id: orderId, status: 'PENDING' },
      data: {
        status: 'PAID',
        paidAt: new Date(),
        providerPaymentId,
      },
    });

    const order = await tx.order.findUniqueOrThrow({
      where: { id: orderId },
      include: { items: true },
    });

    if (updated.count === 0) {
      return order;
    }

    const albumIds = order.items
      .filter((item) => item.itemType === 'ALBUM')
      .map((item) => item.itemId);

    const albumTracks =
      albumIds.length > 0
        ? await tx.track.findMany({
            where: { albumId: { in: albumIds } },
            select: { id: true },
          })
        : [];

    const trackIds = Array.from(
      new Set([
        ...order.items
          .filter((item) => item.itemType === 'TRACK')
          .map((item) => item.itemId),
        ...albumTracks.map((t) => t.id),
      ]),
    );

    if (trackIds.length > 0) {
      await tx.libraryItem.createMany({
        data: trackIds.map((trackId) => ({
          userId: order.userId,
          trackId,
          orderId: order.id,
        })),
        skipDuplicates: true,
      });
    }

    if (order.items.length > 0) {
      await tx.cartItem.deleteMany({
        where: {
          cart: { userId: order.userId },
          OR: order.items.map((item) => ({
            itemType: item.itemType,
            itemId: item.itemId,
          })),
        },
      });
    }

    return order;
  });
}

export async function verifyOrderPayment(
  userId: string,
  orderId: string,
  input: unknown,
): Promise<OrderDTO> {
  const order = await prisma.order.findUnique({
    where: { id: orderId },
    include: { items: true },
  });

  if (!order || order.userId !== userId) {
    throw new AppError(404, 'NOT_FOUND', 'Order not found');
  }

  if (order.status === 'PAID') {
    return toOrderDTO(order);
  }

  if (order.status === 'FAILED') {
    throw new AppError(409, 'ORDER_NOT_PENDING', 'Order is already marked failed');
  }

  const provider = getProvider();
  const result = await provider.verifyPayment(
    { id: order.id, providerOrderId: order.providerOrderId ?? '' },
    input,
  );

  if (!result.ok) {
    await prisma.order.updateMany({
      where: { id: order.id, status: 'PENDING' },
      data: { status: 'FAILED' },
    });
    throw new AppError(402, 'PAYMENT_FAILED', result.reason);
  }

  const paidOrder = await markOrderPaid(order.id, result.providerPaymentId);
  return toOrderDTO(paidOrder);
}

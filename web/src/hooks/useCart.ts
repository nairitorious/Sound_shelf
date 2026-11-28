import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ApiError, apiFetch } from '../lib/api';
import type { CartDTO, CartItemDTO } from '../lib/types';
import { useCartStore } from '../store/cart';
import { useToast } from '../store/toast';
import { useMe } from './useAuth';

export function useCart() {
  const { data: user, isLoading: authLoading } = useMe();
  const guestItems = useCartStore((s) => s.guestItems);
  const addGuestItem = useCartStore((s) => s.addGuestItem);
  const removeGuestItem = useCartStore((s) => s.removeGuestItem);
  const openDrawer = useCartStore((s) => s.openDrawer);
  const pushToast = useToast((s) => s.push);
  const qc = useQueryClient();

  const userCartQuery = useQuery({
    queryKey: ['cart', 'user', user?.id],
    enabled: Boolean(user),
    queryFn: () => apiFetch<CartDTO>('/cart'),
  });

  const guestCartQuery = useQuery({
    queryKey: ['cart', 'guest', guestItems],
    enabled: !authLoading && !user,
    queryFn: async () => {
      if (guestItems.length === 0) {
        return { items: [], totalPaise: 0, itemCount: 0 } satisfies CartDTO;
      }
      return apiFetch<CartDTO>('/cart/resolve', {
        method: 'POST',
        body: JSON.stringify({ items: guestItems }),
      });
    },
  });

  const addMutation = useMutation({
    mutationFn: async (input: { itemType: 'TRACK' | 'ALBUM'; itemId: string }) => {
      if (user) {
        return apiFetch<CartDTO>('/cart/items', {
          method: 'POST',
          body: JSON.stringify(input),
        });
      }
      addGuestItem(input.itemType, input.itemId);
      const next = useCartStore.getState().guestItems;
      return apiFetch<CartDTO>('/cart/resolve', {
        method: 'POST',
        body: JSON.stringify({ items: next }),
      });
    },
    onSuccess: (data) => {
      if (user) {
        qc.setQueryData(['cart', 'user', user.id], data);
      }
      pushToast('Added to cart', 'success');
      openDrawer();
    },
    onError: (err) => {
      if (err instanceof ApiError) {
        pushToast(err.message, 'error');
      } else {
        pushToast('Could not add item to cart', 'error');
      }
    },
  });

  const removeMutation = useMutation({
    mutationFn: async (item: CartItemDTO) => {
      if (user) {
        return apiFetch<CartDTO>(`/cart/items/${item.id}`, {
          method: 'DELETE',
        });
      }
      removeGuestItem(item.itemType, item.itemId);
      const next = useCartStore.getState().guestItems;
      if (next.length === 0) {
        return { items: [], totalPaise: 0, itemCount: 0 } satisfies CartDTO;
      }
      return apiFetch<CartDTO>('/cart/resolve', {
        method: 'POST',
        body: JSON.stringify({ items: next }),
      });
    },
    onSuccess: (data) => {
      if (user) {
        qc.setQueryData(['cart', 'user', user.id], data);
      }
      pushToast('Removed from cart', 'info');
    },
  });

  const cart: CartDTO = (user ? userCartQuery.data : guestCartQuery.data) ?? {
    items: [],
    totalPaise: 0,
    itemCount: 0,
  };

  const isInCart = (itemType: 'TRACK' | 'ALBUM', itemId: string) =>
    cart.items.some((i) => i.itemType === itemType && i.itemId === itemId);

  return {
    cart,
    isLoading: authLoading || (user ? userCartQuery.isLoading : guestCartQuery.isLoading),
    isError: user ? userCartQuery.isError : guestCartQuery.isError,
    refetch: user ? userCartQuery.refetch : guestCartQuery.refetch,
    addItem: (itemType: 'TRACK' | 'ALBUM', itemId: string) =>
      addMutation.mutate({ itemType, itemId }),
    removeItem: (item: CartItemDTO) => removeMutation.mutate(item),
    isAdding: addMutation.isPending,
    isRemoving: removeMutation.isPending,
    isInCart,
  };
}

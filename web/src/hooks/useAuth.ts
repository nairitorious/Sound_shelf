import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ApiError, apiFetch } from '../lib/api';
import type { CartDTO, UserDTO } from '../lib/types';
import { useCartStore } from '../store/cart';

export function useMe() {
  return useQuery({
    queryKey: ['me'],
    queryFn: async () => {
      try {
        const res = await apiFetch<{ user: UserDTO }>('/auth/me');
        return res.user;
      } catch (err) {
        if (err instanceof ApiError && err.status === 401) {
          return null;
        }
        throw err;
      }
    },
    retry: false,
  });
}

async function mergeGuestCartAfterAuth(qc: ReturnType<typeof useQueryClient>) {
  const { guestItems, clearGuestCart } = useCartStore.getState();
  if (guestItems.length > 0) {
    try {
      const merged = await apiFetch<CartDTO>('/cart/merge', {
        method: 'POST',
        body: JSON.stringify({ items: guestItems }),
      });
      clearGuestCart();
      qc.setQueryData(['cart', 'user'], merged);
    } catch {
      // keep guest items if merge failed unexpectedly
    }
  }
  await qc.invalidateQueries({ queryKey: ['cart'] });
  await qc.invalidateQueries({ queryKey: ['albums'] });
  await qc.invalidateQueries({ queryKey: ['album'] });
  await qc.invalidateQueries({ queryKey: ['tracks'] });
  await qc.invalidateQueries({ queryKey: ['track'] });
  await qc.invalidateQueries({ queryKey: ['search'] });
}

export function useLogin() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (input: { email: string; password: string }) => {
      const data = await apiFetch<{ user: UserDTO }>('/auth/login', {
        method: 'POST',
        body: JSON.stringify(input),
      });
      qc.setQueryData(['me'], data.user);
      await mergeGuestCartAfterAuth(qc);
      return data;
    },
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['me'] });
    },
  });
}

export function useSignup() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (input: { email: string; password: string; name: string }) => {
      const data = await apiFetch<{ user: UserDTO }>('/auth/signup', {
        method: 'POST',
        body: JSON.stringify(input),
      });
      qc.setQueryData(['me'], data.user);
      await mergeGuestCartAfterAuth(qc);
      return data;
    },
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['me'] });
    },
  });
}

export function useLogout() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: () =>
      apiFetch<void>('/auth/logout', {
        method: 'POST',
      }),
    onSuccess: () => {
      qc.setQueryData(['me'], null);
      qc.removeQueries({ queryKey: ['cart'] });
      qc.removeQueries({ queryKey: ['library'] });
      qc.removeQueries({ queryKey: ['orders'] });
      qc.removeQueries({ queryKey: ['wishlist'] });
      void qc.invalidateQueries({ queryKey: ['me'] });
      void qc.invalidateQueries({ queryKey: ['albums'] });
      void qc.invalidateQueries({ queryKey: ['album'] });
      void qc.invalidateQueries({ queryKey: ['tracks'] });
      void qc.invalidateQueries({ queryKey: ['track'] });
      void qc.invalidateQueries({ queryKey: ['search'] });
    },
  });
}

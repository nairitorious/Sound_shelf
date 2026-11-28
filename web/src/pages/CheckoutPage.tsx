import { useMutation, useQueryClient } from '@tanstack/react-query';
import { CreditCard, ShieldCheck, ShoppingBag } from 'lucide-react';
import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { EmptyState } from '../components/states/EmptyState';
import { ErrorState } from '../components/states/ErrorState';
import { Skeleton } from '../components/states/Skeleton';
import { Button } from '../components/ui/Button';
import { PriceTag } from '../components/ui/PriceTag';
import { useCart } from '../hooks/useCart';
import { ApiError, apiFetch } from '../lib/api';
import { formatPaise } from '../lib/format';
import type { CreateOrderResponseDTO, OrderDTO } from '../lib/types';

declare global {
  interface Window {
    Razorpay?: new (opts: {
      key: string;
      order_id: string;
      amount: number;
      currency: string;
      name: string;
      description: string;
      handler: (response: {
        razorpay_order_id: string;
        razorpay_payment_id: string;
        razorpay_signature: string;
      }) => void;
    }) => { open: () => void };
  }
}

function loadRazorpayScript(): Promise<void> {
  if (window.Razorpay) return Promise.resolve();
  return new Promise((resolve, reject) => {
    const script = document.createElement('script');
    script.src = 'https://checkout.razorpay.com/v1/checkout.js';
    script.async = true;
    script.onload = () => resolve();
    script.onerror = () => reject(new Error('Failed to load Razorpay checkout script'));
    document.body.appendChild(script);
  });
}

export function CheckoutPage() {
  const { cart, isLoading, isError, refetch } = useCart();
  const qc = useQueryClient();
  const navigate = useNavigate();

  const [pendingOrder, setPendingOrder] = useState<CreateOrderResponseDTO | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const invalidateCommerceQueries = () => {
    void qc.invalidateQueries({ queryKey: ['cart'] });
    void qc.invalidateQueries({ queryKey: ['orders'] });
    void qc.invalidateQueries({ queryKey: ['library'] });
    void qc.invalidateQueries({ queryKey: ['albums'] });
    void qc.invalidateQueries({ queryKey: ['album'] });
    void qc.invalidateQueries({ queryKey: ['tracks'] });
    void qc.invalidateQueries({ queryKey: ['track'] });
    void qc.invalidateQueries({ queryKey: ['search'] });
  };

  const verifyMutation = useMutation({
    mutationFn: ({ orderId, payload }: { orderId: string; payload: unknown }) =>
      apiFetch<{ order: OrderDTO }>(`/orders/${orderId}/verify`, {
        method: 'POST',
        body: JSON.stringify(payload),
      }),
    onSuccess: (data) => {
      invalidateCommerceQueries();
      navigate(`/order/${data.order.id}/confirmation`, { replace: true });
    },
    onError: (err, vars) => {
      invalidateCommerceQueries();
      if (err instanceof ApiError && err.status === 402) {
        navigate(`/order/${vars.orderId}/confirmation`, {
          replace: true,
          state: { errorMessage: err.message },
        });
        return;
      }
      setErrorMsg(err instanceof ApiError ? err.message : 'Payment verification failed');
    },
  });

  const createOrderMutation = useMutation({
    mutationFn: () =>
      apiFetch<CreateOrderResponseDTO>('/orders', {
        method: 'POST',
        body: JSON.stringify({}),
      }),
    onSuccess: async (data) => {
      setErrorMsg(null);
      if (data.payment.provider === 'razorpay' && data.payment.keyId) {
        try {
          await loadRazorpayScript();
          if (!window.Razorpay) throw new Error('Razorpay unavailable');
          const rzp = new window.Razorpay({
            key: data.payment.keyId,
            order_id: data.payment.providerOrderId,
            amount: data.payment.amountPaise,
            currency: data.payment.currency,
            name: 'Soundshelf',
            description: `Order ${data.order.receiptNumber}`,
            handler: (resp) => {
              verifyMutation.mutate({ orderId: data.order.id, payload: resp });
            },
          });
          rzp.open();
        } catch (err) {
          setErrorMsg(err instanceof Error ? err.message : 'Could not open Razorpay');
        }
        return;
      }
      setPendingOrder(data);
    },
    onError: (err) => {
      if (err instanceof ApiError) {
        setErrorMsg(err.message);
        if (err.code === 'CART_CHANGED') {
          void refetch();
        }
      } else {
        setErrorMsg('Could not create order. Please try again.');
      }
    },
  });

  if (isLoading) {
    return (
      <div className="mx-auto max-w-2xl space-y-4">
        <Skeleton className="h-8 w-40" />
        <Skeleton className="h-48 w-full" />
      </div>
    );
  }

  if (isError) {
    return <ErrorState message="Could not load checkout details." onRetry={() => void refetch()} />;
  }

  if (cart.items.length === 0 && !pendingOrder) {
    return (
      <div className="mx-auto max-w-2xl space-y-4">
        <h1 className="text-2xl font-bold tracking-tight">Checkout</h1>
        <EmptyState
          icon={<ShoppingBag className="h-8 w-8" aria-hidden="true" />}
          title="Your cart is empty"
          description="Add tracks or albums before checking out."
          action={
            <Link
              to="/"
              className="rounded-btn bg-accent px-4 py-2 text-sm font-medium text-accent-fg hover:opacity-90"
            >
              Browse music
            </Link>
          }
        />
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-2xl space-y-6">
      <h1 className="text-2xl font-bold tracking-tight">Checkout</h1>

      {errorMsg && (
        <div
          role="alert"
          className="rounded-card border border-danger/50 bg-danger/10 px-4 py-3 text-sm text-danger"
        >
          {errorMsg}
        </div>
      )}

      <div className="space-y-4 rounded-card border border-border bg-surface p-6">
        <h2 className="text-lg font-bold">Order summary</h2>
        <ul className="divide-y divide-border">
          {(pendingOrder ? pendingOrder.order.items : cart.items).map((item) => (
            <li
              key={`${item.itemType}:${item.itemId}`}
              className="flex items-center justify-between gap-3 py-3 text-sm"
            >
              <div className="min-w-0">
                <p className="truncate font-medium">{item.title}</p>
                <p className="truncate text-xs text-muted">
                  {item.artistName} · {item.itemType === 'ALBUM' ? 'Album' : 'Track'}
                </p>
              </div>
              <PriceTag paise={item.pricePaise} className="shrink-0 font-semibold" />
            </li>
          ))}
        </ul>

        <div className="flex items-center justify-between border-t border-border pt-4 text-lg font-bold">
          <span>Total</span>
          <PriceTag paise={pendingOrder ? pendingOrder.order.totalPaise : cart.totalPaise} />
        </div>

        {!pendingOrder ? (
          <Button
            className="w-full"
            loading={createOrderMutation.isPending}
            onClick={() => createOrderMutation.mutate()}
          >
            <ShieldCheck className="h-4 w-4" aria-hidden="true" />
            Pay now
          </Button>
        ) : (
          <div className="space-y-4 rounded-card border border-accent/40 bg-bg p-5">
            <div className="flex items-center gap-2 text-sm font-semibold">
              <CreditCard className="h-4 w-4 text-accent" aria-hidden="true" />
              <span>Test payment provider ({pendingOrder.order.receiptNumber})</span>
            </div>
            <p className="text-xs text-muted">
              Prototype checkout only — choose an outcome below to test payment handling.
            </p>
            <div className="flex flex-col gap-2 sm:flex-row">
              <Button
                className="flex-1"
                loading={verifyMutation.isPending}
                onClick={() =>
                  verifyMutation.mutate({
                    orderId: pendingOrder.order.id,
                    payload: { outcome: 'success' },
                  })
                }
              >
                Pay {formatPaise(pendingOrder.order.totalPaise)} (test)
              </Button>
              <Button
                variant="danger"
                className="flex-1"
                loading={verifyMutation.isPending}
                onClick={() =>
                  verifyMutation.mutate({
                    orderId: pendingOrder.order.id,
                    payload: { outcome: 'failure' },
                  })
                }
              >
                Simulate failed payment
              </Button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

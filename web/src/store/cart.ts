import { create } from 'zustand';

export interface GuestCartRef {
  itemType: 'TRACK' | 'ALBUM';
  itemId: string;
}

const STORAGE_KEY = 'soundshelf-guest-cart';

function readGuestCart(): GuestCartRef[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (item): item is GuestCartRef =>
        typeof item === 'object' &&
        item !== null &&
        (item.itemType === 'TRACK' || item.itemType === 'ALBUM') &&
        typeof item.itemId === 'string',
    );
  } catch {
    return [];
  }
}

function writeGuestCart(items: GuestCartRef[]): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(items));
  } catch {
    // ignore storage errors
  }
}

interface CartUiState {
  guestItems: GuestCartRef[];
  drawerOpen: boolean;
  openDrawer: () => void;
  closeDrawer: () => void;
  addGuestItem: (itemType: 'TRACK' | 'ALBUM', itemId: string) => void;
  removeGuestItem: (itemType: 'TRACK' | 'ALBUM', itemId: string) => void;
  clearGuestCart: () => void;
}

export const useCartStore = create<CartUiState>((set, get) => ({
  guestItems: readGuestCart(),
  drawerOpen: false,
  openDrawer: () => set({ drawerOpen: true }),
  closeDrawer: () => set({ drawerOpen: false }),
  addGuestItem: (itemType, itemId) => {
    const existing = get().guestItems;
    if (existing.some((i) => i.itemType === itemType && i.itemId === itemId)) {
      return;
    }
    const next = [...existing, { itemType, itemId }];
    writeGuestCart(next);
    set({ guestItems: next });
  },
  removeGuestItem: (itemType, itemId) => {
    const next = get().guestItems.filter(
      (i) => !(i.itemType === itemType && i.itemId === itemId),
    );
    writeGuestCart(next);
    set({ guestItems: next });
  },
  clearGuestCart: () => {
    writeGuestCart([]);
    set({ guestItems: [] });
  },
}));

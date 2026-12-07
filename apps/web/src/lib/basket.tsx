'use client';

import React, { createContext, useContext, useEffect, useMemo, useState } from 'react';

export interface BasketItem {
  type: 'service' | 'package';
  id: string;
  slug: string;
  name: string;
  price: number;
  compareAtPrice?: number | null;
  subtitle?: string | null;
}

interface BasketContextValue {
  items: BasketItem[];
  drawerOpen: boolean;
  setDrawerOpen: (open: boolean) => void;
  addItem: (item: BasketItem) => void;
  removeItem: (type: 'service' | 'package', id: string) => void;
  toggleItem: (item: BasketItem) => void;
  hasItem: (type: 'service' | 'package', id: string) => boolean;
  clearBasket: () => void;
  subtotal: number;
}

const BasketContext = createContext<BasketContextValue | null>(null);
const STORAGE_KEY = 'laboncall_basket_v1';

export function BasketProvider({ children }: { children: React.ReactNode }) {
  const [items, setItems] = useState<BasketItem[]>([]);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [hydrated, setHydrated] = useState(false);

  useEffect(() => {
    try {
      const raw = window.localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as BasketItem[];
        if (Array.isArray(parsed)) setItems(parsed);
      }
    } catch {
      // Ignore storage failures
    }
    setHydrated(true);
  }, []);

  useEffect(() => {
    if (!hydrated) return;
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(items));
    } catch {
      // Ignore storage failures
    }
  }, [items, hydrated]);

  const value = useMemo<BasketContextValue>(() => {
    const hasItem = (type: 'service' | 'package', id: string) =>
      items.some((i) => i.type === type && i.id === id);

    const addItem = (item: BasketItem) => {
      setItems((prev) => (prev.some((i) => i.type === item.type && i.id === item.id) ? prev : [...prev, item]));
    };

    const removeItem = (type: 'service' | 'package', id: string) => {
      setItems((prev) => prev.filter((i) => !(i.type === type && i.id === id)));
    };

    const toggleItem = (item: BasketItem) => {
      setItems((prev) => {
        const exists = prev.some((i) => i.type === item.type && i.id === item.id);
        return exists
          ? prev.filter((i) => !(i.type === item.type && i.id === item.id))
          : [...prev, item];
      });
    };

    const clearBasket = () => setItems([]);
    const subtotal = items.reduce((acc, item) => acc + item.price, 0);

    return {
      items,
      drawerOpen,
      setDrawerOpen,
      addItem,
      removeItem,
      toggleItem,
      hasItem,
      clearBasket,
      subtotal,
    };
  }, [items, drawerOpen]);

  return <BasketContext.Provider value={value}>{children}</BasketContext.Provider>;
}

export function useBasket(): BasketContextValue {
  const ctx = useContext(BasketContext);
  if (!ctx) throw new Error('useBasket must be used within BasketProvider');
  return ctx;
}

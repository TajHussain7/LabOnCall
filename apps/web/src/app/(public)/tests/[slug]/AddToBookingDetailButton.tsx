'use client';

import React from 'react';
import { useRouter } from 'next/navigation';
import { useBasket, type BasketItem } from '@/lib/basket';

export function AddToBookingDetailButton({ item }: { item: BasketItem }) {
  const router = useRouter();
  const { addItem, hasItem } = useBasket();
  const added = hasItem(item.type, item.id);

  function handleContinue() {
    if (!added) addItem(item);
    router.push('/book');
  }

  return (
    <button
      type="button"
      onClick={handleContinue}
      className="w-full inline-flex items-center justify-center gap-sm min-h-[48px] px-xl py-md rounded-pill bg-accent text-on-accent font-body font-semibold text-body-md hover:bg-accent-dark active:scale-[0.98] transition-colors duration-fast"
    >
      <span>{added ? 'Added · Continue to booking' : 'Add to booking & continue'}</span>
    </button>
  );
}

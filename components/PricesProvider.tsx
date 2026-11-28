'use client';

// Live, browser-safe prices for the menu builder. Filled by the server page
// (app/[lang]/page.tsx → getPrices() → toPublicPrices()), so it only carries
// the public subset. Client code may only `import type` from lib/price-config:
// importing its default price VALUE would ship the private fields too.

import { createContext, useCallback, useContext, type ReactNode } from 'react';
import type { PublicPrices } from '@/lib/price-config';
import { fillPriceText } from '@/utils/translations';
import { useLanguage } from './LanguageProvider';

const PricesContext = createContext<PublicPrices | null>(null);

export function PricesProvider({ prices, children }: { prices: PublicPrices; children: ReactNode }) {
  return <PricesContext.Provider value={prices}>{children}</PricesContext.Provider>;
}

/** The live public prices. Builder components only (inside MenuBuilder's provider). */
export function usePrices(): PublicPrices {
  const prices = useContext(PricesContext);
  if (!prices) throw new Error('usePrices must be used within PricesProvider');
  return prices;
}

/** `t()` that also fills the {price} placeholders (deposit, VAT, transport, extras). */
export function usePriceText() {
  const { t, lang } = useLanguage();
  const prices = usePrices();
  return useCallback(
    (path: string, extra?: Record<string, string | number>) => fillPriceText(t(path), lang, prices, extra),
    [t, lang, prices]
  );
}

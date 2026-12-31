'use client';

import { memo, useEffect, useRef, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { MapPin, Search, X, Loader2 } from 'lucide-react';
import { useLanguage } from './LanguageProvider';
import { searchPlaces, resolvePlace, Prediction, PlaceResult, BASE_COORD } from '@/lib/geocode';
import { getTransportCost, formatEuro } from '@/lib/pricing';
import { usePrices } from './PricesProvider';
import { PARTNER_VENUES } from '@/lib/venues';
import { FlowBox, FlowMark, flow } from './flow/FlowKit';

/** Build a PlaceResult for a recommended partner venue (no transport cost). */
function partnerToPlace(name: string, city: string): PlaceResult {
  return {
    label: `${name} · ${city}`,
    city,
    lat: BASE_COORD.lat,
    lon: BASE_COORD.lon,
    isAmsterdam: city.toLowerCase() === 'amsterdam',
    distanceKm: 0,
    isPartner: true,
    partnerName: name,
  };
}

interface LocationSelectorProps {
  selectedLocation: PlaceResult | null;
  onLocationChange: (loc: PlaceResult | null) => void;
  unknown: boolean;
  onUnknownChange: (v: boolean) => void;
}

function LocationSelector({ selectedLocation, onLocationChange, unknown, onUnknownChange }: LocationSelectorProps) {
  const { t } = useLanguage();
  const prices = usePrices();

  const [query, setQuery] = useState('');
  const [results, setResults] = useState<Prediction[]>([]);
  const [loading, setLoading] = useState(false);
  const [resolving, setResolving] = useState(false);
  const [open, setOpen] = useState(false);
  const boxRef = useRef<HTMLDivElement>(null);

  // Debounced autocomplete search.
  useEffect(() => {
    if (selectedLocation || unknown) return;
    const q = query.trim();
    if (q.length < 3) {
      setResults([]);
      setLoading(false);
      return;
    }
    const ctrl = new AbortController();
    setLoading(true);
    const id = setTimeout(async () => {
      try {
        const r = await searchPlaces(q, ctrl.signal);
        setResults(r);
        setOpen(true);
      } catch {
        /* aborted or network error */
      } finally {
        setLoading(false);
      }
    }, 300);
    return () => {
      clearTimeout(id);
      ctrl.abort();
    };
  }, [query, selectedLocation, unknown]);

  // Close the dropdown on outside click.
  useEffect(() => {
    const onDoc = (e: MouseEvent) => {
      if (boxRef.current && !boxRef.current.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener('mousedown', onDoc);
    return () => document.removeEventListener('mousedown', onDoc);
  }, []);

  const pick = async (pred: Prediction) => {
    setOpen(false);
    setResolving(true);
    try {
      const loc = await resolvePlace(pred);
      if (loc) onLocationChange(loc);
    } catch {
      /* ignore — user can retry */
    } finally {
      setResolving(false);
      setResults([]);
      setQuery('');
    }
  };

  const clearSelection = () => {
    onLocationChange(null);
    setQuery('');
    setResults([]);
  };

  const transportFor = (loc: PlaceResult) => getTransportCost(loc, prices);

  const address = !unknown && selectedLocation && !selectedLocation.isPartner ? selectedLocation : null;
const searching = (loading && !selectedLocation && !unknown) || resolving;
return (
      <div className="pb-6">
        <div className={unknown ? 'opacity-40' : ''}>
          <div ref={boxRef} className="relative">
            <div className="flex h-[62px] items-center gap-3 border-b border-[#b99b67] transition-colors focus-within:border-[#33231c]">
              <Search aria-hidden="true" className="h-5 w-5 shrink-0 text-[#7d5f31]" strokeWidth={1.75} />
              <input
                type="text"
                aria-label={t('menuBuilder.location.title')}
                value={query}
                disabled={unknown}
                onChange={(e) => {
                  // The field stays visible after a choice; typing starts a new search.
                  if (selectedLocation) onLocationChange(null);
                  setQuery(e.target.value);
                }}
                onFocus={() => results.length && setOpen(true)}
                placeholder={t('menuBuilder.location.placeholder')}
                className="h-full min-w-0 flex-1 bg-transparent text-[16px] lg:text-[19px] text-[#1f1f1f] outline-none placeholder:text-[#6c655b]"
              />
              {searching && <Loader2 aria-hidden="true" className="h-5 w-5 shrink-0 animate-spin text-[#7d5f31]" />}
            </div>

            <AnimatePresence>
              {open && !selectedLocation && !unknown && (results.length > 0 || (!loading && query.trim().length >= 3)) && (
                <motion.ul
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  exit={{ opacity: 0 }}
                  transition={{ duration: 0.15 }}
                  className="absolute inset-x-0 top-full z-30 border-b border-[#b99b67] bg-[#f7f3ec]"
                >
                  {results.map((r, i) => (
                    <li key={`${r.placeId}-${i}`} className="border-b border-[#e2d6c0] last:border-0">
                      <button
                        type="button"
                        onClick={() => pick(r)}
                        className={`flex min-h-[52px] w-full items-center gap-3 py-3 text-left transition-opacity active:opacity-70 ${flow.focus}`}
                      >
                        <MapPin aria-hidden="true" className="h-5 w-5 shrink-0 text-[#7d5f31]" strokeWidth={1.75} />
                        <span className="min-w-0 flex-1 break-words text-[16px] leading-snug text-[#1f1f1f]">{r.label}</span>
                      </button>
                    </li>
                  ))}
                  {results.length === 0 && !loading && (
                    <li className={`py-4 ${flow.meta}`}>{t('menuBuilder.location.noResults')}</li>
                  )}
                </motion.ul>
              )}
            </AnimatePresence>
          </div>

          {/* A searched address: partner venues show their choice in the list below */}
          {address && (
            <div className={`flex items-center gap-3 py-3.5 ${flow.row}`}>
              <div className="min-w-0 flex-1">
                <p className={flow.meta}>{t('menuBuilder.location.selectedLabel')}</p>
                <p className={`mt-0.5 break-words ${flow.name}`}>{address.label}</p>
                <p className={`mt-1 ${flow.meta}`}>
                  {t('menuBuilder.location.transport')}{' '}
                  <span className="text-[#7d5f31]">{formatEuro(transportFor(address))}</span>
                  {!address.isAmsterdam && <span> · ~{address.distanceKm} km</span>}
                </p>
              </div>
              <button
                type="button"
                onClick={clearSelection}
                aria-label="change"
                className={`-mr-3 flex h-12 w-12 shrink-0 items-center justify-center rounded-[4px] text-[#7d5f31] transition-transform active:scale-90 ${flow.focus}`}
              >
                <X className="h-5 w-5" strokeWidth={1.75} />
              </button>
            </div>
          )}

          <p className="pb-0.5 pt-5 text-[15px] text-[#6c655b]">{t('menuBuilder.location.suggestedLabel')}</p>
          {PARTNER_VENUES.map(({ name, city, address: venueAddress }) => {
            const isSelected = !unknown && !!selectedLocation?.isPartner && selectedLocation.partnerName === name;
            return (
              <button
                key={name}
                type="button"
                disabled={unknown}
                aria-pressed={isSelected}
                onClick={() => {
                  setQuery('');
                  setResults([]);
                  onLocationChange(partnerToPlace(name, city));
                }}
                className={`flex w-full items-center gap-4 py-[13px] text-left transition-opacity lg:py-[18px] lg:enabled:hover:opacity-75 enabled:active:opacity-70 ${flow.row} ${flow.focus}`}
              >
                <span className="min-w-0 flex-1">
                  <span className={`block ${flow.name}`}>{name}</span>
                  <span className={`mt-0.5 block ${flow.meta}`}>{venueAddress}</span>
                </span>
                <FlowMark on={isSelected} />
              </button>
            );
          })}
        </div>

        <label className="relative flex min-h-11 cursor-pointer select-none items-start gap-3 py-5">
          <input
            type="checkbox"
            checked={unknown}
            onChange={(e) => {
              onUnknownChange(e.target.checked);
              if (e.target.checked) clearSelection();
            }}
            className="peer sr-only"
          />
          <span className="mt-0.5 rounded-[3px] peer-focus-visible:ring-2 peer-focus-visible:ring-[#9E7F57] peer-focus-visible:ring-offset-2 peer-focus-visible:ring-offset-[#f7f3ec]">
            <FlowBox on={unknown} />
          </span>
          <span className="min-w-0 flex-1">
            <span className="block text-[16px] leading-relaxed text-[#1f1f1f]">{t('menuBuilder.location.unknownCheckbox')}</span>
            <span className={`mt-0.5 block ${flow.meta}`}>{t('menuBuilder.location.unknownHelp')}</span>
          </span>
        </label>

        <div className="border-t border-[#e2d6c0] pt-4">
          <p className="text-[14px] text-[#7d5f31]">{t('menuBuilder.location.noteLabel')}</p>
          <p className={`mt-0.5 ${flow.meta}`}>{t('menuBuilder.location.noteText')}</p>
        </div>
      </div>
    );
}

export default memo(LocationSelector);

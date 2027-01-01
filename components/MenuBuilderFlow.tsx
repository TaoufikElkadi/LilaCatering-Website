'use client';

import { useState, useEffect, useMemo, useCallback, useRef, type CSSProperties, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { motion, AnimatePresence, MotionConfig, animate, useMotionValue, useTransform, useAnimationControls } from 'framer-motion';
import dynamic from 'next/dynamic';
import { X, Copy, Check, ChevronLeft, ChevronRight } from 'lucide-react';
import Image from 'next/image';
import { menuItems, MenuItem, MenuCategory, MenuSubCategory } from '@/data/menuData';
import {
  getTransportCost,
  getDecorationCost,
  withLivePrice,
  formatEuro,
  type TableExtraId,
  type TeaShowId,
} from '@/lib/pricing';
import type { PublicPrices } from '@/lib/price-config';
import type { PlaceResult } from '@/lib/geocode';
import MenuCard, { menuCardSizes } from './MenuCard';
import EventTypeSelector, { EventType } from './EventTypeSelector';
import GuestCountSelector, { WOMEN_COLOR, MEN_COLOR } from './GuestCountSelector';
import LocationSelector from './LocationSelector';
import ServiceSelector from './ExtrasSelector';
import DecorationSelector, {
  DECORATION_SIZES,
  DecorationCollectionId,
  DecorationSelection,
  decorationPriceLabel,
  isDecorationComplete,
} from './DecorationSelector';
import { PricesProvider } from './PricesProvider';
import DatePickerSelector from './DatePickerSelector';
import EventTimeSelector from './EventTimeSelector';
import { useLanguage } from './LanguageProvider';
import { fillPriceText, formatPriceText } from '@/utils/translate';
import { StarSeal as DecorStar, RollingNumber } from './MenuDecor';
import { getLenis } from '@/lib/lenis';
import { DECORATION_IDS, decorationImages } from '@/lib/decoration';
import { preloadImages } from '@/lib/preload-images';
import { clearAll, readDraft, readPayment, saveDraft, savePayment } from '@/lib/builder-draft';
import type { PaymentInfo } from './BookingActions';
import { FlowHero, FlowMark, FLOW_EVENT_IMAGES, FLOW_HERO_SIZES, flow as flowUi } from './flow/FlowKit';

// Only the final review step needs the booking/payment UI — keep it out of the
// initial bundle.
const BookingActions = dynamic(() => import('./BookingActions'), { ssr: false });
const ReservationStatus = dynamic(() => import('./BookingActions').then((m) => m.ReservationStatus), { ssr: false });

type FlowStep = 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 | 10 | 11 | 12 | 13;
// Separate women/men menu: which group's dishes a course step is editing.
type MenuGroup = 'women' | 'men';

/** Keep only the last-picked main course (older saved selections could hold two). */
const oneMain = (items: MenuItem[]): MenuItem[] => {
  const last = [...items].reverse().find((i) => i.category === 'main');
  return items.filter((i) => i.category !== 'main' || i === last);
};

const COURSE_ORDER: MenuCategory[] = ['appetizer', 'starter', 'main', 'dessert'];
const byCourse = (a: MenuItem, b: MenuItem) => COURSE_ORDER.indexOf(a.category) - COURSE_ORDER.indexOf(b.category);
type StepKind = 'event' | 'date' | 'time' | 'location' | 'guests' | 'starterTemp' | 'menu' | 'service' | 'decor' | 'review';

// Starter temperature: cold = salads, hot = pastilla + soups.
type StarterTemp = 'hot' | 'cold';
// Soups are now an extra service (see ServiceSelector), so a warm starter is
// pastilla only; cold is salads.
const STARTER_TEMP_SUBS: Record<StarterTemp, MenuSubCategory[]> = {
  cold: ['salad'],
  hot: ['pastilla'],
};

// Pre-filled event times (aanvang / eten serveren / einde); the customer can
// change them in the times step.
// The photo in the header of each step (event, decoration and review also show
// the visitor's own choice).
const STEP_PHOTOS = {
  date: '/gallery/g-04.jpg',
  location: '/gallery/g-39.jpg',
  guests: '/gallery/g-20.jpg',
  appetizer: '/gallery/g-23.jpg',
  starterTemp: '/gallery/g-40.jpg',
  starter: '/gallery/g-24.jpg',
  main: '/gallery/g-14.jpg',
  dessert: '/gallery/g-21.jpg',
  service: '/gallery/g-18.jpg',
  decor: '/gallery/g-05.jpg',
  time: '/gallery/g-06.jpg',
} as const;
const STARTER_TEMP_PHOTOS: Record<StarterTemp, string> = {
  hot: '/images/dishes/lila-hermitage-kippastilla.jpg',
  cold: '/images/dishes/lila-luxe-saladismo.jpg',
};
const STARTER_TEMP_SIZES = '(min-width: 1024px) 30vw, 128px';
const PRELOAD_DISHES = 6;
const PRELOAD_DELAY_MS = 500;

const DEFAULT_EVENT_START = '18:00';
const DEFAULT_FOOD_TIME = '21:00';
const DEFAULT_EVENT_END = '01:00';

// Same gold as the header's Offerte CTA.


const OF_LABEL = { nl: 'van', en: 'of', fr: 'sur' } as const;
const BOOK_LABEL = { nl: 'Reserveren', en: 'Book', fr: 'Réserver' } as const;
const EDIT_LABEL = { nl: 'Wijzig', en: 'Edit', fr: 'Modifier' } as const;

// One easing for the whole flow: a quick start that settles softly.
const EASE_OUT = [0.22, 1, 0.36, 1] as const;

// Pause after an auto-advancing choice, long enough for the selection to
// visibly confirm before the next step glides in.
const AUTO_ADVANCE_MS = 420;

// Euro total that counts smoothly to its new value instead of jumping.
function AnimatedTotal({ value, format }: { value: number; format: (n: number) => string }) {
  const mv = useMotionValue(value);
  const text = useTransform(mv, (v) => format(v));
  useEffect(() => {
    const controls = animate(mv, value, { duration: 0.6, ease: EASE_OUT });
    return () => controls.stop();
  }, [mv, value]);
  return <motion.span className="tabular-nums">{text}</motion.span>;
}

// Small centred label over a group of dish cards ("Populair" / "Alle gerechten"),
// in the builder's uppercase-tracked gold style.
function DishGroupHeading({ id, star = false, plain = false, children }: { id: string; star?: boolean; plain?: boolean; children: ReactNode }) {
  if (plain) return <h4 id={id} className={`mb-3 ${flowUi.heading}`}>{children}</h4>;
  return (
    <div className="mb-5 sm:mb-7 flex items-center justify-center gap-3 sm:gap-4">
      <span className="h-px w-10 sm:w-16 bg-gradient-to-r from-transparent to-[#C19A5B]/70" aria-hidden="true" />
      <h4
        id={id}
        className="inline-flex items-center gap-2 text-[11px] sm:text-xs uppercase tracking-[0.28em]"
        style={{ color: '#a8824a' }}
      >
        {star && <DecorStar className="w-3 h-3 text-[#C19A5B]" />}
        {children}
      </h4>
      <span className="h-px w-10 sm:w-16 bg-gradient-to-l from-transparent to-[#C19A5B]/70" aria-hidden="true" />
    </div>
  );
}

// Payment status: how often and how many times to ask while it is in progress.
const STATUS_EVERY_MS = 3000;
const STATUS_CHECKS = 40;
const OPEN_CHECKS = 5;

/** The saved menu, checked against today's dishes, prices and dates; null when there is none. */
function restoreDraft(prices: PublicPrices) {
  const d = readDraft();
  if (!d?.eventType || !(d.eventType in FLOW_EVENT_IMAGES)) return null;
  const count = (n: unknown): n is number => typeof n === 'number' && Number.isInteger(n) && n >= 0;
  const guestsOk = count(d.women) && count(d.men) && d.women + d.men >= prices.minGuests;
  const women = guestsOk ? d.women! : Math.round(prices.minGuests / 2);
  const men = guestsOk ? d.men! : prices.minGuests - Math.round(prices.minGuests / 2);
  const dishes = (ids: unknown) =>
    oneMain((Array.isArray(ids) ? ids : []).flatMap((id) => menuItems.find((i) => i.id === id && i.id in prices.dishSurcharges) ?? []));
  const temp = (v: unknown): StarterTemp | null => (v === 'hot' || v === 'cold' ? v : null);
  const collection = (v: unknown): DecorationSelection =>
    (DECORATION_IDS as readonly unknown[]).includes(v) ? (v as DecorationCollectionId) : null;
  const time = (v: unknown, fallback: string) => (typeof v === 'string' ? v : fallback);
  const now = new Date();
  const today = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
  const place = d.location as PlaceResult | null | undefined;

  const r = {
    eventType: d.eventType as EventType,
    date: /^\d{4}-\d{2}-\d{2}$/.test(d.date ?? '') && d.date! >= today ? d.date! : '',
    eventStart: time(d.eventStart, DEFAULT_EVENT_START),
    eventEnd: time(d.eventEnd, DEFAULT_EVENT_END),
    foodTime: time(d.foodTime, DEFAULT_FOOD_TIME),
    women,
    men,
    split: d.split === true && women > 0 && men > 0,
    dishes: dishes(d.dishes),
    dishesMen: dishes(d.dishesMen),
    starterTemp: temp(d.starterTemp),
    starterTempMen: temp(d.starterTempMen),
    decoration: collection(d.decoration),
    decorationMen: collection(d.decorationMen),
    coffeeLuxe: d.coffeeLuxe === true,
    cookiesLuxe: d.cookiesLuxe === true,
    tableExtras: (Array.isArray(d.tableExtras) ? d.tableExtras : []).filter((id) => id in prices.tableExtras) as TableExtraId[],
    teaShow: (d.teaShow && d.teaShow in prices.teaShows ? d.teaShow : 'standard') as TeaShowId,
    cookieBuffet: d.cookieBuffet === true,
    // Only places the server can verify.
    location: place?.label && (place.placeId || place.partnerName) ? place : null,
    locationUnknown: d.locationUnknown === true,
    step: 1 as FlowStep,
    editStep: null as FlowStep | null,
  };
  // Back to where they were, or to the first thing that is missing by now (a
  // date in the past, a dish no longer on the menu).
  const gap = !r.date
    ? 2
    : !r.location && !r.locationUnknown
    ? 3
    : !r.starterTemp || (r.split && !r.starterTempMen)
    ? 6
    : !r.dishes.length || (r.split && !r.dishesMen.length)
    ? 9
    : !r.decoration || (r.split && !r.decorationMen)
    ? 11
    : 13;
  const isStep = (n: unknown): n is FlowStep => typeof n === 'number' && Number.isInteger(n) && n >= 1 && n <= 13;
  r.step = Math.min(isStep(d.step) ? d.step : 1, gap) as FlowStep;
  r.editStep = isStep(d.editStep) && d.editStep === r.step ? r.step : null;
  return r;
}

// Debounce before re-quoting the total after a change.
const QUOTE_DEBOUNCE_MS = 250;

/**
 * The full-screen menu flow. components/MenuBuilder.tsx (the section on the
 * page) fetches this file when the visitor comes near and then keeps it mounted.
 */
export default function MenuBuilderFlow({
  prices,
  flowOpen,
  setFlowOpen,
}: {
  prices: PublicPrices;
  flowOpen: boolean;
  setFlowOpen: (open: boolean) => void;
}) {
  const { t, lang } = useLanguage();
  const MIN_GUESTS = prices.minGuests;

  // What this visitor chose earlier. (This file only runs in the browser.)
  const [saved] = useState(() => restoreDraft(prices));

  // Event and Menu selection state
  const [selectedEventType, setSelectedEventType] = useState<EventType | null>(saved?.eventType ?? null);
  const [selectedSubCategory, setSelectedSubCategory] = useState<MenuSubCategory | null>(null);
  const [starterTemp, setStarterTemp] = useState<StarterTemp | null>(saved?.starterTemp ?? null);
  const [selectedItems, setSelectedItems] = useState<MenuItem[]>(saved?.dishes ?? []);

  // Create translated menu items
  const translatedMenuItems = useMemo(() => {
    return menuItems.map((item) => {
      const translation = t(`menuBuilder.menuItems.${item.id}`);
      if (translation?.name) {
        return {
          ...item,
          name: translation.name,
          description: translation.description,
          ingredients: translation.ingredients || item.ingredients,
          culturalInfo: translation.culturalInfo || item.culturalInfo,
          servingSize: translation.servingSize || item.servingSize,
        };
      }
      return item;
    });
  }, [t]);

  // Separate women/men menu (optional, off by default). When on, selectedItems
  // holds the women's dishes and menItems the men's; when off, selectedItems is
  // the one menu for everyone and menItems is unused.
  const [splitMenu, setSplitMenu] = useState(saved?.split ?? false);
  const [menItems, setMenItems] = useState<MenuItem[]>(saved?.dishesMen ?? []);
  const [activeGroup, setActiveGroup] = useState<MenuGroup>('women');

  // Update the selected dishes with translated names when language changes
  useEffect(() => {
    const translate = (prevItems: MenuItem[]) =>
      prevItems.map((item) => {
        const translation = t(`menuBuilder.menuItems.${item.id}`);
        if (translation?.name) {
          return {
            ...item,
            name: translation.name,
            description: translation.description,
            ingredients: translation.ingredients || item.ingredients,
            culturalInfo: translation.culturalInfo || item.culturalInfo,
            servingSize: translation.servingSize || item.servingSize,
          };
        }
        return item;
      });
    setSelectedItems(translate);
    setMenItems(translate);
  }, [t]);

  // Flow state
  const [currentStep, setCurrentStep] = useState<FlowStep>(saved?.step ?? 1);
  const [guestCount, setGuestCount] = useState<number>(saved ? saved.women + saved.men : MIN_GUESTS);
  // Women/men split (total = women + men, kept in sync with guestCount).
  const [womenCount, setWomenCount] = useState<number>(saved?.women ?? Math.round(MIN_GUESTS / 2));
  const [menCount, setMenCount] = useState<number>(saved?.men ?? MIN_GUESTS - Math.round(MIN_GUESTS / 2));
  const handleGuestPreset = useCallback((total: number) => {
    const w = Math.round(total / 2);
    setWomenCount(w);
    setMenCount(total - w);
    setGuestCount(total);
  }, []);
  const handleWomenChange = useCallback((w: number) => {
    setWomenCount(w);
    setGuestCount(w + menCount);
  }, [menCount]);
  const handleMenChange = useCallback((m: number) => {
    setMenCount(m);
    setGuestCount(womenCount + m);
  }, [womenCount]);
  // Split only applies while both groups have guests.
  const splitOn = splitMenu && womenCount > 0 && menCount > 0;
  const [coffeeLuxe, setCoffeeLuxe] = useState<boolean>(saved?.coffeeLuxe ?? false);
  const [cookiesLuxe, setCookiesLuxe] = useState<boolean>(saved?.cookiesLuxe ?? false);
  const [tableExtras, setTableExtras] = useState<TableExtraId[]>(saved?.tableExtras ?? []);
  const [teaShow, setTeaShow] = useState<TeaShowId>(saved?.teaShow ?? 'standard');
  const [cookieBuffet, setCookieBuffet] = useState<boolean>(saved?.cookieBuffet ?? false);
  const [decoration, setDecoration] = useState<DecorationSelection>(saved?.decoration ?? null);
  // Split menu: the men's own warm/cold starter choice and decoration collection
  // (starterTemp / decoration then hold the women's).
  const [starterTempMen, setStarterTempMen] = useState<StarterTemp | null>(saved?.starterTempMen ?? null);
  const [decorationMen, setDecorationMen] = useState<DecorationSelection>(saved?.decorationMen ?? null);

  const [selectedDate, setSelectedDate] = useState<string>(saved?.date ?? '');
  const [eventStart, setEventStart] = useState<string>(saved?.eventStart ?? DEFAULT_EVENT_START);
  const [eventEnd, setEventEnd] = useState<string>(saved?.eventEnd ?? DEFAULT_EVENT_END);
  const [foodTime, setFoodTime] = useState<string>(saved?.foodTime ?? DEFAULT_FOOD_TIME);
  const [selectedLocation, setSelectedLocation] = useState<PlaceResult | null>(saved?.location ?? null);
  const [locationUnknown, setLocationUnknown] = useState<boolean>(saved?.locationUnknown ?? false);

  // The reservation of this browser: the payment in the return URL, else the one
  // remembered when checkout started (so closing the tab loses nothing).
  const [payment] = useState(() => {
    const q = new URLSearchParams(window.location.search);
    const returned = q.get('paid') === '1';
    return { returned, id: (returned && q.get('pid')) || readPayment()?.id || '' };
  });
  // Shows the reservation instead of the booking form; the menu is then fixed.
  const [paidReturn, setPaidReturn] = useState(payment.returned);
  const [paidInfo, setPaidInfo] = useState<PaymentInfo | null>(null);
  const [paymentFailed, setPaymentFailed] = useState(false);

  const transportFee = locationUnknown || !selectedLocation ? 0 : getTransportCost(selectedLocation, prices);

  // Photo header scrolled away: the flow's top bar turns solid.
  const [barSolid, setBarSolid] = useState(false);
  // Step opened with "Wijzig" from the review; finishing it returns there.
  const [editStep, setEditStep] = useState<FlowStep | null>(saved?.editStep ?? null);
  const returnToReviewRef = useRef(false);
  const flowScrollRef = useRef<HTMLDivElement>(null);
  const bookingRef = useRef<HTMLDivElement>(null);
  // Latest-value refs so stable callbacks/listeners avoid stale closures.
  const advanceStepRef = useRef<() => void>(() => {});
  const currentStepRef = useRef<FlowStep>(1);

  // Fully lock the page while the flow is open. body{overflow:hidden}
  // alone does NOT stop iOS touch-scroll, so we pin the body with position:fixed
  // (the gold-standard mobile lock), pause Lenis smooth-scroll, and flag the body
  // so the floating scroll-to-top hides. Scroll position is restored on close.
  useEffect(() => {
    if (!flowOpen) return;
    const scrollY = window.scrollY;
    const body = document.body;
    const prev = {
      position: body.style.position,
      top: body.style.top,
      left: body.style.left,
      right: body.style.right,
      width: body.style.width,
      overflow: body.style.overflow,
    };
    const lenis = getLenis();
    lenis?.stop();
    const trigger = document.activeElement;
    const background = document.querySelectorAll<HTMLElement>('main, footer, body > nav');
    const onKey = (event: KeyboardEvent) => {
      // A collection viewer has its own Escape handler and lives in a separate portal.
      const flow = flowScrollRef.current?.parentElement;
      if (event.key === 'Escape' && !event.defaultPrevented && (event.target === document.body || flow?.contains(event.target as Node))) {
        setFlowOpen(false);
      }
    };
    document.addEventListener('keydown', onKey);
    background.forEach(el => { el.inert = true; });
    flowScrollRef.current?.focus({ preventScroll: true });
    body.classList.add('menu-flow-open');
    body.style.position = 'fixed';
    body.style.top = `-${scrollY}px`;
    body.style.left = '0';
    body.style.right = '0';
    body.style.width = '100%';
    body.style.overflow = 'hidden';
    return () => {
      document.removeEventListener('keydown', onKey);
      background.forEach(el => { el.inert = false; });
      if (trigger instanceof HTMLElement) trigger.focus({ preventScroll: true });
      body.classList.remove('menu-flow-open');
      body.style.position = prev.position;
      body.style.top = prev.top;
      body.style.left = prev.left;
      body.style.right = prev.right;
      body.style.width = prev.width;
      body.style.overflow = prev.overflow;
      window.scrollTo({ top: scrollY, behavior: 'instant' });
      lenis?.start();
    };
  }, [flowOpen, setFlowOpen]);

  // Sub-categories available per top-level category.
  const subCategoryMap: Record<MenuCategory, MenuSubCategory[]> = {
    appetizer: ['warm', 'luxe'],
    starter: ['salad', 'pastilla'],
    main: ['meat', 'chicken', 'fish', 'buffet', 'couscous'],
    dessert: [],
  };

  // The flow is one step per course (Hapjes / Voorgerechten / Hoofdgerechten /
  // Desserts) plus event, guests, service, decoration and date.
  // Times are asked right AFTER decoration (late in the flow, once the menu is
  // set); they come pre-filled, so the step never blocks.
  const STEP_DEFS: { step: FlowStep; kind: StepKind; category?: MenuCategory }[] = [
    { step: 1, kind: 'event' },
    { step: 2, kind: 'date' },
    { step: 3, kind: 'location' },
    { step: 4, kind: 'guests' },
    { step: 5, kind: 'menu', category: 'appetizer' },
    { step: 6, kind: 'starterTemp' },
    { step: 7, kind: 'menu', category: 'starter' },
    { step: 8, kind: 'menu', category: 'main' },
    { step: 9, kind: 'menu', category: 'dessert' },
    { step: 10, kind: 'service' },
    { step: 11, kind: 'decor' },
    { step: 12, kind: 'time' },
    { step: 13, kind: 'review' },
  ];
  // Direction of the last step change (derived during render), so steps slide
  // in from the right going forward and from the left going back.
  const [stepNav, setStepNav] = useState({ step: currentStep, dir: 1 });
  if (stepNav.step !== currentStep) {
    setStepNav({ step: currentStep, dir: currentStep > stepNav.step ? 1 : -1 });
  }
  const stepMotion = {
    initial: { opacity: 0, x: 28 * stepNav.dir },
    animate: { opacity: 1, x: 0 },
    transition: { duration: 0.45, ease: EASE_OUT },
  };

  const TOTAL_STEPS = STEP_DEFS.length;
  const REVIEW_STEP = (STEP_DEFS.find((d) => d.kind === 'review')?.step ?? TOTAL_STEPS) as FlowStep;
  const stepWithKind = (kind: StepKind) => STEP_DEFS.find((d) => d.kind === kind)!.step;
  const currentDef = STEP_DEFS[currentStep - 1];
  const activeMenuCategory: MenuCategory | null = currentDef.kind === 'menu' ? currentDef.category! : null;
  // With a split menu, the course / warm-cold / decoration steps edit one group at a time.
  const isMenActive = splitOn && activeGroup === 'men';
  const activeStarterTemp = isMenActive ? starterTempMen : starterTemp;

  // Remember every choice, so leaving and coming back (or paying) loses nothing.
  useEffect(() => {
    if (paidReturn || !selectedEventType) return;
    const ids = (items: MenuItem[]) => items.map((i) => i.id);
    saveDraft({
      step: currentStep, editStep, eventType: selectedEventType, date: selectedDate, eventStart, eventEnd, foodTime,
      guests: guestCount, women: womenCount, men: menCount,
      dishes: ids(selectedItems), dishesMen: ids(menItems), split: splitMenu,
      starterTemp, starterTempMen, decoration, decorationMen,
      coffeeLuxe, cookiesLuxe, tableExtras, teaShow, cookieBuffet,
      location: selectedLocation, locationUnknown,
    });
  }, [
    paidReturn, currentStep, editStep, selectedEventType, selectedDate, eventStart, eventEnd, foodTime,
    guestCount, womenCount, menCount, selectedItems, menItems, splitMenu,
    starterTemp, starterTempMen, decoration, decorationMen,
    coffeeLuxe, cookiesLuxe, tableExtras, teaShow, cookieBuffet, selectedLocation, locationUnknown,
  ]);

  // Look up the payment: on return from Mollie, and when a visitor with an
  // earlier reservation comes back. Asks again while something is in progress.
  useEffect(() => {
    const { returned, id } = payment;
    if (!returned && !id) return;
    if (returned) {
      if (id) savePayment(id);
      setCurrentStep(REVIEW_STEP);
      setFlowOpen(true);
      window.history.replaceState({}, '', window.location.pathname);
      setTimeout(() => document.getElementById('menu-builder')?.scrollIntoView({ behavior: 'smooth' }), 120);
      setTimeout(() => bookingRef.current?.scrollIntoView({ block: 'start' }), 700);
    }
    let timer = 0;
    let active = true;
    const check = async (attempt: number) => {
      const info: PaymentInfo = await fetch(`/api/payments/status${id ? `?id=${encodeURIComponent(id)}` : ''}`)
        .then((r) => r.json())
        .catch(() => ({ status: 'unknown' }));
      if (!active) return;
      const again = () => {
        if (attempt < STATUS_CHECKS) timer = window.setTimeout(() => check(attempt + 1), STATUS_EVERY_MS);
      };
      if (info.status === 'paid' || info.status === 'authorized') {
        setPaidInfo(info);
        savePayment(info.paymentId ?? id, true);
        setPaidReturn(true);
        setPaymentFailed(false);
        setCurrentStep(REVIEW_STEP);
        if (info.appointment !== 'booked' && info.appointment !== 'needed') again();
        return;
      }
      if (['failed', 'canceled', 'expired'].includes(info.status ?? '')) {
        savePayment(null);
        setPaidReturn(false);
        setPaymentFailed(returned);
        return;
      }
      // Came back from Mollie without finishing: after a while offer to pay again.
      // (Should it still come through, the next visit shows the reservation.)
      if (returned && info.status === 'open' && attempt >= OPEN_CHECKS) {
        setPaidReturn(false);
        setPaymentFailed(true);
        return;
      }
      if (returned) {
        setPaidInfo(info);
        again();
      }
    };
    check(1);
    return () => {
      active = false;
      window.clearTimeout(timer);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const startOver = () => {
    clearAll();
    window.location.reload();
  };
  // For the starter course, only show the sub-categories that match the chosen
  // temperature (cold = salads, hot = pastilla + soups).
  const activeSubCategories = (() => {
    if (!activeMenuCategory) return [];
    const subs = subCategoryMap[activeMenuCategory];
    if (activeMenuCategory === 'starter' && activeStarterTemp) {
      const allowed = STARTER_TEMP_SUBS[activeStarterTemp];
      return subs.filter((s) => allowed.includes(s));
    }
    return subs;
  })();

  // Reset the sub-category filter whenever the step changes.
  useEffect(() => {
    setSelectedSubCategory(null);
    setActiveGroup('women');
  }, [currentStep]);

  const filteredItems = useMemo(() => {
    if (!activeMenuCategory) return [];
    const subOrder = subCategoryMap[activeMenuCategory];
    const items = translatedMenuItems.filter((item) => {
      if (item.category !== activeMenuCategory) return false;
      // Starters are gated by the chosen temperature first.
      if (activeMenuCategory === 'starter' && activeStarterTemp) {
        if (!STARTER_TEMP_SUBS[activeStarterTemp].includes(item.subCategory as MenuSubCategory)) return false;
      }
      if (selectedSubCategory) {
        return item.subCategory === selectedSubCategory;
      }
      return true;
    });
    // Group by sub-category order (e.g. warm hapjes first, then luxe extras),
    // keeping the original order within each group (stable sort).
    return items.sort(
      (a, b) =>
        subOrder.indexOf(a.subCategory as MenuSubCategory) -
        subOrder.indexOf(b.subCategory as MenuSubCategory)
    );
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [translatedMenuItems, activeMenuCategory, selectedSubCategory, activeStarterTemp]);

  // "Populair": the admin's picks for this course (same starter-temperature
  // gate), in menu order. Shown as an extra group above the regular list while
  // no sub-category filter is active; the dishes stay in their normal group too.
  const popularItems = useMemo(() => {
    if (!activeMenuCategory || selectedSubCategory || !prices.popularDishIds?.length) return [];
    const popular = new Set(prices.popularDishIds);
    return translatedMenuItems.filter((item) => {
      if (item.category !== activeMenuCategory || !popular.has(item.id)) return false;
      if (activeMenuCategory === 'starter' && activeStarterTemp) {
        return STARTER_TEMP_SUBS[activeStarterTemp].includes(item.subCategory as MenuSubCategory);
      }
      return true;
    });
  }, [translatedMenuItems, activeMenuCategory, selectedSubCategory, activeStarterTemp, prices.popularDishIds]);

  // Hapjes (appetizers) are capped at 2 selections — 2 basic hapjes are included.
  const APPETIZER_MAX = 2;

  // Once a course reaches its threshold, the flow auto-continues to the next
  // step (appetizers need 2, every other course needs 1).
  const COURSE_THRESHOLDS: Record<MenuCategory, number> = {
    appetizer: 2,
    starter: 1,
    main: 1,
    dessert: 1,
  };

  // Latest selection, read by the stable handleSelectItem below so the memoised
  // MenuCards don't all re-render on every pick.
  const selectedItemsRef = useRef(selectedItems);
  selectedItemsRef.current = selectedItems;
  const menItemsRef = useRef(menItems);
  menItemsRef.current = menItems;

  const activeGroupRef = useRef<MenuGroup>(activeGroup);
  activeGroupRef.current = activeGroup;
  const starterTempRef = useRef(starterTemp);
  starterTempRef.current = starterTemp;
  const starterTempMenRef = useRef(starterTempMen);
  starterTempMenRef.current = starterTempMen;
  const decorationRef = useRef(decoration);
  decorationRef.current = decoration;
  const decorationMenRef = useRef(decorationMen);
  decorationMenRef.current = decorationMen;

  // Split: after a group completes its choice, glide over to the other group if
  // it still needs one; once both are done, optionally move on to the next step.
  const afterGroupPick = useCallback((doneFor: (g: MenuGroup) => boolean, advance: boolean) => {
    const from = activeGroupRef.current;
    const other: MenuGroup = from === 'women' ? 'men' : 'women';
    if (!doneFor(other)) {
      scheduleAdvance(
        () => activeGroupRef.current === from && doneFor(from) && !doneFor(other),
        () => {
          setActiveGroup(other);
          scrollToBuilder();
        }
      );
    } else if (advance) {
      scheduleAdvance(() => activeGroupRef.current === from && doneFor(from) && doneFor(other));
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleSelectItem = useCallback((item: MenuItem) => {
    const listRef = isMenActive ? menItemsRef : selectedItemsRef;
    const setList = isMenActive ? setMenItems : setSelectedItems;
    const selectedItems = listRef.current;
    const isRemoval = selectedItems.some((i) => i.id === item.id);

    setList((prev) => {
      const exists = prev.find((i) => i.id === item.id);
      if (exists) return prev.filter((i) => i.id !== item.id);
      if (item.category === 'appetizer') {
        const appetizerCount = prev.filter((i) => i.category === 'appetizer').length;
        if (appetizerCount >= APPETIZER_MAX) return prev; // cap reached — ignore
      }
      // One main course per menu: a new pick replaces the previous one.
      if (item.category === 'main') return [...prev.filter((i) => i.category !== 'main'), item];
      return [...prev, item];
    });

    // Auto-continue when this add completes the current course (adds only).
    if (isRemoval) return;
    if (currentDef.kind !== 'menu' || !activeMenuCategory) return;
    if (item.category !== activeMenuCategory) return;
    // A replaced main counts as 0 + 1 (the previous one is swapped out).
    const currentCount =
      item.category === 'main' ? 0 : selectedItems.filter((i) => i.category === activeMenuCategory).length;
    if (item.category === 'appetizer' && currentCount >= APPETIZER_MAX) return; // add was ignored
    const newCount = currentCount + 1;
    if (newCount >= COURSE_THRESHOLDS[activeMenuCategory]) {
      const category = activeMenuCategory;
      const done = (list: MenuItem[]) =>
        list.filter((i) => i.category === category).length >= COURSE_THRESHOLDS[category];
      if (!splitOn) {
        scheduleAdvance(() => done(selectedItemsRef.current));
      } else {
        afterGroupPick((g) => done(g === 'men' ? menItemsRef.current : selectedItemsRef.current), true);
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [currentDef.kind, activeMenuCategory, isMenActive, splitOn]);

  // "Zelfde als vrouwen / mannen": copy the other group's dishes for this course.
  const copyFromOtherGroup = useCallback(() => {
    if (!activeMenuCategory) return;
    const cat = activeMenuCategory;
    const source = (isMenActive ? selectedItemsRef.current : menItemsRef.current).filter((i) => i.category === cat);
    (isMenActive ? setMenItems : setSelectedItems)((prev) => [...prev.filter((i) => i.category !== cat), ...source]);
    // Copying the starters copies the warm/cold choice they belong to.
    if (cat === 'starter') {
      if (isMenActive) setStarterTempMen(starterTempRef.current);
      else setStarterTemp(starterTempMenRef.current);
    }
  }, [activeMenuCategory, isMenActive]);

  // Copy the other group's warm/cold choice (drops this group's starters that no longer fit).
  const copyStarterTempFromOther = useCallback(() => {
    const temp = isMenActive ? starterTempRef.current : starterTempMenRef.current;
    if (!temp) return;
    const allowed = STARTER_TEMP_SUBS[temp];
    const keep = (items: MenuItem[]) =>
      items.filter((i) => i.category !== 'starter' || allowed.includes(i.subCategory as MenuSubCategory));
    if (isMenActive) {
      setMenItems(keep);
      setStarterTempMen(temp);
    } else {
      setSelectedItems(keep);
      setStarterTemp(temp);
    }
  }, [isMenActive]);

  // Decoration: one collection, or one per group with a split menu.
  const selectDecoration = useCallback((id: DecorationCollectionId) => {
    if (!splitOn) {
      setDecoration(id);
      return;
    }
    if (isMenActive) {
      setDecorationMen(id);
      decorationMenRef.current = id;
    } else {
      setDecoration(id);
      decorationRef.current = id;
    }
    // Glide to the other group if it has no collection yet (no auto-advance, as before).
    afterGroupPick((g) => (g === 'men' ? decorationMenRef.current : decorationRef.current) != null, false);
  }, [splitOn, isMenActive, afterGroupPick]);

  const copyDecorationFromOther = useCallback(() => {
    if (isMenActive) setDecorationMen(decorationRef.current);
    else setDecoration(decorationMenRef.current);
  }, [isMenActive]);

  const handleSplitMenuChange = useCallback((on: boolean) => {
    // Turning it on starts the men from the current menu, so nothing is lost;
    // turning it off keeps the women's menu as the menu for everyone.
    if (on) {
      setMenItems(selectedItemsRef.current);
      setStarterTempMen(starterTempRef.current);
      setDecorationMen(decorationRef.current);
    }
    setSplitMenu(on);
  }, []);

  // A group dropped to 0 guests: back to one menu (the remaining group's).
  useEffect(() => {
    if (!splitMenu || (womenCount > 0 && menCount > 0)) return;
    if (womenCount === 0 && menCount > 0) {
      setSelectedItems(menItemsRef.current);
      setStarterTemp(starterTempMenRef.current);
      setDecoration(decorationMenRef.current);
    }
    setSplitMenu(false);
  }, [splitMenu, womenCount, menCount]);

  // The list the course step is editing (the men's while their tab is active).
  const activeItems = isMenActive ? menItems : selectedItems;
  const selectedIds = useMemo(() => new Set(activeItems.map((i) => i.id)), [activeItems]);
  // Dishes chosen for the OTHER group (a quiet hint on the cards).
  const otherIds = useMemo(
    () => (splitOn ? new Set((isMenActive ? selectedItems : menItems).map((i) => i.id)) : null),
    [splitOn, isMenActive, selectedItems, menItems]
  );
  const otherHint = useMemo(
    () =>
      isMenActive
        ? { label: t('menuBuilder.split.alsoWomen'), color: WOMEN_COLOR }
        : { label: t('menuBuilder.split.alsoMen'), color: MEN_COLOR },
    [isMenActive, t]
  );

  const appetizerCount = activeItems.filter((i) => i.category === 'appetizer').length;

  // Selected dishes with their live surcharge (review lines + offerte PDF).
  const pricedSelectedItems = useMemo(
    () => selectedItems.map((i) => withLivePrice(i, prices)),
    [selectedItems, prices]
  );
  const pricedMenItems = useMemo(() => menItems.map((i) => withLivePrice(i, prices)), [menItems, prices]);
  // With a split: every dish either group has (each once), in course order.
  const pricedAllItems = useMemo(() => {
    if (!splitOn) return pricedSelectedItems;
    const seen = new Set(pricedSelectedItems.map((i) => i.id));
    return [...pricedSelectedItems, ...pricedMenItems.filter((i) => !seen.has(i.id))].sort(byCourse);
  }, [splitOn, pricedSelectedItems, pricedMenItems]);

  // Decoration: tables × per-table price (inside the total, shown in the review).
  const decorationCost = getDecorationCost(decoration, guestCount, prices);
  // Split: each group's collection with its own tables (ceil(group / guestsPerTable)).
  const decorationGroups = useMemo(
    () =>
      splitOn
        ? ([
            { g: 'women', label: t('menuBuilder.split.women'), count: womenCount, color: WOMEN_COLOR, id: decoration, cost: getDecorationCost(decoration, womenCount, prices) },
            { g: 'men', label: t('menuBuilder.split.men'), count: menCount, color: MEN_COLOR, id: decorationMen, cost: getDecorationCost(decorationMen, menCount, prices) },
          ] as const)
        : null,
    [splitOn, t, womenCount, menCount, decoration, decorationMen, prices]
  );

  // The selection itself: the server computes the total from it (part of the
  // pricing is server-only), both for this live total and again at checkout.
  const quoteSelection = useMemo(
    () => ({
      dishIds: splitOn ? pricedAllItems.map((i) => i.id) : selectedItems.map((i) => i.id),
      guestCount,
      coffeeLuxe,
      cookiesLuxe,
      tableExtras,
      cookieBuffet,
      teaShow,
      decoration,
      venue: locationUnknown || !selectedLocation
        ? { kind: 'unknown' as const }
        : selectedLocation.isPartner
        ? { kind: 'partner' as const, name: selectedLocation.partnerName ?? '' }
        : { kind: 'place' as const, placeId: selectedLocation.placeId ?? '', label: selectedLocation.label },
      // Only with a split menu; without it the payload is exactly as before.
      ...(splitOn
        ? {
            split: true as const,
            women: womenCount,
            men: menCount,
            dishIdsWomen: selectedItems.map((i) => i.id),
            dishIdsMen: menItems.map((i) => i.id),
            decorationWomen: decoration,
            decorationMen,
          }
        : {}),
    }),
    [selectedItems, guestCount, coffeeLuxe, cookiesLuxe, tableExtras, cookieBuffet, teaShow, decoration, locationUnknown, selectedLocation, splitOn, pricedAllItems, womenCount, menCount, menItems, decorationMen]
  );
  const quoteKey = JSON.stringify(quoteSelection);

  // Live total from POST /api/quote, debounced. While a request is in flight
  // (or if one fails, e.g. an incomplete selection) the last total stays up.
  const [quote, setQuote] = useState<{ total: number; deposit: number } | null>(null);
  useEffect(() => {
    const ctrl = new AbortController();
    const id = window.setTimeout(async () => {
      try {
        const res = await fetch('/api/quote', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ selection: JSON.parse(quoteKey) }),
          signal: ctrl.signal,
        });
        if (!res.ok) return;
        const data = await res.json();
        if (!ctrl.signal.aborted && typeof data?.total === 'number' && typeof data?.deposit === 'number') {
          setQuote({ total: data.total, deposit: data.deposit });
        }
      } catch {
        /* aborted (superseded) or offline — keep the last total */
      }
    }, QUOTE_DEBOUNCE_MS);
    return () => {
      window.clearTimeout(id);
      ctrl.abort();
    };
  }, [quoteKey]);
  const totalPrice = quote?.total ?? null;

  // Compact, customer-facing total (rounded euros, locale-grouped).
  const localeTag = lang === 'nl' ? 'nl-NL' : lang === 'fr' ? 'fr-FR' : 'en-US';
  const formatTotalCompact = useCallback(
    (amount: number) => `€${Math.round(amount).toLocaleString(localeTag)}`,
    [localeTag]
  );

  const handleDownloadPDF = useCallback(async () => {
    if (!selectedDate || !selectedEventType || totalPrice == null) return;

    // Lazily load the PDF generator (and its jspdf dependency) only on demand
    const { downloadOffertePDF } = await import('@/utils/pdfGenerator');

    downloadOffertePDF({
      eventType: selectedEventType,
      eventDate: selectedDate,
      selectedItems: pricedAllItems,
      split: splitOn
        ? { women: womenCount, men: menCount, womenItems: pricedSelectedItems, menItems: pricedMenItems }
        : null,
      guestCount,
      coffeeLuxe,
      cookiesLuxe,
      tableExtras,
      cookieBuffet,
      teaShow,
      decoration,
      decorationCost,
      decorationSplit: decorationGroups
        ? decorationGroups.map(({ label, count, id, cost }) => ({ label, count, id, cost }))
        : null,
      venueName: locationUnknown ? t('menuBuilder.location.unknownShort') : selectedLocation?.label,
      transportFee,
      transportOnRequest: locationUnknown,
      // The server-computed total (the browser can't compute it itself).
      totalPrice,
      prices,
      lang,
      t,
    });
  }, [selectedDate, selectedEventType, pricedAllItems, splitOn, womenCount, menCount, pricedSelectedItems, pricedMenItems, guestCount, coffeeLuxe, cookiesLuxe, tableExtras, cookieBuffet, teaShow, decoration, decorationCost, decorationGroups, selectedLocation, locationUnknown, transportFee, totalPrice, prices, lang, t]);

  // Step index of the last course (Desserts) — leaving it requires ≥1 dish.
  // Last course (dessert) step — derived so it survives step reordering.
  const LAST_COURSE_STEP = STEP_DEFS.filter((d) => d.kind === 'menu').slice(-1)[0]?.step ?? TOTAL_STEPS;

  const canProceedToNextStep = () => {
    if (currentDef.kind === 'event') return selectedEventType !== null;
    if (currentDef.kind === 'date') return selectedDate !== '';
    if (currentDef.kind === 'location') return locationUnknown || selectedLocation !== null;
    if (currentDef.kind === 'starterTemp') return starterTemp !== null && (!splitOn || starterTempMen !== null);
    // Decoration: a tier must be chosen for every component.
    if (currentDef.kind === 'decor') {
      return isDecorationComplete(decoration) && (!splitOn || isDecorationComplete(decorationMen));
    }
    // Same rule for every event type: at least one dish before continuing
    // (with a split menu: for each group).
    if (currentStep === LAST_COURSE_STEP) {
      return selectedItems.length > 0 && (!splitOn || menItems.length > 0);
    }
    return true;
  };

  // Everything the review needs. A step edited from the review goes straight
  // back there, unless the edit left a gap (e.g. a men's menu switched on).
  const selectionComplete =
    selectedEventType !== null &&
    selectedDate !== '' &&
    (locationUnknown || selectedLocation !== null) &&
    selectedItems.length > 0 &&
    starterTemp !== null &&
    isDecorationComplete(decoration) &&
    (!splitOn || (menItems.length > 0 && starterTempMen !== null && isDecorationComplete(decorationMen)));
  const returnToReview = editStep === currentStep && selectionComplete;
  useEffect(() => {
    returnToReviewRef.current = returnToReview;
  }, [returnToReview]);
  const editFromReview = (step: FlowStep, comeBack = true) => {
    setEditStep(comeBack ? step : null);
    setCurrentStep(step);
    scrollToBuilder();
  };

  // "Volgende" gives one soft pulse the moment it becomes available — a quiet
  // cue that the step is complete. Not on mount, only on the change.
  const canNextNow = canProceedToNextStep();
  const nextPulse = useAnimationControls();
  const prevCanNext = useRef(canNextNow);
  useEffect(() => {
    if (canNextNow && !prevCanNext.current) {
      nextPulse.start({ scale: [1, 1.045, 1], transition: { duration: 0.5, ease: 'easeOut' } });
    }
    prevCanNext.current = canNextNow;
  }, [canNextNow, nextPulse]);

  const getValidationMessage = () => {
    // Split warm/cold or decoration: once one group has chosen, name the other.
    if (splitOn && (currentDef.kind === 'starterTemp' || currentDef.kind === 'decor')) {
      const [w, m] = currentDef.kind === 'starterTemp' ? [starterTemp, starterTempMen] : [decoration, decorationMen];
      if (w && !m) return t('menuBuilder.split.needChoiceMen');
      if (m && !w) return t('menuBuilder.split.needChoiceWomen');
      return null;
    }
    if (currentStep !== LAST_COURSE_STEP) return null;
    if (splitOn) {
      if (selectedItems.length === 0) return t('menuBuilder.split.needWomen');
      if (menItems.length === 0) return t('menuBuilder.split.needMen');
      return null;
    }
    if (selectedItems.length === 0) return t('menuBuilder.validation.atLeastOne');
    return null;
  };

  const scrollToBuilder = useCallback(() => {
    // Wait for the new step to commit, then re-anchor.
    requestAnimationFrame(() => {
      if (flowScrollRef.current) {
        flowScrollRef.current.scrollTo({ top: 0, behavior: 'instant' });
        setBarSolid(false);
      }
    });
  }, []);

  const handleNextStep = useCallback(() => {
    if (canProceedToNextStep() && currentStep < TOTAL_STEPS) {
      const toReview = returnToReviewRef.current;
      setCurrentStep((s) => (toReview ? REVIEW_STEP : ((s + 1) as FlowStep)));
      setEditStep(null);
      scrollToBuilder();
    }
    // handleNextStep captures canProceedToNextStep from its creating render, so
    // EVERY piece of state that gating reads must be a dep — otherwise the button
    // enables (disabled= reads fresh) but the click runs a stale check and no-ops.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [currentStep, scrollToBuilder, selectedEventType, selectedItems, menItems, splitOn, guestCount, selectedDate, selectedLocation, locationUnknown, starterTemp, decoration, starterTempMen, decorationMen]);

  const handlePrevStep = useCallback(() => {
    if (currentStep > 1 && !paidReturn) {
      setCurrentStep((s) => (s - 1) as FlowStep);
      scrollToBuilder();
    }
  }, [currentStep, scrollToBuilder, paidReturn]);

  // Advance to the next step regardless of the (just-set) validation — used by
  // the auto-advance selections below, where the new choice is always valid.
  const advanceStep = useCallback(() => {
    const toReview = returnToReviewRef.current;
    setCurrentStep((s) => (toReview ? REVIEW_STEP : s < TOTAL_STEPS ? ((s + 1) as FlowStep) : s));
    setEditStep(null);
    scrollToBuilder();
  }, [scrollToBuilder, TOTAL_STEPS, REVIEW_STEP]);

  // Auto-advance after a short confirmation pause — but only if the visitor is
  // still on the step the choice was made on (a quick manual "Volgende" in the
  // meantime must not advance twice). `stillValid` is re-checked when the pause
  // ends, so undoing the choice during it cancels the advance.
  // `action` replaces the step advance (e.g. switching to the men's menu).
  const scheduleAdvance = useCallback((stillValid: () => boolean = () => true, action?: () => void) => {
    const from = currentStepRef.current;
    const inOverlay = !!flowScrollRef.current;
    window.setTimeout(() => {
      if (inOverlay && !flowOpenRef.current) return;
      if (currentStepRef.current === from && stillValid()) (action ?? advanceStepRef.current)();
    }, AUTO_ADVANCE_MS);
  }, []);

  // Keep latest-value refs in sync for stable callbacks / event listeners.
  useEffect(() => {
    advanceStepRef.current = advanceStep;
  }, [advanceStep]);
  useEffect(() => {
    currentStepRef.current = currentStep;
  }, [currentStep]);

  // Browser Back steps the builder backward instead of leaving the site — at every
  // screen size. We arm one guard history
  // entry once the builder is "engaged" (the flow is open)
  // and re-arm it after each step-back; at step 1, Back leaves / closes the flow.
  const guardArmedRef = useRef(false);
  const paidRef = useRef(paidReturn);
  paidRef.current = paidReturn;
  const flowOpenRef = useRef(false);
  useEffect(() => {
    flowOpenRef.current = flowOpen;
  }, [flowOpen]);

  // Photos of the next step are fetched while the visitor is still on this one;
  // the first step's photo as soon as the section comes near.
  useEffect(() => {
    const section = document.getElementById('menu-builder');
    if (!section) return;
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (!entry.isIntersecting) return;
        preloadImages([FLOW_EVENT_IMAGES.wedding], FLOW_HERO_SIZES);
        observer.disconnect();
      },
      { rootMargin: '600px 0px' },
    );
    observer.observe(section);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    if (!flowOpen) return;
    const timer = window.setTimeout(() => {
      const next = STEP_DEFS[currentStep];
      if (!next) return;
      const header = next.category ?? next.kind;
      if (header in STEP_PHOTOS) preloadImages([STEP_PHOTOS[header as keyof typeof STEP_PHOTOS]], FLOW_HERO_SIZES);
      if (next.kind === 'starterTemp') preloadImages(Object.values(STARTER_TEMP_PHOTOS), STARTER_TEMP_SIZES);
      if (next.kind === 'decor') preloadImages(DECORATION_IDS.slice(0, 4).map((id) => `/images/decorations/${id}.jpg`), DECORATION_SIZES);
      if (next.category) {
        const subs = subCategoryMap[next.category];
        // Same order as on the step itself: the admin's picks first, then the
        // regular list by sub-category.
        const popular = new Set(prices.popularDishIds);
        const inOrder = (allowed?: MenuSubCategory[]) =>
          menuItems
            .filter((i) => i.category === next.category && (!allowed || allowed.includes(i.subCategory as MenuSubCategory)))
            .sort(
              (a, b) =>
                Number(popular.has(b.id)) - Number(popular.has(a.id)) ||
                subs.indexOf(a.subCategory as MenuSubCategory) - subs.indexOf(b.subCategory as MenuSubCategory),
            );
        // Warm or cold is not chosen yet: the first few dishes of both.
        const dishes =
          next.category !== 'starter'
            ? inOrder().slice(0, PRELOAD_DISHES)
            : activeStarterTemp
            ? inOrder(STARTER_TEMP_SUBS[activeStarterTemp]).slice(0, PRELOAD_DISHES)
            : Object.values(STARTER_TEMP_SUBS).flatMap((allowed) => inOrder(allowed).slice(0, PRELOAD_DISHES / 2));
        preloadImages(dishes.map((i) => i.image), menuCardSizes(next.category));
      }
    }, PRELOAD_DELAY_MS);
    return () => window.clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [flowOpen, currentStep, activeStarterTemp]);

  useEffect(() => {
    const onPop = () => {
      if (!flowOpenRef.current) {
        guardArmedRef.current = false;
        return;
      }
      if (currentStepRef.current > 1 && !paidRef.current) {
        setCurrentStep((s) => (s > 1 ? ((s - 1) as FlowStep) : s));
        scrollToBuilder();
        history.pushState({ lilaGuard: true }, ''); // re-arm
      } else {
        guardArmedRef.current = false;
        if (flowOpenRef.current) setFlowOpen(false);
      }
    };
    window.addEventListener('popstate', onPop);
    return () => window.removeEventListener('popstate', onPop);
  }, [scrollToBuilder, setFlowOpen]);

  useEffect(() => {
    if (flowOpen && !guardArmedRef.current) {
      history.pushState({ lilaGuard: true }, '');
      guardArmedRef.current = true;
    }
  }, [flowOpen]);

  // Picking an event type or a date moves the flow forward automatically (the
  // short delay lets the selection state register). Users can always step back.
  const handleEventTypeSelect = useCallback((eventType: EventType) => {
    setSelectedEventType(eventType);
    scheduleAdvance();
  }, [scheduleAdvance]);

  const handleDateSelect = useCallback((date: string) => {
    setSelectedDate(date);
    if (date) scheduleAdvance();
  }, [scheduleAdvance]);

  // Choosing hot/cold for the starter: drop any already-selected starters that
  // don't match the new temperature, then advance to the starter dishes.
  const handleStarterTempSelect = useCallback((temp: StarterTemp) => {
    if (splitOn) {
      // Split: this group's own warm/cold choice; drop its starters that don't fit.
      const allowed = STARTER_TEMP_SUBS[temp];
      const keep = (items: MenuItem[]) =>
        items.filter((i) => i.category !== 'starter' || allowed.includes(i.subCategory as MenuSubCategory));
      if (isMenActive) {
        if (starterTempMenRef.current !== temp) setMenItems(keep);
        setStarterTempMen(temp);
        starterTempMenRef.current = temp;
      } else {
        if (starterTempRef.current !== temp) setSelectedItems(keep);
        setStarterTemp(temp);
        starterTempRef.current = temp;
      }
      afterGroupPick((g) => (g === 'men' ? starterTempMenRef.current : starterTempRef.current) != null, true);
      return;
    }
    setStarterTemp((prev) => {
      if (prev !== temp) {
        const allowed = STARTER_TEMP_SUBS[temp];
        const keep = (items: MenuItem[]) =>
          items.filter((i) => i.category !== 'starter' || allowed.includes(i.subCategory as MenuSubCategory));
        setSelectedItems(keep);
        setMenItems(keep);
      }
      return temp;
    });
    scheduleAdvance();
  }, [scheduleAdvance, splitOn, isMenActive, afterGroupPick]);

  // Picking a venue moves the flow forward automatically, mirroring the event
  // type / date steps. Ticking "venue unknown" is an equally valid answer, so it
  // advances too — but only on check, never when the user unticks it.
  const handleLocationSelect = useCallback((loc: typeof selectedLocation) => {
    setSelectedLocation(loc);
    if (loc) scheduleAdvance();
  }, [scheduleAdvance]);

  const handleLocationUnknown = useCallback((unknown: boolean) => {
    setLocationUnknown(unknown);
    if (unknown) scheduleAdvance();
  }, [scheduleAdvance]);

  // Step labels for progress indicator — courses use their category name.
  const stepKeyForKind: Record<Exclude<StepKind, 'menu'>, string> = {
    event: 'event',
    date: 'date',
    time: 'time',
    location: 'location',
    guests: 'guests',
    starterTemp: 'starterTemp',
    service: 'extras',
    decor: 'decor',
    review: 'review',
  };
  const stepLabels = STEP_DEFS.map((d) => ({
    step: d.step,
    label:
      d.kind === 'menu'
        ? t(`menuBuilder.categories.${d.category}`)
        : t(`menuBuilder.steps.${stepKeyForKind[d.kind]}`),
  }));

  // The Next button names the step it leads to.
  const nextLabel =
    currentStep < TOTAL_STEPS ? stepLabels[returnToReview ? REVIEW_STEP - 1 : currentStep].label : '';

  // Short service summary line for the review screen.
  const serviceSummary = (() => {
    const parts = [
      `${t('menuBuilder.extras.coffeeName')}: ${coffeeLuxe ? t('menuBuilder.extras.luxeName') : t('menuBuilder.extras.standardName')}`,
      `${t('menuBuilder.extras.cookiesName')}: ${cookiesLuxe ? t('menuBuilder.extras.luxeName') : t('menuBuilder.extras.standardName')}`,
    ];
    tableExtras.forEach((id) => parts.push(t(`menuBuilder.extras.items.${id}`)));
    if (cookieBuffet) parts.push(t('menuBuilder.extras.cookieBuffetName'));
    parts.push(`${t('menuBuilder.extras.teaShowLabel')}: ${t(`menuBuilder.extras.teaShows.${teaShow}`)}`);
    return parts.join(' · ');
  })();

  // Human-readable timing line (only the parts the customer filled in).
  const timesSummary = (() => {
    const parts: string[] = [];
    if (eventStart) parts.push(`${t('menuBuilder.eventTime.startLabel')} ${eventStart}`);
    if (foodTime) parts.push(`${t('menuBuilder.eventTime.foodLabel')} ${foodTime}`);
    if (eventEnd) parts.push(`${t('menuBuilder.eventTime.endLabel')} ${eventEnd}`);
    return parts.join(' · ');
  })();

  // Chosen decoration collection (single selection), shown in the review/offerte:
  // "30 tafels × €65 = €1.950", or "inbegrepen" / "op aanvraag".
  const decorationPriceTextFor = (id: DecorationSelection, cost: typeof decorationCost) => {
    if (!id || !cost) return '';
    if (cost.perTable === 'included') return decorationPriceLabel(id, t, prices, lang);
    if (cost.perTable === 'onrequest') return t('menuBuilder.decoration.onRequestShort');
    const line = fillPriceText(t('menuBuilder.decoration.tablesLine'), lang, prices, {
      tables: cost.tables,
      price: formatPriceText(lang, cost.perTable),
    });
    return `${line} = ${formatEuro(cost.fee)}`;
  };
  const decorationLineFor = (id: DecorationSelection, cost: typeof decorationCost) =>
    id ? `${t(`menuBuilder.decoration.collections.${id}.name`)} (${decorationPriceTextFor(id, cost)})` : '';
  // Split: "Vrouwen (60): Flower Collection (6 tafels × €65 = €390)" per group.
  const decorationLines = decorationGroups
    ? decorationGroups
        .filter((g) => g.id)
        .map((g) => `${g.label} (${g.count}): ${decorationLineFor(g.id, g.cost)}`)
    : decoration
    ? [decorationLineFor(decoration, decorationCost)]
    : [];

  // Compact text offerte used in booking emails / calendar invites.
  const offerteSummary = (() => {
    const eventName = selectedEventType ? t(`menuBuilder.eventType.types.${selectedEventType}.name`) : '';
    const dishes = pricedSelectedItems.map((i) => i.name).join(', ');
    // Split menu: one line per group, LAST — the summary may be truncated for
    // Mollie, and the office rebuilds the group menus from the dish ids anyway.
    const groupLines = splitOn
      ? [
          `${t('menuBuilder.split.women')} (${womenCount}): ${[...pricedSelectedItems].sort(byCourse).map((i) => i.name).join(', ')}`,
          `${t('menuBuilder.split.men')} (${menCount}): ${[...pricedMenItems].sort(byCourse).map((i) => i.name).join(', ')}`,
        ]
      : [];
    return [
      `${eventName} · ${guestCount} ${t('menuBuilder.guestCount.guests')} (${womenCount} ${t('menuBuilder.guestCount.womenWord')} / ${menCount} ${t('menuBuilder.guestCount.menWord')}) · ${selectedDate}`,
      timesSummary ? `${t('menuBuilder.eventTime.title')}: ${timesSummary}` : '',
      !splitOn && dishes ? `Menu: ${dishes}` : '',
      serviceSummary,
      decorationLines.length
        ? `${t('menuBuilder.review.decorationLabel')}: ${decorationLines.join(decorationGroups ? '; ' : ', ')}`
        : '',
      totalPrice != null ? `${t('menuBuilder.review.estimatedTotal')}: ${formatEuro(totalPrice)}` : '',
      ...groupLines,
    ]
      .filter(Boolean)
      .join('\n');
  })();

  // ---- Women / men switch in a course header (split menu only) --------------
  // Shared by the course steps, the warm/cold step and the decoration step:
  // `badge` is each group's progress, `canCopy`/`onCopy` the "Zelfde als …" action.
  const renderGroupSwitch = ({
    badge,
    canCopy,
    onCopy,
    ariaLabel = t('menuBuilder.split.menuFor'),
  }: {
    badge: (g: MenuGroup) => { text: ReactNode; filled: boolean };
    canCopy: boolean;
    onCopy: () => void;
    ariaLabel?: string;
  }) => {
    const groups: { g: MenuGroup; label: string; count: number; color: string }[] = [
      { g: 'women', label: t('menuBuilder.split.women'), count: womenCount, color: WOMEN_COLOR },
      { g: 'men', label: t('menuBuilder.split.men'), count: menCount, color: MEN_COLOR },
    ];
    const active = groups.find((x) => x.g === activeGroup) ?? groups[0];
    const other = groups.find((x) => x.g !== activeGroup) ?? groups[1];
    const groupWord = t(`menuBuilder.guestCount.${active.g === 'women' ? 'womenWord' : 'menWord'}`);
    return (
        <div>
          <div role="tablist" aria-label={ariaLabel} className="grid grid-cols-2">
            {groups.map(({ g, label, count }) => {
              const isActive = g === activeGroup;
              const b = badge(g);
              return (
                <button
                  key={g}
                  type="button"
                  role="tab"
                  aria-selected={isActive}
                  onClick={() => setActiveGroup(g)}
                  className={`flex min-h-[52px] items-center justify-center gap-2 border-b-2 px-1 text-[17px] transition-colors duration-200 ${flowUi.focus} ${
                    isActive ? 'border-[#a47c3e] text-[#1f1f1f]' : 'border-[#e2d6c0] text-[#6c655b]'
                  }`}
                >
                  <span>{label} {count}</span>
                  <span className={`text-[14px] tabular-nums ${b.filled ? 'text-[#7d5f31]' : 'text-[#6c655b]'}`}>{b.text}</span>
                </button>
              );
            })}
          </div>
          <div className="flex flex-wrap items-center justify-between gap-x-4 pt-2">
            <span className={flowUi.meta}>
              {t('menuBuilder.split.choosingFor').replace('{group}', groupWord).replace('{count}', String(active.count))}
            </span>
            {canCopy && (
              <button type="button" onClick={onCopy} className={`inline-flex min-h-11 items-center gap-1.5 text-[15px] text-[#7d5f31] ${flowUi.focus}`}>
                <Copy className="h-4 w-4" strokeWidth={1.5} aria-hidden="true" />
                {t(other.g === 'women' ? 'menuBuilder.split.copyFromWomen' : 'menuBuilder.split.copyFromMen')}
              </button>
            )}
          </div>
        </div>
      );
};

  // ---- Photo header --------------------------------------------
  // The header states the current answer, and falls back to the question.
  const eventName = selectedEventType ? t(`menuBuilder.eventType.types.${selectedEventType}.name`) : '';
  const dateLong = (opts: Intl.DateTimeFormatOptions) =>
    selectedDate ? new Date(selectedDate + 'T00:00:00').toLocaleDateString(localeTag, opts) : '';
  const venueText = locationUnknown ? t('menuBuilder.location.unknownShort') : selectedLocation?.label ?? '';
  const capitalise = (v: string) => v.charAt(0).toUpperCase() + v.slice(1);
  const eventImage = FLOW_EVENT_IMAGES[selectedEventType ?? 'wedding'];
  const isDishStep = currentDef.kind === 'menu';
  // Paid, but the office appointment still has to be chosen.
  const needsAppointment = paidReturn && paidInfo?.appointment === 'needed';
  // The appetizer cards put text beside the photo, so they need more width
  // before two fit next to each other.
  const dishGrid = `-mx-1 grid grid-cols-1 gap-4 sm:mx-0 sm:gap-6 lg:[overflow-wrap:normal] ${
    currentDef.category === 'appetizer' ? 'lg:max-w-[620px] min-[1360px]:max-w-none min-[1360px]:grid-cols-2' : 'lg:grid-cols-2'
  }`;
  const { image: heroImage, images: heroImages, ...hero } = ((): Omit<Parameters<typeof FlowHero>[0], 'images' | 'lang'> & { image: string; images?: string[] } => {
    const question = (key: string) => ({
      title: t(`menuBuilder.${key}.title`),
      subtitle: t(`menuBuilder.${key}.subtitle`),
    });
    switch (currentDef.kind) {
      case 'event':
        return {
          image: eventImage,
          tall: true,
          ...(selectedEventType
            ? { title: eventName, subtitle: t(`menuBuilder.eventType.types.${selectedEventType}.description`) }
            : question('eventType')),
        };
      case 'date':
        return {
          image: STEP_PHOTOS.date,
          ...(selectedDate
            ? {
                title: dateLong({ day: 'numeric', month: 'long', year: 'numeric' }),
                subtitle: capitalise(dateLong({ weekday: 'long' })),
              }
            : question('datePicker')),
        };
      case 'location': {
        const [name, ...rest] = (selectedLocation?.label ?? '').split(',');
        return {
          image: STEP_PHOTOS.location,
          ...(locationUnknown
            ? { title: t('menuBuilder.location.unknownShort') }
            : selectedLocation
            ? { title: name, subtitle: rest.join(',').trim() }
            : question('location')),
        };
      }
      case 'guests':
        return {
          image: STEP_PHOTOS.guests,
          position: '50% 60%',
          tall: true,
          big: true,
          title: <RollingNumber value={guestCount} />,
          subtitle: t('menuBuilder.guestCount.guests').toLowerCase(),
        };
      case 'starterTemp':
        return { image: STEP_PHOTOS.starterTemp, position: '50% 70%', ...question('starterTemp') };
      case 'menu': {
        const cat = currentDef.category!;
        const image = STEP_PHOTOS[cat];
        const names = activeItems.filter((i) => i.category === cat).map((i) => i.name);
        return {
          image,
          title: t(`menuBuilder.categories.${cat}`),
          subtitle: names.length ? names.join(', ') : cat === 'appetizer' ? t('menuBuilder.hapjes.choose') : undefined,
        };
      }
      case 'service':
        return { image: STEP_PHOTOS.service, position: '50% 22%', tall: true, ...question('extras') };
      case 'decor': {
        const chosen = isMenActive ? decorationMen : decoration;
        return {
          image: STEP_PHOTOS.decor,
          images: chosen ? decorationImages(chosen) : undefined,
          ...(chosen
            ? { title: t(`menuBuilder.decoration.collections.${chosen}.name`), subtitle: t('menuBuilder.decoration.subtitle') }
            : question('decoration')),
        };
      }
      case 'time':
        return {
          image: STEP_PHOTOS.time,
          tall: true,
          ...(eventStart && eventEnd
            ? { title: `${eventStart} – ${eventEnd}`, subtitle: foodTime ? `${t('menuBuilder.eventTime.foodLabel')} ${foodTime}` : undefined }
            : question('eventTime')),
        };
      default:
        return {
          image: eventImage,
          tall: true,
          title: eventName || t('menuBuilder.review.title'),
          subtitle: [capitalise(dateLong({ weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })), venueText].filter(Boolean).join(', '),
        };
    }
  })();

  // ---- warm or cold starter --------------------------------------
  const renderStarterTemp = () => (
    <motion.div key="step-startertemp" {...stepMotion}>
      {splitOn &&
        renderGroupSwitch({
          badge: (g) => {
            const temp = g === 'men' ? starterTempMen : starterTemp;
            return { text: temp ? t(`menuBuilder.starterTemp.${temp}.name`) : '–', filled: temp != null };
          },
          canCopy: (isMenActive ? starterTemp : starterTempMen) != null && starterTemp !== starterTempMen,
          onCopy: copyStarterTempFromOther,
        })}
      <div className="lg:grid lg:grid-cols-2 lg:gap-7">
      {([
        { temp: 'hot' as StarterTemp, image: STARTER_TEMP_PHOTOS.hot },
        { temp: 'cold' as StarterTemp, image: STARTER_TEMP_PHOTOS.cold },
      ]).map(({ temp, image }) => {
        const on = activeStarterTemp === temp;
        const otherHas = splitOn && (isMenActive ? starterTemp : starterTempMen) === temp;
        return (
          <button
            key={temp}
            type="button"
            aria-pressed={on}
            onClick={() => handleStarterTempSelect(temp)}
            className={`flex w-full items-center gap-4 py-4 text-left lg:grid lg:grid-cols-[1fr_auto] lg:content-start lg:items-start lg:gap-y-5 lg:border-0 lg:hover:opacity-90 ${flowUi.row} ${flowUi.focus}`}
          >
            <span className="relative h-[116px] w-[104px] shrink-0 overflow-hidden rounded-[3px] bg-[#33231c] lg:col-span-2 lg:h-[min(400px,44vh)] lg:w-full">
              <Image src={image} alt="" fill sizes={STARTER_TEMP_SIZES} className="object-cover" />
            </span>
            <span className="min-w-0 flex-1">
              <span className={`block ${flowUi.heading}`}>{t(`menuBuilder.starterTemp.${temp}.name`)}</span>
              <span className={`mt-1 block ${flowUi.meta}`}>{t(`menuBuilder.starterTemp.${temp}.description`)}</span>
              {otherHas && <span className="mt-1.5 block text-[14px] text-[#7d5f31]">{otherHint.label}</span>}
            </span>
            <FlowMark on={on} />
          </button>
        );
      })}
      </div>
    </motion.div>
  );

  // ---- review ------------------------------------------------------
  const renderReview = () => {
    const stepOf = (kind: StepKind) => STEP_DEFS.find((d) => d.kind === kind)!.step;
    const dishPrice = (item: MenuItem) =>
      item.included
        ? t('menuBuilder.review.included')
        : item.flatFee
        ? `${formatEuro(item.surcharge)} ${t('menuBuilder.review.flatFee')}`
        : `+${formatEuro(item.surcharge)}`;
    const menus = splitOn
      ? [
          { key: 'women', label: `${t('menuBuilder.split.women')} (${womenCount})`, items: [...pricedSelectedItems].sort(byCourse) },
          { key: 'men', label: `${t('menuBuilder.split.men')} (${menCount})`, items: [...pricedMenItems].sort(byCourse) },
        ]
      : [{ key: 'all', label: '', items: [...pricedSelectedItems].sort(byCourse) }];
    const row = (label: string, step: FlowStep, body: ReactNode, comeBack = true, wide = false) => (
      <div className={`py-4 ${flowUi.row} ${wide ? 'lg:col-span-2' : ''}`}>
        <div className="flex items-start justify-between gap-4">
          <p className={flowUi.meta}>{label}</p>
          {!paidReturn && <button
            type="button"
            onClick={() => editFromReview(step, comeBack)}
            aria-label={`${EDIT_LABEL[lang]}: ${label}`}
            className={`-my-3 -mr-2 flex min-h-11 items-center px-2 text-[15px] text-[#7d5f31] ${flowUi.focus}`}
          >
            {EDIT_LABEL[lang]}
          </button>}
        </div>
        <div className="mt-0.5 text-[17px] leading-snug text-[#1f1f1f]">{body}</div>
      </div>
    );
    return (
      <div className="lg:grid lg:grid-cols-2 lg:gap-x-11">
        {row(t('menuBuilder.review.eventLabel'), stepOf('event'), eventName)}
        {row(
          t('menuBuilder.review.eventDateLabel'),
          stepOf('date'),
          capitalise(dateLong({ weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }))
        )}
        {row(
          t('menuBuilder.review.locationLabel'),
          stepOf('location'),
          <>
            {venueText || '—'}
            <span className={`block ${flowUi.meta}`}>
              {t('menuBuilder.review.transportLabel')}: {locationUnknown ? t('menuBuilder.location.onRequest') : formatEuro(transportFee)}
            </span>
          </>
        )}
        {row(
          t('menuBuilder.review.guestsLabel'),
          stepOf('guests'),
          <>
            {guestCount}
            <span className={`block ${flowUi.meta}`}>
              {womenCount} {t('menuBuilder.guestCount.womenWord')}, {menCount} {t('menuBuilder.guestCount.menWord')}
            </span>
          </>
        )}
        {row(
          t('menuBuilder.review.menuSelectionLabel'),
          stepOf('menu'),
          <div className={`space-y-4 pt-1 ${splitOn ? 'lg:grid lg:grid-cols-2 lg:gap-x-11 lg:space-y-0' : ''}`}>
            {menus.map((m) => (
              <div key={m.key} className={`space-y-2 ${splitOn ? '' : 'lg:grid lg:grid-cols-2 lg:gap-x-11 lg:gap-y-2 lg:space-y-0'}`}>
                {m.label && <p className="text-[15px] text-[#7d5f31]">{m.label}</p>}
                {m.items.map((item) => (
                  <div key={item.id} className="flex items-baseline justify-between gap-4">
                    <span className="min-w-0 flex-1">{item.name}</span>
                    <span className={`shrink-0 ${flowUi.meta}`}>{dishPrice(item)}</span>
                  </div>
                ))}
              </div>
            ))}
          </div>,
          false,
          true
        )}
        {row(
          t('menuBuilder.review.serviceLabel'),
          stepOf('service'),
          <ul className="space-y-1">
            {serviceSummary.split(' · ').map((part) => (
              <li key={part}>{part}</li>
            ))}
          </ul>
        )}
        {row(
          t('menuBuilder.review.decorationLabel'),
          stepOf('decor'),
          decorationLines.length ? decorationLines.map((line) => <p key={line}>{line}</p>) : t('menuBuilder.decoration.noneSelected')
        )}
        {timesSummary &&
          row(t('menuBuilder.eventTime.title'), stepOf('time'), timesSummary.split(' · ').map((part) => <p key={part}>{part}</p>), true, true)}

        <div className="flex flex-wrap items-end justify-between gap-x-4 gap-y-1 pt-6 lg:col-span-2 lg:pt-8">
          <p className="text-[17px] text-[#1f1f1f]">{t('menuBuilder.review.estimatedTotal')}</p>
          <p className="font-serif text-[36px] leading-none lg:text-[52px] text-[#1f1f1f]">{totalPrice != null ? `€${totalPrice.toLocaleString('nl-NL', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}` : '…'}</p>
        </div>
        <p className={`mt-3 lg:col-span-2 ${flowUi.meta}`}>{fillPriceText(t('menuBuilder.review.priceDisclaimer'), lang, prices)}</p>
      </div>
    );
  };

  // ---- Step content -------
  const renderStepContent = () => (
    <>
      {/* Step 1: Event Type Selection */}
      {currentStep === 1 && (
        <motion.div key="step-1" {...stepMotion}>
          <div>
            <EventTypeSelector selectedEventType={selectedEventType} onEventTypeChange={handleEventTypeSelect} />
          </div>
        </motion.div>
      )}

      {/* Step: Starter temperature — warm of koud */}
      {currentDef.kind === 'starterTemp' && renderStarterTemp()}
      

      {/* Course steps: Hapjes / Voorgerechten / Hoofdgerechten / Desserts */}
      {currentDef.kind === 'menu' && activeMenuCategory && (
        <motion.div key={`menu-${activeMenuCategory}`} {...stepMotion}>
          <div>
            {/* Course title */}
            <div className={'mb-5 space-y-3 empty:hidden'}>
              
              {splitOn &&
                (() => {
                  const cat = activeMenuCategory;
                  const inCourse = (items: MenuItem[]) => items.filter((i) => i.category === cat);
                  const mine = inCourse(activeItems);
                  const theirs = inCourse(isMenActive ? selectedItems : menItems);
                  return renderGroupSwitch({
                    badge: (g) => {
                      const n = inCourse(g === 'men' ? menItems : selectedItems).length;
                      return { text: cat === 'appetizer' ? `${n}/${APPETIZER_MAX}` : n, filled: n > 0 };
                    },
                    canCopy:
                      theirs.length > 0 &&
                      !(mine.length === theirs.length && mine.every((i) => theirs.some((x) => x.id === i.id))),
                    onCopy: copyFromOtherGroup,
                  });
                })()}
              {activeMenuCategory === 'appetizer' && (
                <div className="flex items-center justify-between gap-4">
                  <p className={`first-letter:uppercase ${flowUi.meta}`}>{t('menuBuilder.hapjes.included')}</p>
                  <p className="shrink-0 text-[15px] text-[#7d5f31]" aria-live="polite">
                    {t('menuBuilder.hapjes.counter').replace('{count}', String(appetizerCount))}
                  </p>
                </div>
              )}
              
            </div>

            {/* Sub-Category Selector (hidden when there's only one option) */}
            {activeSubCategories.length > 1 && (
              <div className="-mx-5 mb-5 lg:mx-0 overflow-x-auto overflow-y-hidden overscroll-x-contain border-b border-[#e2d6c0] scrollbar-hide">
                <div className="flex w-max min-w-full gap-6 px-5 lg:gap-9 lg:px-0">
                  {activeSubCategories.map((sub) => {
                    const on = selectedSubCategory === sub;
                    return (
                      <button
                        key={sub}
                        type="button"
                        aria-pressed={on}
                        onClick={() => setSelectedSubCategory(on ? null : sub)}
                        className={`min-h-12 whitespace-nowrap border-b-2 text-[17px] transition-colors duration-200 ${flowUi.focus} ${
                          on ? 'border-[#a47c3e] text-[#1f1f1f]' : 'border-transparent text-[#6c655b]'
                        }`}
                      >
                        {t(`menuBuilder.subCategories.${sub}`)}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}
            

            {/* Populair: admin-picked dishes for this course, above the regular list */}
            {popularItems.length > 0 && (
              <section aria-labelledby="menu-popular-heading" className="mb-10 sm:mb-14">
                <DishGroupHeading id="menu-popular-heading" star>
                  {t('menuBuilder.popularGroup')}
                </DishGroupHeading>
                <div className={dishGrid}>
                  {popularItems.map((item, index) => (
                    <motion.div
                      key={`popular-${item.id}`}
                      initial={{ opacity: 0, y: 16 }}
                      animate={{ opacity: 1, y: 0, transition: { duration: 0.4, ease: EASE_OUT, delay: Math.min(index, 6) * 0.04 } }}
                    >
                      <MenuCard
                        item={item}
                        isSelected={selectedIds.has(item.id)}
                        onSelect={handleSelectItem}
                        disabled={item.category === 'appetizer' && appetizerCount >= APPETIZER_MAX}
                        otherGroupHint={otherIds?.has(item.id) ? otherHint : null}
                      />
                    </motion.div>
                  ))}
                </div>
              </section>
            )}
            {popularItems.length > 0 && (
              <DishGroupHeading id="menu-all-heading">{t('menuBuilder.allDishesGroup')}</DishGroupHeading>
            )}

            {/* Menu Items Grid */}
            <div className={dishGrid}>
              <AnimatePresence mode="popLayout" initial={false}>
                {filteredItems.map((item, index) => (
                  <motion.div
                    key={item.id}
                    layout="position"
                    initial={{ opacity: 0, y: 16 }}
                    animate={{ opacity: 1, y: 0, transition: { duration: 0.4, ease: EASE_OUT, delay: Math.min(index, 6) * 0.04 } }}
                    exit={{ opacity: 0, scale: 0.97, transition: { duration: 0.18 } }}
                    transition={{ layout: { duration: 0.4, ease: EASE_OUT } }}
                  >
                    <MenuCard
                      item={item}
                      isSelected={selectedIds.has(item.id)}
                      onSelect={handleSelectItem}
                      disabled={item.category === 'appetizer' && appetizerCount >= APPETIZER_MAX}
                      otherGroupHint={otherIds?.has(item.id) ? otherHint : null}
                    />
                  </motion.div>
                ))}
              </AnimatePresence>
            </div>

            <p className={`mt-6 ${flowUi.meta}`}>
              {t('menuBuilder.imageDisclaimer')}
            </p>
          </div>
        </motion.div>
      )}

      {/* Step: Guest Count */}
      {currentDef.kind === 'guests' && (
        <motion.div key="step-3" {...stepMotion}>
          <div>
            <GuestCountSelector
              guestCount={guestCount}
              onGuestCountChange={handleGuestPreset}
              women={womenCount}
              men={menCount}
              onWomenChange={handleWomenChange}
              onMenChange={handleMenChange}
              splitMenu={splitMenu}
              onSplitMenuChange={handleSplitMenuChange}
            />
          </div>
        </motion.div>
      )}

      {/* Step: Service (included + luxe upgrades) */}
      {currentDef.kind === 'service' && (
        <motion.div key="step-4" {...stepMotion}>
          <div>
            <ServiceSelector
              coffeeLuxe={coffeeLuxe}
              cookiesLuxe={cookiesLuxe}
              onCoffeeLuxeToggle={setCoffeeLuxe}
              onCookiesLuxeToggle={setCookiesLuxe}
              tableExtras={tableExtras}
              onToggleTableExtra={(id) =>
                setTableExtras((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]))
              }
              cookieBuffet={cookieBuffet}
              onCookieBuffetToggle={setCookieBuffet}
              teaShow={teaShow}
              onTeaShowChange={setTeaShow}
            />
          </div>
        </motion.div>
      )}

      {/* Step: Decoration */}
      {currentDef.kind === 'decor' && (
        <motion.div key="step-5" {...stepMotion}>
          <div>
            <DecorationSelector
              selection={isMenActive ? decorationMen : decoration}
              onSelect={selectDecoration}
              {...(splitOn
                ? {
                    groupKey: activeGroup,
                    otherSelection: isMenActive ? decoration : decorationMen,
                    otherHint,
                    header: renderGroupSwitch({
                      ariaLabel: t('menuBuilder.split.decorFor'),
                      badge: (g) => {
                        const chosen = (g === 'men' ? decorationMen : decoration) != null;
                        return { text: chosen ? <Check className="h-3 w-3" strokeWidth={3} aria-hidden="true" /> : '–', filled: chosen };
                      },
                      canCopy: (isMenActive ? decoration : decorationMen) != null && decoration !== decorationMen,
                      onCopy: copyDecorationFromOther,
                    }),
                  }
                : {})}
            />
          </div>
        </motion.div>
      )}

      {/* Step: Date */}
      {currentDef.kind === 'date' && (
        <motion.div key="step-date" {...stepMotion}>
          <div>
            <DatePickerSelector selectedDate={selectedDate} onDateChange={handleDateSelect} />
          </div>
        </motion.div>
      )}

      {/* Step: Event timing — start / food served / end */}
      {currentDef.kind === 'time' && (
        <motion.div key="step-time" {...stepMotion}>
          <div>
            <EventTimeSelector
              eventStart={eventStart}
              eventEnd={eventEnd}
              foodTime={foodTime}
              onEventStartChange={setEventStart}
              onEventEndChange={setEventEnd}
              onFoodTimeChange={setFoodTime}
            />
          </div>
        </motion.div>
      )}

      {/* Step: Location (venue → transport cost) */}
      {currentDef.kind === 'location' && (
        <motion.div key="step-location" {...stepMotion}>
          <div>
            <LocationSelector
              selectedLocation={selectedLocation}
              onLocationChange={handleLocationSelect}
              unknown={locationUnknown}
              onUnknownChange={handleLocationUnknown}
            />
          </div>
        </motion.div>
      )}

      {/* Step: Review (summary + PDF + scheduling) */}
      {currentDef.kind === 'review' && (
        <motion.div key="step-review" {...stepMotion}>
          <div>
            <motion.div initial={{ opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }}>
                <div className="max-w-3xl mx-auto space-y-6 sm:space-y-8">
                  

                  {/* Paid in another browser: there is no saved menu to show here */}
                  {(!paidReturn || selectedEventType) && renderReview()}

                  {/* Summary Card */}
                  

                  {/* Download PDF Button */}
                  <motion.button
                    whileHover={{ y: -3 }}
                    whileTap={{ scale: 0.98 }}
                    transition={{ type: 'spring', stiffness: 320, damping: 22 }}
                    onClick={handleDownloadPDF}
                    className={`relative flex min-h-[56px] w-full items-center justify-center gap-2.5 rounded-[4px] border border-[#c9b58f] px-4 text-[16px] text-[#1f1f1f] ${flowUi.focus}`}
                  >
                    
                    <svg className="relative w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 10v6m0 0l-3-3m3 3l3-3m2 8H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
                    </svg>
                    <span className="relative">{t('menuBuilder.buttons.downloadPDF')}</span>
                  </motion.button>

                  {/* Reserve (deposit) or schedule an office appointment */}
                  <div ref={bookingRef} className="scroll-mt-4 lg:max-w-[640px]">
                  {paidReturn ? (
                  <ReservationStatus
                    info={paidInfo}
                    eventDate={selectedDate}
                    onAppointment={(startISO) => setPaidInfo((p) => ({ ...p, appointment: 'booked', appointmentISO: startISO }))}
                    onStartOver={startOver}
                  />
                  ) : quote && selectionComplete && (
                  <BookingActions
                    totalPrice={quote.total}
                    deposit={quote.deposit}
                    eventDate={selectedDate}
                    eventType={selectedEventType ? t(`menuBuilder.eventType.types.${selectedEventType}.name`) : ''}
                    guestCount={guestCount}
                    eventStart={eventStart}
                    eventEnd={eventEnd}
                    foodTime={foodTime}
                    offerteSummary={offerteSummary}
                    quoteSelection={quoteSelection}
                    paymentFailed={paymentFailed}
                    onChangeDate={() => editFromReview(stepWithKind('date'))}
                  />
                  )}
                  </div>
                </div>
              </motion.div>
          </div>
        </motion.div>
      )}
    </>
  );

    // Live total is meaningful once we're into menu/service/decor (after guests),
  // not on the event, date, or final review screens.
  const showLiveTotal = ['location', 'guests', 'menu', 'service', 'decor'].includes(currentDef.kind);

  return (
    // reducedMotion="user": visitors who ask the OS for less motion get instant
    // state changes instead of slides and springs.
    <PricesProvider prices={prices}>
    <MotionConfig reducedMotion="user">
    {createPortal(
            <AnimatePresence>
              {flowOpen && (
                <motion.div
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  exit={{ opacity: 0 }}
                  transition={{ duration: 0.25 }}
                  role="dialog"
                  aria-modal="true"
                  aria-label={t('menuBuilder.title')}
                  style={{ '--flow-photo': isDishStep ? '22vw' : '38.9vw' } as CSSProperties}
                  className="fixed inset-0 z-[80] flex h-dvh flex-col bg-[#f7f3ec] [overflow-wrap:anywhere] lg:pl-[var(--flow-photo)]"
                >
                  {/* Top bar over the photo header; solid once the photo has scrolled away */}
                  <div
                    className={`absolute inset-x-0 top-0 z-20 px-5 pt-[max(0.25rem,env(safe-area-inset-top))] text-white transition-colors duration-300 lg:static lg:mx-auto lg:w-full lg:max-w-[1160px] lg:px-10 lg:pt-7 lg:text-[#1f1f1f] ${isDishStep ? '' : 'xl:px-16'} ${barSolid ? 'max-lg:bg-[#33231c]' : ''}`}
                  >
                    <div className="grid grid-cols-[44px_1fr_44px] items-center lg:grid-cols-[1fr_auto_44px]">
                      {currentStep > 1 && !paidReturn ? (
                        <button
                          type="button"
                          onClick={handlePrevStep}
                          aria-label={t('menuBuilder.buttons.back')}
                          className="-ml-3 flex h-12 w-11 items-center lg:hidden justify-center outline-none focus-visible:ring-2 focus-visible:ring-[#dcb673]"
                        >
                          <ChevronLeft className="h-6 w-6" strokeWidth={1.5} />
                        </button>
                      ) : (
                        <Image src="/logo-mark.png" alt="" width={20} height={36} className="h-9 w-auto lg:hidden" />
                      )}
                      <p className="text-center text-[15px] leading-tight lg:text-left lg:text-[19px]" aria-live="polite">
                        {stepLabels[currentStep - 1].label}
                        {splitOn && (activeMenuCategory || currentDef.kind === 'starterTemp' || currentDef.kind === 'decor')
                          ? `, ${t(`menuBuilder.split.${activeGroup}`).toLowerCase()}`
                          : ''}
                        <span className="sr-only"> {currentStep} / {TOTAL_STEPS}</span>
                      </p>
                      <span aria-hidden="true" className="hidden pr-4 text-[16px] text-[#6c655b] lg:block">
                        {currentStep} {OF_LABEL[lang]} {TOTAL_STEPS}
                      </span>
                      <button
                        type="button"
                        onClick={() => setFlowOpen(false)}
                        aria-label={{ nl: 'Sluiten', en: 'Close', fr: 'Fermer' }[lang]}
                        className="-mr-3 flex h-12 w-11 items-center justify-center justify-self-end outline-none lg:hover:opacity-60 focus-visible:ring-2 focus-visible:ring-[#dcb673]"
                      >
                        <X className="h-6 w-6" strokeWidth={1.5} />
                      </button>
                    </div>
                    {/* One thin line; earlier steps stay tappable */}
                    <div className="flex lg:gap-[5px]">
                      {stepLabels.map((s) => (
                        <button
                          key={s.step}
                          type="button"
                          onClick={() => { setCurrentStep(s.step as FlowStep); scrollToBuilder(); }}
                          disabled={paidReturn || s.step >= currentStep}
                          aria-label={s.label}
                          className="h-6 flex-1 pb-4 pt-1.5 lg:enabled:hover:opacity-60"
                        >
                          <span className={`block h-[2px] transition-colors duration-300 ${s.step <= currentStep ? 'bg-[#dcb673] lg:bg-[#a47c3e]' : 'bg-white/35 lg:bg-[#ddd2bf]'}`} />
                        </button>
                      ))}
                    </div>
                  </div>

                  {/* Scrollable content — data-lenis-prevent lets this scroll natively
                      while Lenis keeps the background locked. */}
                  <div
                    ref={flowScrollRef}
                    tabIndex={-1}
                    data-lenis-prevent
                    onScroll={(e) => {
                      const hero = e.currentTarget.firstElementChild as HTMLElement | null;
                      setBarSolid(e.currentTarget.scrollTop > (hero?.offsetHeight ?? 250) - 84);
                    }}
                    className="flex-1 overflow-y-auto overscroll-contain outline-none [-webkit-overflow-scrolling:touch]"
                  >
                    <FlowHero {...hero} images={heroImages ?? [heroImage]} narrow={isDishStep} lang={lang} />
                    <div className={`px-5 pb-8 pt-4 sm:px-8 lg:mx-auto lg:max-w-[1160px] lg:px-10 lg:pb-12 lg:pt-5 ${isDishStep ? '' : 'xl:px-16'}`}>
                      {renderStepContent()}
                    </div>
                  </div>

                  {/* Bottom bar */}
                  <div className="shrink-0 border-t border-[#e2d6c0] bg-[#f7f3ec] px-5 pt-3 pb-[max(1rem,env(safe-area-inset-bottom))] lg:px-0 lg:py-5">
                    <div className={`lg:mx-auto lg:flex lg:max-w-[1160px] lg:flex-wrap lg:items-center lg:justify-end lg:gap-x-6 lg:px-10 ${isDishStep ? '' : 'xl:px-16'}`}>
                    {getValidationMessage() && (
                      <p className="mb-2 text-center text-[14px] text-[#7d5f31] lg:order-first lg:mb-3 lg:w-full lg:text-right lg:text-[16px]">{getValidationMessage()}</p>
                    )}
                    {showLiveTotal && (
                      <p className="mb-2.5 flex items-baseline justify-between text-[15px] text-[#6c655b] lg:mb-0 lg:gap-3 lg:whitespace-nowrap lg:text-[16px]">
                        {t('menuBuilder.review.startingFrom')}
                        <span className="font-serif text-[20px] leading-tight text-[#1f1f1f] lg:text-[26px]">
                          {totalPrice != null ? <AnimatedTotal value={totalPrice} format={formatTotalCompact} /> : '…'}
                        </span>
                      </p>
                    )}
                    <div className="flex items-stretch gap-2.5 lg:contents">
                      {currentStep > 1 && !paidReturn && (
                        <button
                          type="button"
                          onClick={handlePrevStep}
                          aria-label={t('menuBuilder.buttons.back')}
                          className={`flex w-14 shrink-0 items-center justify-center rounded-[4px] border border-[#c9b58f] text-[#1f1f1f] active:bg-[#efe6d6] lg:order-first lg:mr-auto lg:h-14 lg:hover:bg-[#efe6d6] ${flowUi.focus}`}
                        >
                          <ChevronLeft className="h-5 w-5" strokeWidth={1.5} />
                        </button>
                      )}
                      {currentStep < TOTAL_STEPS ? (
                        <button
                          type="button"
                          onClick={handleNextStep}
                          disabled={!canProceedToNextStep()}
                          className={`relative flex min-h-14 flex-1 items-center justify-center gap-3 lg:w-[300px] lg:flex-none rounded-[4px] px-3 text-[13px] font-medium uppercase tracking-[0.14em] transition-colors ${flowUi.focus} ${
                            canProceedToNextStep()
                              ? 'bg-gradient-to-r from-[#cda769] via-[#C19A5B] to-[#b8905a] text-[#1f1f1f] active:brightness-95 lg:hover:brightness-105'
                              : 'bg-[#e9e0cf] text-[#766a58]'
                          }`}
                        >
                          <span aria-hidden="true" className="pointer-events-none absolute inset-[5px] rounded-[2px] border border-white/40" />
                          {nextLabel}
                          <ChevronRight className="h-4 w-4" strokeWidth={1.75} />
                        </button>
                      ) : paidReturn && !needsAppointment ? (
                        <button
                          type="button"
                          onClick={() => setFlowOpen(false)}
                          className={`min-h-14 flex-1 rounded-[4px] border border-[#33231c] px-3 text-[13px] lg:w-[300px] lg:flex-none font-medium uppercase tracking-[0.14em] text-[#33231c] active:bg-[#33231c] active:text-[#f0d6a6] ${flowUi.focus}`}
                        >
                          {t('menuBuilder.buttons.done')}
                        </button>
                      ) : (
                        // Not reserved yet: no "done" here, only the way to the last steps.
                        <button
                          type="button"
                          onClick={() => bookingRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' })}
                          className={`relative flex min-h-14 flex-1 items-center justify-center gap-3 rounded-[4px] bg-gradient-to-r from-[#cda769] via-[#C19A5B] to-[#b8905a] px-3 text-[13px] font-medium uppercase tracking-[0.14em] text-[#1f1f1f] lg:w-[300px] lg:flex-none lg:hover:brightness-105 ${flowUi.focus}`}
                        >
                          <span aria-hidden="true" className="pointer-events-none absolute inset-[5px] rounded-[2px] border border-white/40" />
                          {needsAppointment ? t('menuBuilder.booking.parts.appointment') : BOOK_LABEL[lang]}
                          <ChevronRight className="h-4 w-4" strokeWidth={1.75} />
                        </button>
                      )}
                    </div>
                    </div>
                  </div>
                </motion.div>
              )}
            </AnimatePresence>,
            document.body
    )}
    </MotionConfig>
    </PricesProvider>
  );
}

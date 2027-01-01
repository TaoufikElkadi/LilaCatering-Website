// What the visitor has chosen so far, kept in their own browser so they can
// leave and come back. The menu stays for 30 days; the contact details only
// until the tab is closed. Nothing here is trusted: the server checks it all.

const DRAFT = 'lila-menu';
const PAYMENT = 'lila-payment';
const CONTACT = 'lila-contact';
const KEEP_MS = 30 * 86400000;

function read<T>(key: string, store: 'localStorage' | 'sessionStorage'): T | null {
  if (typeof window === 'undefined') return null;
  try {
    const saved = JSON.parse(window[store].getItem(key) ?? 'null') as { at?: number; data?: T } | null;
    if (!saved?.data || typeof saved.at !== 'number' || Date.now() - saved.at > KEEP_MS) return null;
    return saved.data;
  } catch {
    return null;
  }
}

function write(key: string, store: 'localStorage' | 'sessionStorage', data: unknown) {
  try {
    if (data == null) window[store].removeItem(key);
    else window[store].setItem(key, JSON.stringify({ at: Date.now(), data }));
  } catch {
    /* storage full or blocked: the builder still works, it just isn't remembered */
  }
}

export interface MenuDraft {
  step: number;
  /** Step opened with "Wijzig" from the review, if any. */
  editStep: number | null;
  eventType: string | null;
  date: string;
  eventStart: string;
  eventEnd: string;
  foodTime: string;
  women: number;
  men: number;
  guests: number;
  dishes: string[];
  dishesMen: string[];
  split: boolean;
  starterTemp: string | null;
  starterTempMen: string | null;
  decoration: string | null;
  decorationMen: string | null;
  coffeeLuxe: boolean;
  cookiesLuxe: boolean;
  tableExtras: string[];
  teaShow: string;
  cookieBuffet: boolean;
  location: unknown;
  locationUnknown: boolean;
}

export const readDraft = () => read<Partial<MenuDraft>>(DRAFT, 'localStorage');
export const saveDraft = (draft: MenuDraft) => write(DRAFT, 'localStorage', draft);

export interface ContactDraft {
  firstName: string;
  lastName: string;
  email: string;
  phone: string;
  address: string;
  postcode: string;
  city: string;
  /** Chosen start of the office appointment. */
  slotISO: string;
}
export const readContact = () => read<Partial<ContactDraft>>(CONTACT, 'sessionStorage');
export const saveContact = (contact: ContactDraft) => write(CONTACT, 'sessionStorage', contact);

/** The Mollie payment of this browser, from the moment checkout starts; `paid` once it is a reservation. */
export const readPayment = (): { id: string; paid: boolean } | null => {
  const p = read<{ id?: unknown; paid?: unknown }>(PAYMENT, 'localStorage');
  return typeof p?.id === 'string' && /^tr_[A-Za-z0-9]{5,40}$/.test(p.id) ? { id: p.id, paid: p.paid === true } : null;
};
export const savePayment = (id: string | null, paid = false) => write(PAYMENT, 'localStorage', id ? { id, paid } : null);

/** Start over with an empty menu. */
export function clearAll() {
  write(DRAFT, 'localStorage', null);
  write(PAYMENT, 'localStorage', null);
  write(CONTACT, 'sessionStorage', null);
}

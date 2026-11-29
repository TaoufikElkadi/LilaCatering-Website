'use client';

import Image from 'next/image';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { DECORATION_IDS, type DecorationId } from '@/lib/decoration';
import { MAX_POPULAR_DISHES, type PriceConfig } from '@/lib/price-config';
import type { PriceErrors } from '@/lib/price-validate';
import type { CurrentPrices, HistoryEntry } from '@/lib/priceStore';
import { formatDateTime, formatEuro, formatEuroInput, parseDutchNumber, roundCents } from '@/lib/admin-format';
import {
  diffConfigs,
  fromForm,
  newKey,
  scalarFields,
  toForm,
  type AdminLabels,
  type Change,
  type DecoMode,
  type DishInfo,
  type FieldKind,
  type FormState,
} from './model';
import { Button, Dialog, FieldError, NumberInput, Section, Segmented, Toggle, cx } from './ui';

interface Props {
  user: string;
  initial: CurrentPrices;
  initialHistory: HistoryEntry[];
  labels: AdminLabels;
  storeConfigured: boolean;
}

interface Example {
  total: number;
  deposit: number;
}
interface PreviewData {
  example: { guests: number; dishes: string[]; decoration: string; venue: string };
  before: Example;
  after: Example;
}

const SECTIONS = [
  ['basis', 'Basis & gasten'],
  ['gerechten', 'Gerechten'],
  ['service', "Service & extra's"],
  ['decoratie', 'Decoratie'],
  ['transport', 'Transport'],
  ['aanbetaling', 'Aanbetaling & BTW'],
  ['kortingscodes', 'Kortingscodes'],
  ['geschiedenis', 'Geschiedenis'],
] as const;

const COURSES: { id: DishInfo['category']; title: string }[] = [
  { id: 'appetizer', title: 'Hapjes' },
  { id: 'starter', title: 'Voorgerechten' },
  { id: 'main', title: 'Hoofdgerechten' },
  { id: 'dessert', title: 'Desserts' },
];

const displayName = (u: string) => u.charAt(0).toUpperCase() + u.slice(1);

async function api<T>(url: string, init?: RequestInit): Promise<{ ok: true; data: T } | { ok: false; status: number; error: string; errors?: PriceErrors }> {
  try {
    const res = await fetch(url, { ...init, headers: { 'Content-Type': 'application/json', ...(init?.headers ?? {}) } });
    const data = await res.json().catch(() => ({}));
    if (res.status === 401) {
      window.location.assign('/admin/login');
      return { ok: false, status: 401, error: 'Je sessie is verlopen. Log opnieuw in.' };
    }
    if (!res.ok) return { ok: false, status: res.status, error: data.error || 'Er ging iets mis.', errors: data.errors };
    return { ok: true, data: data as T };
  } catch {
    return { ok: false, status: 0, error: 'Geen verbinding. Controleer je internet en probeer het opnieuw.' };
  }
}

export default function AdminApp({ user, initial, initialHistory, labels, storeConfigured }: Props) {
  const [saved, setSaved] = useState<CurrentPrices>(initial);
  const [history, setHistory] = useState<HistoryEntry[]>(initialHistory);
  const fields = useMemo(() => scalarFields(saved.config, labels), [saved.config, labels]);
  const [form, setForm] = useState<FormState>(() => toForm(initial.config, scalarFields(initial.config, labels)));
  const [serverErrors, setServerErrors] = useState<PriceErrors>({});
  const [dialog, setDialog] = useState<null | { kind: 'save' } | { kind: 'restore'; entry: HistoryEntry }>(null);
  const [preview, setPreview] = useState<{ loading: boolean; data?: PreviewData; error?: string }>({ loading: false });
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<{ tone: 'ok' | 'error'; text: string } | null>(null);
  const [dishFilter, setDishFilter] = useState('');
  const [openNames, setOpenNames] = useState<Set<string>>(() => new Set());

  const { config: draft, errors: clientErrors } = useMemo(() => fromForm(form, saved.config, fields), [form, saved.config, fields]);
  const errors = useMemo(() => ({ ...serverErrors, ...clientErrors }), [serverErrors, clientErrors]);
  const changes = useMemo(() => diffConfigs(saved.config, draft, fields, labels), [saved.config, draft, fields, labels]);
  const changed = useMemo(() => new Set(changes.map((c) => c.key)), [changes]);
  const errorCount = Object.keys(errors).length;
  const dirty = changes.length > 0 || errorCount > 0;

  useEffect(() => {
    if (!dirty) return;
    const onUnload = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = '';
    };
    window.addEventListener('beforeunload', onUnload);
    return () => window.removeEventListener('beforeunload', onUnload);
  }, [dirty]);

  useEffect(() => {
    if (!notice) return;
    const t = setTimeout(() => setNotice(null), notice.tone === 'ok' ? 5000 : 9000);
    return () => clearTimeout(t);
  }, [notice]);

  const edit = useCallback((fn: (f: FormState) => FormState) => {
    setServerErrors({});
    setForm(fn);
  }, []);
  const setV = (path: string, value: string) => edit((f) => ({ ...f, v: { ...f.v, [path]: value } }));
  const tidy = (path: string, kind: FieldKind) => {
    if (kind !== 'eur') return;
    const n = parseDutchNumber(form.v[path] ?? '');
    if (n !== null) setForm((f) => ({ ...f, v: { ...f.v, [path]: formatEuroInput(roundCents(n)) } }));
  };

  function applySaved(next: CurrentPrices, nextHistory: HistoryEntry[]) {
    setSaved(next);
    setHistory(nextHistory);
    setForm(toForm(next.config, scalarFields(next.config, labels)));
    setServerErrors({});
  }

  function cancel() {
    setForm(toForm(saved.config, fields));
    setServerErrors({});
  }

  function scrollToFirstError(errs: PriceErrors) {
    const first = Object.keys(errs)[0];
    if (!first) return;
    requestAnimationFrame(() => {
      const el = document.querySelector<HTMLElement>(`[data-path="${CSS.escape(first)}"]`) ?? document.getElementById(`f-${first}`);
      el?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    });
  }

  async function openSave() {
    if (errorCount) {
      setNotice({ tone: 'error', text: 'Los eerst de rode velden op.' });
      scrollToFirstError(errors);
      return;
    }
    setDialog({ kind: 'save' });
    setPreview({ loading: true });
    const r = await api<PreviewData>('/api/admin/preview', { method: 'POST', body: JSON.stringify({ config: draft }) });
    if (r.ok) setPreview({ loading: false, data: r.data });
    else {
      setPreview({ loading: false, error: r.error });
      if (r.errors) setServerErrors(r.errors);
    }
  }

  async function confirmSave() {
    setBusy(true);
    const r = await api<CurrentPrices & { history: HistoryEntry[] }>('/api/admin/prices', {
      method: 'PUT',
      body: JSON.stringify({ config: draft, baseVersion: saved.meta?.id ?? null }),
    });
    setBusy(false);
    if (r.ok) {
      applySaved({ config: r.data.config, meta: r.data.meta }, r.data.history);
      setDialog(null);
      setNotice({ tone: 'ok', text: 'Opgeslagen. De nieuwe prijzen staan nu live op de site.' });
      return;
    }
    setDialog(null);
    if (r.errors) {
      setServerErrors(r.errors);
      scrollToFirstError(r.errors);
    }
    setNotice({ tone: 'error', text: r.error });
  }

  async function confirmRestore(entry: HistoryEntry) {
    setBusy(true);
    const r = await api<CurrentPrices & { history: HistoryEntry[] }>('/api/admin/restore', {
      method: 'POST',
      body: JSON.stringify({ id: entry.id }),
    });
    setBusy(false);
    setDialog(null);
    if (r.ok) {
      applySaved({ config: r.data.config, meta: r.data.meta }, r.data.history);
      setNotice({ tone: 'ok', text: `De versie van ${versionDate(entry)} is teruggezet.` });
    } else setNotice({ tone: 'error', text: r.error });
  }

  async function logout() {
    if (dirty && !window.confirm('Je hebt niet-opgeslagen wijzigingen. Toch uitloggen?')) return;
    await fetch('/api/admin/logout', { method: 'POST' }).catch(() => {});
    window.location.assign('/admin/login');
  }

  // ── Field helpers ─────────────────────────────────────────────────────

  const num = (path: string, kind: FieldKind, opts: { suffix?: string; label?: string; className?: string } = {}) => (
    <NumberInput
      id={`f-${path}`}
      value={form.v[path] ?? ''}
      onChange={(v) => setV(path, v)}
      onBlur={() => tidy(path, kind)}
      prefix={kind === 'eur' ? '€' : undefined}
      suffix={opts.suffix ?? (kind === 'pct' ? '%' : undefined)}
      inputMode={kind === 'int' ? 'numeric' : 'decimal'}
      changed={changed.has(path)}
      error={errors[path]}
      ariaLabel={opts.label}
      className={opts.className}
    />
  );

  const row = (label: React.ReactNode, control: React.ReactNode, hint?: React.ReactNode, key?: string) => (
    <div key={key} className="grid gap-2 border-b border-[#241E19]/[0.07] py-3.5 last:border-0 sm:grid-cols-[1fr_15rem] sm:items-start sm:gap-6">
      <div className="pt-0 sm:pt-2.5">
        <div className="text-[1.02rem] text-[#241E19]">{label}</div>
        {hint && <div className="mt-0.5 text-sm leading-snug text-[#241E19]/55">{hint}</div>}
      </div>
      {control}
    </div>
  );

  const popularSet = new Set(form.popular);
  const togglePopular = (id: string) =>
    edit((f) => ({ ...f, popular: f.popular.includes(id) ? f.popular.filter((x) => x !== id) : [...f.popular, id] }));

  const toggleNames = (id: string) =>
    setOpenNames((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  const setName = (key: 'names' | 'drafts', id: string, value: string) => edit((f) => ({ ...f, [key]: { ...f[key], [id]: value } }));
  const nameInput = (key: 'names' | 'drafts', d: DishInfo, label: string, hint: string) => {
    const path = `${key === 'names' ? 'dishNames' : 'dishNameDrafts'}.${d.id}`;
    const error = errors[path];
    return (
      <label data-path={path} className="block">
        <span className="text-sm text-[#241E19]/75">{label}</span>
        <input
          id={`f-${path}`}
          type="text"
          maxLength={80}
          value={form[key][d.id] ?? ''}
          placeholder={key === 'names' ? d.name : 'Nog geen alternatief'}
          onChange={(e) => setName(key, d.id, e.target.value)}
          aria-invalid={!!error}
          className={cx(
            'mt-1 w-full rounded-lg border bg-white px-3 py-2 text-[0.97rem] outline-none focus:border-[#C19A5B] focus:ring-2 focus:ring-[#C19A5B]/25',
            error ? 'border-[#B33A3A]' : 'border-[#241E19]/15',
            changed.has(path) && !error && 'bg-[#FBF3E4]',
          )}
        />
        <span className="mt-0.5 block text-xs leading-snug text-[#241E19]/50">{hint}</span>
        <FieldError message={error} />
      </label>
    );
  };

  const filter = dishFilter.trim().toLowerCase();
  const tableExtraIds = Object.keys(saved.config.tableExtras);
  const teaShowIds = Object.keys(saved.config.teaShows);

  return (
    <div className="pb-36">
      {/* Header */}
      <header className="sticky top-0 z-30 border-b border-[#241E19]/10 bg-[#F5F2EB]/95 backdrop-blur">
        <div className="mx-auto flex max-w-6xl items-center gap-3 px-4 py-3 sm:px-6">
          <Image src="/logo-mark.png" alt="" width={40} height={40} className="h-9 w-auto" />
          <div className="min-w-0 flex-1">
            <p className="text-[10px] uppercase tracking-[0.3em] text-[#C19A5B]">Lila Catering</p>
            <h1 className="truncate text-lg leading-tight sm:text-xl">Prijsbeheer</h1>
          </div>
          <span className="hidden text-sm text-[#241E19]/70 sm:inline">
            Ingelogd als <strong className="font-medium text-[#241E19]">{displayName(user)}</strong>
          </span>
          <Button variant="secondary" onClick={logout} className="px-3 py-2 text-sm">
            Uitloggen
          </Button>
        </div>
        {/* Mobile section nav */}
        <nav aria-label="Onderdelen" className="no-scrollbar flex gap-1.5 overflow-x-auto px-4 pb-2.5 lg:hidden">
          {SECTIONS.map(([id, title]) => (
            <a key={id} href={`#${id}`} className="whitespace-nowrap rounded-full border border-[#241E19]/12 bg-white/70 px-3 py-1.5 text-sm text-[#241E19]/80">
              {title}
            </a>
          ))}
        </nav>
      </header>

      <div className="mx-auto grid max-w-6xl gap-8 px-4 pt-6 sm:px-6 lg:grid-cols-[13rem_1fr] lg:gap-10 lg:pt-10">
        {/* Desktop section nav */}
        <aside className="hidden lg:block">
          <nav aria-label="Onderdelen" className="sticky top-24 space-y-0.5">
            {SECTIONS.map(([id, title]) => (
              <a key={id} href={`#${id}`} className="block rounded-md px-3 py-2 text-[0.95rem] text-[#241E19]/70 transition hover:bg-white/70 hover:text-[#241E19]">
                {title}
              </a>
            ))}
          </nav>
        </aside>

        <main className="min-w-0 space-y-12">
          <div className="space-y-3">
            <p className="text-sm text-[#241E19]/65 sm:hidden">
              Ingelogd als <strong className="font-medium text-[#241E19]">{displayName(user)}</strong>
            </p>
            <p className="text-[0.95rem] text-[#241E19]/70">
              {saved.meta
                ? `Huidige prijzen opgeslagen door ${displayName(saved.meta.savedBy)} op ${formatDateTime(saved.meta.savedAt)}.`
                : 'De standaardprijzen zijn actief; er is nog niets opgeslagen.'}{' '}
              Alle bedragen zijn inclusief BTW.
            </p>
            {!storeConfigured && (
              <p role="alert" className="rounded-lg border border-[#B33A3A]/25 bg-[#B33A3A]/[0.06] px-4 py-3 text-[0.95rem] text-[#8A2424]">
                Opslag niet geconfigureerd: je kunt de prijzen bekijken, maar wijzigingen kunnen nog niet worden opgeslagen.
              </p>
            )}
          </div>

          {/* Basis & gasten */}
          <Section id="basis" title="Basis & gasten" intro="De prijs per persoon waar elk menu mee begint, en hoeveel gasten er minimaal zijn.">
            {row('Basisprijs per persoon', num('basePricePerPerson', 'eur', { suffix: 'p.p.', label: 'Basisprijs per persoon' }))}
            {row('Minimum aantal gasten', num('minGuests', 'int', { suffix: 'gasten', label: 'Minimum aantal gasten' }))}
            {row('Stapgrootte', num('guestStep', 'int', { suffix: 'gasten', label: 'Stapgrootte' }), 'Klanten kiezen het aantal gasten in stappen van dit getal.')}

            <div className="mt-5 border-t border-[#241E19]/10 pt-5" data-path="guestTiers">
              <h3 className="text-lg">Staffels (factor op het totaal)</h3>
              <p className="mt-1 text-sm leading-snug text-[#241E19]/60">
                Interne factor op menu en service, afhankelijk van het aantal gasten. Klanten zien deze factor nooit, alleen de uitkomst.
              </p>
              <div className="mt-4 space-y-2">
                <div className="hidden grid-cols-[1fr_1fr_2.75rem] gap-3 px-1 text-xs uppercase tracking-wider text-[#241E19]/50 sm:grid">
                  <span>Vanaf aantal gasten</span>
                  <span>Factor</span>
                  <span />
                </div>
                {form.tiers.map((t, i) => {
                  const rowChanged = changed.has(`guestTiers.${i}`);
                  return (
                    <div
                      key={t.key}
                      data-path={`guestTiers.${i}`}
                      className={cx('grid grid-cols-[1fr_1fr_2.75rem] items-start gap-3 rounded-lg p-1', rowChanged && 'bg-[#FBF3E4]')}
                    >
                      <NumberInput
                        id={`f-guestTiers.${i}.minGuests`}
                        ariaLabel={`Staffel ${i + 1}: vanaf aantal gasten`}
                        value={t.minGuests}
                        inputMode="numeric"
                        suffix="gasten"
                        changed={rowChanged}
                        error={errors[`guestTiers.${i}.minGuests`]}
                        onChange={(v) => edit((f) => ({ ...f, tiers: f.tiers.map((x) => (x.key === t.key ? { ...x, minGuests: v } : x)) }))}
                      />
                      <NumberInput
                        id={`f-guestTiers.${i}.multiplier`}
                        ariaLabel={`Staffel ${i + 1}: factor`}
                        value={t.multiplier}
                        prefix="×"
                        changed={rowChanged}
                        error={errors[`guestTiers.${i}.multiplier`]}
                        onChange={(v) => edit((f) => ({ ...f, tiers: f.tiers.map((x) => (x.key === t.key ? { ...x, multiplier: v } : x)) }))}
                      />
                      <button
                        type="button"
                        aria-label={`Staffel ${i + 1} verwijderen`}
                        disabled={form.tiers.length <= 1}
                        onClick={() => edit((f) => ({ ...f, tiers: f.tiers.filter((x) => x.key !== t.key) }))}
                        className="mt-1 h-10 w-10 rounded-lg text-xl text-[#241E19]/50 transition hover:bg-[#B33A3A]/10 hover:text-[#8A2424] disabled:opacity-30"
                      >
                        ×
                      </button>
                    </div>
                  );
                })}
                <FieldError message={errors.guestTiers} />
                <Button
                  variant="secondary"
                  className="mt-2"
                  onClick={() =>
                    edit((f) => {
                      const last = f.tiers[f.tiers.length - 1];
                      const next = (parseDutchNumber(last?.minGuests ?? '0') ?? 0) + 50;
                      return { ...f, tiers: [...f.tiers, { key: newKey(), minGuests: String(next), multiplier: last?.multiplier ?? '1' }] };
                    })
                  }
                >
                  + Staffel toevoegen
                </Button>
              </div>
            </div>
          </Section>

          {/* Gerechten */}
          <Section
            id="gerechten"
            title="Gerechten"
            intro="Toeslag per persoon bovenop de basisprijs. € 0,00 betekent: inbegrepen in de basisprijs. Via 'Naam wijzigen' pas je de naam op de site aan of bewaar je een alternatieve naam."
          >
            <div data-path="popularDishIds" className="mb-5 rounded-lg border border-[#C19A5B]/25 bg-[#FBF3E4]/60 px-4 py-3 text-[0.95rem] leading-snug text-[#241E19]/75">
              <span className="mr-1 text-[#C19A5B]" aria-hidden="true">★</span>
              Zet met de ster een gerecht op <strong className="font-medium text-[#241E19]">Populair</strong>: het staat dan bovenaan in
              de menukiezer. {form.popular.length}/{MAX_POPULAR_DISHES} gekozen.
              <FieldError message={errors.popularDishIds} />
            </div>
            <label className="mb-5 block">
              <span className="sr-only">Zoek een gerecht</span>
              <input
                type="search"
                placeholder="Zoek een gerecht…"
                value={dishFilter}
                onChange={(e) => setDishFilter(e.target.value)}
                className="w-full rounded-lg border border-[#241E19]/15 bg-white px-3.5 py-2.5 text-base outline-none focus:border-[#C19A5B] focus:ring-2 focus:ring-[#C19A5B]/25 sm:max-w-sm"
              />
            </label>
            <div className="space-y-8">
              {COURSES.map((course) => {
                const dishes = labels.dishes.filter(
                  (d) => d.category === course.id && d.id in saved.config.dishSurcharges && (!filter ||
                      [d.name, form.names[d.id], form.drafts[d.id]].some((n) => n?.toLowerCase().includes(filter))),
                );
                if (!dishes.length) return null;
                return (
                  <div key={course.id}>
                    <h3 className="mb-2 flex items-baseline gap-2 text-lg">
                      {course.title}
                      <span className="text-sm text-[#241E19]/45">{dishes.length}</span>
                    </h3>
                    <ul className="grid gap-x-6 md:grid-cols-2">
                      {dishes.map((d) => {
                        const path = `dishSurcharges.${d.id}`;
                        const isPopular = popularSet.has(d.id);
                        const popularChanged = changed.has(`popularDishIds.${d.id}`);
                        const popularFull = !isPopular && form.popular.length >= MAX_POPULAR_DISHES;
                        const liveName = (form.names[d.id] ?? '').trim() || d.name;
                        const draftName = (form.drafts[d.id] ?? '').trim();
                        const namesChanged = changed.has(`dishNames.${d.id}`) || changed.has(`dishNameDrafts.${d.id}`);
                        const namesOpen =
                          openNames.has(d.id) || !!errors[`dishNames.${d.id}`] || !!errors[`dishNameDrafts.${d.id}`];
                        return (
                          <li key={d.id} className="flex flex-wrap items-start gap-3 border-b border-[#241E19]/[0.07] py-2.5">
                            <button
                              type="button"
                              role="switch"
                              aria-checked={isPopular}
                              aria-label={`Populair: ${d.name}`}
                              title={popularFull ? `Maximaal ${MAX_POPULAR_DISHES} populaire gerechten` : isPopular ? 'Populair: aan' : 'Populair: uit'}
                              disabled={popularFull}
                              onClick={() => togglePopular(d.id)}
                              className={cx(
                                'mt-1.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-xl leading-none transition disabled:cursor-not-allowed disabled:opacity-30',
                                isPopular ? 'text-[#C19A5B] hover:bg-[#C19A5B]/10' : 'text-[#241E19]/25 hover:bg-[#241E19]/5 hover:text-[#C19A5B]/70',
                                popularChanged && 'bg-[#FBF3E4] ring-1 ring-[#C19A5B]/50',
                              )}
                            >
                              <span aria-hidden="true">{isPopular ? '★' : '☆'}</span>
                            </button>
                            <Image
                              src={d.image}
                              alt=""
                              width={48}
                              height={48}
                              sizes="48px"
                              className="mt-0.5 h-12 w-12 shrink-0 rounded-md bg-[#241E19]/5 object-cover"
                            />
                            <div className="min-w-0 flex-1 pt-0.5">
                              <span className="block text-[0.97rem] leading-snug">{liveName}</span>
                              {liveName !== d.name && <span className="block text-xs text-[#241E19]/50">Standaard: {d.name}</span>}
                              {draftName && !namesOpen && (
                                <span className="block text-xs italic text-[#8A6A33]">Alternatief: {draftName}</span>
                              )}
                              <button
                                type="button"
                                aria-expanded={namesOpen}
                                onClick={() => toggleNames(d.id)}
                                className={cx(
                                  'mt-0.5 text-xs underline underline-offset-2 transition hover:text-[#C19A5B]',
                                  namesChanged ? 'text-[#8A6A33]' : 'text-[#241E19]/55',
                                )}
                              >
                                {namesOpen ? 'Sluiten' : 'Naam wijzigen'}
                              </button>
                            </div>
                            {num(path, 'eur', { suffix: d.flatFee ? 'eenmalig' : 'p.p.', label: `Toeslag ${d.name}`, className: 'w-36 shrink-0' })}
                            {namesOpen && (
                              <div className="basis-full space-y-3 rounded-lg bg-[#241E19]/[0.03] p-3 sm:ml-[6.75rem]">
                                {nameInput('names', d, 'Naam op de site', 'Leeg laten = standaardnaam. Geldt voor alle talen, ook in offerte en contract.')}
                                {nameInput('drafts', d, 'Alternatieve naam', 'Alleen zichtbaar in dit beheer, niet op de site.')}
                                <div className="flex flex-wrap gap-2">
                                  {draftName && draftName !== (form.names[d.id] ?? '').trim() && (
                                    <Button variant="secondary" onClick={() => setName('names', d.id, draftName)}>
                                      Alternatief op de site zetten
                                    </Button>
                                  )}
                                  {(form.names[d.id] ?? '').trim() && (
                                    <Button variant="secondary" onClick={() => setName('names', d.id, '')}>
                                      Standaardnaam terugzetten
                                    </Button>
                                  )}
                                </div>
                              </div>
                            )}
                          </li>
                        );
                      })}
                    </ul>
                  </div>
                );
              })}
            </div>
          </Section>

          {/* Service & extra's */}
          <Section id="service" title="Service & extra's" intro="Luxe upgrades en extra's per gast, en eenmalige vaste bedragen.">
            <h3 className="mb-1 text-lg">Luxe upgrades</h3>
            {row('Luxe koffie', num('coffeeLuxePerGuest', 'eur', { suffix: 'per gast', label: 'Luxe koffie per gast' }))}
            {row('Luxe koekjes', num('cookiesLuxePerGuest', 'eur', { suffix: 'per gast', label: 'Luxe koekjes per gast' }))}
            <h3 className="mb-1 mt-6 text-lg">Extra&apos;s op tafel</h3>
            {tableExtraIds.map((k) =>
              row(labels.tableExtras[k] ?? k, num(`tableExtras.${k}`, 'eur', { suffix: 'per gast', label: labels.tableExtras[k] ?? k }), undefined, k),
            )}
            <h3 className="mb-1 mt-6 text-lg">Theeshows</h3>
            {teaShowIds.map((k) =>
              row(labels.teaShows[k] ?? k, num(`teaShows.${k}`, 'eur', { suffix: 'eenmalig', label: labels.teaShows[k] ?? k }), k === 'standard' ? 'Standaard bij elk menu.' : undefined, k),
            )}
            <h3 className="mb-1 mt-6 text-lg">Koekjesbuffet</h3>
            {row('Koekjesbuffet', num('cookieBuffetFee', 'eur', { suffix: 'eenmalig', label: 'Koekjesbuffet' }))}
          </Section>

          {/* Decoratie */}
          <Section id="decoratie" title="Decoratie" intro="Prijs per tafel. Het aantal tafels is het aantal gasten gedeeld door het aantal gasten per tafel (naar boven afgerond).">
            {row('Gasten per tafel', num('guestsPerTable', 'int', { suffix: 'gasten', label: 'Gasten per tafel' }))}
            <div className="mt-2">
              {DECORATION_IDS.map((id) => {
                const d = form.deco[id];
                const path = `decorationPerTable.${id}`;
                const isChanged = changed.has(path);
                const setDeco = (patch: Partial<{ mode: DecoMode; price: string }>) =>
                  edit((f) => ({ ...f, deco: { ...f.deco, [id]: { ...f.deco[id], ...patch } } }));
                return (
                  <div
                    key={id}
                    data-path={path}
                    className={cx(
                      'grid gap-2 border-b border-[#241E19]/[0.07] px-1 py-3 last:border-0 sm:grid-cols-[1fr_auto_9.5rem] sm:items-start sm:gap-4',
                      isChanged && 'rounded-lg bg-[#FBF3E4]',
                    )}
                  >
                    <div className="sm:pt-2">{labels.decorations[id as DecorationId] ?? id}</div>
                    <div className="sm:pt-0.5">
                      <Segmented<DecoMode>
                        name={`Prijs ${labels.decorations[id as DecorationId] ?? id}`}
                        value={d.mode}
                        onChange={(mode) =>
                          setDeco(mode === 'price' && !d.price ? { mode, price: formatEuroInput(0) } : { mode })
                        }
                        options={[
                          { value: 'price', label: 'Prijs' },
                          { value: 'included', label: 'Inbegrepen' },
                          { value: 'onrequest', label: 'Op aanvraag' },
                        ]}
                      />
                    </div>
                    {d.mode === 'price' ? (
                      <NumberInput
                        id={`f-${path}`}
                        ariaLabel={`Prijs per tafel ${labels.decorations[id as DecorationId] ?? id}`}
                        value={d.price}
                        prefix="€"
                        suffix="p. tafel"
                        changed={isChanged}
                        error={errors[path]}
                        onChange={(price) => setDeco({ price })}
                        onBlur={() => {
                          const n = parseDutchNumber(d.price);
                          if (n !== null) setForm((f) => ({ ...f, deco: { ...f.deco, [id]: { ...f.deco[id], price: formatEuroInput(roundCents(n)) } } }));
                        }}
                      />
                    ) : (
                      <div className="hidden sm:block" />
                    )}
                  </div>
                );
              })}
            </div>
          </Section>

          {/* Transport */}
          <Section id="transport" title="Transport" intro="Bij partnerlocaties wordt geen transport gerekend.">
            {row('Amsterdam (vast bedrag)', num('transportAmsterdamFlat', 'eur', { suffix: 'eenmalig', label: 'Transport Amsterdam' }))}
            {row('Buiten Amsterdam', num('transportPerKm', 'eur', { suffix: 'per km', label: 'Transport per km' }))}
          </Section>

          {/* Aanbetaling & BTW */}
          <Section id="aanbetaling" title="Aanbetaling & BTW">
            {row('Aanbetaling', num('depositRate', 'pct', { label: 'Aanbetaling percentage' }), 'Percentage van het totaalbedrag dat bij reservering wordt betaald.')}
            {row('Minimale aanbetaling', num('depositMinimum', 'eur', { label: 'Minimale aanbetaling' }), 'De aanbetaling is nooit lager dan dit bedrag.')}
            {row('BTW', num('vatRate', 'pct', { label: 'BTW-percentage' }), 'Alle prijzen zijn inclusief deze BTW; wordt gebruikt om het BTW-deel te tonen.')}
          </Section>

          {/* Kortingscodes */}
          <Section id="kortingscodes" title="Kortingscodes" intro="Codes bestaan uit 3 tot 20 hoofdletters of cijfers. Inactieve codes werken niet, maar blijven bewaard.">
            <div className="space-y-2" data-path="discountCodes">
              {form.codes.length === 0 && <p className="text-[#241E19]/60">Er zijn nog geen kortingscodes.</p>}
              {form.codes.map((c, i) => {
                const code = c.code.trim().toUpperCase();
                const rowChanged = changed.has(`discountCodes.${code}`);
                const upd = (patch: Partial<typeof c>) =>
                  edit((f) => ({ ...f, codes: f.codes.map((x) => (x.key === c.key ? { ...x, ...patch } : x)) }));
                return (
                  <div
                    key={c.key}
                    data-path={`discountCodes.${i}`}
                    className={cx(
                      'grid grid-cols-[1fr_7.5rem] items-start gap-3 rounded-lg border border-[#241E19]/[0.07] p-3 sm:grid-cols-[1fr_8rem_auto_2.75rem] sm:items-center sm:border-0 sm:p-1',
                      rowChanged && 'bg-[#FBF3E4]',
                    )}
                  >
                    <div>
                      <input
                        id={`f-discountCodes.${i}.code`}
                        aria-label={`Kortingscode ${i + 1}`}
                        value={c.code}
                        maxLength={20}
                        autoCapitalize="characters"
                        spellCheck={false}
                        onChange={(e) => upd({ code: e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, '') })}
                        aria-invalid={!!errors[`discountCodes.${i}.code`]}
                        className={cx(
                          'w-full rounded-lg border bg-white px-3 py-2.5 font-mono text-base uppercase tracking-wider outline-none focus:ring-2',
                          errors[`discountCodes.${i}.code`] ? 'border-[#B33A3A] focus:ring-[#B33A3A]/25' : rowChanged ? 'border-[#C19A5B] focus:ring-[#C19A5B]/30' : 'border-[#241E19]/15 focus:border-[#C19A5B] focus:ring-[#C19A5B]/25',
                        )}
                      />
                      <FieldError message={errors[`discountCodes.${i}.code`]} />
                    </div>
                    <NumberInput
                      id={`f-discountCodes.${i}.percent`}
                      ariaLabel={`Korting ${code || i + 1} percentage`}
                      value={c.percent}
                      suffix="%"
                      changed={rowChanged}
                      error={errors[`discountCodes.${i}.percent`]}
                      onChange={(percent) => upd({ percent })}
                    />
                    <div className="flex items-center justify-between sm:justify-start">
                      <Toggle checked={c.active} onChange={(active) => upd({ active })} label={`Code ${code} actief`} />
                    </div>
                    <button
                      type="button"
                      aria-label={`Code ${code} verwijderen`}
                      onClick={() => edit((f) => ({ ...f, codes: f.codes.filter((x) => x.key !== c.key) }))}
                      className="h-10 justify-self-end rounded-lg px-3 text-sm text-[#8A2424]/80 transition hover:bg-[#B33A3A]/10 sm:w-10 sm:px-0 sm:text-xl"
                    >
                      <span className="sm:hidden">Verwijderen</span>
                      <span className="hidden sm:inline" aria-hidden>
                        ×
                      </span>
                    </button>
                  </div>
                );
              })}
              <FieldError message={errors.discountCodes} />
              <Button
                variant="secondary"
                className="mt-2"
                onClick={() => edit((f) => ({ ...f, codes: [...f.codes, { key: newKey(), code: '', percent: '10', active: true }] }))}
              >
                + Code toevoegen
              </Button>
            </div>
          </Section>

          {/* Geschiedenis */}
          <Section id="geschiedenis" title="Geschiedenis" intro="De laatste 30 versies. Terugzetten maakt een nieuwe versie, dus dat kun je ook weer ongedaan maken.">
            <ol className="divide-y divide-[#241E19]/[0.08]">
              <li className="flex flex-wrap items-center gap-x-4 gap-y-1 py-3">
                <span className="rounded-full bg-[#4F7A4A]/12 px-2.5 py-0.5 text-xs uppercase tracking-wider text-[#3D6238]">Live</span>
                <span className="flex-1">{saved.meta ? versionTitle(saved.meta) : 'Standaardprijzen'}</span>
                {saved.meta && <span className="text-sm text-[#241E19]/55">{changeText(saved.meta.changes, saved.meta.restoredFrom)}</span>}
              </li>
              {history.length === 0 && <li className="py-3 text-[#241E19]/60">Nog geen eerdere versies.</li>}
              {history.map((h) => (
                <li key={`${h.id}-${h.savedAt}`} className="flex flex-wrap items-center gap-x-4 gap-y-2 py-3">
                  <span className="min-w-0 flex-1">
                    {versionTitle(h)}
                    <span className="block text-sm text-[#241E19]/55">{changeText(h.changes, h.restoredFrom, h.id === 'standaard')}</span>
                  </span>
                  <Button variant="secondary" className="px-3 py-2 text-sm" disabled={!storeConfigured} onClick={() => setDialog({ kind: 'restore', entry: h })}>
                    Terugzetten
                  </Button>
                </li>
              ))}
            </ol>
          </Section>
        </main>
      </div>

      {/* Sticky change bar */}
      {dirty && (
        <div className="fixed inset-x-0 bottom-0 z-40 border-t border-[#C19A5B]/40 bg-[#241E19] text-[#F5F2EB] shadow-[0_-10px_30px_-15px_rgba(0,0,0,0.5)]">
          <div className="mx-auto flex max-w-6xl flex-wrap items-center gap-3 px-4 py-3 sm:px-6" style={{ paddingBottom: 'max(0.75rem, env(safe-area-inset-bottom))' }}>
            <p className="min-w-0 flex-1 text-[0.97rem]">
              <strong className="font-medium text-[#E2C28C]">
                {changes.length} {changes.length === 1 ? 'wijziging' : 'wijzigingen'}
              </strong>
              {errorCount > 0 && (
                <span className="ml-2 text-[#F0A9A9]">
                  · {errorCount} {errorCount === 1 ? 'veld' : 'velden'} ongeldig
                </span>
              )}
            </p>
            <div className="flex gap-2">
              <Button variant="ghost" onClick={cancel} className="text-[#F5F2EB]/80 hover:bg-white/10 hover:text-white">
                Annuleren
              </Button>
              <Button variant="gold" onClick={openSave} disabled={!storeConfigured || changes.length === 0}>
                Opslaan
              </Button>
            </div>
          </div>
        </div>
      )}

      {/* Notice */}
      {notice && (
        <div
          role="status"
          className={cx(
            'fixed left-1/2 top-20 z-50 w-[calc(100%-2rem)] max-w-md -translate-x-1/2 rounded-xl px-4 py-3 text-[0.95rem] shadow-xl',
            notice.tone === 'ok' ? 'bg-[#2F4A2C] text-white' : 'bg-[#8A2424] text-white',
          )}
        >
          {notice.text}
        </div>
      )}

      {dialog?.kind === 'save' && (
        <Dialog
          title="Wijzigingen controleren"
          onClose={() => !busy && setDialog(null)}
          footer={
            <>
              <Button variant="secondary" onClick={() => setDialog(null)} disabled={busy}>
                Terug
              </Button>
              <Button variant="primary" onClick={confirmSave} disabled={busy || preview.loading}>
                {busy ? 'Bezig met opslaan…' : 'Opslaan en live zetten'}
              </Button>
            </>
          }
        >
          <ChangeList changes={changes} />
          <PreviewBox preview={preview} />
        </Dialog>
      )}

      {dialog?.kind === 'restore' && (
        <Dialog
          title="Versie terugzetten"
          onClose={() => !busy && setDialog(null)}
          footer={
            <>
              <Button variant="secondary" onClick={() => setDialog(null)} disabled={busy}>
                Annuleren
              </Button>
              <Button variant="primary" onClick={() => confirmRestore(dialog.entry)} disabled={busy}>
                {busy ? 'Bezig…' : 'Ja, terugzetten'}
              </Button>
            </>
          }
        >
          <p className="mb-4 text-[0.98rem]">
            Weet je zeker dat je de prijzen van <strong className="font-medium">{versionTitle(dialog.entry)}</strong> weer live wilt zetten?
            {dirty && ' Je niet-opgeslagen wijzigingen gaan dan verloren.'}
          </p>
          <ChangeList changes={diffConfigs(saved.config, dialog.entry.config, fields, labels)} empty="Deze versie is gelijk aan de huidige prijzen." />
        </Dialog>
      )}
    </div>
  );
}

function versionDate(v: { savedAt: string; id: string }) {
  return v.id === 'standaard' ? 'de standaardprijzen' : formatDateTime(v.savedAt);
}

function versionTitle(v: { savedAt: string; savedBy: string; id: string }) {
  if (v.id === 'standaard') return 'Standaardprijzen';
  return `${formatDateTime(v.savedAt)} · ${displayName(v.savedBy)}`;
}

function changeText(n: number, restoredFrom?: string, isDefault = false) {
  if (isDefault) return 'Oorspronkelijke prijzen';
  const base = `${n} ${n === 1 ? 'wijziging' : 'wijzigingen'}`;
  return restoredFrom ? `${base} · teruggezet` : base;
}

function ChangeList({ changes, empty = 'Geen wijzigingen.' }: { changes: Change[]; empty?: string }) {
  if (!changes.length) return <p className="text-[#241E19]/60">{empty}</p>;
  return (
    <ul className="divide-y divide-[#241E19]/[0.08] rounded-xl border border-[#241E19]/10 bg-white/70">
      {changes.map((c) => (
        <li key={c.key} className="grid gap-1 px-4 py-2.5 sm:grid-cols-[1fr_auto] sm:items-center sm:gap-4">
          <span className="text-[0.95rem]">{c.label}</span>
          <span className="flex items-center gap-2 text-[0.95rem] tabular-nums">
            <span className="text-[#241E19]/50 line-through decoration-[#241E19]/30">{c.from}</span>
            <span aria-label="wordt" className="text-[#C19A5B]">
              →
            </span>
            <strong className="font-medium">{c.to}</strong>
          </span>
        </li>
      ))}
    </ul>
  );
}

function PreviewBox({ preview }: { preview: { loading: boolean; data?: PreviewData; error?: string } }) {
  return (
    <div className="mt-5 rounded-xl border border-[#C19A5B]/40 bg-[#FBF3E4] p-4">
      <h3 className="text-lg">Voorbeeld</h3>
      {preview.loading && <p className="mt-2 text-[#241E19]/60">Voorbeeld wordt berekend…</p>}
      {preview.error && <p className="mt-2 text-[#8A2424]">{preview.error}</p>}
      {preview.data && (
        <>
          <p className="mt-1 text-sm leading-snug text-[#241E19]/65">
            {preview.data.example.guests} gasten, {preview.data.example.dishes.join(', ')}, {preview.data.example.decoration}, partnerlocatie (
            {preview.data.example.venue}).
          </p>
          <dl className="mt-3 grid grid-cols-[auto_1fr] gap-x-4 gap-y-2 tabular-nums">
            <PreviewRow label="Totaal" before={preview.data.before.total} after={preview.data.after.total} strong />
            <PreviewRow label="Aanbetaling" before={preview.data.before.deposit} after={preview.data.after.deposit} />
          </dl>
        </>
      )}
    </div>
  );
}

function PreviewRow({ label, before, after, strong }: { label: string; before: number; after: number; strong?: boolean }) {
  const delta = Math.round((after - before) * 100) / 100;
  return (
    <>
      <dt className="text-[#241E19]/70">{label}</dt>
      <dd className="flex flex-wrap items-baseline justify-end gap-x-2 text-right">
        <span className="text-[#241E19]/50">{formatEuro(before)}</span>
        <span className="text-[#C19A5B]">→</span>
        <span className={strong ? 'text-lg font-medium' : ''}>{formatEuro(after)}</span>
        {delta !== 0 && (
          <span className={cx('text-sm', delta > 0 ? 'text-[#8A5A14]' : 'text-[#3D6238]')}>
            ({delta > 0 ? '+' : '−'}
            {formatEuro(Math.abs(delta))})
          </span>
        )}
      </dd>
    </>
  );
}

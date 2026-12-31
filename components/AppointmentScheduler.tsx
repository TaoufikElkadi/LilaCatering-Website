'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { useLanguage } from './LanguageProvider';
import type { Slot } from '@/lib/booking';
import { FlowMark, flow, useFlowMobile } from './flow/FlowKit';

interface Props {
  offerteSummary: string;
}

const localeTag = (lang: string) => (lang === 'nl' ? 'nl-NL' : lang === 'fr' ? 'fr-FR' : 'en-US');

export default function AppointmentScheduler({ offerteSummary }: Props) {
  const { t, lang } = useLanguage();
  const mobile = useFlowMobile();
  const [slots, setSlots] = useState<Slot[] | null>(null);
  const [loadError, setLoadError] = useState(false);
  const [selectedDate, setSelectedDate] = useState<string | null>(null);
  const [selected, setSelected] = useState<Slot | null>(null);
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [status, setStatus] = useState<'idle' | 'submitting' | 'done' | 'error'>('idle');

  // On mobile the time/contact sections render below the fold; auto-scroll them
  // into view so people don't miss the next step after picking a day/time.
  const timeRef = useRef<HTMLDivElement>(null);
  const contactRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (selectedDate) timeRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
  }, [selectedDate]);

  useEffect(() => {
    if (selected) contactRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
  }, [selected]);

  useEffect(() => {
    let active = true;
    fetch('/api/appointments/availability')
      .then((r) => r.json())
      .then((d) => {
        if (!active) return;
        setSlots(Array.isArray(d.slots) ? d.slots : []);
      })
      .catch(() => active && setLoadError(true));
    return () => {
      active = false;
    };
  }, []);

  // Group slots by date, preserving order.
  const byDate = useMemo(() => {
    const map = new Map<string, Slot[]>();
    (slots ?? []).forEach((s) => {
      const arr = map.get(s.date) ?? [];
      arr.push(s);
      map.set(s.date, arr);
    });
    return map;
  }, [slots]);

  const dates = useMemo(() => Array.from(byDate.keys()), [byDate]);

  const fmtDate = (d: string) =>
    new Date(`${d}T12:00:00`).toLocaleDateString(localeTag(lang), {
      weekday: 'long',
      day: 'numeric',
      month: 'long',
    });

  const submit = async () => {
    if (!selected || !name || !email) return;
    setStatus('submitting');
    try {
      const res = await fetch('/api/appointments/book', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name, email, phone, startISO: selected.startISO, offerteSummary }),
      });
      if (!res.ok) throw new Error('failed');
      setStatus('done');
    } catch {
      setStatus('error');
    }
  };

  const notice = mobile ? 'py-4 text-[16px] leading-relaxed text-[#6c655b]' : 'text-sm text-[#8a8275] text-center py-6';

  if (status === 'done') {
    return (
      <div className={mobile ? 'border-y border-[#e2d6c0] py-5' : 'text-center py-8'}>
        <p className={mobile ? `mb-1 ${flow.heading}` : 'text-lg font-serif text-[#1f1f1f] mb-2'}>{t('menuBuilder.booking.scheduler.success')}</p>
        <p className={mobile ? 'text-[16px] leading-relaxed text-[#6c655b]' : 'text-sm text-[#6c655b]'}>{t('menuBuilder.booking.scheduler.successDesc')}</p>
      </div>
    );
  }

  if (loadError) {
    return <p className={notice}>{t('menuBuilder.booking.scheduler.error')}</p>;
  }

  if (slots === null) {
    return <p className={notice}>…</p>;
  }

  if (slots.length === 0) {
    return <p className={notice}>{t('menuBuilder.booking.scheduler.noSlots')}</p>;
  }

  if (mobile) {
    const field =
      'w-full min-h-[52px] rounded-[4px] border border-[#c9b58f] bg-transparent px-4 text-[16px] text-[#1f1f1f] outline-none placeholder:text-[#6c655b] focus:border-[#7d5f31] focus:ring-1 focus:ring-[#7d5f31]';
    return (
      <div className="space-y-8">
        <div>
          <p className={`border-b border-[#e2d6c0] pb-3 ${flow.heading}`}>{t('menuBuilder.booking.scheduler.pickDate')}</p>
          {dates.map((d) => (
            <button
              key={d}
              type="button"
              aria-pressed={selectedDate === d}
              onClick={() => {
                setSelectedDate(d);
                setSelected(null);
              }}
              className={`flex min-h-[56px] w-full items-center justify-between gap-4 py-3 text-left text-[17px] leading-snug text-[#1f1f1f] transition-colors active:bg-[#efe6d6] ${flow.row} ${flow.focus}`}
            >
              <span className="first-letter:uppercase">{fmtDate(d)}</span>
              <FlowMark on={selectedDate === d} />
            </button>
          ))}
        </div>

        {selectedDate && (
          <div ref={timeRef} className="scroll-mt-24">
            <p className={`mb-3 ${flow.heading}`}>{t('menuBuilder.booking.scheduler.pickTime')}</p>
            <div className="grid grid-cols-3 gap-2 sm:grid-cols-6">
              {(byDate.get(selectedDate) ?? []).map((s) => {
                const on = selected?.startISO === s.startISO;
                return (
                  <button
                    key={s.startISO}
                    type="button"
                    aria-pressed={on}
                    onClick={() => setSelected(s)}
                    className={`min-h-[48px] rounded-[4px] border text-[17px] tabular-nums transition-colors ${flow.focus} ${
                      on ? 'border-[#33231c] bg-[#33231c] text-[#f0d6a6]' : 'border-[#c9b58f] text-[#1f1f1f] active:bg-[#efe6d6]'
                    }`}
                  >
                    {s.time}
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {selected && (
          <div ref={contactRef} className="scroll-mt-24 space-y-3">
            <input value={name} onChange={(e) => setName(e.target.value)} placeholder={t('menuBuilder.booking.form.name')} className={field} />
            <input type="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder={t('menuBuilder.booking.form.email')} className={field} />
            <input value={phone} onChange={(e) => setPhone(e.target.value)} placeholder={t('menuBuilder.booking.form.phone')} className={field} />
            {status === 'error' && (
              <p className="text-[15px] leading-snug text-[#a03c33]">{t('menuBuilder.booking.scheduler.error')}</p>
            )}
            <button
              type="button"
              onClick={submit}
              disabled={!name || !email || status === 'submitting'}
              className={`relative min-h-[56px] w-full rounded-[4px] bg-gradient-to-r from-[#cda769] via-[#C19A5B] to-[#b8905a] px-6 py-3 text-[16px] font-medium leading-snug text-[#1f1f1f] transition-[opacity,transform] active:scale-[0.98] disabled:opacity-50 ${flow.focus}`}
            >
              <span aria-hidden="true" className="pointer-events-none absolute inset-[5px] rounded-[2px] border border-white/40" />
              {status === 'submitting'
                ? t('menuBuilder.booking.form.submitting')
                : t('menuBuilder.booking.scheduler.confirm')}
            </button>
          </div>
        )}
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Date picker */}
      <div>
        <p className="text-[11px] tracking-[0.28em] text-[#a8824a] uppercase mb-3 text-center">
          {t('menuBuilder.booking.scheduler.pickDate')}
        </p>
        <div className="flex flex-wrap justify-center gap-2">
          {dates.map((d) => (
            <button
              key={d}
              onClick={() => {
                setSelectedDate(d);
                setSelected(null);
              }}
              className={`border-[1.5px] px-4 py-2 text-[13px] tracking-[0.02em] transition-colors ${
                selectedDate === d
                  ? 'border-[#C19A5B] bg-[#C19A5B]/[0.08] text-[#1f1f1f] font-medium'
                  : 'border-[#e0d3b8] bg-white/50 text-[#4a443b] hover:border-[#cdb589]'
              }`}
            >
              {fmtDate(d)}
            </button>
          ))}
        </div>
      </div>

      {/* Time picker */}
      {selectedDate && (
        <div ref={timeRef} className="scroll-mt-24">
          <p className="text-[11px] tracking-[0.28em] text-[#a8824a] uppercase mb-3 text-center">
            {t('menuBuilder.booking.scheduler.pickTime')}
          </p>
          <div className="flex flex-wrap justify-center gap-2">
            {(byDate.get(selectedDate) ?? []).map((s) => (
              <button
                key={s.startISO}
                onClick={() => setSelected(s)}
                className={`border-[1.5px] px-4 py-2 text-sm tabular-nums transition-colors ${
                  selected?.startISO === s.startISO
                    ? 'border-[#C19A5B] bg-[#C19A5B]/[0.08] text-[#1f1f1f] font-medium'
                    : 'border-[#e0d3b8] bg-white/50 text-[#4a443b] hover:border-[#cdb589]'
                }`}
              >
                {s.time}
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Contact + confirm */}
      {selected && (
        <div ref={contactRef} className="max-w-md mx-auto space-y-3 pt-2 scroll-mt-24">
          <input
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder={t('menuBuilder.booking.form.name')}
            className="w-full border-[1.5px] border-[#e0d3b8] bg-white/60 px-4 py-3 text-sm outline-none focus:border-[#C19A5B] rounded-[2px]"
          />
          <input
            type="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder={t('menuBuilder.booking.form.email')}
            className="w-full border-[1.5px] border-[#e0d3b8] bg-white/60 px-4 py-3 text-sm outline-none focus:border-[#C19A5B] rounded-[2px]"
          />
          <input
            value={phone}
            onChange={(e) => setPhone(e.target.value)}
            placeholder={t('menuBuilder.booking.form.phone')}
            className="w-full border-[1.5px] border-[#e0d3b8] bg-white/60 px-4 py-3 text-sm outline-none focus:border-[#C19A5B] rounded-[2px]"
          />
          {status === 'error' && (
            <p className="text-xs text-[#b4493f]">{t('menuBuilder.booking.scheduler.error')}</p>
          )}
          <button
            onClick={submit}
            disabled={!name || !email || status === 'submitting'}
            className="w-full min-h-[52px] bg-gradient-to-r from-[#cda769] via-[#C19A5B] to-[#b8905a] text-[#1f1f1f] text-sm uppercase tracking-[0.2em] font-medium rounded-[3px] disabled:opacity-50 transition-opacity"
          >
            {status === 'submitting'
              ? t('menuBuilder.booking.form.submitting')
              : t('menuBuilder.booking.scheduler.confirm')}
          </button>
        </div>
      )}
    </div>
  );
}

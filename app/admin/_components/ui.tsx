'use client';

import { useEffect, useRef } from 'react';

export const GOLD = '#C19A5B';

export function cx(...c: (string | false | null | undefined)[]) {
  return c.filter(Boolean).join(' ');
}

export function Section({
  id,
  title,
  intro,
  children,
}: {
  id: string;
  title: string;
  intro?: React.ReactNode;
  children: React.ReactNode;
}) {
  return (
    <section id={id} className="scroll-mt-32 lg:scroll-mt-8">
      <div className="mb-4">
        <h2 className="text-2xl text-[#241E19] sm:text-[1.75rem]">{title}</h2>
        {intro && <p className="mt-1 max-w-2xl text-[0.95rem] leading-relaxed text-[#241E19]/65">{intro}</p>}
      </div>
      <div className="rounded-2xl border border-[#241E19]/10 bg-white/75 p-4 shadow-[0_8px_30px_-22px_rgba(36,30,25,0.4)] sm:p-6">
        {children}
      </div>
    </section>
  );
}

export function FieldError({ id, message }: { id?: string; message?: string }) {
  if (!message) return null;
  return (
    <p id={id} role="alert" className="mt-1.5 text-sm leading-snug text-[#8A2424]">
      {message}
    </p>
  );
}

/** Text input for euros / numbers, Dutch notation. Highlighted when changed, red when invalid. */
export function NumberInput({
  id,
  value,
  onChange,
  onBlur,
  prefix,
  suffix,
  changed,
  error,
  ariaLabel,
  className,
  inputMode = 'decimal',
}: {
  id: string;
  value: string;
  onChange: (v: string) => void;
  onBlur?: () => void;
  prefix?: string;
  suffix?: string;
  changed?: boolean;
  error?: string;
  ariaLabel?: string;
  className?: string;
  inputMode?: 'decimal' | 'numeric';
}) {
  return (
    <div className={className}>
      <div
        className={cx(
          'flex items-center rounded-lg border bg-white transition focus-within:ring-2',
          error
            ? 'border-[#B33A3A] ring-[#B33A3A]/20 focus-within:ring-[#B33A3A]/25'
            : changed
              ? 'border-[#C19A5B] bg-[#FBF3E4] ring-1 ring-[#C19A5B]/40 focus-within:ring-[#C19A5B]/30'
              : 'border-[#241E19]/15 focus-within:border-[#C19A5B] focus-within:ring-[#C19A5B]/25',
        )}
      >
        {prefix && <span className="pl-3 text-[#241E19]/55">{prefix}</span>}
        <input
          id={id}
          type="text"
          inputMode={inputMode}
          autoComplete="off"
          aria-label={ariaLabel}
          aria-invalid={!!error}
          aria-describedby={error ? `${id}-err` : undefined}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          onBlur={onBlur}
          className="w-full min-w-0 bg-transparent px-3 py-2.5 text-right text-base tabular-nums text-[#241E19] outline-none"
        />
        {suffix && <span className="whitespace-nowrap pr-3 text-sm text-[#241E19]/55">{suffix}</span>}
      </div>
      <FieldError id={`${id}-err`} message={error} />
    </div>
  );
}

export function Button({
  variant = 'primary',
  className,
  ...props
}: React.ButtonHTMLAttributes<HTMLButtonElement> & { variant?: 'primary' | 'secondary' | 'ghost' | 'danger' | 'gold' }) {
  return (
    <button
      type="button"
      {...props}
      className={cx(
        'inline-flex items-center justify-center gap-2 rounded-lg px-4 py-2.5 text-[0.95rem] tracking-wide transition disabled:cursor-not-allowed disabled:opacity-45',
        variant === 'primary' && 'bg-[#241E19] text-[#F5F2EB] hover:bg-[#3a3029]',
        variant === 'gold' && 'bg-[#C19A5B] text-[#241E19] hover:bg-[#cfaa6c]',
        variant === 'secondary' && 'border border-[#241E19]/20 bg-white text-[#241E19] hover:border-[#241E19]/40',
        variant === 'ghost' && 'text-[#241E19]/75 hover:bg-[#241E19]/5 hover:text-[#241E19]',
        variant === 'danger' && 'border border-[#B33A3A]/30 bg-white text-[#8A2424] hover:bg-[#B33A3A]/5',
        className,
      )}
    />
  );
}

/** Modal dialog with focus on open and Escape to close. */
export function Dialog({
  title,
  onClose,
  children,
  footer,
}: {
  title: string;
  onClose: () => void;
  children: React.ReactNode;
  footer: React.ReactNode;
}) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    ref.current?.focus();
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    document.addEventListener('keydown', onKey);
    const overflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.removeEventListener('keydown', onKey);
      document.body.style.overflow = overflow;
    };
  }, [onClose]);
  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-[#241E19]/45 backdrop-blur-[2px] sm:items-center sm:p-6" onClick={onClose}>
      <div
        ref={ref}
        role="dialog"
        aria-modal="true"
        aria-label={title}
        tabIndex={-1}
        onClick={(e) => e.stopPropagation()}
        className="flex max-h-[92svh] w-full max-w-2xl flex-col rounded-t-2xl bg-[#F5F2EB] shadow-2xl outline-none sm:rounded-2xl"
      >
        <div className="flex items-center justify-between border-b border-[#241E19]/10 px-5 py-4 sm:px-6">
          <h2 className="text-xl text-[#241E19] sm:text-2xl">{title}</h2>
          <button type="button" onClick={onClose} aria-label="Sluiten" className="rounded-md p-1.5 text-2xl leading-none text-[#241E19]/60 hover:bg-[#241E19]/5">
            ×
          </button>
        </div>
        <div className="flex-1 overflow-y-auto px-5 py-4 sm:px-6">{children}</div>
        <div className="flex flex-col-reverse gap-2 border-t border-[#241E19]/10 px-5 py-4 sm:flex-row sm:justify-end sm:px-6">{footer}</div>
      </div>
    </div>
  );
}

export function Segmented<T extends string>({
  value,
  options,
  onChange,
  name,
}: {
  value: T;
  options: { value: T; label: string }[];
  onChange: (v: T) => void;
  name: string;
}) {
  return (
    <div role="radiogroup" aria-label={name} className="inline-flex rounded-lg border border-[#241E19]/15 bg-white p-0.5">
      {options.map((o) => (
        <button
          key={o.value}
          type="button"
          role="radio"
          aria-checked={value === o.value}
          onClick={() => onChange(o.value)}
          className={cx(
            'rounded-md px-2.5 py-1.5 text-sm transition sm:px-3',
            value === o.value ? 'bg-[#241E19] text-[#F5F2EB]' : 'text-[#241E19]/70 hover:text-[#241E19]',
          )}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}

export function Toggle({ checked, onChange, label }: { checked: boolean; onChange: (v: boolean) => void; label: string }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      onClick={() => onChange(!checked)}
      className="inline-flex items-center gap-2 text-sm text-[#241E19]/80"
    >
      <span className={cx('relative h-6 w-11 rounded-full transition', checked ? 'bg-[#4F7A4A]' : 'bg-[#241E19]/20')}>
        <span className={cx('absolute top-0.5 h-5 w-5 rounded-full bg-white shadow transition-all', checked ? 'left-[22px]' : 'left-0.5')} />
      </span>
      {checked ? 'Actief' : 'Inactief'}
    </button>
  );
}

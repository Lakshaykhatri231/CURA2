// Small UI pieces the queue uses, copied from Cura's ui.tsx.
import { useEffect, useId, useRef, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { AnimatePresence, animate, motion, useInView, useReducedMotion } from 'framer-motion';
import { AlertTriangle, X } from 'lucide-react';

export const EASE = [0.16, 1, 0.3, 1] as const;
export const EASE_IN = [0.32, 0, 0.67, 0] as const;
/** "travel" spring: a card crossing the screen arrives with weight but no visible overshoot */
export const TRAVEL = { type: 'spring', stiffness: 170, damping: 26, mass: 1 } as const;
/** default transition Cura sets on <MotionConfig> */
export const MOTION_DEFAULT = { duration: 0.24, ease: EASE } as const;

export const pad = (n: number) => String(n).padStart(3, '0');
export const sexLabel = (s: 'M' | 'F' | 'O') => (s === 'M' ? 'Male' : s === 'F' ? 'Female' : 'Other');

/* number ticker (after Magic UI's NumberTicker) */
export function NumberTicker({ value, className }: { value: number; className?: string }) {
  const ref = useRef<HTMLSpanElement>(null);
  const inView = useInView(ref, { once: true });
  const reduce = useReducedMotion();
  const shown = useRef(0);
  useEffect(() => {
    if (!ref.current || !inView) return;
    if (reduce) { ref.current.textContent = String(value); shown.current = value; return; }
    const c = animate(shown.current, value, { duration: shown.current === 0 ? 0.9 : 0.5, ease: EASE, onUpdate: (v) => { shown.current = v; if (ref.current) ref.current.textContent = String(Math.round(v)); } });
    return () => c.stop();
  }, [inView, value, reduce]);
  return <span className={className}><span ref={ref} className="num" aria-hidden="true">{value}</span><span className="sr-only">{value}</span></span>;
}

export function AllergyChips({ allergies, size = 'md' }: { allergies: { substance: string; reaction: string }[]; size?: 'sm' | 'md' }) {
  if (!allergies.length) return <span className={`text-quiet ${size === 'sm' ? 'text-[12.5px]' : 'text-sm'}`}>No known allergies</span>;
  return (
    <span className="flex flex-wrap gap-1.5">
      {allergies.map((a) => (
        <span key={a.substance} title={a.reaction} className={`inline-flex items-center gap-1 rounded-md bg-clay-soft font-semibold text-clay ${size === 'sm' ? 'px-1.5 py-0.5 text-[11.5px]' : 'px-2 py-1 text-[12.5px]'}`}>
          <AlertTriangle className="size-3" strokeWidth={2.4} aria-hidden="true" />
          {a.substance}
        </span>
      ))}
    </span>
  );
}

export function Avatar({ name, size = 36 }: { name: string; size?: number }) {
  const hue = [...name].reduce((a, c) => a + c.charCodeAt(0), 0) % 4;
  const tones = ['bg-pine-soft text-pine', 'bg-slate-soft text-slate', 'bg-voice-soft text-voice-ink', 'bg-band text-ink-2'];
  return (
    <span aria-hidden="true" style={{ width: size, height: size, fontSize: size * 0.36 }} className={`inline-grid shrink-0 place-items-center rounded-full font-semibold ${tones[hue]}`}>
      {name.split(' ').map((n) => n[0]).slice(0, 2).join('')}
    </span>
  );
}

/* Modal: backdrop 200 ms; sheet .97 + 12 px → 1, 280 ms; exit 160 ms ease-in. Esc closes, focus trapped. */
export function Modal({ open, onClose, title, description, children, width = 560 }: { open: boolean; onClose: () => void; title: ReactNode; description?: ReactNode; children: ReactNode; width?: number }) {
  const id = useId();
  const panel = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const prev = document.activeElement as HTMLElement | null;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
      if (e.key === 'Tab' && panel.current) {
        const f = panel.current.querySelectorAll<HTMLElement>('button, [href], input, select, textarea, [tabindex]:not([tabindex="-1"])');
        const list = [...f].filter((el) => !el.hasAttribute('disabled'));
        if (!list.length) return;
        const first = list[0], last = list[list.length - 1];
        if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
        else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
      }
    };
    document.addEventListener('keydown', onKey);
    const t = setTimeout(() => panel.current?.querySelector<HTMLElement>('[autofocus], input, select, textarea, button')?.focus(), 30);
    document.body.style.overflow = 'hidden';
    return () => { document.removeEventListener('keydown', onKey); clearTimeout(t); document.body.style.overflow = ''; prev?.focus?.(); };
  }, [open, onClose]);
  return createPortal(
    <AnimatePresence>
      {open && (
        <div className="opdq fixed inset-0 z-50 grid place-items-end p-0 sm:place-items-center sm:p-6">
          <motion.div className="absolute inset-0 bg-ink/35" initial={{ opacity: 0 }} animate={{ opacity: 1, transition: { duration: 0.2 } }} exit={{ opacity: 0, transition: { duration: 0.16 } }} onClick={onClose} />
          <motion.div ref={panel} role="dialog" aria-modal="true" aria-labelledby={`${id}-t`} aria-describedby={description ? `${id}-d` : undefined}
            className="relative max-h-[92svh] w-full overflow-y-auto rounded-t-[20px] bg-sheet p-6 shadow-lift sm:rounded-[20px]" style={{ maxWidth: width }}
            initial={{ opacity: 0, y: 12, scale: 0.97 }} animate={{ opacity: 1, y: 0, scale: 1, transition: { duration: 0.28, ease: EASE } }} exit={{ opacity: 0, y: 8, scale: 0.98, transition: { duration: 0.16, ease: EASE_IN } }}>
            <div className="mb-5 flex items-start justify-between gap-4">
              <div>
                <h2 id={`${id}-t`} className="font-display text-[26px] leading-tight tracking-[-0.01em]">{title}</h2>
                {description && <p id={`${id}-d`} className="mt-1 text-sm text-quiet">{description}</p>}
              </div>
              <button type="button" onClick={onClose} className="btn btn-quiet -mr-2 -mt-1 size-9 p-0" aria-label="Close"><X className="size-4" /></button>
            </div>
            {children}
          </motion.div>
        </div>
      )}
    </AnimatePresence>,
    document.body,
  );
}

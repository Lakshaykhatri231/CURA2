import { useEffect } from 'react';
import { AnimatePresence, MotionConfig, motion, useReducedMotion } from 'framer-motion';
import { Monitor, Server, Volume2, X } from 'lucide-react';
import { EASE, EASE_IN, MOTION_DEFAULT, pad } from './ui';
import { useQueueStore } from './store';

/* "OPD QUEUE SYSTEM · CONNECTED — DEMO MODE" with three (simulated) devices that blink when a call goes out. */
export function QueueHardware({ compact }: { compact?: boolean }) {
  const a = useQueueStore((s) => s.announcement);
  const live = !!a && Date.now() - a.at < 3000;
  const reduce = useReducedMotion();
  const devices = [['Hall display', Monitor], ['Token speaker', Volume2], ['Queue manager', Server]] as const;
  return (
    <div className={`flex items-center gap-3 rounded-2xl border hair bg-sheet ${compact ? 'px-3 py-2' : 'px-4 py-2.5'}`} role="status" aria-label="OPD queue system connected, demo mode, simulated hardware">
      <div>
        <div className="flex items-center gap-1.5 text-[10.5px] font-bold uppercase tracking-[0.12em] text-ink-2"><span className="size-1.5 rounded-full bg-leaf-700" aria-hidden="true" />OPD queue system</div>
        <div className="text-[11.5px] font-semibold text-quiet">Connected — demo mode · simulated hardware</div>
      </div>
      <div className="flex gap-1" aria-hidden="true">
        {devices.map(([label, Icon], i) => (
          <motion.span key={label} title={`${label} (simulated)`} animate={live && !reduce ? { backgroundColor: ['#e2f0e4', '#5cc98a', '#e2f0e4'] } : { backgroundColor: '#eeebe2' }} transition={{ delay: i * 0.12, duration: 0.6 }}
            className="grid size-7 place-items-center rounded-lg text-ink-2"><Icon className="size-3.5" /></motion.span>
        ))}
      </div>
    </div>
  );
}

/**
 * Hospital token announcement, styled like the hall display. Mount once at the app root.
 * Slides down 16 px + fades in 420 ms, token flips in (rotateX 90 → 0), device ticks light 120 ms apart,
 * auto-dismisses after 6.5 s, leaves 240 ms ease-in.
 * `className` lets you offset it from a sidebar (Cura used "lg:left-[244px]").
 */
export function AnnouncementBand({ className = '' }: { className?: string }) {
  const a = useQueueStore((s) => s.announcement);
  const set = useQueueStore((s) => s.setAnnouncement);
  const reduce = useReducedMotion();
  useEffect(() => { if (!a) return; const t = setTimeout(() => set(null), 6500); return () => clearTimeout(t); }, [a, set]);
  return (
    <MotionConfig reducedMotion="user" transition={MOTION_DEFAULT}>
      <div className={`opdq pointer-events-none fixed inset-x-0 top-3 z-[55] flex justify-center px-3 ${className}`} aria-live="assertive">
        <AnimatePresence>
          {a && (
            <motion.div key={a.at} role="status" initial={reduce ? { opacity: 0 } : { opacity: 0, y: -16 }} animate={{ opacity: 1, y: 0, transition: { duration: 0.42, ease: EASE } }} exit={{ opacity: 0, y: reduce ? 0 : -10, transition: { duration: 0.24, ease: EASE_IN } }}
              className="dark-band pointer-events-auto flex w-full max-w-[720px] items-center gap-4 overflow-hidden rounded-[20px] border border-night-3 bg-night px-4 py-3 text-mist shadow-[0_30px_80px_-30px_rgb(0_0_0/0.7)] sm:px-5">
              <div className="grid shrink-0 place-items-center rounded-xl bg-voice-bright/15 px-3 py-1.5 text-center">
                <span className="text-[9.5px] font-bold uppercase tracking-[0.14em] text-voice-bright">Token</span>
                <motion.span initial={reduce ? false : { rotateX: 90 }} animate={{ rotateX: 0 }} transition={{ delay: 0.15, duration: 0.4, ease: EASE }} className="mono -mt-0.5 block text-[30px] font-semibold leading-none text-voice-bright">{pad(a.token)}</motion.span>
              </div>
              <div className="min-w-0 flex-1">
                <p className="font-display text-[clamp(1.05rem,0.95rem+0.6vw,1.35rem)] leading-snug text-mist">Token {pad(a.token)} — {a.name}, please proceed to {/^[A-Z]{2,}/.test(a.room) ? a.room : a.room.toLowerCase()}.</p>
                <div className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] font-semibold uppercase tracking-[0.08em] text-mist-2">
                  {['Hall display', 'Token speaker', 'Queue manager'].map((d, i) => (
                    <motion.span key={d} initial={{ opacity: 0.3 }} animate={{ opacity: 1 }} transition={{ delay: 0.3 + i * 0.12 }} className="flex items-center gap-1"><span className="size-1.5 rounded-full bg-leaf-400" aria-hidden="true" />{d}</motion.span>
                  ))}
                  <span className="font-medium normal-case tracking-normal">· simulated</span>
                </div>
              </div>
              <button type="button" onClick={() => set(null)} className="btn btn-quiet size-8 shrink-0 p-0 text-mist-2 hover:bg-night-3 hover:text-mist" aria-label="Dismiss announcement"><X className="size-4" /></button>
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </MotionConfig>
  );
}

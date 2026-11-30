// The OPD queue board, copied from Cura's /app/queue page (src/pages/app/Queue.tsx).
//
// Motion:
//  • Every token card carries layoutId `tok-<token>` inside one <LayoutGroup>, so when a patient is called the SAME
//    card leaves the Waiting/Next zone, travels (spring TRAVEL: stiffness 170, damping 26, mass 1) and grows into the room;
//    finished cards travel on into Completed. Waiting cards step one place forward via AnimatePresence mode="popLayout".
//  • Inner rows use layout="position" so text doesn't stretch while the card resizes.
//  • Room card details fade in 450 ms after arrival. Live dot = animate-ping.
//  • Countdown: SVG ring (r=22) depletes linearly over the delay, number ticks each second. Pause freezes it.
//  • Completed list fades older rows (opacity 1 − i·0.12), shows the last 5.
//  • Reduced motion: transitions become duration 0, ring stays full, ping removed.
import { useEffect, useState, type ReactNode } from 'react';
import { AnimatePresence, LayoutGroup, MotionConfig, motion, useReducedMotion } from 'framer-motion';
import { ArrowRight, Clock, FastForward, Mic, Pause, Play, SkipForward, UserRound, Volume2, VolumeX } from 'lucide-react';
import { AllergyChips, Avatar, Modal, MOTION_DEFAULT, NumberTicker, TRAVEL, pad, sexLabel } from './ui';
import { QueueHardware } from './SystemStatus';
import { useQueueStore } from './store';
import { callNextPatient, prefetchNextAnnouncement } from './audio';
import type { QueueEntry, QueuePatient } from './types';

const mins = (iso: string, now: number) => Math.max(0, Math.round((now - new Date(iso).getTime()) / 60_000));

function useNow(ms = 1000) {
  const [now, setNow] = useState(Date.now());
  useEffect(() => { const t = setInterval(() => setNow(Date.now()), ms); return () => clearInterval(t); }, [ms]);
  return now;
}

export interface OpdQueueProps {
  /** "Start consultation" on the room card. Omit to hide the button. */
  onStartConsultation?: (entry: QueueEntry, patient: QueuePatient) => void;
  /** Label for that button, e.g. 'Continue consultation' when one is already open. */
  startLabel?: (entry: QueueEntry) => string;
  /** "End consultation". Default: completes the room and starts the auto-call countdown. */
  onEndConsultation?: (entry: QueueEntry) => void;
  /** "Open record" in the details modal. Omit to hide. */
  onOpenRecord?: (patient: QueuePatient) => void;
  /** Hide the page header (title, counts, hardware badge). */
  hideHeader?: boolean;
  /** Footnote under the board. Pass null to hide. */
  footnote?: ReactNode;
  /** Extra controls at the end of the control row (e.g. adding a walk-in). */
  extraControls?: ReactNode;
  /** Show the auto-call controls (pause, call delay). Default true. */
  autoCall?: boolean;
}

export default function OpdQueue({ onStartConsultation, startLabel, onEndConsultation, onOpenRecord, hideHeader, footnote, extraControls, autoCall = true }: OpdQueueProps) {
  const { queue, patients, speaker, setSpeaker, queuePause, queueResume, queueSkip, queueDemoSpeed, queueCompleteActive } = useQueueStore();
  const now = useNow(250);
  const reduce = useReducedMotion();
  const [inspect, setInspect] = useState<number | null>(null);
  useEffect(() => { prefetchNextAnnouncement(); }, []);
  const P = (id: string) => patients.find((p) => p.id === id) ?? { id, name: 'Unknown patient', age: 0, sex: 'O' as const, allergies: [] };

  const entries = queue.entries;
  const active = entries.find((e) => e.status === 'consulting');
  const waiting = entries.filter((e) => e.status === 'waiting').sort((a, b) => a.token - b.token);
  const next = waiting[0];
  const line = waiting.slice(1);
  const done = entries.filter((e) => e.status === 'completed' || e.status === 'skipped').sort((a, b) => (b.completedAt ?? b.calledAt ?? '').localeCompare(a.completedAt ?? a.calledAt ?? ''));
  const total = (queue.demoSpeed ? 5 : queue.delaySec) * 1000;
  const remaining = queue.countdownEndsAt ? Math.max(0, queue.countdownEndsAt - now) : queue.countdownRemainingMs;
  const counting = remaining != null && !!next;
  const justCalled = active?.walkingIn ?? (active?.calledAt && now - new Date(active.calledAt).getTime() < 60_000);
  const inspected = entries.find((e) => e.token === inspect);

  const endActive = () => { if (active && onEndConsultation) onEndConsultation(active); else queueCompleteActive(); };

  return (
    <MotionConfig reducedMotion="user" transition={MOTION_DEFAULT}>
      <div className="opdq">
        {!hideHeader && (
          <header className="mb-6 flex flex-wrap items-end justify-between gap-x-6 gap-y-4 xl:mb-4">
            <div>
              <div className="kicker mb-1">{new Date().toLocaleDateString('en-IN', { weekday: 'long', day: 'numeric', month: 'long' })} · {queue.room}</div>
              <h2 className="font-display text-[clamp(1.85rem,1.5rem+1vw,2.5rem)] leading-[1.08] tracking-[-0.015em]">OPD queue</h2>
              <p className="mt-1.5 flex flex-wrap gap-x-4 text-[14.5px] text-ink-2" aria-live="polite">
                <span><NumberTicker value={waiting.length} className="font-semibold text-ink" /> waiting</span>
                <span><NumberTicker value={done.filter((d) => d.status === 'completed').length} className="font-semibold text-ink" /> seen today</span>
                {done.some((d) => d.status === 'skipped') && <span>{done.filter((d) => d.status === 'skipped').length} skipped</span>}
              </p>
            </div>
            <QueueHardware />
          </header>
        )}

        {/* controls */}
        <div className="mb-5 flex flex-wrap items-center gap-2 xl:mb-4">
          <button type="button" onClick={() => callNextPatient()} disabled={!next} className="btn btn-primary btn-lg">
            <ArrowRight className="size-[18px]" aria-hidden="true" />Bring next patient<span aria-hidden="true" className="kbd ml-1 hidden border-white/25 bg-white/10 text-sheet sm:inline-flex">Ctrl Shift B</span>
          </button>
          {autoCall && (queue.paused
            ? <button type="button" onClick={queueResume} className="btn btn-secondary btn-lg"><Play className="size-4" aria-hidden="true" />Resume queue</button>
            : <button type="button" onClick={queuePause} className="btn btn-secondary btn-lg"><Pause className="size-4" aria-hidden="true" />Pause queue</button>)}
          <button type="button" onClick={() => next && queueSkip(next.token)} disabled={!next} className="btn btn-secondary btn-lg"><SkipForward className="size-4" aria-hidden="true" />Skip patient</button>
          <span className="mx-1 hidden h-8 w-px bg-line sm:block" aria-hidden="true" />
          {autoCall && <label className="flex min-h-11 cursor-pointer items-center gap-2 rounded-xl px-3 text-[13.5px] font-semibold text-ink-2 hover:bg-band/70">
            <input type="checkbox" checked={queue.demoSpeed} onChange={(e) => queueDemoSpeed(e.target.checked)} className="size-4 accent-[var(--color-pine)]" />
            <FastForward className="size-4" aria-hidden="true" />Quick call <span className="font-normal text-quiet">({queue.demoSpeed ? 5 : queue.delaySec} s call delay)</span>
          </label>}
          <button type="button" aria-pressed={speaker} onClick={() => setSpeaker(!speaker)} className="btn btn-quiet min-h-11 text-[13.5px]">
            {speaker ? <Volume2 className="size-4" aria-hidden="true" /> : <VolumeX className="size-4" aria-hidden="true" />}Sound {speaker ? 'on' : 'off'}<span className="sr-only"> for announcements</span>
          </button>
          {extraControls}
        </div>

        <LayoutGroup>
          <section aria-label="OPD flow" className="dark-band relative overflow-hidden rounded-[24px] bg-night p-4 text-mist sm:p-6 xl:p-5">
            {queue.paused && <div className="mb-4 flex items-center gap-2 rounded-xl bg-voice-bright/15 px-4 py-2.5 text-[13.5px] font-semibold text-voice-bright" role="status"><Pause className="size-4" aria-hidden="true" />Queue paused. No one will be called automatically.</div>}
            <div className="grid grid-cols-[minmax(0,1fr)] gap-5 xl:grid-cols-[minmax(0,300px)_minmax(0,1fr)_minmax(0,230px)]">
              {/* NEXT */}
              <div className="order-2 xl:order-1">
                <ZoneLabel n={next ? 1 : 0}>Next</ZoneLabel>
                <ul className="min-h-[150px]">
                  <AnimatePresence mode="popLayout">
                    {next ? (
                      <QueueCard key={next.token} e={next} p={P(next.patientId)} now={now} variant="next" onInspect={() => setInspect(next.token)}
                        countdown={counting ? { remaining: remaining!, total, paused: queue.paused } : undefined} onCallNow={() => callNextPatient()} />
                    ) : <li className="list-none"><EmptyZone text="No one is waiting." /></li>}
                  </AnimatePresence>
                </ul>
              </div>

              {/* ROOM */}
              <div className="order-1 xl:order-2">
                <ZoneLabel n={active ? 1 : 0}>In consultation · {queue.room}</ZoneLabel>
                <div className="min-h-[150px]">
                  <AnimatePresence mode="popLayout">
                    {active ? (
                      <motion.article key={active.token} layoutId={`tok-${active.token}`} transition={reduce ? { duration: 0 } : TRAVEL}
                        className="relative overflow-hidden rounded-[20px] border border-leaf-400/40 bg-night-2 p-5 shadow-[0_30px_70px_-30px_rgb(0_0_0/0.8)] sm:p-6" aria-label={`In consultation: token ${pad(active.token)}, ${P(active.patientId).name}`}>
                        <motion.div layout="position" className="flex flex-wrap items-start justify-between gap-4">
                          <div className="flex min-w-0 items-center gap-4">
                            <div className="grid size-[74px] shrink-0 place-items-center rounded-2xl bg-leaf-400/15 text-center">
                              <span className="text-[10px] font-bold uppercase tracking-[0.12em] text-leaf-400">Token</span>
                              <span className="mono -mt-1 text-[28px] font-semibold text-mist">{pad(active.token)}</span>
                            </div>
                            <div className="min-w-0">
                              <div className="flex items-center gap-2 text-[11.5px] font-bold uppercase tracking-[0.1em] text-leaf-400">
                                <span className="relative flex size-2" aria-hidden="true">{!reduce && <span className="absolute inline-flex size-full animate-ping rounded-full bg-leaf-400/70" />}<span className="relative inline-flex size-2 rounded-full bg-leaf-400" /></span>
                                {justCalled ? 'Called · walking in' : 'In consultation'}
                              </div>
                              <h2 className="mt-1 break-words font-display text-[clamp(1.5rem,1.2rem+1vw,2rem)] leading-tight text-mist">{P(active.patientId).name}</h2>
                              <p className="mt-0.5 text-[13.5px] text-mist-2">{P(active.patientId).age} · {sexLabel(P(active.patientId).sex)} · <span className="mono">{active.patientId}</span></p>
                            </div>
                          </div>
                          <span className="mono flex items-center gap-1.5 rounded-lg bg-night-3 px-2.5 py-1.5 text-[12.5px] text-mist-2"><Clock className="size-3.5" aria-hidden="true" />{active.calledAt ? `${mins(active.calledAt, now)} min in room` : ''}</span>
                        </motion.div>
                        <motion.div initial={reduce ? false : { opacity: 0 }} animate={{ opacity: 1, transition: { delay: 0.45, duration: 0.3 } }} className="mt-5 flex flex-wrap items-center gap-x-6 gap-y-3 border-t border-night-3 pt-4">
                          <div className="min-w-[150px] flex-1 basis-[160px] text-[13px] text-mist-2">
                            <span className="mr-2 font-semibold text-mist">Allergies</span>
                            {P(active.patientId).allergies.length ? P(active.patientId).allergies.map((a) => <span key={a.substance} className="mr-1.5 rounded-md bg-clay/25 px-1.5 py-0.5 font-semibold text-clay-soft">{a.substance}</span>) : 'None recorded'}
                          </div>
                          <div className="flex flex-wrap gap-2">
                            {onStartConsultation && <button type="button" onClick={() => onStartConsultation(active, P(active.patientId))} className="btn bg-mist text-night hover:bg-white"><Mic className="size-4" aria-hidden="true" />{startLabel?.(active) ?? 'Start consultation'}</button>}
                            <button type="button" onClick={endActive} className="btn border border-night-3 text-mist hover:bg-night-3">End consultation</button>
                          </div>
                        </motion.div>
                      </motion.article>
                    ) : (
                      <EmptyZone text={counting ? 'Room free. Calling the next patient…' : 'Room free.'} tall />
                    )}
                  </AnimatePresence>
                </div>
              </div>

              {/* COMPLETED */}
              <div className="order-4 xl:order-3">
                <ZoneLabel n={done.length}>Completed</ZoneLabel>
                <ol className="flex flex-col gap-1.5">
                  <AnimatePresence mode="popLayout">
                    {done.slice(0, 5).map((e, i) => (
                      <motion.li key={e.token} layoutId={`tok-${e.token}`} transition={reduce ? { duration: 0 } : TRAVEL} style={{ opacity: 1 - i * 0.12 }}
                        className="flex items-center gap-3 rounded-xl border border-night-3 bg-night-2/70 px-3 py-2">
                        <span className="mono text-[13px] font-semibold text-mist-2">{pad(e.token)}</span>
                        <motion.span layout="position" className="min-w-0 flex-1 truncate text-[13px] text-mist-2">{P(e.patientId).name}</motion.span>
                        <span className={`text-[11px] font-semibold uppercase tracking-[0.06em] ${e.status === 'skipped' || e.note ? 'text-voice-bright' : 'text-leaf-400'}`}>{e.note ?? (e.status === 'skipped' ? 'Skipped' : 'Done')}</span>
                      </motion.li>
                    ))}
                  </AnimatePresence>
                  {done.length > 5 && <li className="px-3 text-[12px] text-mist-2">+{done.length - 5} more</li>}
                </ol>
              </div>

              {/* WAITING PATHWAY: a dotted turmeric path curving up toward "Next" */}
              <div className="order-3 xl:col-span-3 xl:order-4">
                <ZoneLabel n={line.length}>Waiting</ZoneLabel>
                <div className="relative">
                  <svg aria-hidden="true" className="pointer-events-none absolute inset-x-0 top-1/2 hidden h-10 w-full -translate-y-1/2 xl:block" viewBox="0 0 1000 40" preserveAspectRatio="none">
                    <path d="M1000 20 L60 20 C 30 20, 18 14, 10 0" fill="none" stroke="var(--color-voice-bright)" strokeOpacity=".35" strokeWidth="2" strokeDasharray="2 8" strokeLinecap="round" vectorEffect="non-scaling-stroke" />
                  </svg>
                  <ol className="relative grid grid-cols-1 gap-2.5 sm:grid-cols-2 xl:flex xl:gap-3 xl:overflow-x-auto xl:pb-1 scrollbar-thin" aria-label="Waiting patients in order">
                    <AnimatePresence mode="popLayout">
                      {line.map((e, i) => <QueueCard key={e.token} e={e} p={P(e.patientId)} now={now} variant="waiting" position={i + 2} onInspect={() => setInspect(e.token)} />)}
                    </AnimatePresence>
                    {line.length === 0 && <li className="py-6 text-[13.5px] text-mist-2">No one else is waiting.</li>}
                  </ol>
                </div>
              </div>
            </div>
          </section>
        </LayoutGroup>

        {footnote !== null && <p className="mt-3 text-[12.5px] text-quiet">{footnote ?? 'The queue is seeded with fictional patients. Hospital display, token speaker and queue manager are simulated; the chime and spoken call use your browser’s audio.'}</p>}

        <Modal open={!!inspected} onClose={() => setInspect(null)} title={inspected ? `Token ${pad(inspected.token)} · ${P(inspected.patientId).name}` : ''} description={inspected ? `${inspected.status === 'waiting' ? `Waiting ${mins(inspected.arrivedAt, now)} min` : inspected.status} · arrived ${new Date(inspected.arrivedAt).toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit' })}` : undefined}>
          {inspected && <Inspector e={inspected} p={P(inspected.patientId)} onSkip={() => { queueSkip(inspected.token); setInspect(null); }} onOpenRecord={onOpenRecord && (() => { setInspect(null); onOpenRecord(P(inspected.patientId)); })} />}
        </Modal>
      </div>
    </MotionConfig>
  );
}

function ZoneLabel({ children, n }: { children: ReactNode; n: number }) {
  return <h3 className="mb-2.5 flex items-center gap-2 text-[11.5px] font-bold uppercase tracking-[0.12em] text-mist-2">{children}<span className="mono rounded bg-night-3 px-1.5 text-[10.5px] text-mist">{n}</span></h3>;
}
function EmptyZone({ text, tall }: { text: string; tall?: boolean }) {
  return <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className={`grid place-items-center rounded-[20px] border border-dashed border-night-3 px-4 text-[13.5px] text-mist-2 ${tall ? 'min-h-[150px]' : 'min-h-[160px]'}`}>{text}</motion.div>;
}

function QueueCard({ e, p, now, variant, position, onInspect, countdown, onCallNow }: {
  e: QueueEntry; p: QueuePatient; now: number; variant: 'next' | 'waiting'; position?: number; onInspect: () => void;
  countdown?: { remaining: number; total: number; paused: boolean }; onCallNow?: () => void;
}) {
  const reduce = useReducedMotion();
  const isNext = variant === 'next';
  const waited = mins(e.arrivedAt, now);
  const R = 22, C = 2 * Math.PI * R;
  return (
    <motion.li layoutId={`tok-${e.token}`} transition={reduce ? { duration: 0 } : TRAVEL} initial={false}
      className={`relative list-none overflow-hidden rounded-[18px] border ${isNext ? 'border-voice-bright/60 bg-night-2 p-4 shadow-[0_20px_50px_-24px_rgb(236_189_92/0.35)]' : 'border-night-3 bg-night-2/80 p-3 xl:w-[176px] xl:shrink-0'}`}>
      <button type="button" onClick={onInspect} className="block w-full rounded-xl text-left">
        <motion.div layout="position" className="flex items-start justify-between gap-2">
          <div>
            <span className={`text-[10px] font-bold uppercase tracking-[0.12em] ${isNext ? 'text-voice-bright' : 'text-mist-2'}`}>{isNext ? (countdown ? 'Calling next' : 'Next') : `#${position} in line`}</span>
            <div className={`mono font-semibold leading-none text-mist ${isNext ? 'mt-1 text-[34px]' : 'mt-0.5 text-[22px]'}`}>{pad(e.token)}</div>
          </div>
          {isNext && countdown && (
            <div className="relative grid size-[56px] place-items-center" role="timer" aria-label={`Calling in ${Math.ceil(countdown.remaining / 1000)} seconds`}>
              <svg width="56" height="56" viewBox="0 0 56 56" className="-rotate-90" aria-hidden="true">
                <circle cx="28" cy="28" r={R} fill="none" stroke="var(--color-night-3)" strokeWidth="4" />
                <circle cx="28" cy="28" r={R} fill="none" stroke="var(--color-voice-bright)" strokeWidth="4" strokeLinecap="round" strokeDasharray={C} strokeDashoffset={reduce ? 0 : C * (1 - countdown.remaining / countdown.total)} />
              </svg>
              <span className="mono absolute text-[15px] font-semibold text-mist">{Math.ceil(countdown.remaining / 1000)}</span>
            </div>
          )}
        </motion.div>
        <motion.div layout="position" className={isNext ? 'mt-3' : 'mt-2'}>
          <div className={`truncate font-semibold text-mist ${isNext ? 'text-[18px]' : 'text-[14px]'}`}>{p.name}</div>
          <div className="mt-0.5 flex flex-wrap items-center gap-x-2 text-[12.5px] text-mist-2">
            <span>{p.age} {p.sex === 'M' ? 'M' : p.sex === 'F' ? 'F' : ''}</span>
            <span className="flex items-center gap-1"><Clock className="size-3" aria-hidden="true" />{waited} min</span>
            {isNext && p.allergies.length > 0 && <span className="rounded bg-clay/25 px-1 font-semibold text-clay-soft">{p.allergies[0].substance}</span>}
          </div>
        </motion.div>
        <span className="sr-only">, waiting {waited} minutes. Show details</span>
      </button>
      {isNext && (
        <div className="mt-3 flex items-center justify-between gap-2 border-t border-night-3 pt-3 text-[12.5px] text-mist-2">
          <span>{countdown ? (countdown.paused ? 'Countdown paused' : 'Auto-call running') : 'Waiting for the room'}</span>
          {onCallNow && <button type="button" onClick={onCallNow} className="btn btn-sm border border-night-3 text-mist hover:bg-night-3">Call now</button>}
        </div>
      )}
    </motion.li>
  );
}

function Inspector({ e, p, onSkip, onOpenRecord }: { e: QueueEntry; p: QueuePatient; onSkip: () => void; onOpenRecord?: () => void }) {
  return (
    <div className="space-y-4 text-[14px]">
      <div className="flex items-center gap-3">
        <Avatar name={p.name} size={44} />
        <div><div className="font-semibold">{p.name}</div><div className="text-[13px] text-quiet"><span className="mono">{p.id}</span> · {p.age} · {sexLabel(p.sex)}{p.city ? ` · ${p.city}` : ''}</div></div>
      </div>
      <dl className="grid grid-cols-1 gap-3 border-t hair pt-4 sm:grid-cols-2">
        <div><dt className="text-[11.5px] font-semibold uppercase tracking-[0.06em] text-quiet">Allergies</dt><dd className="mt-1"><AllergyChips allergies={p.allergies} size="sm" /></dd></div>
        <div><dt className="text-[11.5px] font-semibold uppercase tracking-[0.06em] text-quiet">Conditions</dt><dd className="mt-1">{p.conditions?.join('; ') || 'None recorded'}</dd></div>
        <div><dt className="text-[11.5px] font-semibold uppercase tracking-[0.06em] text-quiet">Last visit</dt><dd className="mt-1">{p.lastVisit ?? 'First visit'}</dd></div>
        {p.lastVitals && <div><dt className="text-[11.5px] font-semibold uppercase tracking-[0.06em] text-quiet">Last vitals</dt><dd className="mono mt-1 text-[12.5px]">{p.lastVitals}</dd></div>}
      </dl>
      <div className="flex flex-wrap justify-end gap-2 border-t hair pt-4">
        {e.status === 'waiting' && <button type="button" className="btn btn-secondary" onClick={onSkip}><SkipForward className="size-4" aria-hidden="true" />Skip patient</button>}
        {onOpenRecord && <button type="button" className="btn btn-primary" onClick={onOpenRecord}><UserRound className="size-4" aria-hidden="true" />Open record</button>}
      </div>
    </div>
  );
}

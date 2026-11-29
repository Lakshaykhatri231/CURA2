import { useEffect, useRef, useState } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import { Volume2, VolumeX } from 'lucide-react'
import { useDB } from '@/services/store'
import { nextWaiting } from '@/services/queue'
import { announceDisplayPresence, callSystemStatus, playChime, speakCall } from '@/services/callSystem'
import { useDocumentTitle } from '@/hooks/useDocumentTitle'
import { LogoMark } from '@/components/Logo'
import { SLOGAN } from '@/data/brand'
import { OPD_ROOM } from '@/data/seed'

/** Privacy on a public screen: first name and surname initial only. */
function publicName(name: string) {
  const [first, ...rest] = name.split(' ')
  const last = rest[rest.length - 1]
  return last ? `${first} ${last[0]}.` : first
}

/**
 * Waiting-room token display (simulated hardware). Open it on a second tab,
 * TV or monitor: it follows the doctor's queue live and announces each call.
 */
export function DisplayBoardPage() {
  useDocumentTitle('Waiting-room display')
  const db = useDB()
  const [sound, setSound] = useState(false)
  const [clock, setClock] = useState(() => new Date())
  const call = db.lastCall
  const seen = useRef(call?.id)
  const [flash, setFlash] = useState(0)

  useEffect(() => {
    announceDisplayPresence()
    const id = setInterval(() => {
      announceDisplayPresence()
      setClock(new Date())
    }, 2000)
    return () => clearInterval(id)
  }, [])

  // A new call: animate, chime, announce
  useEffect(() => {
    if (!call || call.id === seen.current) return
    seen.current = call.id
    setFlash((f) => f + 1)
    if (sound) {
      playChime()
      setTimeout(() => speakCall(call), 1100)
    }
  }, [call, sound])

  const upcoming = [...db.queue]
    .filter((q) => q.status === 'waiting')
    .sort((a, b) => a.token - b.token)
    .slice(0, 4)
  const next = nextWaiting(db)
  const name = call ? publicName(call.patientName) : ''

  return (
    <div className="flex min-h-dvh flex-col bg-brand-950 text-white">
      <header className="flex items-center justify-between px-10 py-6">
        <div className="flex items-center gap-3">
          <LogoMark className="size-9 text-brand-100" />
          <div>
            <div className="text-[20px] font-semibold tracking-[-0.01em]">Cura · OPD waiting room</div>
            <div className="text-[13px] text-brand-200/80">{OPD_ROOM} · Dr. Kavya Menon (fictional)</div>
          </div>
        </div>
        <div className="flex items-center gap-5">
          <div className="tabular font-mono text-[28px] font-medium">{clock.toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' })}</div>
          <button
            onClick={() => {
              setSound((s) => !s)
              if (!sound) playChime()
            }}
            className="inline-flex items-center gap-2 rounded-lg border border-white/20 px-3 py-2 text-[13px] hover:bg-white/10"
            data-testid="display-sound"
          >
            {sound ? <Volume2 className="size-4" /> : <VolumeX className="size-4" />}
            {sound ? 'Announcements on' : 'Enable sound'}
          </button>
        </div>
      </header>

      <main className="grid flex-1 gap-8 px-10 pb-8 lg:grid-cols-[1.5fr_1fr]">
        <section className="relative flex flex-col items-center justify-center overflow-hidden rounded-3xl bg-brand text-center" aria-live="assertive">
          <AnimatePresence>
            {flash > 0 &&
              [0, 1, 2].map((i) => (
                <motion.span
                  key={`${flash}-${i}`}
                  className="absolute size-[340px] rounded-full border-4 border-brand-200/50"
                  initial={{ scale: 0.6, opacity: 0.8 }}
                  animate={{ scale: 2.2, opacity: 0 }}
                  transition={{ duration: 2.4, delay: i * 0.45, ease: 'easeOut', repeat: 2 }}
                  aria-hidden="true"
                />
              ))}
          </AnimatePresence>
          <div className="relative text-[18px] font-semibold uppercase tracking-[0.3em] text-brand-100">Now calling</div>
          <AnimatePresence mode="wait">
            {call ? (
              <motion.div
                key={call.id}
                initial={{ rotateX: -90, opacity: 0 }}
                animate={{ rotateX: 0, opacity: 1 }}
                exit={{ rotateX: 90, opacity: 0 }}
                transition={{ duration: 0.7, ease: [0.22, 1, 0.36, 1] }}
                style={{ transformPerspective: 900 }}
                className="relative"
              >
                <div className="tabular font-mono text-[200px] font-semibold leading-none tracking-[-0.04em]" data-testid="display-token">
                  {call.token}
                </div>
                <div className="display mt-2 text-[44px]">{name}</div>
                <div className="mt-3 text-[24px] text-brand-100">Please come to {call.room}</div>
                <div className="mt-1 text-[20px] text-brand-200/80">कृपया {call.room.replace('OPD Room', 'ओपीडी कमरा')} में आइए</div>
              </motion.div>
            ) : (
              <motion.div key="none" initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="relative mt-6 text-[28px] text-brand-100">
                Please wait. Your token will be called shortly.
              </motion.div>
            )}
          </AnimatePresence>
        </section>

        <section className="flex flex-col rounded-3xl bg-white/[0.06] p-8">
          <div className="text-[15px] font-semibold uppercase tracking-[0.2em] text-brand-200">Next in line</div>
          <ol className="mt-5 flex-1 space-y-3">
            {upcoming.length === 0 && <li className="text-[20px] text-brand-200/80">No one else is waiting.</li>}
            {upcoming.map((q) => {
              const p = db.patients.find((x) => x.id === q.patientId)
              return (
                <motion.li layout key={q.token} className="flex items-center gap-5 rounded-2xl bg-white/[0.06] px-5 py-4">
                  <span className={`tabular font-mono text-[40px] font-semibold ${q.token === next?.token ? 'text-white' : 'text-brand-100/80'}`}>{q.token}</span>
                  <span className="text-[22px]">{p ? publicName(p.name) : ''}</span>
                  {q.token === next?.token && <span className="ml-auto rounded-full bg-[#f2c76b] px-3 py-1 text-[13px] font-semibold text-brand-950">Next</span>}
                </motion.li>
              )
            })}
          </ol>
          <div className="mt-6 text-[14px] leading-relaxed text-brand-200/80">Keep your OPD slip ready. Reports can be given to the nurse at the desk.</div>
        </section>
      </main>

      <footer className="flex flex-wrap items-center justify-between gap-3 border-t border-white/10 px-10 py-4 text-[13px] text-brand-200/80">
        <span>Simulated waiting-room display · {callSystemStatus.connected ? callSystemStatus.label : 'No hospital hardware connected'} · fictional demo data</span>
        <span className="display text-[22px] text-white">{SLOGAN}</span>
      </footer>
    </div>
  )
}

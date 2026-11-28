import { createContext, useCallback, useContext, useState, type ReactNode } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import { CheckCircle2, Info, TriangleAlert } from 'lucide-react'

type Tone = 'ok' | 'info' | 'warn'
interface ToastItem { id: number; title: string; body?: string; tone: Tone }

const ToastCtx = createContext<(t: Omit<ToastItem, 'id'>) => void>(() => {})

export function ToastProvider({ children }: { children: ReactNode }) {
  const [items, setItems] = useState<ToastItem[]>([])
  const push = useCallback((t: Omit<ToastItem, 'id'>) => {
    const id = Date.now() + Math.random()
    setItems((s) => [...s, { ...t, id }])
    setTimeout(() => setItems((s) => s.filter((x) => x.id !== id)), 4200)
  }, [])
  const Icon = { ok: CheckCircle2, info: Info, warn: TriangleAlert }
  return (
    <ToastCtx.Provider value={push}>
      {children}
      <div className="no-print pointer-events-none fixed bottom-5 left-1/2 z-[60] flex w-[min(92vw,420px)] -translate-x-1/2 flex-col gap-2" aria-live="polite">
        <AnimatePresence>
          {items.map((t) => {
            const I = Icon[t.tone]
            return (
              <motion.div
                key={t.id}
                layout
                initial={{ opacity: 0, y: 12, scale: 0.98 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={{ opacity: 0, y: 6 }}
                transition={{ duration: 0.2 }}
                className="pointer-events-auto flex items-start gap-3 rounded-lg bg-brand-950 px-4 py-3 text-paper shadow-lift"
              >
                <I className={`mt-0.5 size-4 shrink-0 ${t.tone === 'warn' ? 'text-[#f1c27a]' : 'text-brand-200'}`} />
                <div className="text-[13.5px] leading-snug">
                  <div className="font-medium">{t.title}</div>
                  {t.body && <div className="mt-0.5 text-paper/70">{t.body}</div>}
                </div>
              </motion.div>
            )
          })}
        </AnimatePresence>
      </div>
    </ToastCtx.Provider>
  )
}

export const useToast = () => useContext(ToastCtx)
